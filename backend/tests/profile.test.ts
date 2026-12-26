import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { CareerRoleModel } from "../src/models/CareerRole.js";
import {
  DEFAULT_USER_PROFILE,
  UserModel,
  type IUserProfile,
} from "../src/models/User.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

interface StoredUser {
  _id: mongoose.Types.ObjectId;
  fullName: string;
  email: string;
  passwordHash: string;
  role: "student" | "admin";
  profileCompleted: boolean;
  tokenVersion: number;
  profile: IUserProfile;
  createdAt: Date;
  updatedAt: Date;
}

function makeCookie(user: StoredUser): string {
  const token = signSessionToken({
    sub: user._id.toString(),
    role: user.role,
    tv: user.tokenVersion,
  });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Backend Profile API (/api/v1/profile)", () => {
  const app = createApp();
  let userA: StoredUser;
  let userB: StoredUser;
  let users: StoredUser[];

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  beforeEach(() => {
    const now = new Date();
    userA = {
      _id: new mongoose.Types.ObjectId(),
      fullName: "Asha Rao",
      email: "asha@example.com",
      passwordHash: "hashed",
      role: "student",
      profileCompleted: false,
      tokenVersion: 0,
      profile: { ...DEFAULT_USER_PROFILE },
      createdAt: now,
      updatedAt: now,
    };
    userB = {
      _id: new mongoose.Types.ObjectId(),
      fullName: "Dev Patel",
      email: "dev@example.com",
      passwordHash: "hashed",
      role: "student",
      profileCompleted: false,
      tokenVersion: 0,
      profile: { ...DEFAULT_USER_PROFILE },
      createdAt: now,
      updatedAt: now,
    };
    users = [userA, userB];

    vi.spyOn(UserModel, "findById").mockImplementation(((id: string) => ({
      exec: async () => users.find((u) => u._id.toString() === id) ?? null,
    })) as never);

    vi.spyOn(UserModel, "findByIdAndUpdate").mockImplementation(((
      id: string,
      update: { $set?: Record<string, unknown> },
    ) => ({
      exec: async () => {
        const target = users.find((u) => u._id.toString() === id);
        if (!target || !update.$set) return null;
        for (const [key, value] of Object.entries(update.$set)) {
          if (key.startsWith("profile.")) {
            const field = key.replace("profile.", "") as keyof IUserProfile;
            (target.profile as Record<string, unknown>)[field] = value;
          } else if (key === "profileCompleted" && typeof value === "boolean") {
            target.profileCompleted = value;
          }
        }
        target.updatedAt = new Date();
        return target;
      },
    })) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated GET and PUT requests with 401", async () => {
    const getRes = await request(app).get("/api/v1/profile");
    const putRes = await request(app).put("/api/v1/profile").send({ skills: ["TypeScript"] });

    expect(getRes.status).toBe(401);
    expect(putRes.status).toBe(401);
  });

  it("preserves previously saved fields on partial updates and protects account fields", async () => {
    const cookieA = makeCookie(userA);

    const step1 = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", cookieA)
      .send({
        careerInterests: ["AI / Machine Learning"],
        primaryGoal: "Gain practical experience.",
        onboardingStatus: "in_progress",
        email: "hacked@example.com",
        fullName: "Hacked Name",
        userId: userB._id.toString(),
      });

    expect(step1.status).toBe(200);
    expect(step1.body.data.profileCompleted).toBe(false);
    expect(step1.body.data.profile.careerInterests).toEqual(["AI / Machine Learning"]);
    expect(userA.email).toBe("asha@example.com");
    expect(userA.fullName).toBe("Asha Rao");
    expect(userB.profile.careerInterests).toEqual([]);

    const step2 = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", cookieA)
      .send({
        experienceLevel: "some_experience",
        workingStyle: ["Research and analysis"],
        rolesAndCourses: ["Data Analysis"],
        skills: ["Python", "SQL"],
        onboardingStatus: "completed",
      });

    expect(step2.status).toBe(200);
    expect(step2.body.data.profileCompleted).toBe(true);
    expect(step2.body.data.profile.careerInterests).toEqual(["AI / Machine Learning"]);
    expect(step2.body.data.profile.workingStyle).toEqual(["Research and analysis"]);
    expect(step2.body.data.profile.rolesAndCourses).toEqual(["Data Analysis"]);
    expect(step2.body.data.profile.skills).toEqual(["Python", "SQL"]);
  });

  it("keeps profileCompleted false when onboarding is skipped", async () => {
    const res = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", makeCookie(userB))
      .send({ onboardingStatus: "skipped" });

    expect(res.status).toBe(200);
    expect(res.body.data.profile.onboardingStatus).toBe("skipped");
    expect(res.body.data.profileCompleted).toBe(false);
  });

  it("rejects invalid experience levels with 400", async () => {
    const res = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", makeCookie(userA))
      .send({ experienceLevel: "guru" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("accepts active CareerRole slugs for selectedStartingRole and rejects unknown or non-slug values", async () => {
    const cookieA = makeCookie(userA);

    vi.spyOn(CareerRoleModel, "findOne").mockImplementation(((filter: { slug?: string }) => ({
      exec: async () =>
        filter.slug === "software-engineer" ? { slug: "software-engineer", isActive: true } : null,
    })) as never);

    const valid = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", cookieA)
      .send({ selectedStartingRole: "Software-Engineer" });
    expect(valid.status).toBe(200);
    expect(valid.body.data.profile.selectedStartingRole).toBe("software-engineer");

    const removed = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", cookieA)
      .send({ selectedStartingRole: "removed-career" });
    expect(removed.status).toBe(400);
    expect(removed.body.error.code).toBe("INVALID_CAREER_ROLE");

    const legacy = await request(app)
      .put("/api/v1/profile")
      .set("Cookie", cookieA)
      .send({ selectedStartingRole: "Software Engineer" });
    expect(legacy.status).toBe(400);
    expect(legacy.body.error.code).toBe("INVALID_CAREER_ROLE");
  });
});

