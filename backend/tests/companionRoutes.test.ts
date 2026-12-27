import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";
import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { COMPANION_LIMITS } from "../src/modules/companion/companion.config.js";
import { CompanionSessionModel } from "../src/modules/companion/companion.model.js";
import * as companionService from "../src/modules/companion/companion.service.js";
import { UserModel } from "../src/models/User.js";

function makeAuthCookie(userId: string): string {
  const secret = env.JWT_SECRET ?? "test-jwt-secret-must-be-at-least-16-chars";
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = secret;
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

function makeMockSession(overrides: Record<string, unknown> = {}) {
  const id = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const now = new Date();
  return {
    _id: id,
    userId,
    task: "self_intro",
    languageCode: "hi-IN",
    detectedLanguages: [],
    status: "active",
    turnCount: 0,
    maxTurns: COMPANION_LIMITS.maxTurnsPerSession,
    startedAt: now,
    endsAt: new Date(now.getTime() + 10 * 60 * 1000),
    messages: [],
    feedback: undefined,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("Companion API routes", () => {
  const app = createApp();
  const userId = new mongoose.Types.ObjectId().toString();
  const cookie = makeAuthCookie(userId);

  beforeEach(() => {
    vi.restoreAllMocks();
    const now = new Date();
    vi.spyOn(UserModel, "findById").mockReturnValue({
      exec: async () => ({
        _id: new mongoose.Types.ObjectId(userId),
        fullName: "Test Student",
        email: "student@example.com",
        role: "student",
        profileCompleted: true,
        tokenVersion: 0,
        createdAt: now,
        updatedAt: now,
      }),
    } as never);
  });

  it("requires authentication on Companion routes", async () => {
    const res1 = await request(app).get("/api/v1/companion/sessions");
    const res2 = await request(app).post("/api/v1/companion/sessions").send({ task: "self_intro" });
    expect(res1.status).toBe(401);
    expect(res2.status).toBe(401);
  });

  it("returns the 11-language capability matrix and configured limits", async () => {
    const res = await request(app)
      .get("/api/v1/companion/languages")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.languages).toHaveLength(11);
    expect(res.body.data.limits.dailySessionLimitEnabled).toBe(false);
    expect(res.body.data.limits.maxTurnsPerSession).toBe(6);
  });

  it("allows creating new sessions without a daily session-count restriction", async () => {
    const createdSession = makeMockSession({
      userId: new mongoose.Types.ObjectId(userId),
      languageCode: "pa-IN",
    });
    vi.spyOn(CompanionSessionModel, "create").mockResolvedValue(createdSession as never);
    vi.spyOn(companionService, "getDailyUsageSummary").mockResolvedValue({
      dailyLimitEnforced: false,
      sessionsUsedToday: 25,
      maxTurnsPerSession: 6,
      maxSessionDurationMinutes: 10,
      maxAudioDurationSeconds: 30,
    });

    const res = await request(app)
      .post("/api/v1/companion/sessions")
      .set("Cookie", cookie)
      .send({ task: "self_intro", languageCode: "pa-IN" });

    expect(res.status).toBe(201);
    expect(res.body.data.session.languageCode).toBe("pa-IN");
    expect(res.body.data.usage.dailyLimitEnforced).toBe(false);
  });

  it("returns 404 when reading or deleting another user's session", async () => {
    const foreignId = new mongoose.Types.ObjectId().toString();
    vi.spyOn(CompanionSessionModel, "findOne").mockReturnValue({
      exec: async () => null,
    } as never);
    vi.spyOn(CompanionSessionModel, "findOneAndDelete").mockReturnValue({
      exec: async () => null,
    } as never);

    const getRes = await request(app)
      .get(`/api/v1/companion/sessions/${foreignId}`)
      .set("Cookie", cookie);
    const delRes = await request(app)
      .delete(`/api/v1/companion/sessions/${foreignId}`)
      .set("Cookie", cookie);

    expect(getRes.status).toBe(404);
    expect(delRes.status).toBe(404);
  });

  it("rejects text messages longer than 1,500 characters", async () => {
    const sessionId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .post(`/api/v1/companion/sessions/${sessionId}/messages`)
      .set("Cookie", cookie)
      .send({ content: "a".repeat(1501) });

    expect(res.status).toBe(400);
  });

  it("rolls back the reserved turn when Sarvam fails on a text turn", async () => {
    const session = makeMockSession({ userId: new mongoose.Types.ObjectId(userId), turnCount: 1 });
    vi.spyOn(CompanionSessionModel, "findOneAndUpdate").mockReturnValue({
      exec: async () => session,
    } as never);
    const rollbackSpy = vi.spyOn(CompanionSessionModel, "updateOne").mockReturnValue({
      exec: async () => ({ acknowledged: true, modifiedCount: 1 }),
    } as never);
    vi.spyOn(companionService, "generateCompanionTurn").mockResolvedValue({
      ok: false,
      code: "RATE_LIMITED",
    });

    const res = await request(app)
      .post(`/api/v1/companion/sessions/${session._id.toString()}/messages`)
      .set("Cookie", cookie)
      .send({ content: "Hello, I want to practise my intro." });

    expect(res.status).toBe(429);
    expect(rollbackSpy).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported audio formats and clips over 30 seconds", async () => {
    const sessionId = new mongoose.Types.ObjectId().toString();
    const validBase64 = Buffer.alloc(128, 1).toString("base64");

    const badMime = await request(app)
      .post(`/api/v1/companion/sessions/${sessionId}/voice`)
      .set("Cookie", cookie)
      .send({ audioBase64: validBase64, mimeType: "video/mp4" });

    const tooLong = await request(app)
      .post(`/api/v1/companion/sessions/${sessionId}/voice`)
      .set("Cookie", cookie)
      .send({ audioBase64: validBase64, mimeType: "audio/webm", durationSeconds: 45 });

    expect(badMime.status).toBe(400);
    expect(badMime.body.error.code).toBe("UNSUPPORTED_AUDIO_TYPE");
    expect(tooLong.status).toBe(400);
  });

  it("processes a valid voice turn and persists transcript text only (no audio)", async () => {
    const session = makeMockSession({
      userId: new mongoose.Types.ObjectId(userId),
      turnCount: 1,
      languageCode: "hi-IN",
    });
    const savedDoc = {
      ...session,
      detectedLanguages: ["hi-IN"],
      messages: [
        {
          role: "user" as const,
          content: "Mera naam Samridhi hai and I build web apps.",
          inputMode: "voice" as const,
          detectedLanguage: "hi-IN",
          createdAt: new Date(),
        },
        {
          role: "assistant" as const,
          content: "Bahut accha start hai! Ek project highlight batayein.",
          inputMode: "text" as const,
          createdAt: new Date(),
        },
      ],
    };

    const updateCalls: Array<Record<string, unknown>> = [];
    vi.spyOn(CompanionSessionModel, "findOneAndUpdate").mockImplementation(
      (_filter: unknown, update: unknown) => {
        updateCalls.push((update ?? {}) as Record<string, unknown>);
        return {
          exec: async () => (updateCalls.length === 1 ? session : savedDoc),
        } as never;
      },
    );
    vi.spyOn(companionService, "transcribeCompanionVoice").mockResolvedValue({
      ok: true,
      transcript: "Mera naam Samridhi hai and I build web apps.",
      detectedLanguage: "hi-IN",
    });
    vi.spyOn(companionService, "generateCompanionTurn").mockResolvedValue({
      ok: true,
      reply: "Bahut accha start hai! Ek project highlight batayein.",
      model: "sarvam-105b-conversations",
    });
    vi.spyOn(companionService, "getDailyUsageSummary").mockResolvedValue({
      dailyLimitEnforced: false,
      sessionsUsedToday: 1,
      maxTurnsPerSession: 6,
      maxSessionDurationMinutes: 10,
      maxAudioDurationSeconds: 30,
    });

    const audioBase64 = Buffer.alloc(128, 7).toString("base64");
    const res = await request(app)
      .post(`/api/v1/companion/sessions/${session._id.toString()}/voice`)
      .set("Cookie", cookie)
      .send({ audioBase64, mimeType: "audio/webm", durationSeconds: 8 });

    expect(res.status).toBe(200);
    expect(res.body.data.transcript).toContain("Samridhi");
    expect(res.body.data.detectedLanguage).toBe("hi-IN");
    const persistedJson = JSON.stringify(updateCalls[1]);
    expect(persistedJson).not.toContain(audioBase64);
  });

  it("synthesizes regional language speech using the exact target languageCode", async () => {
    const session = makeMockSession({
      userId: new mongoose.Types.ObjectId(userId),
      languageCode: "mr-IN",
      messages: [
        { role: "assistant", content: "नमस्कार!", inputMode: "text", createdAt: new Date() },
      ],
    });
    vi.spyOn(CompanionSessionModel, "findOne").mockReturnValue({
      exec: async () => session,
    } as never);
    vi.spyOn(companionService, "synthesizeCompanionSpeech").mockResolvedValue({
      ok: true,
      audioBase64: Buffer.from("fake-wav").toString("base64"),
      speaker: "kavya_hi_conversational",
      voiceSource: "cross_lingual_persona",
    });

    const res = await request(app)
      .post(`/api/v1/companion/sessions/${session._id.toString()}/speak`)
      .set("Cookie", cookie)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.languageCode).toBe("mr-IN");
    expect(res.body.data.voiceSource).toBe("cross_lingual_persona");
  });

  it("accepts >1MB JSON payloads on the endpoint-scoped /voice route", async () => {
    const sessionId = new mongoose.Types.ObjectId().toString();
    // ~1.3MB base64 string exceeds global 1mb limit, proving endpoint-scoped 8mb parser runs first
    const largeInvalidPayload = "A".repeat(1_300_000);
    const res = await request(app)
      .post(`/api/v1/companion/sessions/${sessionId}/voice`)
      .set("Cookie", cookie)
      .send({ audioBase64: largeInvalidPayload, mimeType: "video/mp4" });

    // Reaches route validation (400 UNSUPPORTED_AUDIO_TYPE), NOT Express 413 PAYLOAD_TOO_LARGE
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("UNSUPPORTED_AUDIO_TYPE");
  });
});
