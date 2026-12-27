import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { UserModel } from "../src/models/User.js";
import { BrandProgressModel } from "../src/modules/brand/brand.model.js";
import { CompanionSessionModel } from "../src/modules/companion/companion.model.js";
import * as coachingEngine from "../src/modules/companion/coachingEngine.js";
import { CompanionProgressModel } from "../src/modules/companion/curriculum.model.js";
import { LanguagePreferenceModel } from "../src/modules/speakflow/language/language.models.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeCookie(userId: string): string {
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Companion MongoDB persistence, overview & preferences", () => {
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

  it("computes real overview counts from MongoDB records without hardcoding", async () => {
    vi.spyOn(CompanionProgressModel, "find").mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: async () => [
            { areaId: "communication", status: "completed" },
            { areaId: "emotional_intelligence", status: "in_progress" },
          ],
        }),
      }),
    } as never);
    vi.spyOn(BrandProgressModel, "find").mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: async () => [
            { activityId: "discover-strengths", status: "completed" },
            { activityId: "find-your-why", status: "completed" },
          ],
        }),
      }),
    } as never);
    vi.spyOn(CompanionSessionModel, "countDocuments").mockReturnValue({
      exec: async () => 3,
    } as never);
    vi.spyOn(LanguagePreferenceModel, "findOne").mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: async () => ({
            preferredPracticeLanguage: "hi-IN",
            preferredVoice: "kavya_hi_conversational",
            codeMixEnabled: true,
            autoDetectEnabled: true,
            speechOutputEnabled: true,
          }),
        }),
      }),
    } as never);

    const res = await request(app)
      .get("/api/v1/companion/overview")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.overview.personalBrand.completed).toBe(2);
    expect(res.body.data.overview.communication.completed).toBe(1);
    expect(res.body.data.overview.emotionalIntelligence.inProgress).toBe(1);
    expect(res.body.data.overview.voiceSessionsCount).toBe(3);
    expect(res.body.data.overview.completedTotal).toBe(3);
    expect(res.body.data.preferences.preferredPracticeLanguage).toBe("hi-IN");
  });

  it("saves and retrieves preferences via existing LanguagePreferenceModel scoped to req.user.id", async () => {
    let capturedFilter: Record<string, unknown> | null = null;
    vi.spyOn(LanguagePreferenceModel, "findOneAndUpdate").mockImplementation(
      (filter: unknown) => {
        capturedFilter = filter as Record<string, unknown>;
        return {
          lean: () => ({
            exec: async () => ({
              preferredPracticeLanguage: "pa-IN",
              preferredVoice: "kavya_hi_conversational",
              codeMixEnabled: true,
              autoDetectEnabled: false,
              speechOutputEnabled: true,
            }),
          }),
        } as never;
      },
    );

    const res = await request(app)
      .put("/api/v1/companion/preferences")
      .set("Cookie", cookie)
      .send({ preferredPracticeLanguage: "pa-IN", speechOutputEnabled: true });

    expect(res.status).toBe(200);
    expect(capturedFilter?.userId).toBe(userId);
    expect(res.body.data.preferences.preferredPracticeLanguage).toBe("pa-IN");
  });

  it("appends evaluated attempts to bounded attemptHistory without erasing prior attempts", async () => {
    const now = new Date();
    let capturedUpdate: Record<string, unknown> | null = null;

    vi.spyOn(CompanionProgressModel, "findOne").mockReturnValue({
      exec: async () => ({
        responses: { practice: "First attempt text." },
      }),
    } as never);
    vi.spyOn(coachingEngine, "evaluateExerciseWithCoachingEngine").mockResolvedValue({
      ok: true,
      feedback: {
        summary: "Clearer second draft.",
        strengths: ["Specific action"],
        evidence: "Second attempt",
        improvedPhrasing: "Keep it concise.",
        retryInstruction: "Try aloud once.",
        attemptComparison: "Added concrete outcome.",
        followUpQuestion: "What changed?",
        frameworkId: "burger-model-feedback",
        frameworkName: "Burger Model",
        languageCode: "en-IN",
        generatedAt: now,
        model: "sarvam-105b",
      },
    });
    vi.spyOn(CompanionProgressModel, "findOneAndUpdate").mockImplementation(
      (_filter: unknown, update: unknown) => {
        capturedUpdate = update as Record<string, unknown>;
        return {
          exec: async () => ({
            exerciseId: "burger-model-feedback",
            areaId: "communication",
            status: "in_progress",
            languageCode: "en-IN",
            responses: { practice: "Second attempt text." },
            privateReflection: "",
            attemptCount: 2,
            attemptHistory: [
              {
                response: "Second attempt text.",
                languageCode: "en-IN",
                feedbackSummary: "Clearer second draft.",
                createdAt: now,
              },
            ],
            lastFeedback: undefined,
            createdAt: now,
            updatedAt: now,
          }),
        } as never;
      },
    );

    const res = await request(app)
      .post("/api/v1/companion/progress/burger-model-feedback/feedback")
      .set("Cookie", cookie)
      .send({
        languageCode: "en-IN",
        responses: { practice: "Second attempt text." },
      });

    expect(res.status).toBe(200);
    const push = capturedUpdate?.$push as Record<string, { $slice?: number }> | undefined;
    expect(push?.attemptHistory?.$slice).toBe(-10);
    expect(res.body.data.progress.attemptHistory).toHaveLength(1);
  });
});

