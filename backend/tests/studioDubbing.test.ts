import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { UserModel } from "../src/models/User.js";
import { StudioDubbingJobModel } from "../src/modules/companion/dubbing.model.js";
import * as dubbingService from "../src/modules/companion/dubbing.service.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeCookie(userId: string): string {
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Sarvam Content Studio Dubbing API routes", () => {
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

  it("requires explicit consent before creating a dubbing job", async () => {
    const res = await request(app)
      .post("/api/v1/companion/studio/dubbing/jobs")
      .set("Cookie", cookie)
      .send({
        title: "Self Intro Video",
        targetLanguageCodes: ["hi-IN"],
        estimatedDurationSeconds: 30,
        consentConfirmed: false,
      });

    expect(res.status).toBe(400);
  });

  it("creates a consent-gated dubbing job and returns signed uploadUrl without storing video bytes", async () => {
    const now = new Date();
    const id = new mongoose.Types.ObjectId();
    vi.spyOn(dubbingService, "createSarvamDubbingJob").mockResolvedValue({
      ok: true,
      jobId: "sarvam-job-123",
      uploadUrl: "https://storage.example.com/signed-put",
    });
    vi.spyOn(StudioDubbingJobModel, "create").mockResolvedValue({
      _id: id,
      sarvamJobId: "sarvam-job-123",
      title: "Self Intro Video",
      sourceLanguageCode: "auto",
      targetLanguageCodes: ["hi-IN"],
      estimatedDurationSeconds: 30,
      status: "created",
      progressPercent: 0,
      createdAt: now,
      updatedAt: now,
    } as never);

    const res = await request(app)
      .post("/api/v1/companion/studio/dubbing/jobs")
      .set("Cookie", cookie)
      .send({
        title: "Self Intro Video",
        targetLanguageCodes: ["hi-IN"],
        estimatedDurationSeconds: 30,
        consentConfirmed: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.uploadUrl).toBe("https://storage.example.com/signed-put");
    expect(res.body.data.job.estimatedCostInr).toBe(40);
  });

  it("returns 404 when deleting another user's dubbing job", async () => {
    vi.spyOn(StudioDubbingJobModel, "findOneAndDelete").mockReturnValue({
      exec: async () => null,
    } as never);

    const res = await request(app)
      .delete(`/api/v1/companion/studio/dubbing/jobs/${new mongoose.Types.ObjectId().toString()}`)
      .set("Cookie", cookie);

    expect(res.status).toBe(404);
  });
});

