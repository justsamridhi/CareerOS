import { createHmac } from "node:crypto";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { env } from "../../../config/env.js";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import {
  createLiveKitParticipantToken,
  generateOpaqueParticipantIdentity,
  generateOpaqueRoomName,
} from "../community/livekit.service.js";
import {
  buildNeutralModeratorAnnouncement,
  evaluateDebateSpeaker,
  generateAiDebaterTurn,
  generatePreparationCoaching,
} from "./debate.ai.service.js";
import { DEBATE_TOPICS, DEFAULT_2V2_TIMINGS, getTopicById } from "./debate.formats.js";
import {
  DebateParticipantModel,
  DebatePreparationModel,
  DebateReportModel,
  DebateSessionModel,
  DebateTurnModel,
  DebateVoteModel,
} from "./debate.models.js";
import {
  DEBATER_SEAT_SLOTS,
  canAssignDebaterSeat,
  getNextPhase,
  getSpeakingOrderForPhase,
  isTurnExpired,
  seatTeam,
} from "./debate.state-machine.js";
import {
  DEBATE_RUBRIC_VERSION,
  type DebateSeatSlot,
  type DebateTeam,
} from "./debate.types.js";
import {
  createDebateSessionSchema,
  joinDebateSchema,
  objectIdSchema,
  prepCoachSchema,
  savePreparationSchema,
  submitTurnSchema,
  submitVoteSchema,
} from "./debate.validators.js";

export const debateRouter = Router();

const debateAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) return `user:${authReq.user.id}`;
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many debate AI requests. Please wait a few minutes.",
    },
  },
});

export function deriveAnonymousVoterKey(sessionId: string, userId: string, pollType: string): string {
  const secret = env.JWT_SECRET ?? env.COOKIE_SECRET ?? "careeros-vote-salt";
  return createHmac("sha256", secret)
    .update(`${sessionId}:${pollType}:${userId}`)
    .digest("hex");
}

// Public read-only topic catalogue
debateRouter.get("/topics", (_req, res) => {
  res.status(200).json({ success: true, data: { topics: DEBATE_TOPICS } });
});

debateRouter.use(csrfOriginCheck);
debateRouter.use(requireAuth);

/* -------------------------------------------------------------------------- */
/* 1. Sessions & Lobby                                                        */
/* -------------------------------------------------------------------------- */
debateRouter.get("/sessions", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  // Return only sessions the current user hosts or participates in.
  const myMemberships = await DebateParticipantModel.find({ userId })
    .select({ sessionId: 1 })
    .lean()
    .exec();
  const mySessionIds = myMemberships.map((m) => m.sessionId);

  const sessions = await DebateSessionModel.find({
    status: { $in: ["active", "completed"] },
    $or: [{ hostId: userId }, { _id: { $in: mySessionIds } }],
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean()
    .exec();

  const sessionIds = sessions.map((s) => s._id);
  const participants =
    sessionIds.length > 0
      ? await DebateParticipantModel.find({ sessionId: { $in: sessionIds } }).lean().exec()
      : [];

  const counts = new Map<string, { debaters: number; audience: number }>();
  for (const p of participants) {
    const k = p.sessionId.toString();
    const cur = counts.get(k) ?? { debaters: 0, audience: 0 };
    if (p.role === "audience") cur.audience++;
    else if (p.role === "debater" || p.role === "ai_debater") cur.debaters++;
    counts.set(k, cur);
  }

  res.status(200).json({
    success: true,
    data: {
      sessions: sessions.map((s) => {
        const c = counts.get(s._id.toString()) ?? { debaters: 0, audience: 0 };
        return {
          id: s._id.toString(),
          mode: s.mode,
          category: s.category,
          motion: s.motion,
          language: s.language,
          status: s.status,
          currentPhase: s.currentPhase,
          debaterCount: c.debaters,
          audienceCount: c.audience,
          isHost: s.hostId.toString() === userId,
          createdAt: s.createdAt.toISOString(),
        };
      }),
    },
  });
});

debateRouter.post("/sessions", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createDebateSessionSchema.parse(req.body);
  const template = input.topicId ? getTopicById(input.topicId) : undefined;
  const motion = template?.motion ?? input.customMotion;
  if (!motion) {
    throw new AppError(400, "TOPIC_REQUIRED", "Select a topic or enter a custom motion.");
  }

  const startPhase = input.mode === "ai_practice" ? "preparation" : "lobby";
  const initialSeat: DebateSeatSlot =
    input.preferredSeat ?? (input.preferredTeam === "against" ? "against-1" : "for-1");

  const session = await DebateSessionModel.create({
    hostId: user.id,
    mode: input.mode,
    topicId: template?.id ?? null,
    category: template?.category ?? "career_workplace",
    motion,
    neutralBriefing: template?.neutralBriefing ?? "",
    language: input.language,
    status: "active",
    currentPhase: startPhase,
    currentTurnIndex: 0,
    currentSeat: null,
    phaseStartedAt: new Date(),
    phaseEndsAt:
      startPhase === "preparation"
        ? new Date(Date.now() + DEFAULT_2V2_TIMINGS.preparation * 1000)
        : null,
    timings: DEFAULT_2V2_TIMINGS,
    livekitRoomName: generateOpaqueRoomName(),
    moderatorAnnouncements: [
      {
        phase: startPhase,
        text: buildNeutralModeratorAnnouncement({
          phase: startPhase,
          motion,
          currentSeat: null,
        }),
        timestamp: new Date(),
      },
    ],
  });

  // Assign creator's seat
  await DebateParticipantModel.create({
    sessionId: session._id,
    userId: user.id,
    displayName: user.fullName || "Debater",
    role: "debater",
    team: seatTeam(initialSeat),
    seatSlot: initialSeat,
    isReady: true,
    transcriptionConsent: input.transcriptionConsent,
  });

  // In AI Practice mode, fill the remaining 3 seats with distinct AI debaters.
  if (input.mode === "ai_practice") {
    const aiNames: Record<DebateSeatSlot, string> = {
      "for-1": "Aarav (AI Opening FOR)",
      "for-2": "Meera (AI Case FOR)",
      "against-1": "Rohan (AI Opening AGAINST)",
      "against-2": "Priya (AI Case AGAINST)",
    };
    const remaining = DEBATER_SEAT_SLOTS.filter((s) => s !== initialSeat);
    await DebateParticipantModel.insertMany(
      remaining.map((seat) => ({
        sessionId: session._id,
        userId: null,
        displayName: aiNames[seat],
        role: "ai_debater" as const,
        team: seatTeam(seat),
        seatSlot: seat,
        isReady: true,
        transcriptionConsent: true,
      })),
    );
  }

  res.status(201).json({
    success: true,
    data: { sessionId: session._id.toString(), mode: session.mode, currentPhase: session.currentPhase },
  });
});

debateRouter.get("/sessions/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const session = await DebateSessionModel.findById(id).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Debate session not found.");

  const [participants, turns, myPrep, report] = await Promise.all([
    DebateParticipantModel.find({ sessionId: session._id }).lean().exec(),
    DebateTurnModel.find({ sessionId: session._id }).sort({ turnOrder: 1 }).lean().exec(),
    DebatePreparationModel.findOne({ sessionId: session._id, userId }).lean().exec(),
    DebateReportModel.findOne({ sessionId: session._id }).lean().exec(),
  ]);

  const myParticipant = participants.find((p) => p.userId?.toString() === userId) ?? null;

  res.status(200).json({
    success: true,
    data: {
      session: {
        id: session._id.toString(),
        mode: session.mode,
        category: session.category,
        motion: session.motion,
        neutralBriefing: session.neutralBriefing,
        language: session.language,
        status: session.status,
        currentPhase: session.currentPhase,
        currentTurnIndex: session.currentTurnIndex,
        currentSeat: session.currentSeat,
        phaseEndsAt: session.phaseEndsAt ? session.phaseEndsAt.toISOString() : null,
        timings: session.timings,
        isHost: session.hostId.toString() === userId,
        votingClosed: Boolean(session.votingClosedAt),
        moderatorAnnouncements: session.moderatorAnnouncements.map((a) => ({
          phase: a.phase,
          text: a.text,
          timestamp: a.timestamp.toISOString(),
        })),
      },
      myRole: myParticipant?.role ?? null,
      mySeat: myParticipant?.seatSlot ?? null,
      participants: participants.map((p) => ({
        id: p._id.toString(),
        displayName: p.displayName,
        role: p.role,
        team: p.team,
        seatSlot: p.seatSlot,
        isReady: p.isReady,
        isMe: p.userId?.toString() === userId,
      })),
      turns: turns.map((t) => ({
        id: t._id.toString(),
        seatSlot: t.seatSlot,
        team: t.team,
        speakerName: t.speakerName,
        isAi: t.isAi,
        phase: t.phase,
        turnOrder: t.turnOrder,
        transcript: t.transcript,
        sourceLinks: t.sourceLinks,
        endedAt: t.endedAt.toISOString(),
      })),
      myPreparation: myPrep
        ? {
            centralClaim: myPrep.centralClaim,
            supportingReasoning: myPrep.supportingReasoning,
            evidenceNotes: myPrep.evidenceNotes,
            sourceLinks: myPrep.sourceLinks,
            predictedOpposingArguments: myPrep.predictedOpposingArguments,
            plannedCounterarguments: myPrep.plannedCounterarguments,
          }
        : null,
      report: report ?? null,
    },
  });
});

debateRouter.post("/sessions/:id/join", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const input = joinDebateSchema.parse(req.body);
  const session = await DebateSessionModel.findById(id).exec();
  if (!session || session.status !== "active") {
    throw new AppError(404, "SESSION_NOT_FOUND", "Active debate session not found.");
  }

  const participants = await DebateParticipantModel.find({ sessionId: session._id }).exec();
  const existing = participants.find((p) => p.userId?.toString() === user.id);

  if (existing) {
    const lk = createLiveKitParticipantToken({
      room: session.livekitRoomName,
      identity: generateOpaqueParticipantIdentity(user.id, session._id.toString()),
      displayName: user.fullName || "Participant",
      isHost: session.hostId.toString() === user.id,
      canPublish: existing.role === "debater",
    });
    res.status(200).json({
      success: true,
      data: { role: existing.role, seatSlot: existing.seatSlot, livekit: lk },
    });
    return;
  }

  if (input.role === "audience") {
    const audienceCount = participants.filter((p) => p.role === "audience").length;
    if (audienceCount >= session.audienceLimit) {
      throw new AppError(409, "AUDIENCE_FULL", "Audience listener capacity reached.");
    }
    await DebateParticipantModel.create({
      sessionId: session._id,
      userId: user.id,
      displayName: user.fullName || "Listener",
      role: "audience",
      team: null,
      seatSlot: null,
      isReady: true,
    });
    const lk = createLiveKitParticipantToken({
      room: session.livekitRoomName,
      identity: generateOpaqueParticipantIdentity(user.id, session._id.toString()),
      displayName: user.fullName || "Listener",
      isHost: false,
      canPublish: false, // Audience listeners can NEVER publish audio
    });
    res.status(201).json({ success: true, data: { role: "audience", seatSlot: null, livekit: lk } });
    return;
  }

  // Human debater seat assignment (strictly 4 seats max)
  const occupied = new Set<DebateSeatSlot>(
    participants
      .map((p) => p.seatSlot)
      .filter((s): s is DebateSeatSlot => Boolean(s)),
  );
  const targetSeat =
    input.seatSlot ?? DEBATER_SEAT_SLOTS.find((s) => !occupied.has(s));

  if (!targetSeat) {
    throw new AppError(409, "DEBATE_FULL", "All four debater seats are already occupied.");
  }
  const check = canAssignDebaterSeat(occupied, targetSeat);
  if (!check.ok) {
    throw new AppError(
      409,
      check.code,
      check.code === "DEBATE_FULL"
        ? "All four debater seats are already occupied."
        : "That speaker seat is already taken.",
    );
  }

  await DebateParticipantModel.create({
    sessionId: session._id,
    userId: user.id,
    displayName: user.fullName || "Debater",
    role: "debater",
    team: seatTeam(targetSeat),
    seatSlot: targetSeat,
    isReady: true,
    transcriptionConsent: input.transcriptionConsent,
  });

  const lk = createLiveKitParticipantToken({
    room: session.livekitRoomName,
    identity: generateOpaqueParticipantIdentity(user.id, session._id.toString()),
    displayName: user.fullName || "Debater",
    isHost: session.hostId.toString() === user.id,
    canPublish: true,
  });

  res.status(201).json({ success: true, data: { role: "debater", seatSlot: targetSeat, livekit: lk } });
});

/* -------------------------------------------------------------------------- */
/* 2. Private Preparation Notes & Coach                                       */
/* -------------------------------------------------------------------------- */
debateRouter.put("/sessions/:id/preparation", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const sessionId = objectIdSchema.parse(req.params.id);
  const input = savePreparationSchema.parse(req.body);
  const session = await DebateSessionModel.findById(sessionId).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Debate session not found.");
  const participant = await DebateParticipantModel.findOne({ sessionId, userId }).exec();
  if (!participant || participant.role !== "debater") {
    throw new AppError(403, "DEBATER_ONLY", "Only seated debaters can save preparation notes.");
  }
  const saved = await DebatePreparationModel.findOneAndUpdate(
    { sessionId, userId },
    { $set: input },
    { upsert: true, new: true },
  ).exec();

  res.status(200).json({ success: true, data: { preparation: saved } });
});

debateRouter.post(
  "/sessions/:id/preparation/coach",
  debateAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const { centralClaim } = prepCoachSchema.parse(req.body);
    const session = await DebateSessionModel.findById(sessionId).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Session not found.");

    const participant = await DebateParticipantModel.findOne({ sessionId, userId }).exec();
    const team: DebateTeam = participant?.team ?? "for";

    const coach = await generatePreparationCoaching({
      motion: session.motion,
      team,
      centralClaim,
      language: session.language,
    });
    if (!coach.ok) {
      throw new AppError(502, coach.code, "Preparation coaching is unavailable right now.");
    }

    res.status(200).json({ success: true, data: coach });
  },
);

/* -------------------------------------------------------------------------- */
/* 3. Server-Authoritative Phase Transitions & Turns                          */
/* -------------------------------------------------------------------------- */
debateRouter.post("/sessions/:id/advance", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const session = await DebateSessionModel.findById(id).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Session not found.");
  if (session.hostId.toString() !== userId) {
    throw new AppError(403, "HOST_ONLY", "Only the debate host can advance phases.");
  }

  const next = getNextPhase(session.currentPhase, {
    skipVoting: session.mode === "ai_practice",
  });
  if (!next) {
    throw new AppError(409, "NO_NEXT_PHASE", "This debate is already completed.");
  }

  if (session.currentPhase === "voting") {
    session.votingClosedAt = new Date();
  }

  const order = getSpeakingOrderForPhase(next);
  const firstSeat = order[0] ?? null;
  session.currentPhase = next;
  session.currentTurnIndex = 0;
  session.currentSeat = firstSeat;
  session.phaseStartedAt = new Date();
  const dur =
    next in session.timings
      ? session.timings[next as keyof typeof session.timings]
      : 60;
  session.phaseEndsAt = new Date(Date.now() + dur * 1000);
  session.moderatorAnnouncements.push({
    phase: next,
    text: buildNeutralModeratorAnnouncement({
      phase: next,
      motion: session.motion,
      currentSeat: firstSeat,
    }),
    timestamp: new Date(),
  });
  await session.save();

  res.status(200).json({
    success: true,
    data: {
      currentPhase: session.currentPhase,
      currentSeat: session.currentSeat,
      phaseEndsAt: session.phaseEndsAt?.toISOString() ?? null,
    },
  });
});

debateRouter.post("/sessions/:id/turns", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const sessionId = objectIdSchema.parse(req.params.id);
  const input = submitTurnSchema.parse(req.body);
  const session = await DebateSessionModel.findById(sessionId).exec();
  if (!session || session.status !== "active") {
    throw new AppError(404, "SESSION_NOT_FOUND", "Active debate session not found.");
  }

  if (!session.currentSeat) {
    throw new AppError(409, "NOT_SPEAKING_PHASE", "No speaking turn is active in this phase.");
  }

  const participant = await DebateParticipantModel.findOne({ sessionId, userId }).exec();
  if (!participant || participant.role !== "debater") {
    throw new AppError(403, "DEBATER_ONLY", "Only seated debaters can submit turns.");
  }
  if (participant.seatSlot !== session.currentSeat) {
    throw new AppError(
      403,
      "NOT_YOUR_TURN",
      `It is currently ${session.currentSeat}'s turn to speak.`,
    );
  }
  if (isTurnExpired(session.phaseEndsAt)) {
    throw new AppError(409, "TURN_EXPIRED", "This speaking turn timer has expired.");
  }

  const totalTurns = await DebateTurnModel.countDocuments({ sessionId }).exec();
  const turn = await DebateTurnModel.create({
    sessionId: session._id,
    participantId: participant._id,
    seatSlot: participant.seatSlot,
    team: participant.team!,
    speakerName: participant.displayName,
    isAi: false,
    phase: session.currentPhase,
    turnOrder: totalTurns,
    transcript: input.transcript,
    sourceLinks: input.sourceLinks,
    durationSeconds: input.durationSeconds ?? null,
    startedAt: session.phaseStartedAt ?? new Date(),
    endedAt: new Date(),
  });

  // Advance speaker within the current phase, or advance to next phase if round complete.
  const order = getSpeakingOrderForPhase(session.currentPhase);
  const nextIdx = session.currentTurnIndex + 1;
  if (nextIdx < order.length) {
    session.currentTurnIndex = nextIdx;
    session.currentSeat = order[nextIdx]!;
    const dur =
      session.currentPhase in session.timings
        ? session.timings[session.currentPhase as keyof typeof session.timings]
        : 60;
    session.phaseStartedAt = new Date();
    session.phaseEndsAt = new Date(Date.now() + dur * 1000);
  } else {
    const nextPhase = getNextPhase(session.currentPhase, {
      skipVoting: session.mode === "ai_practice",
    });
    if (nextPhase) {
      session.currentPhase = nextPhase;
      const nextOrder = getSpeakingOrderForPhase(nextPhase);
      session.currentTurnIndex = 0;
      session.currentSeat = nextOrder[0] ?? null;
      session.phaseStartedAt = new Date();
      session.moderatorAnnouncements.push({
        phase: nextPhase,
        text: buildNeutralModeratorAnnouncement({
          phase: nextPhase,
          motion: session.motion,
          currentSeat: session.currentSeat,
        }),
        timestamp: new Date(),
      });
    }
  }
  await session.save();

  res.status(201).json({
    success: true,
    data: {
      turn,
      currentPhase: session.currentPhase,
      currentSeat: session.currentSeat,
    },
  });
});

debateRouter.post(
  "/sessions/:id/ai-turn",
  debateAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const session = await DebateSessionModel.findById(sessionId).exec();
    if (!session || session.status !== "active" || !session.currentSeat) {
      throw new AppError(409, "NO_ACTIVE_TURN", "No active AI turn right now.");
    }

    const isHost = session.hostId.toString() === userId;
    const caller = await DebateParticipantModel.findOne({ sessionId, userId }).exec();
    if (!isHost && caller?.role !== "debater") {
      throw new AppError(403, "FORBIDDEN", "Only the host or a seated debater can trigger AI turns.");
    }

    const aiParticipant = await DebateParticipantModel.findOne({
      sessionId,
      seatSlot: session.currentSeat,
      role: "ai_debater",
    }).exec();
    if (!aiParticipant) {
      throw new AppError(400, "HUMAN_TURN", "The current seat belongs to a human debater.");
    }

    const priorTurns = await DebateTurnModel.find({ sessionId }).sort({ turnOrder: 1 }).lean().exec();
    const generated = await generateAiDebaterTurn({
      motion: session.motion,
      phase: session.currentPhase,
      team: aiParticipant.team!,
      seatSlot: aiParticipant.seatSlot!,
      speakerName: aiParticipant.displayName,
      language: session.language,
      priorTurns,
    });
    if (!generated.ok) {
      throw new AppError(502, generated.code, "AI participant could not respond right now.");
    }

    const turn = await DebateTurnModel.create({
      sessionId: session._id,
      participantId: aiParticipant._id,
      seatSlot: aiParticipant.seatSlot!,
      team: aiParticipant.team!,
      speakerName: aiParticipant.displayName,
      isAi: true,
      phase: session.currentPhase,
      turnOrder: priorTurns.length,
      transcript: generated.transcript,
      sourceLinks: [],
      durationSeconds: null,
      startedAt: new Date(),
      endedAt: new Date(),
    });

    const order = getSpeakingOrderForPhase(session.currentPhase);
    const nextIdx = session.currentTurnIndex + 1;
    if (nextIdx < order.length) {
      session.currentTurnIndex = nextIdx;
      session.currentSeat = order[nextIdx]!;
    } else {
      const nextPhase = getNextPhase(session.currentPhase, {
        skipVoting: session.mode === "ai_practice",
      });
      if (nextPhase) {
        session.currentPhase = nextPhase;
        session.currentTurnIndex = 0;
        session.currentSeat = getSpeakingOrderForPhase(nextPhase)[0] ?? null;
      }
    }
    await session.save();

    res.status(201).json({
      success: true,
      data: {
        turn,
        currentPhase: session.currentPhase,
        currentSeat: session.currentSeat,
      },
    });
  },
);

/* -------------------------------------------------------------------------- */
/* 4. Anonymous Audience Voting                                               */
/* -------------------------------------------------------------------------- */
debateRouter.post("/sessions/:id/votes", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const sessionId = objectIdSchema.parse(req.params.id);
  const input = submitVoteSchema.parse(req.body);
  const session = await DebateSessionModel.findById(sessionId).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Session not found.");

  if (input.pollType === "final_winner" && session.currentPhase !== "voting") {
    throw new AppError(409, "VOTING_NOT_OPEN", "Final audience voting is not open.");
  }

  // Prevent seated debaters from voting on their own debate winner.
  if (input.pollType === "final_winner") {
    const voterRecord = await DebateParticipantModel.findOne({ sessionId, userId }).exec();
    if (voterRecord?.role === "debater") {
      throw new AppError(403, "DEBATER_CANNOT_VOTE", "Seated debaters cannot vote on their own debate.");
    }
  }

  const voterKeyHash = deriveAnonymousVoterKey(sessionId, userId, input.pollType);
  const existing = await DebateVoteModel.findOne({
    sessionId,
    pollType: input.pollType,
    voterKeyHash,
  }).exec();
  if (existing) {
    throw new AppError(409, "ALREADY_VOTED", "You have already voted in this poll.");
  }

  await DebateVoteModel.create({
    sessionId: session._id,
    pollType: input.pollType,
    voterKeyHash,
    choice: input.choice,
    bestSpeakerSeat: input.bestSpeakerSeat ?? null,
  });

  res.status(201).json({ success: true, data: { recorded: true } });
});

debateRouter.get("/sessions/:id/votes/results", async (req: AuthenticatedRequest, res) => {
  const sessionId = objectIdSchema.parse(req.params.id);
  const session = await DebateSessionModel.findById(sessionId).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Session not found.");

  // Never reveal final vote tallies before voting closes.
  if (!session.votingClosedAt && session.currentPhase !== "evaluation" && session.currentPhase !== "completed") {
    throw new AppError(403, "VOTING_STILL_OPEN", "Results are hidden until audience voting closes.");
  }

  const votes = await DebateVoteModel.find({ sessionId, pollType: "final_winner" }).lean().exec();
  const counts = { for: 0, against: 0, undecided: 0 };
  for (const v of votes) {
    counts[v.choice]++;
  }

  res.status(200).json({
    success: true,
    data: {
      totalVotes: votes.length,
      counts,
      note: "Audience voting reflects listener perception and does not affect AI rubric scores.",
    },
  });
});

/* -------------------------------------------------------------------------- */
/* 5. Post-Debate Rubric Evaluation                                           */
/* -------------------------------------------------------------------------- */
debateRouter.post(
  "/sessions/:id/evaluate",
  debateAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const session = await DebateSessionModel.findById(sessionId).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Session not found.");

    const isHost = session.hostId.toString() === userId;
    const caller = await DebateParticipantModel.findOne({ sessionId, userId }).exec();
    if (!isHost && !caller) {
      throw new AppError(403, "FORBIDDEN", "Only session participants or the host can run evaluation.");
    }

    const existingReport = await DebateReportModel.findOne({ sessionId }).exec();
    if (existingReport) {
      res.status(200).json({ success: true, data: { report: existingReport } });
      return;
    }

    const [participants, turns] = await Promise.all([
      DebateParticipantModel.find({ sessionId, role: { $in: ["debater", "ai_debater"] } }).lean().exec(),
      DebateTurnModel.find({ sessionId }).sort({ turnOrder: 1 }).lean().exec(),
    ]);

    if (turns.length === 0) {
      throw new AppError(400, "NO_TURNS", "Cannot evaluate a debate with no submitted turns.");
    }

    const fullContext = turns.map((t) => `${t.speakerName}: ${t.transcript}`).join("\n");
    const evaluations = [];

    for (const p of participants) {
      const pTurns = turns.filter((t) => t.participantId.toString() === p._id.toString());
      if (pTurns.length === 0) continue;

      const joined = pTurns.map((t) => t.transcript).join(" ");
      const totalDur = pTurns.reduce((sum, t) => sum + (t.durationSeconds ?? 0), 0);

      const ev = await evaluateDebateSpeaker({
        motion: session.motion,
        language: session.language,
        fullDebateContext: fullContext,
        speaker: {
          userId: p.userId ? p.userId.toString() : null,
          seatSlot: p.seatSlot!,
          team: p.team!,
          speakerName: p.displayName,
          transcript: joined,
          totalDurationSeconds: totalDur > 0 ? totalDur : null,
        },
      });
      evaluations.push(ev.evaluation);
    }

    const coverageStatus = evaluations.length < participants.length ? "partial" : "complete";
    const report = await DebateReportModel.create({
      sessionId: session._id,
      rubricVersion: DEBATE_RUBRIC_VERSION,
      coverageStatus,
      coverageNote:
        coverageStatus === "partial"
          ? "Only speakers with submitted transcripts were evaluated."
          : "All active speakers were evaluated from submitted transcripts.",
      individualEvaluations: evaluations,
      teamEvaluation: {
        forTeam: {
          coordination: "Review individual FOR-1 and FOR-2 arguments for shared framing.",
          consistency: "Ensure constructive claims reinforce the opening thesis.",
          rebuttalCoordination: "Address the strongest AGAINST claim directly during rebuttal.",
        },
        againstTeam: {
          coordination: "Review individual AGAINST-1 and AGAINST-2 arguments for shared framing.",
          consistency: "Keep risk analysis aligned through closing statements.",
          rebuttalCoordination: "Counter the strongest FOR evidence directly during rebuttal.",
        },
      },
      missedOpportunity: "Strengthen cross-examination with one direct, evidence-seeking question.",
      suggestedNextTopic: DEBATE_TOPICS[0]?.motion ?? "",
    });

    session.currentPhase = "completed";
    session.status = "completed";
    await session.save();

    res.status(201).json({ success: true, data: { report } });
  },
);

