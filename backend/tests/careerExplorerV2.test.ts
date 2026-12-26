import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { CAREER_SEED_DATA } from "../src/data/careerSeedData.js";
import { CareerRoleModel, type CareerRoleDoc } from "../src/models/CareerRole.js";
import { DEFAULT_USER_PROFILE, UserModel, type UserDoc } from "../src/models/User.js";
import {
  UserLearningResourceModel,
  type UserLearningResourceDoc,
} from "../src/models/UserLearningResource.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeRoles(): CareerRoleDoc[] {
  const now = new Date();
  return CAREER_SEED_DATA.map((item) => ({
    ...item,
    _id: new mongoose.Types.ObjectId(),
    createdAt: now,
    updatedAt: now,
  })) as unknown as CareerRoleDoc[];
}

describe("Career Explorer 2.0 API (saved careers, analysis, learning resources)", () => {
  const app = createApp();
  let testUser: UserDoc;
  let token: string;
  let roles: CareerRoleDoc[];

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  beforeEach(() => {
    roles = makeRoles();
    testUser = {
      _id: new mongoose.Types.ObjectId(),
      fullName: "Neha Test",
      email: "neha@example.com",
      passwordHash: "hashed",
      role: "student",
      profileCompleted: true,
      tokenVersion: 0,
      profile: {
        ...DEFAULT_USER_PROFILE,
        skills: ["TypeScript", "REST APIs"],
        savedCareerSlugs: ["software-engineer"],
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as UserDoc;
    token = signSessionToken({
      sub: testUser._id.toString(),
      role: testUser.role,
      tv: testUser.tokenVersion,
    });

    vi.spyOn(UserModel, "findById").mockImplementation(((id: string) => ({
      exec: async () => (id === testUser._id.toString() ? testUser : null),
    })) as never);

    vi.spyOn(CareerRoleModel, "findOne").mockImplementation(((filter: Record<string, unknown>) => ({
      exec: async () =>
        roles.find((r) => r.slug === filter.slug && r.isActive === true) ?? null,
    })) as never);

    vi.spyOn(CareerRoleModel, "find").mockImplementation(((filter: Record<string, unknown>) => {
      const slugIn = (filter.slug as { $in?: string[] } | undefined)?.$in;
      const rows = slugIn
        ? roles.filter((r) => slugIn.includes(r.slug) && r.isActive)
        : roles.filter((r) => r.isActive);
      return {
        sort: () => ({ exec: async () => rows }),
        exec: async () => rows,
      };
    }) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires auth for /saved and /:slug/analysis", async () => {
    expect((await request(app).get("/api/v1/careers/saved")).status).toBe(401);
    expect((await request(app).get("/api/v1/careers/software-engineer/analysis")).status).toBe(
      401,
    );
  });

  it("returns saved careers and supports saving/unsaving active slugs", async () => {
    const savedRes = await request(app)
      .get("/api/v1/careers/saved")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(savedRes.status).toBe(200);
    expect(savedRes.body.data.savedCareerSlugs).toEqual(["software-engineer"]);
    expect(savedRes.body.data.careers[0].slug).toBe("software-engineer");

    const missingRes = await request(app)
      .post("/api/v1/careers/non-existent-role/save")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(missingRes.status).toBe(404);

    vi.spyOn(UserModel, "findByIdAndUpdate").mockImplementation(((
      id: string,
      update: Record<string, Record<string, string>>,
    ) => ({
      exec: async () => {
        if (id !== testUser._id.toString()) {
          return null;
        }
        const current = [...testUser.profile.savedCareerSlugs];
        const addSlug = update.$addToSet?.["profile.savedCareerSlugs"];
        if (addSlug && !current.includes(addSlug)) {
          current.push(addSlug);
        }
        const pullSlug = update.$pull?.["profile.savedCareerSlugs"];
        testUser.profile.savedCareerSlugs = pullSlug
          ? current.filter((s) => s !== pullSlug)
          : current;
        return testUser;
      },
    })) as never);

    const addRes = await request(app)
      .post("/api/v1/careers/registered-nurse/save")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(addRes.status).toBe(200);
    expect(addRes.body.data.savedCareerSlugs).toEqual([
      "software-engineer",
      "registered-nurse",
    ]);

    // Saving the same career twice does not duplicate it
    const dupRes = await request(app)
      .post("/api/v1/careers/registered-nurse/save")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.savedCareerSlugs).toEqual([
      "software-engineer",
      "registered-nurse",
    ]);

    // Unsave removes only the requested slug, leaving existing saved careers intact
    const delRes = await request(app)
      .delete("/api/v1/careers/software-engineer/save")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.savedCareerSlugs).toEqual(["registered-nurse"]);

    // Inactive role cannot be saved
    roles[0]!.isActive = false;
    const inactiveRes = await request(app)
      .post(`/api/v1/careers/${roles[0]!.slug}/save`)
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(inactiveRes.status).toBe(404);
    roles[0]!.isActive = true;
  });

  it("computes deterministic skill gap and returns honest compensation unavailable state", async () => {
    vi.spyOn(UserLearningResourceModel, "find").mockImplementation((() => ({
      sort: () => ({ exec: async () => [] }),
    })) as never);

    const res = await request(app)
      .get("/api/v1/careers/software-engineer/analysis")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.isSaved).toBe(true);
    expect(res.body.data.skillMatch.youListSkills).toEqual(["TypeScript", "REST APIs"]);
    expect(res.body.data.skillMatch.matchedCount).toBe(2);
    expect(res.body.data.compensation).toBeNull();
    expect(res.body.data.compensationStatus).toBe("unverified_unavailable");
  });

  it("validates https URLs and manages owner-scoped learning resources", async () => {
    const badUrl = await request(app)
      .post("/api/v1/careers/software-engineer/resources")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({
        skill: "Git",
        title: "Unsafe link",
        url: "http://example.com/course",
        resourceType: "course",
      });
    expect(badUrl.status).toBe(400);

    const createdId = new mongoose.Types.ObjectId();
    const doc = {
      _id: createdId,
      userId: testUser._id,
      careerSlug: "software-engineer",
      skill: "Git",
      title: "Pro Git Book",
      url: "https://git-scm.com/book/en/v2",
      resourceType: "docs",
      completed: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as UserLearningResourceDoc;

    vi.spyOn(UserLearningResourceModel, "create").mockResolvedValueOnce(doc as never);
    const createRes = await request(app)
      .post("/api/v1/careers/software-engineer/resources")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({
        skill: "Git",
        title: "Pro Git Book",
        url: "https://git-scm.com/book/en/v2",
        resourceType: "docs",
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.resource.origin).toBe("user_added");

    vi.spyOn(UserLearningResourceModel, "findOneAndUpdate").mockImplementation((() => ({
      exec: async () => ({ ...doc, completed: true }),
    })) as never);
    const patchRes = await request(app)
      .patch(`/api/v1/careers/resources/${createdId.toString()}`)
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ completed: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.resource.completed).toBe(true);

    vi.spyOn(UserLearningResourceModel, "findOneAndDelete").mockImplementation((() => ({
      exec: async () => doc,
    })) as never);
    const deleteRes = await request(app)
      .delete(`/api/v1/careers/resources/${createdId.toString()}`)
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.deletedId).toBe(createdId.toString());
  });
});

