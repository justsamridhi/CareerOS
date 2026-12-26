import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { CAREER_SEED_DATA } from "../src/data/careerSeedData.js";
import {
  CareerRecommendationModel,
  type CareerRecommendationDoc,
} from "../src/models/CareerRecommendation.js";
import { CareerRoleModel, type CareerRoleDoc } from "../src/models/CareerRole.js";
import { DEFAULT_USER_PROFILE, UserModel, type UserDoc } from "../src/models/User.js";
import {
  buildCareerOnlyContext,
  validateAiGuideOutput,
} from "../src/services/sarvamGuide.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";
import { computeSkillMatch } from "../src/utils/skillMatch.js";

function makeActiveRoles(): CareerRoleDoc[] {
  const now = new Date();
  return CAREER_SEED_DATA.map((item) => ({
    ...item,
    _id: new mongoose.Types.ObjectId(),
    createdAt: now,
    updatedAt: now,
  })) as unknown as CareerRoleDoc[];
}

function makeUser(overrides: Partial<UserDoc> = {}): UserDoc {
  const now = new Date();
  return {
    _id: new mongoose.Types.ObjectId(),
    fullName: "Priya Secret",
    email: "priya.private@example.com",
    passwordHash: "hashed",
    role: "student",
    profileCompleted: false,
    tokenVersion: 0,
    profile: { ...DEFAULT_USER_PROFILE },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as UserDoc;
}

describe("Skill matching & AI validation helpers", () => {
  it("matches skills case- and whitespace-insensitively without duplicates", () => {
    const result = computeSkillMatch(
      ["  typescript ", "rest   apis", "REACT"],
      ["TypeScript", "REST APIs", "typescript", "Git", "Testing"],
    );

    expect(result.youListSkills).toEqual(["TypeScript", "REST APIs"]);
    expect(result.toBuildSkills).toEqual(["Git", "Testing"]);
    expect(result.matchedCount).toBe(2);
    expect(result.totalSkills).toBe(4);
  });

  it("never includes name or email in career-only AI context", () => {
    const ctx = buildCareerOnlyContext({
      ...DEFAULT_USER_PROFILE,
      skills: ["Python"],
    });
    expect(ctx).not.toHaveProperty("fullName");
    expect(ctx).not.toHaveProperty("email");
    expect(ctx.skills).toEqual(["Python"]);
  });

  it("rejects unknown, duplicate, and invalid AI outputs", () => {
    const active = new Set(["software-engineer", "data-analyst"]);

    expect(() => validateAiGuideOutput("not-json", active)).toThrow(/unreadable/i);

    expect(() =>
      validateAiGuideOutput(
        JSON.stringify({
          hasGoodMatch: true,
          summary: "Matches found.",
          recommendations: [
            { slug: "made-up-role", fitType: "next_step", whyItFits: "Great fit for you." },
          ],
        }),
        active,
      ),
    ).toThrow(/not in the active catalogue/i);

    expect(() =>
      validateAiGuideOutput(
        JSON.stringify({
          hasGoodMatch: true,
          summary: "Matches found.",
          recommendations: [
            { slug: "software-engineer", fitType: "next_step", whyItFits: "Matches your code skills." },
            { slug: "software-engineer", fitType: "sideways", whyItFits: "Duplicate role slug." },
          ],
        }),
        active,
      ),
    ).toThrow(/duplicate/i);

    const fewer = validateAiGuideOutput(
      JSON.stringify({
        hasGoodMatch: true,
        summary: "One strong match.",
        recommendations: [
          { slug: "software-engineer", fitType: "next_step", whyItFits: "Matches your skills." },
        ],
      }),
      active,
    );
    expect(fewer.recommendations).toHaveLength(1);

    const none = validateAiGuideOutput(
      JSON.stringify({
        hasGoodMatch: false,
        summary: "No strong match in catalogue.",
        recommendations: [],
      }),
      active,
    );
    expect(none.hasGoodMatch).toBe(false);
    expect(none.recommendations).toEqual([]);
  });
});

describe("Career Guide API (/api/v1/careers/guide/*)", () => {
  const app = createApp();
  let testUser: UserDoc;
  let token: string;
  let activeRoles: CareerRoleDoc[];
  const originalKey = env.SARVAM_API_KEY;

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  beforeEach(() => {
    env.SARVAM_API_KEY = "test-key-never-logged";
    testUser = makeUser();
    token = signSessionToken({
      sub: testUser._id.toString(),
      role: testUser.role,
      tv: testUser.tokenVersion,
    });
    activeRoles = makeActiveRoles();

    vi.spyOn(UserModel, "findById").mockImplementation(((id: string) => ({
      exec: async () => (id === testUser._id.toString() ? testUser : null),
    })) as never);

    vi.spyOn(CareerRoleModel, "find").mockImplementation((() => ({
      exec: async () => activeRoles,
    })) as never);
  });

  afterEach(() => {
    env.SARVAM_API_KEY = originalKey;
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated requests and CSRF origin mismatches", async () => {
    const unauthLatest = await request(app).get("/api/v1/careers/guide/latest");
    expect(unauthLatest.status).toBe(401);

    const unauthPost = await request(app).post("/api/v1/careers/guide/recommend").send({});
    expect(unauthPost.status).toBe(401);

    const badOrigin = await request(app)
      .post("/api/v1/careers/guide/recommend")
      .set("Origin", "https://evil.example.com")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({});
    expect(badOrigin.status).toBe(403);
  });

  it("returns missing questions and flags removed roles on GET /guide/latest", async () => {
    const now = new Date();
    const savedDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId: testUser._id,
      status: "matched",
      summary: "Previous recommendation.",
      recommendations: [
        {
          slug: "removed-old-role",
          title: "Removed Role",
          industry: "Technology",
          fitType: "next_step",
          whyItFits: "Matched previously.",
          youListSkills: [],
          toBuildSkills: ["Skill A"],
          matchedCount: 0,
          totalSkills: 1,
        },
      ],
      answers: { interests: "Tech" },
      createdAt: now,
      updatedAt: now,
    } as unknown as CareerRecommendationDoc;

    vi.spyOn(CareerRecommendationModel, "findOne").mockImplementation((() => ({
      sort: () => ({ exec: async () => savedDoc }),
    })) as never);

    const res = await request(app)
      .get("/api/v1/careers/guide/latest")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.missingQuestions).toEqual([
      "interests",
      "primaryGoal",
      "skills",
      "workPreference",
    ]);
    expect(res.body.data.latest.recommendations[0].isAvailable).toBe(false);
  });

  it("validates overly long input on POST /guide/recommend", async () => {
    const res = await request(app)
      .post("/api/v1/careers/guide/recommend")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ interests: "a".repeat(350) });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("calls Sarvam without PII, computes skill match in code, and persists recommendation", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  hasGoodMatch: true,
                  summary: "Here are strong matches from your skills.",
                  recommendations: [
                    {
                      slug: "software-engineer",
                      fitType: "next_step",
                      whyItFits: "Builds directly on your TypeScript and API knowledge.",
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    vi.spyOn(CareerRecommendationModel, "create").mockImplementation((async (doc: Record<string, unknown>) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      updatedAt: new Date(),
    })) as never);

    const res = await request(app)
      .post("/api/v1/careers/guide/recommend")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({
        interests: "Building web apps",
        skills: "  typescript , rest  apis ",
      });

    expect(res.status).toBe(201);
    const rec = res.body.data.recommendation.recommendations[0];
    expect(rec.slug).toBe("software-engineer");
    expect(rec.youListSkills).toEqual(["TypeScript", "REST APIs"]);
    expect(rec.matchedCount).toBe(2);
    expect(rec.totalSkills).toBe(5);
    expect(rec.isAvailable).toBe(true);

    // Verify PII never leaked to Sarvam
    const [, init] = fetchSpy.mock.calls[0]!;
    const bodyStr = String(init?.body ?? "");
    expect(bodyStr).not.toContain("Priya Secret");
    expect(bodyStr).not.toContain("priya.private@example.com");
    expect(bodyStr).toContain('"reasoning_effort":"low"');
    expect(bodyStr).toContain('"max_tokens":3000');
  });

  it("handles empty AI output, timeouts, and Sarvam 429 cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 }),
    );
    const emptyRes = await request(app)
      .post("/api/v1/careers/guide/recommend")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ interests: "Tech" });
    expect(emptyRes.status).toBe(502);
    expect(emptyRes.body.error.code).toBe("AI_EMPTY_OUTPUT");

    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(abortErr);
    const timeoutRes = await request(app)
      .post("/api/v1/careers/guide/recommend")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ interests: "Tech" });
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe("AI_TIMEOUT");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("", { status: 429 }));
    const rlRes = await request(app)
      .post("/api/v1/careers/guide/recommend")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ interests: "Tech" });
    expect(rlRes.status).toBe(429);
    expect(rlRes.body.error.code).toBe("AI_RATE_LIMITED");
  });
});

