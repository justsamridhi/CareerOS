import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { UserModel } from "../src/models/User.js";
import { CompanionProgressModel } from "../src/modules/companion/curriculum.model.js";
import * as companionService from "../src/modules/companion/companion.service.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeCookie(userId: string): string {
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Companion Curriculum & Progress APIs", () => {
  const app = createApp();
  const userId = new mongoose.Types.ObjectId().toString();
  const cookie = makeCookie(userId);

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

  it("requires authentication on curriculum and progress endpoints", async () => {
    const r1 = await request(app).get("/api/v1/companion/curriculum");
    const r2 = await request(app).get("/api/v1/companion/progress");
    const r3 = await request(app).put("/api/v1/companion/progress/values-compass").send({});
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it("returns 5 learning areas, 18 original exercises, and 11 dynamic languages", async () => {
    const res = await request(app)
      .get("/api/v1/companion/curriculum")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.areas).toHaveLength(5);
    expect(res.body.data.exercises).toHaveLength(18);
    expect(res.body.data.languages).toHaveLength(11);
    const ids = res.body.data.exercises.map((e: { id: string }) => e.id);
    expect(ids).toContain("burger-model-feedback");
    expect(ids).toContain("blooms-questions");
    expect(ids).toContain("conflict-style-explorer");
    expect(ids).toContain("emotional-awareness");
    expect(ids).toContain("empathy-perspective-taking");
  });

  it("saves and updates progress scoped strictly to req.user.id", async () => {
    const now = new Date();
    let capturedFilter: Record<string, unknown> | null = null;
    vi.spyOn(CompanionProgressModel, "findOneAndUpdate").mockImplementation(
      (filter: unknown) => {
        capturedFilter = filter as Record<string, unknown>;
        return {
          exec: async () => ({
            exerciseId: "values-compass",
            areaId: "know_yourself",
            status: "completed",
            languageCode: "hi-IN",
            responses: { top_value: "Integrity" },
            privateReflection: "Stay honest even under deadline pressure.",
            attemptCount: 2,
            lastFeedback: undefined,
            createdAt: now,
            updatedAt: now,
          }),
        } as never;
      },
    );

    const res = await request(app)
      .put("/api/v1/companion/progress/values-compass")
      .set("Cookie", cookie)
      .send({
        status: "completed",
        languageCode: "hi-IN",
        responses: { top_value: "Integrity" },
        privateReflection: "Stay honest even under deadline pressure.",
        incrementAttempt: true,
      });

    expect(res.status).toBe(200);
    expect(capturedFilter?.userId).toBe(userId);
    expect(capturedFilter?.exerciseId).toBe("values-compass");
    expect(res.body.data.progress.attemptCount).toBe(2);
    expect(res.body.data.progress.languageCode).toBe("hi-IN");
  });

  it("rejects invalid exercise IDs and invalid input payloads", async () => {
    const badId = await request(app)
      .get("/api/v1/companion/progress/does-not-exist")
      .set("Cookie", cookie);
    const badLang = await request(app)
      .put("/api/v1/companion/progress/values-compass")
      .set("Cookie", cookie)
      .send({ languageCode: "xx-INVALID" });

    expect(badId.status).toBe(404);
    expect(badId.body.error.code).toBe("EXERCISE_NOT_FOUND");
    expect(badLang.status).toBe(400);
  });

  it("isolates deleted progress by userId and returns 404 when not owned", async () => {
    vi.spyOn(CompanionProgressModel, "findOneAndDelete").mockReturnValue({
      exec: async () => null,
    } as never);

    const res = await request(app)
      .delete("/api/v1/companion/progress/four-lenses-identity")
      .set("Cookie", cookie);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("PROGRESS_NOT_FOUND");
  });

  it("transcribes voice input and synthesizes feedback speech with exact target languageCode", async () => {
    vi.spyOn(companionService, "transcribeCompanionVoice").mockResolvedValue({
      ok: true,
      transcript: "I heard your concern about the Friday deadline.",
      detectedLanguage: "en-IN",
    });
    const speakSpy = vi
      .spyOn(companionService, "synthesizeCompanionSpeech")
      .mockResolvedValue({
        ok: true,
        audioBase64: Buffer.from("fake-wav").toString("base64"),
        speaker: "kavya_hi_conversational",
        voiceSource: "cross_lingual_persona",
      });

    const audioBase64 = Buffer.alloc(128, 3).toString("base64");
    const voiceRes = await request(app)
      .post("/api/v1/companion/progress/burger-model-feedback/voice")
      .set("Cookie", cookie)
      .send({ audioBase64, mimeType: "audio/webm", languageCode: "en-IN" });

    expect(voiceRes.status).toBe(200);
    expect(voiceRes.body.data.transcript).toContain("Friday deadline");

    const speakRes = await request(app)
      .post("/api/v1/companion/progress/burger-model-feedback/speak")
      .set("Cookie", cookie)
      .send({ text: "नमस्कार", languageCode: "mr-IN" });

    expect(speakRes.status).toBe(200);
    expect(speakSpy).toHaveBeenCalledWith({ text: "नमस्कार", languageCode: "mr-IN" });
  });
});

