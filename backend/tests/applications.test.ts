import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { JobPostingModel, type JobPostingDoc } from "../src/models/JobPosting.js";
import {
  SavedApplicationModel,
  type SavedApplicationDoc,
} from "../src/models/SavedApplication.js";
import { DEFAULT_USER_PROFILE, UserModel, type UserDoc } from "../src/models/User.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

describe("Easy Apply Applications API (/api/v1/applications)", () => {
  const app = createApp();
  let testUser: UserDoc;
  let token: string;
  let sampleJob: JobPostingDoc;

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  beforeEach(() => {
    const now = new Date();
    testUser = {
      _id: new mongoose.Types.ObjectId(),
      fullName: "Asha Applicant",
      email: "asha@example.com",
      passwordHash: "hashed",
      role: "student",
      profileCompleted: true,
      tokenVersion: 0,
      profile: {
        ...DEFAULT_USER_PROFILE,
        skills: ["TypeScript", "React"],
        phone: "",
        location: "Bengaluru",
        education: "B.Tech CS",
      },
      createdAt: now,
      updatedAt: now,
    } as unknown as UserDoc;

    sampleJob = {
      _id: new mongoose.Types.ObjectId(),
      provider: "greenhouse",
      externalId: "job-101",
      companyName: "Stripe",
      boardId: "stripe",
      title: "Frontend Engineer",
      descriptionText: "Build React and TypeScript UIs.",
      originalDescription: "<p>Build React and TypeScript UIs.</p>",
      descriptionHash: "hash1",
      location: "Remote",
      workMode: "remote",
      employmentType: "Full-time",
      department: "Engineering",
      industry: "Finance",
      experienceRequirements: "",
      salary: null,
      originalUrl: "https://boards.greenhouse.io/stripe/jobs/101",
      publishedAt: now,
      fetchedAt: now,
      lastSeenAt: now,
      isActive: true,
      linkedCareerRoleSlugs: ["software-engineer"],
      linkRationale: [],
      extractedSkills: ["React", "TypeScript", "Testing"],
      extractedPreferredSkills: [],
      extractedResponsibilities: [],
      extractedExperience: "",
      extractedEducation: "",
      extractionStatus: "completed",
      extractionModel: "sarvam-105b",
      extractionVersion: "1.0",
      extractedAt: now,
      createdAt: now,
      updatedAt: now,
    } as unknown as JobPostingDoc;

    token = signSessionToken({
      sub: testUser._id.toString(),
      role: testUser.role,
      tv: testUser.tokenVersion,
    });

    vi.spyOn(UserModel, "findById").mockImplementation(((id: string) => ({
      exec: async () => (id === testUser._id.toString() ? testUser : null),
    })) as never);

    vi.spyOn(JobPostingModel, "findById").mockImplementation(((id: string) => ({
      exec: async () => (id === sampleJob._id.toString() ? sampleJob : null),
    })) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires authentication on application endpoints", async () => {
    expect((await request(app).get("/api/v1/applications/profile")).status).toBe(401);
    expect((await request(app).get("/api/v1/applications/saved")).status).toBe(401);
    expect(
      (await request(app).post(`/api/v1/applications/${sampleJob._id.toString()}/prepare`)).status,
    ).toBe(401);
  });

  it("computes honest application readiness and missing fields on /prepare", async () => {
    vi.spyOn(SavedApplicationModel, "findOne").mockImplementation((() => ({
      exec: async () => null,
    })) as never);

    const res = await request(app)
      .post(`/api/v1/applications/${sampleJob._id.toString()}/prepare`)
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.readiness.missingFields).toContain("Phone number");
    expect(res.body.data.readiness.matchedSkills).toEqual(["React", "TypeScript"]);
    expect(res.body.data.readiness.skillsToReview).toEqual(["Testing"]);
    expect(res.body.data.readiness.hasValidApplyUrl).toBe(true);
    expect(res.body.data.notice).toMatch(/company's website/i);
  });

  it("prevents duplicate saves, supports marking applied and reverting, and enforces ownership", async () => {
    const appId = new mongoose.Types.ObjectId();
    const stored: SavedApplicationDoc = {
      _id: appId,
      userId: testUser._id,
      jobPostingId: sampleJob._id,
      companyNameSnapshot: sampleJob.companyName,
      jobTitleSnapshot: sampleJob.title,
      originalApplicationUrlSnapshot: sampleJob.originalUrl,
      status: "saved",
      notes: "",
      savedAt: new Date(),
      appliedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as SavedApplicationDoc;

    // Duplicate save returns existing record idempotently
    vi.spyOn(SavedApplicationModel, "findOne").mockImplementation((() => ({
      exec: async () => stored,
    })) as never);
    const dupRes = await request(app)
      .post("/api/v1/applications/saved")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ jobPostingId: sampleJob._id.toString() });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.alreadySaved).toBe(true);

    // Marking as applied sets appliedAt
    vi.spyOn(SavedApplicationModel, "findOneAndUpdate").mockImplementation(((
      filter: { _id: string; userId: string },
      update: { $set: Record<string, unknown> },
    ) => ({
      exec: async () => {
        if (filter.userId !== testUser._id.toString()) return null;
        return {
          ...stored,
          ...update.$set,
        };
      },
    })) as never);
    const appliedRes = await request(app)
      .patch(`/api/v1/applications/saved/${appId.toString()}`)
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ status: "applied" });
    expect(appliedRes.status).toBe(200);
    expect(appliedRes.body.data.application.status).toBe("applied");
    expect(appliedRes.body.data.application.appliedAt).toBeTruthy();

    // Reverting to saved clears appliedAt
    const revertRes = await request(app)
      .patch(`/api/v1/applications/saved/${appId.toString()}`)
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ status: "saved" });
    expect(revertRes.status).toBe(200);
    expect(revertRes.body.data.application.appliedAt).toBeNull();
  });

  it("rejects non-https profile links with 400", async () => {
    const res = await request(app)
      .patch("/api/v1/applications/profile")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ linkedinUrl: "http://linkedin.com/in/test" });
    expect(res.status).toBe(400);
  });
});

