import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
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
  return `${AUTH_COOKIE_NAME}=${signSessionToken({
    sub: user._id.toString(),
    role: user.role,
    tv: user.tokenVersion,
  })}`;
}

describe("Backend Dashboard API (/api/v1/dashboard/summary)", () => {
  const app = createApp();
  let newUser: StoredUser;
  let activeUser: StoredUser;

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  beforeEach(() => {
    const now = new Date();
    newUser = {
      _id: new mongoose.Types.ObjectId(),
      fullName: "Neha Singh",
      email: "neha@example.com",
      passwordHash: "secret-hash",
      role: "student",
      profileCompleted: false,
      tokenVersion: 0,
      profile: { ...DEFAULT_USER_PROFILE },
      createdAt: now,
      updatedAt: now,
    };
    activeUser = {
      _id: new mongoose.Types.ObjectId(),
      fullName: "Arjun Nair",
      email: "arjun@example.com",
      passwordHash: "secret-hash-2",
      role: "student",
      profileCompleted: true,
      tokenVersion: 0,
      profile: {
        ...DEFAULT_USER_PROFILE,
        careerInterests: ["AI and Data"],
        primaryGoal: "Prepare for internships and placements",
        skills: ["Python", "SQL", "Git"],
        onboardingStatus: "completed",
      },
      createdAt: now,
      updatedAt: now,
    };

    vi.spyOn(UserModel, "findById").mockImplementation(((id: string) => ({
      exec: async () =>
        [newUser, activeUser].find((u) => u._id.toString() === id) ?? null,
    })) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated access with 401", async () => {
    const res = await request(app).get("/api/v1/dashboard/summary");
    expect(res.status).toBe(401);
  });

  it("returns honest empty metrics and Complete profile action for a new user", async () => {
    const res = await request(app)
      .get("/api/v1/dashboard/summary")
      .set("Cookie", makeCookie(newUser));

    expect(res.status).toBe(200);
    expect(res.body.data.user.fullName).toBe("Neha Singh");
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.metrics).toEqual({
      enrolledCareerPaths: 0,
      completedSimulations: 0,
      skillsListed: 0,
      communicationSessions: 0,
    });
    expect(res.body.data.recentActivity).toEqual([]);
    expect(res.body.data.applications.status).toBe("not_implemented");
    expect(
      res.body.data.recommendedActions.some((a: { id: string }) => a.id === "complete-profile"),
    ).toBe(true);
  });

  it("personalizes recommendations and hides profile reminder for a completed user", async () => {
    const res = await request(app)
      .get("/api/v1/dashboard/summary")
      .set("Cookie", makeCookie(activeUser));

    expect(res.status).toBe(200);
    expect(res.body.data.user.fullName).toBe("Arjun Nair");
    expect(res.body.data.metrics.skillsListed).toBe(3);
    expect(res.body.data.recommendedActions.length).toBeLessThanOrEqual(3);
    expect(
      res.body.data.recommendedActions.some((a: { id: string }) => a.id === "complete-profile"),
    ).toBe(false);
    expect(
      res.body.data.recommendedActions.some((a: { id: string }) => a.id === "practice-speakflow"),
    ).toBe(true);
  });
});

