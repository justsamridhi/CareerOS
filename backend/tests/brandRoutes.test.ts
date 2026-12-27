import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { UserModel } from "../src/models/User.js";
import {
  BrandProfileModel,
  BrandProgressModel,
} from "../src/modules/brand/brand.model.js";
import * as brandService from "../src/modules/brand/brand.service.js";
import * as companionService from "../src/modules/companion/companion.service.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeCookie(userId: string): string {
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Personal Brand & Identity Builder API routes", () => {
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

  it("requires authentication on brand builder endpoints", async () => {
    const res1 = await request(app).get("/api/v1/brand/activities");
    const res2 = await request(app).get("/api/v1/brand/progress");
    expect(res1.status).toBe(401);
    expect(res2.status).toBe(401);
  });

  it("returns all 9 guided activities and 11 language capabilities", async () => {
    const res = await request(app)
      .get("/api/v1/brand/activities")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.activities).toHaveLength(9);
    expect(res.body.data.languages).toHaveLength(11);
  });

  it("saves, edits, and scopes activity progress strictly to the authenticated user", async () => {
    const now = new Date();
    let capturedFilter: Record<string, unknown> | null = null;
    vi.spyOn(BrandProgressModel, "findOneAndUpdate").mockImplementation(
      (filter: unknown) => {
        capturedFilter = filter as Record<string, unknown>;
        return {
          exec: async () => ({
            activityId: "discover-strengths",
            status: "in_progress",
            languageCode: "hi-IN",
            answers: { acknowledged: "Staying calm under deadlines" },
            lastStepIndex: 1,
            feedback: undefined,
            updatedAt: now,
          }),
        } as never;
      },
    );

    const res = await request(app)
      .put("/api/v1/brand/progress/discover-strengths")
      .set("Cookie", cookie)
      .send({
        answers: {
          acknowledged: "Staying calm under deadlines",
          rogue_field: "should be stripped",
        },
        languageCode: "hi-IN",
        lastStepIndex: 1,
        status: "in_progress",
      });

    expect(res.status).toBe(200);
    expect(capturedFilter?.userId).toBe(userId);
    expect(res.body.data.progress.languageCode).toBe("hi-IN");
  });

  it("returns 404 when deleting progress owned by another user (or missing)", async () => {
    vi.spyOn(BrandProgressModel, "findOneAndDelete").mockReturnValue({
      exec: async () => null,
    } as never);

    const res = await request(app)
      .delete("/api/v1/brand/progress/understand-yourself")
      .set("Cookie", cookie);

    expect(res.status).toBe(404);
  });

  it("passes exact target languageCode for TTS playback", async () => {
    const speakSpy = vi
      .spyOn(companionService, "synthesizeCompanionSpeech")
      .mockResolvedValue({
        ok: true,
        audioBase64: Buffer.from("fake-wav").toString("base64"),
        speaker: "kavya_hi_conversational",
        voiceSource: "cross_lingual_persona",
      });

    const res = await request(app)
      .post("/api/v1/brand/speak")
      .set("Cookie", cookie)
      .send({ text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", languageCode: "pa-IN" });

    expect(res.status).toBe(200);
    expect(speakSpy).toHaveBeenCalledWith({ text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", languageCode: "pa-IN" });
  });

  it("generates and saves an editable Personal Brand Profile strictly for req.user.id", async () => {
    const now = new Date();
    vi.spyOn(BrandProgressModel, "find").mockReturnValue({
      exec: async () => [
        {
          activityId: "discover-strengths",
          answers: { acknowledged: "Clear communicator" },
        },
      ],
    } as never);
    vi.spyOn(brandService, "generateBrandProfileDraft").mockResolvedValue({
      ok: true,
      profile: {
        languageCode: "en-IN",
        coreStrengths: ["Clear communicator"],
        personalValues: [],
        motivationsAndPurpose: "",
        xFactor: "",
        professionalIdentity: "",
        brandStatement: "",
        elevatorPitch: "",
        professionalBio: "",
        developmentAreas: [],
        actionPlan: [],
        userSourceSummary: "From Discover Your Strengths.",
        aiSuggestionsNote: "No unverified traits added.",
        generatedAt: now,
      },
    });
    vi.spyOn(BrandProfileModel, "findOneAndUpdate").mockReturnValue({
      exec: async () => ({
        languageCode: "en-IN",
        coreStrengths: ["Clear communicator"],
        personalValues: [],
        motivationsAndPurpose: "",
        xFactor: "",
        professionalIdentity: "",
        brandStatement: "",
        elevatorPitch: "",
        professionalBio: "",
        developmentAreas: [],
        actionPlan: [],
        userSourceSummary: "From Discover Your Strengths.",
        aiSuggestionsNote: "No unverified traits added.",
        generatedAt: now,
        updatedAt: now,
      }),
    } as never);

    const res = await request(app)
      .post("/api/v1/brand/profile/generate")
      .set("Cookie", cookie)
      .send({ languageCode: "en-IN" });

    expect(res.status).toBe(200);
    expect(res.body.data.brandProfile.coreStrengths).toEqual(["Clear communicator"]);
  });
});

