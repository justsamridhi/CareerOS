import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import { isCapabilitySupported } from "../language/language.registry.js";
import { transcribeMultilingualWithSarvam } from "../language/sarvamLanguage.service.js";
import {
  CommunityBlockModel,
  CommunityConversationModel,
  CommunityMessageModel,
  CommunityReportModel,
  CommunityRoomModel,
  LanguageExchangeProfileModel,
  PartnerConnectionModel,
  RoomInvitationModel,
  VoiceNoteBlobModel,
  type LanguageExchangeProfileDoc,
} from "./community.models.js";
import type { CommunityProfileDto, RoomDto } from "./community.types.js";
import {
  blockSchema,
  createConnectionSchema,
  createInvitationSchema,
  createRoomSchema,
  joinByCodeSchema,
  matchQuerySchema,
  moderateParticipantSchema,
  objectIdSchema,
  reportSchema,
  sendMessageSchema,
  transcribeVoiceNoteSchema,
  updateConnectionSchema,
  updateCommunityProfileSchema,
  uploadVoiceNoteSchema,
} from "./community.validators.js";
import {
  createLiveKitParticipantToken,
  generateOpaqueParticipantIdentity,
  generateOpaqueRoomName,
} from "./livekit.service.js";
import { rankLanguagePartners, type MatchableProfile } from "./matching.service.js";
import { emitN8nEvent } from "./n8n.service.js";

export const communityRouter = Router();

const communityWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 80,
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
      message: "Too many community requests. Please slow down and try again shortly.",
    },
  },
});

const VOICE_NOTE_MAX_BYTES = 2 * 1024 * 1024;
const VOICE_NOTE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function makePairKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}

function hashInviteCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

function toProfileDto(doc: LanguageExchangeProfileDoc): CommunityProfileDto {
  return {
    id: doc._id.toString(),
    displayName: doc.displayName,
    avatarInitials: initials(doc.displayName),
    languagesSpoken: doc.languagesSpoken,
    languagesLearning: doc.languagesLearning,
    proficiencyByLanguage: doc.proficiencyByLanguage ?? {},
    interests: doc.interests ?? [],
    learningGoals: doc.learningGoals ?? [],
    availability: doc.availability ?? [],
    timezone: doc.timezone ?? "Asia/Kolkata",
    preferredFormats: doc.preferredFormats ?? ["text", "voice_note"],
    feedbackPreferences: doc.feedbackPreferences ?? ["suggest_expressions"],
    bio: doc.bio ?? "",
    isDiscoverable: doc.isDiscoverable,
    notificationsOptIn: doc.notificationsOptIn,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toPublicProfileDto(doc: LanguageExchangeProfileDoc) {
  const full = toProfileDto(doc);
  return {
    id: full.id,
    displayName: full.displayName,
    avatarInitials: full.avatarInitials,
    languagesSpoken: full.languagesSpoken,
    languagesLearning: full.languagesLearning,
    proficiencyByLanguage: full.proficiencyByLanguage,
    interests: full.interests,
    learningGoals: full.learningGoals,
    availability: full.availability,
    timezone: full.timezone,
    preferredFormats: full.preferredFormats,
    feedbackPreferences: full.feedbackPreferences,
    bio: full.bio,
    updatedAt: full.updatedAt,
  };
}

function toMatchable(doc: LanguageExchangeProfileDoc): MatchableProfile {
  return {
    profileId: doc._id.toString(),
    userId: doc.userId.toString(),
    languagesSpoken: doc.languagesSpoken,
    languagesLearning: doc.languagesLearning,
    proficiencyByLanguage: doc.proficiencyByLanguage ?? {},
    interests: doc.interests ?? [],
    learningGoals: doc.learningGoals ?? [],
    availability: doc.availability ?? [],
    timezone: doc.timezone ?? "Asia/Kolkata",
    preferredFormats: doc.preferredFormats ?? ["text", "voice_note"],
    isDiscoverable: doc.isDiscoverable,
    lastMatchedAt: doc.lastMatchedAt ?? null,
  };
}

async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const rows = await CommunityBlockModel.find({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  })
    .lean()
    .exec();
  const ids = new Set<string>();
  for (const row of rows) {
    const a = row.blockerId.toString();
    const b = row.blockedId.toString();
    if (a !== userId) ids.add(a);
    if (b !== userId) ids.add(b);
  }
  return ids;
}

communityRouter.use(csrfOriginCheck);
communityRouter.use(requireAuth);

/* -------------------------------------------------------------------------- */
/* 1. Language Exchange Profile                                               */
/* -------------------------------------------------------------------------- */
communityRouter.get("/profile", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const doc = await LanguageExchangeProfileModel.findOne({ userId }).exec();
  res.status(200).json({
    success: true,
    data: { profile: doc ? toProfileDto(doc) : null },
  });
});

communityRouter.put("/profile", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = updateCommunityProfileSchema.parse(req.body);
  const updated = await LanguageExchangeProfileModel.findOneAndUpdate(
    { userId },
    { $set: input },
    { upsert: true, new: true, runValidators: true },
  ).exec();

  res.status(200).json({
    success: true,
    data: { profile: toProfileDto(updated) },
  });
});

/* -------------------------------------------------------------------------- */
/* 2. Discovery & Reciprocal Partner Matching                                 */
/* -------------------------------------------------------------------------- */
communityRouter.get("/matches", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const query = matchQuerySchema.parse(req.query);
  const myProfile = await LanguageExchangeProfileModel.findOne({ userId }).exec();
  if (!myProfile) {
    res.status(200).json({
      success: true,
      data: {
        profileRequired: true,
        reciprocalMatches: [],
        oneWayMatches: [],
      },
    });
    return;
  }

  const [candidates, blockedIds, connections] = await Promise.all([
    LanguageExchangeProfileModel.find({
      userId: { $ne: userId },
      isDiscoverable: true,
    })
      .limit(200)
      .exec(),
    getBlockedUserIds(userId),
    PartnerConnectionModel.find({
      $or: [{ requesterId: userId }, { recipientId: userId }],
      status: { $in: ["pending", "accepted"] },
    })
      .lean()
      .exec(),
  ]);

  const byUserId = new Map(candidates.map((c) => [c.userId.toString(), c]));
  const connectionByPartner = new Map<
    string,
    { status: "pending_outgoing" | "pending_incoming" | "accepted"; id: string }
  >();
  for (const conn of connections) {
    const isRequester = conn.requesterId.toString() === userId;
    const otherId = isRequester ? conn.recipientId.toString() : conn.requesterId.toString();
    connectionByPartner.set(otherId, {
      id: conn._id.toString(),
      status:
        conn.status === "accepted"
          ? "accepted"
          : isRequester
            ? "pending_outgoing"
            : "pending_incoming",
    });
  }

  let ranked = rankLanguagePartners({
    me: toMatchable(myProfile),
    candidates: candidates.map(toMatchable),
    blockedUserIds: blockedIds,
  });

  if (query.language) {
    ranked = ranked.filter(
      (r) =>
        r.candidate.languagesSpoken.includes(query.language!) ||
        r.candidate.languagesLearning.includes(query.language!),
    );
  }
  if (query.proficiency) {
    ranked = ranked.filter((r) =>
      Object.values(r.candidate.proficiencyByLanguage).includes(query.proficiency!),
    );
  }
  if (query.interest) {
    const needle = query.interest.toLowerCase();
    ranked = ranked.filter((r) =>
      r.candidate.interests.some((i) => i.toLowerCase().includes(needle)),
    );
  }
  if (query.search) {
    const needle = query.search.toLowerCase();
    ranked = ranked.filter((r) => {
      const doc = byUserId.get(r.candidate.userId);
      if (!doc) return false;
      return (
        doc.displayName.toLowerCase().includes(needle) ||
        doc.bio.toLowerCase().includes(needle) ||
        doc.interests.some((i) => i.toLowerCase().includes(needle))
      );
    });
  }

  const mapped = ranked.slice(0, query.limit).map((r) => {
    const doc = byUserId.get(r.candidate.userId)!;
    const conn = connectionByPartner.get(r.candidate.userId);
    return {
      profile: toPublicProfileDto(doc),
      matchType: r.matchType,
      compatibilityScore: r.score,
      reasons: r.reasons,
      sharedInterests: r.sharedInterests,
      connectionStatus: conn?.status ?? "none",
      connectionId: conn?.id ?? null,
    };
  });

  res.status(200).json({
    success: true,
    data: {
      profileRequired: false,
      reciprocalMatches: mapped.filter((m) => m.matchType === "reciprocal"),
      oneWayMatches: mapped.filter((m) => m.matchType === "one_way"),
    },
  });
});

communityRouter.get("/matches/:profileId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const profileId = objectIdSchema.parse(req.params.profileId);
  const target = await LanguageExchangeProfileModel.findById(profileId).exec();
  if (!target || !target.isDiscoverable) {
    throw new AppError(404, "PARTNER_NOT_FOUND", "Partner profile not found.");
  }

  const blocked = await getBlockedUserIds(userId);
  if (blocked.has(target.userId.toString())) {
    throw new AppError(404, "PARTNER_NOT_FOUND", "Partner profile not found.");
  }

  res.status(200).json({
    success: true,
    data: { profile: toPublicProfileDto(target) },
  });
});

communityRouter.post("/match/refresh", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  await LanguageExchangeProfileModel.findOneAndUpdate(
    { userId },
    { $set: { lastMatchedAt: new Date() } },
  ).exec();

  res.status(200).json({ success: true, data: { refreshedAt: new Date().toISOString() } });
});

/* -------------------------------------------------------------------------- */
/* 3. Connections                                                             */
/* -------------------------------------------------------------------------- */
communityRouter.post("/connections", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createConnectionSchema.parse(req.body);
  const [myProfile, targetProfile] = await Promise.all([
    LanguageExchangeProfileModel.findOne({ userId }).exec(),
    LanguageExchangeProfileModel.findById(input.recipientProfileId).exec(),
  ]);

  if (!myProfile) {
    throw new AppError(400, "PROFILE_REQUIRED", "Create your language profile before connecting.");
  }
  if (!targetProfile || !targetProfile.isDiscoverable) {
    throw new AppError(404, "PARTNER_NOT_FOUND", "Partner profile not found.");
  }

  const recipientUserId = targetProfile.userId.toString();
  if (recipientUserId === userId) {
    throw new AppError(400, "SELF_CONNECTION", "You cannot connect with yourself.");
  }

  const blocked = await getBlockedUserIds(userId);
  if (blocked.has(recipientUserId)) {
    throw new AppError(403, "USER_BLOCKED", "You cannot connect with this user.");
  }

  const pairKey = makePairKey(userId, recipientUserId);
  const existing = await PartnerConnectionModel.findOne({ pairKey }).exec();
  if (existing && (existing.status === "pending" || existing.status === "accepted")) {
    throw new AppError(409, "CONNECTION_EXISTS", "A connection or pending request already exists.");
  }

  const ranked = rankLanguagePartners({
    me: toMatchable(myProfile),
    candidates: [toMatchable(targetProfile)],
    blockedUserIds: new Set(),
  });
  const reasons = ranked[0]?.reasons ?? [];

  const doc = existing
    ? await PartnerConnectionModel.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            requesterId: userId,
            recipientId: recipientUserId,
            status: "pending",
            compatibilityReasons: reasons,
          },
        },
        { new: true },
      ).exec()
    : await PartnerConnectionModel.create({
        requesterId: userId,
        recipientId: recipientUserId,
        pairKey,
        status: "pending",
        compatibilityReasons: reasons,
      });

  if (targetProfile.notificationsOptIn) {
    void emitN8nEvent("connection.requested", {
      recipientProfileId: targetProfile._id.toString(),
      requesterDisplayName: myProfile.displayName,
      reasons,
    });
  }

  res.status(201).json({
    success: true,
    data: { connectionId: doc!._id.toString(), status: doc!.status },
  });
});

communityRouter.get("/connections", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const [connections, blockedIds] = await Promise.all([
    PartnerConnectionModel.find({
      $or: [{ requesterId: userId }, { recipientId: userId }],
      status: { $in: ["pending", "accepted"] },
    })
      .sort({ updatedAt: -1 })
      .exec(),
    getBlockedUserIds(userId),
  ]);

  const otherUserIds = connections
    .map((c) =>
      c.requesterId.toString() === userId ? c.recipientId.toString() : c.requesterId.toString(),
    )
    .filter((id) => !blockedIds.has(id));

  const [profiles, conversations] = await Promise.all([
    LanguageExchangeProfileModel.find({ userId: { $in: otherUserIds } }).exec(),
    CommunityConversationModel.find({
      connectionId: { $in: connections.map((c) => c._id) },
    })
      .lean()
      .exec(),
  ]);

  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));
  const convByConn = new Map(conversations.map((c) => [c.connectionId.toString(), c._id.toString()]));

  const items = connections
    .map((conn) => {
      const isOutgoing = conn.requesterId.toString() === userId;
      const otherId = isOutgoing ? conn.recipientId.toString() : conn.requesterId.toString();
      if (blockedIds.has(otherId)) return null;
      const other = profileMap.get(otherId);
      if (!other) return null;

      return {
        id: conn._id.toString(),
        direction: isOutgoing ? "outgoing" : "incoming",
        status: conn.status,
        compatibilityReasons: conn.compatibilityReasons ?? [],
        partner: {
          profileId: other._id.toString(),
          displayName: other.displayName,
          avatarInitials: initials(other.displayName),
          languagesSpoken: other.languagesSpoken,
          languagesLearning: other.languagesLearning,
          interests: other.interests ?? [],
          preferredFormats: other.preferredFormats ?? [],
          feedbackPreferences: other.feedbackPreferences ?? [],
          bio: other.bio ?? "",
        },
        conversationId: convByConn.get(conn._id.toString()) ?? null,
        createdAt: conn.createdAt.toISOString(),
        updatedAt: conn.updatedAt.toISOString(),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  res.status(200).json({ success: true, data: { connections: items } });
});

communityRouter.patch("/connections/:id", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const { action } = updateConnectionSchema.parse(req.body);
  const conn = await PartnerConnectionModel.findById(id).exec();
  if (!conn) throw new AppError(404, "CONNECTION_NOT_FOUND", "Connection request not found.");

  const isRequester = conn.requesterId.toString() === userId;
  const isRecipient = conn.recipientId.toString() === userId;
  if (!isRequester && !isRecipient) {
    throw new AppError(403, "FORBIDDEN", "You are not part of this connection.");
  }

  let conversationId: string | null = null;

  if (action === "accept") {
    if (!isRecipient || conn.status !== "pending") {
      throw new AppError(409, "INVALID_TRANSITION", "Only pending incoming requests can be accepted.");
    }
    conn.status = "accepted";
    await conn.save();

    const existingConv = await CommunityConversationModel.findOne({ connectionId: conn._id }).exec();
    const conv =
      existingConv ??
      (await CommunityConversationModel.create({
        participantIds: [conn.requesterId, conn.recipientId],
        connectionId: conn._id,
      }));
    conversationId = conv._id.toString();

    const requesterProfile = await LanguageExchangeProfileModel.findOne({
      userId: conn.requesterId,
    }).exec();
    if (requesterProfile?.notificationsOptIn) {
      void emitN8nEvent("connection.accepted", {
        requesterProfileId: requesterProfile._id.toString(),
        conversationId,
      });
    }
  } else if (action === "reject") {
    if (!isRecipient || conn.status !== "pending") {
      throw new AppError(409, "INVALID_TRANSITION", "Only pending incoming requests can be rejected.");
    }
    conn.status = "rejected";
    await conn.save();
  } else if (action === "cancel") {
    if (!isRequester || conn.status !== "pending") {
      throw new AppError(409, "INVALID_TRANSITION", "Only pending outgoing requests can be cancelled.");
    }
    conn.status = "cancelled";
    await conn.save();
  }

  res.status(200).json({
    success: true,
    data: { id: conn._id.toString(), status: conn.status, conversationId },
  });
});

communityRouter.delete("/connections/:id", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const conn = await PartnerConnectionModel.findById(id).exec();
  if (!conn) throw new AppError(404, "CONNECTION_NOT_FOUND", "Connection not found.");

  const isMember =
    conn.requesterId.toString() === userId || conn.recipientId.toString() === userId;
  if (!isMember) throw new AppError(403, "FORBIDDEN", "Not authorised.");

  conn.status = "removed";
  await conn.save();

  res.status(200).json({ success: true, data: { removedId: id } });
});

/* -------------------------------------------------------------------------- */
/* 4. Private Conversations, Text Messages & Voice Notes                      */
/* -------------------------------------------------------------------------- */
communityRouter.get("/conversations", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const blockedIds = await getBlockedUserIds(userId);
  const convs = await CommunityConversationModel.find({ participantIds: userId })
    .sort({ lastMessageAt: -1, updatedAt: -1 })
    .exec();

  const otherIds = convs
    .map((c) => c.participantIds.map((p) => p.toString()).find((id) => id !== userId))
    .filter((id): id is string => Boolean(id) && !blockedIds.has(id!));

  const profiles = await LanguageExchangeProfileModel.find({ userId: { $in: otherIds } }).exec();
  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

  const data = convs
    .map((c) => {
      const otherId = c.participantIds.map((p) => p.toString()).find((id) => id !== userId);
      if (!otherId || blockedIds.has(otherId)) return null;
      const other = profileMap.get(otherId);
      if (!other) return null;

      return {
        id: c._id.toString(),
        connectionId: c.connectionId.toString(),
        partner: {
          profileId: other._id.toString(),
          displayName: other.displayName,
          avatarInitials: initials(other.displayName),
          languagesSpoken: other.languagesSpoken,
          languagesLearning: other.languagesLearning,
          feedbackPreferences: other.feedbackPreferences ?? [],
        },
        lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
        lastMessagePreview: c.lastMessagePreview ?? null,
        createdAt: c.createdAt.toISOString(),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  res.status(200).json({ success: true, data: { conversations: data } });
});

communityRouter.get("/conversations/:id/messages", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const conv = await CommunityConversationModel.findOne({ _id: id, participantIds: userId }).exec();
  if (!conv) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");

  const limit = Math.min(Math.max(Number(req.query.limit ?? 50), 1), 100);
  const messages = await CommunityMessageModel.find({ conversationId: conv._id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .exec();

  const participantProfiles = await LanguageExchangeProfileModel.find({
    userId: { $in: conv.participantIds },
  }).exec();
  const nameMap = new Map(participantProfiles.map((p) => [p.userId.toString(), p.displayName]));

  res.status(200).json({
    success: true,
    data: {
      messages: messages.reverse().map((m) => ({
        id: m._id.toString(),
        conversationId: m.conversationId.toString(),
        isMine: m.senderId.toString() === userId,
        senderDisplayName: nameMap.get(m.senderId.toString()) ?? "Member",
        messageType: m.messageType,
        text: m.deletedAt ? "" : m.text,
        voiceNoteReference: m.deletedAt ? null : m.voiceNoteReference,
        durationSeconds: m.durationSeconds,
        transcript: m.deletedAt ? null : m.transcript,
        status: m.status,
        deleted: Boolean(m.deletedAt),
        createdAt: m.createdAt.toISOString(),
      })),
    },
  });
});

communityRouter.post(
  "/conversations/:id/messages",
  communityWriteLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const id = objectIdSchema.parse(req.params.id);
    const input = sendMessageSchema.parse(req.body);
    const conv = await CommunityConversationModel.findOne({
      _id: id,
      participantIds: userId,
    }).exec();
    if (!conv) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");

    const otherId = conv.participantIds.map((p) => p.toString()).find((p) => p !== userId);
    const blocked = await getBlockedUserIds(userId);
    if (otherId && blocked.has(otherId)) {
      throw new AppError(403, "USER_BLOCKED", "You cannot message this user.");
    }

    const msg = await CommunityMessageModel.create({
      conversationId: conv._id,
      senderId: userId,
      messageType: "text",
      text: input.text,
      status: "sent",
    });

    conv.lastMessageAt = msg.createdAt;
    conv.lastMessagePreview = input.text.slice(0, 120);
    await conv.save();

    const myProfile = await LanguageExchangeProfileModel.findOne({ userId }).exec();
    res.status(201).json({
      success: true,
      data: {
        message: {
          id: msg._id.toString(),
          conversationId: msg.conversationId.toString(),
          isMine: true,
          senderDisplayName: myProfile?.displayName ?? "You",
          messageType: "text",
          text: msg.text,
          voiceNoteReference: null,
          durationSeconds: null,
          transcript: null,
          status: msg.status,
          deleted: false,
          createdAt: msg.createdAt.toISOString(),
        },
      },
    });
  },
);

communityRouter.delete(
  "/conversations/:id/messages/:messageId",
  communityWriteLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const convId = objectIdSchema.parse(req.params.id);
    const msgId = objectIdSchema.parse(req.params.messageId);

    const msg = await CommunityMessageModel.findOne({
      _id: msgId,
      conversationId: convId,
      senderId: userId,
    }).exec();
    if (!msg) throw new AppError(404, "MESSAGE_NOT_FOUND", "Message not found.");

    msg.deletedAt = new Date();
    msg.text = "";
    if (msg.voiceNoteReference) {
      await VoiceNoteBlobModel.deleteOne({ noteRef: msg.voiceNoteReference }).exec();
      msg.voiceNoteReference = null;
    }
    await msg.save();

    res.status(200).json({ success: true, data: { deletedId: msgId } });
  },
);

communityRouter.post(
  "/conversations/:id/voice-notes",
  communityWriteLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const id = objectIdSchema.parse(req.params.id);
    const input = uploadVoiceNoteSchema.parse(req.body);
    const conv = await CommunityConversationModel.findOne({
      _id: id,
      participantIds: userId,
    }).exec();
    if (!conv) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");

    const buffer = Buffer.from(input.audioBase64, "base64");
    if (buffer.length === 0 || buffer.length > VOICE_NOTE_MAX_BYTES) {
      throw new AppError(
        413,
        "VOICE_NOTE_TOO_LARGE",
        "Voice note must be under 2 MB and non-empty.",
      );
    }

    const noteRef = `vn_${randomBytes(12).toString("hex")}`;
    await VoiceNoteBlobModel.create({
      noteRef,
      conversationId: conv._id,
      senderId: userId,
      mimeType: input.mimeType,
      sizeBytes: buffer.length,
      durationSeconds: input.durationSeconds,
      data: buffer,
      expiresAt: new Date(Date.now() + VOICE_NOTE_TTL_MS),
    });

    const msg = await CommunityMessageModel.create({
      conversationId: conv._id,
      senderId: userId,
      messageType: "voice_note",
      text: "",
      voiceNoteReference: noteRef,
      durationSeconds: input.durationSeconds,
      status: "sent",
    });

    conv.lastMessageAt = msg.createdAt;
    conv.lastMessagePreview = `Voice note (${Math.round(input.durationSeconds)}s)`;
    await conv.save();

    const myProfile = await LanguageExchangeProfileModel.findOne({ userId }).exec();
    res.status(201).json({
      success: true,
      data: {
        message: {
          id: msg._id.toString(),
          conversationId: msg.conversationId.toString(),
          isMine: true,
          senderDisplayName: myProfile?.displayName ?? "You",
          messageType: "voice_note",
          text: "",
          voiceNoteReference: noteRef,
          durationSeconds: msg.durationSeconds,
          transcript: null,
          status: msg.status,
          deleted: false,
          createdAt: msg.createdAt.toISOString(),
        },
      },
    });
  },
);

communityRouter.get("/voice-notes/:noteRef", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const noteRef = String(req.params.noteRef ?? "").trim();
  const blob = await VoiceNoteBlobModel.findOne({ noteRef }).exec();
  if (!blob) throw new AppError(404, "VOICE_NOTE_NOT_FOUND", "Voice note expired or not found.");

  const conv = await CommunityConversationModel.findOne({
    _id: blob.conversationId,
    participantIds: userId,
  }).exec();
  if (!conv) throw new AppError(403, "FORBIDDEN", "Not authorised to access this voice note.");

  res.setHeader("Content-Type", blob.mimeType);
  res.setHeader("Cache-Control", "private, max-age=300");
  res.status(200).send(blob.data);
});

communityRouter.post(
  "/voice-notes/:noteRef/transcribe",
  communityWriteLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const noteRef = String(req.params.noteRef ?? "").trim();
    const input = transcribeVoiceNoteSchema.parse(req.body);
    if (input.languageCode !== "unknown" && !isCapabilitySupported(input.languageCode, "stt")) {
      throw new AppError(400, "UNSUPPORTED_LANGUAGE", "Transcription is not supported for this language.");
    }

    const blob = await VoiceNoteBlobModel.findOne({ noteRef }).exec();
    if (!blob) throw new AppError(404, "VOICE_NOTE_NOT_FOUND", "Voice note expired or not found.");

    const conv = await CommunityConversationModel.findOne({
      _id: blob.conversationId,
      participantIds: userId,
    }).exec();
    if (!conv) throw new AppError(403, "FORBIDDEN", "Not authorised to transcribe this voice note.");

    const stt = await transcribeMultilingualWithSarvam({
      buffer: blob.data,
      fileName: `${noteRef}.webm`,
      mimeType: blob.mimeType,
      languageCode: input.languageCode,
      mode: input.mode,
    });

    if (!stt.ok) {
      throw new AppError(
        stt.code === "RATE_LIMITED" ? 429 : 502,
        stt.code,
        "Could not transcribe this voice note right now. Please try again.",
      );
    }

    await CommunityMessageModel.findOneAndUpdate(
      { voiceNoteReference: noteRef },
      { $set: { transcript: stt.transcript } },
    ).exec();

    res.status(200).json({
      success: true,
      data: { noteRef, transcript: stt.transcript },
    });
  },
);

/* -------------------------------------------------------------------------- */
/* 5. Live Audio Rooms & Invitations (LiveKit)                                */
/* -------------------------------------------------------------------------- */
async function mapRoomDtos(rooms: Array<InstanceType<typeof CommunityRoomModel>>, userId: string): Promise<RoomDto[]> {
  const hostIds = rooms.map((r) => r.hostId.toString());
  const hosts = await LanguageExchangeProfileModel.find({ userId: { $in: hostIds } }).exec();
  const hostNameMap = new Map(hosts.map((h) => [h.userId.toString(), h.displayName]));

  return rooms.map((r) => ({
    id: r._id.toString(),
    title: r.title,
    topic: r.topic,
    description: r.description,
    language: r.language,
    roomType: r.roomType,
    participantLimit: r.participantLimit,
    participantCount: r.activeParticipantIds.length,
    status: r.status,
    isHost: r.hostId.toString() === userId,
    hostDisplayName: hostNameMap.get(r.hostId.toString()) ?? "Host",
    scheduledAt: r.scheduledAt ? r.scheduledAt.toISOString() : null,
    expiresAt: r.expiresAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }));
}

communityRouter.get("/rooms", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const now = new Date();
  const filter: Record<string, unknown> = {
    status: { $in: ["open", "scheduled"] },
    expiresAt: { $gt: now },
    $or: [{ roomType: { $in: ["public", "scheduled"] } }, { hostId: userId }],
  };
  if (typeof req.query.language === "string" && req.query.language.trim()) {
    filter.language = req.query.language.trim();
  }

  const rooms = await CommunityRoomModel.find(filter).sort({ createdAt: -1 }).limit(50).exec();
  const dtos = await mapRoomDtos(rooms, userId);

  res.status(200).json({ success: true, data: { rooms: dtos } });
});

communityRouter.post("/rooms", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createRoomSchema.parse(req.body);
  const now = Date.now();
  const scheduledDate = input.scheduledAt ? new Date(input.scheduledAt) : null;
  const startMs = scheduledDate ? scheduledDate.getTime() : now;
  const expiresAt = new Date(startMs + input.durationMinutes * 60 * 1000);

  const room = await CommunityRoomModel.create({
    hostId: userId,
    title: input.title,
    topic: input.topic,
    description: input.description,
    language: input.language,
    roomType: input.roomType,
    livekitRoomName: generateOpaqueRoomName(),
    participantLimit: input.participantLimit,
    activeParticipantIds: [userId],
    status: input.roomType === "scheduled" && scheduledDate ? "scheduled" : "open",
    scheduledAt: scheduledDate,
    expiresAt,
  });

  if (room.roomType === "scheduled" && scheduledDate) {
    void emitN8nEvent("room.scheduled_reminder", {
      roomId: room._id.toString(),
      topic: room.topic,
      language: room.language,
      scheduledAt: scheduledDate.toISOString(),
    });
  }

  const [dto] = await mapRoomDtos([room], userId);
  res.status(201).json({ success: true, data: { room: dto } });
});

communityRouter.get("/rooms/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const room = await CommunityRoomModel.findById(id).exec();
  if (!room) throw new AppError(404, "ROOM_NOT_FOUND", "Audio room not found.");

  const isHost = room.hostId.toString() === userId;
  const isParticipant = room.activeParticipantIds.some((p) => p.toString() === userId);
  if (room.roomType === "private" && !isHost && !isParticipant) {
    throw new AppError(403, "INVITATION_REQUIRED", "An invitation code is required for this private room.");
  }

  const participantProfiles = await LanguageExchangeProfileModel.find({
    userId: { $in: room.activeParticipantIds },
  }).exec();
  const mutedSet = new Set(room.mutedParticipantIds.map((m) => m.toString()));
  const [dto] = await mapRoomDtos([room], userId);

  res.status(200).json({
    success: true,
    data: {
      room: dto,
      participants: participantProfiles.map((p) => ({
        profileId: p._id.toString(),
        displayName: p.displayName,
        avatarInitials: initials(p.displayName),
        isHost: p.userId.toString() === room.hostId.toString(),
        isMutedByHost: mutedSet.has(p.userId.toString()),
      })),
    },
  });
});

async function issueJoinResponse(room: InstanceType<typeof CommunityRoomModel>, userId: string) {
  const isHost = room.hostId.toString() === userId;
  const isMutedByHost = room.mutedParticipantIds.some((m) => m.toString() === userId);
  const profile = await LanguageExchangeProfileModel.findOne({ userId }).exec();
  const identity = generateOpaqueParticipantIdentity(userId, room._id.toString());

  const livekit = createLiveKitParticipantToken({
    room: room.livekitRoomName,
    identity,
    displayName: profile?.displayName ?? "Learner",
    isHost,
    canPublish: !isMutedByHost,
  });

  const [dto] = await mapRoomDtos([room], userId);
  return { room: dto, livekit };
}

communityRouter.post("/rooms/:id/join", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const room = await CommunityRoomModel.findById(id).exec();
  if (!room || room.status === "closed" || room.expiresAt <= new Date()) {
    throw new AppError(404, "ROOM_CLOSED", "This audio room is closed or expired.");
  }

  const alreadyIn = room.activeParticipantIds.some((p) => p.toString() === userId);
  const isHost = room.hostId.toString() === userId;
  if (room.roomType === "private" && !isHost && !alreadyIn) {
    throw new AppError(403, "INVITATION_REQUIRED", "Use an invitation code to join this private room.");
  }

  if (!alreadyIn) {
    if (room.activeParticipantIds.length >= room.participantLimit) {
      throw new AppError(409, "ROOM_FULL", "This audio room has reached its participant limit.");
    }
    room.activeParticipantIds.push(userId as unknown as typeof room.hostId);
    if (room.status === "scheduled") room.status = "open";
    await room.save();
  }

  const data = await issueJoinResponse(room, userId);
  res.status(200).json({ success: true, data });
});

communityRouter.post("/rooms/:id/leave", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  await CommunityRoomModel.findByIdAndUpdate(id, {
    $pull: { activeParticipantIds: userId },
  }).exec();

  res.status(200).json({ success: true, data: { leftRoomId: id } });
});

communityRouter.post("/rooms/:id/close", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const room = await CommunityRoomModel.findById(id).exec();
  if (!room) throw new AppError(404, "ROOM_NOT_FOUND", "Audio room not found.");
  if (room.hostId.toString() !== userId) {
    throw new AppError(403, "HOST_ONLY", "Only the room host can close this room.");
  }

  room.status = "closed";
  room.activeParticipantIds = [];
  await room.save();

  res.status(200).json({ success: true, data: { closedRoomId: id } });
});

communityRouter.post(
  "/rooms/:id/invitations",
  communityWriteLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const id = objectIdSchema.parse(req.params.id);
    const input = createInvitationSchema.parse(req.body);
    const room = await CommunityRoomModel.findById(id).exec();
    if (!room) throw new AppError(404, "ROOM_NOT_FOUND", "Audio room not found.");
    if (room.hostId.toString() !== userId) {
      throw new AppError(403, "HOST_ONLY", "Only the host can create room invitations.");
    }

    const rawCode = randomBytes(5).toString("hex").toUpperCase();
    const invitation = await RoomInvitationModel.create({
      roomId: room._id,
      createdBy: userId,
      invitationCodeHash: hashInviteCode(rawCode),
      expiresAt: new Date(Date.now() + input.expiresInHours * 3_600_000),
      maxUses: input.maxUses,
    });

    res.status(201).json({
      success: true,
      data: {
        invitationId: invitation._id.toString(),
        code: rawCode,
        expiresAt: invitation.expiresAt.toISOString(),
        maxUses: invitation.maxUses,
      },
    });
  },
);

communityRouter.delete("/rooms/:id/invitations/:invitationId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const roomId = objectIdSchema.parse(req.params.id);
  const invitationId = objectIdSchema.parse(req.params.invitationId);
  const room = await CommunityRoomModel.findById(roomId).exec();
  if (!room || room.hostId.toString() !== userId) {
    throw new AppError(403, "HOST_ONLY", "Only the host can revoke invitations.");
  }

  await RoomInvitationModel.findOneAndUpdate(
    { _id: invitationId, roomId },
    { $set: { revokedAt: new Date() } },
  ).exec();

  res.status(200).json({ success: true, data: { revokedId: invitationId } });
});

communityRouter.post(
  "/rooms/join-by-code",
  communityWriteLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { code } = joinByCodeSchema.parse(req.body);
    const inv = await RoomInvitationModel.findOne({
      invitationCodeHash: hashInviteCode(code),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).exec();

    if (!inv || inv.usedCount >= inv.maxUses) {
      throw new AppError(403, "INVALID_INVITATION", "This invitation code is invalid or expired.");
    }

    const room = await CommunityRoomModel.findById(inv.roomId).exec();
    if (!room || room.status === "closed" || room.expiresAt <= new Date()) {
      throw new AppError(404, "ROOM_CLOSED", "This audio room is no longer available.");
    }

    const alreadyIn = room.activeParticipantIds.some((p) => p.toString() === userId);
    if (!alreadyIn) {
      if (room.activeParticipantIds.length >= room.participantLimit) {
        throw new AppError(409, "ROOM_FULL", "This audio room is currently full.");
      }
      room.activeParticipantIds.push(userId as unknown as typeof room.hostId);
      if (room.status === "scheduled") room.status = "open";
      await room.save();

      inv.usedCount += 1;
      await inv.save();
    }

    const data = await issueJoinResponse(room, userId);
    res.status(200).json({ success: true, data });
  },
);

communityRouter.post("/rooms/:id/participants/remove", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const roomId = objectIdSchema.parse(req.params.id);
  const { participantProfileId } = moderateParticipantSchema.parse(req.body);
  const room = await CommunityRoomModel.findById(roomId).exec();
  if (!room || room.hostId.toString() !== userId) {
    throw new AppError(403, "HOST_ONLY", "Only the host can remove participants.");
  }

  const target = await LanguageExchangeProfileModel.findById(participantProfileId).exec();
  if (!target) throw new AppError(404, "PARTICIPANT_NOT_FOUND", "Participant not found.");

  await CommunityRoomModel.findByIdAndUpdate(roomId, {
    $pull: { activeParticipantIds: target.userId },
  }).exec();

  res.status(200).json({ success: true, data: { removedProfileId: participantProfileId } });
});

communityRouter.post("/rooms/:id/participants/mute", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const roomId = objectIdSchema.parse(req.params.id);
  const { participantProfileId } = moderateParticipantSchema.parse(req.body);
  const room = await CommunityRoomModel.findById(roomId).exec();
  if (!room || room.hostId.toString() !== userId) {
    throw new AppError(403, "HOST_ONLY", "Only the host can mute participants.");
  }

  const target = await LanguageExchangeProfileModel.findById(participantProfileId).exec();
  if (!target) throw new AppError(404, "PARTICIPANT_NOT_FOUND", "Participant not found.");

  await CommunityRoomModel.findByIdAndUpdate(roomId, {
    $addToSet: { mutedParticipantIds: target.userId },
  }).exec();

  res.status(200).json({ success: true, data: { mutedProfileId: participantProfileId } });
});

/* -------------------------------------------------------------------------- */
/* 6. Safety: Report & Block                                                  */
/* -------------------------------------------------------------------------- */
communityRouter.post("/report", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = reportSchema.parse(req.body);
  const report = await CommunityReportModel.create({
    reporterId: userId,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason,
    details: input.details,
  });

  void emitN8nEvent("moderation.report_created", {
    reportId: report._id.toString(),
    targetType: report.targetType,
    reason: report.reason,
  });

  res.status(201).json({
    success: true,
    data: { reportId: report._id.toString(), status: report.status },
  });
});

communityRouter.post("/block", communityWriteLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { targetProfileId } = blockSchema.parse(req.body);
  const target = await LanguageExchangeProfileModel.findById(targetProfileId).exec();
  if (!target) throw new AppError(404, "PARTNER_NOT_FOUND", "User profile not found.");

  const blockedUserId = target.userId.toString();
  if (blockedUserId === userId) {
    throw new AppError(400, "INVALID_BLOCK", "You cannot block yourself.");
  }

  await CommunityBlockModel.findOneAndUpdate(
    { blockerId: userId, blockedId: blockedUserId },
    { $setOnInsert: { blockerId: userId, blockedId: blockedUserId } },
    { upsert: true },
  ).exec();

  // Remove any active/pending connection between the two users.
  const pairKey = makePairKey(userId, blockedUserId);
  await PartnerConnectionModel.findOneAndUpdate(
    { pairKey, status: { $in: ["pending", "accepted"] } },
    { $set: { status: "removed" } },
  ).exec();

  res.status(200).json({ success: true, data: { blockedProfileId: targetProfileId } });
});

communityRouter.delete("/block/:profileId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const profileId = objectIdSchema.parse(req.params.profileId);
  const target = await LanguageExchangeProfileModel.findById(profileId).exec();
  if (target) {
    await CommunityBlockModel.deleteOne({
      blockerId: userId,
      blockedId: target.userId,
    }).exec();
  }

  res.status(200).json({ success: true, data: { unblockedProfileId: profileId } });
});

