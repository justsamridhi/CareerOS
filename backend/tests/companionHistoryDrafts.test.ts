import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { UserModel } from "../src/models/User.js";
import { BrandProfileModel, BrandProgressModel } from "../src/modules/brand/brand.model.js";
import { CompanionSessionModel } from "../src/modules/companion/companion.model.js";
import { CompanionProgressModel } from "../src/modules/companion/curriculum.model.js";
import { CompanionDraftModel } from "../src/modules/companion/drafts.model.js";
import { StudioDubbingJobModel } from "../src/modules/companion/dubbing.model.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeCookie(userId: string): string {
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Companion History, Export, Delete & Content Drafts", () => {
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

  it("aggregates user-owned history across voice, brand, and curriculum", async () => {
    const now = new Date();
    vi.spyOn(CompanionSessionModel, "find").mockReturnValue({
      sort: () => ({
        limit: () => ({
          lean: () => ({
            exec: async () => [
              {
                _id: new mongoose.Types.ObjectId(),
                task: "self_intro",
                languageCode: "en-IN",
                status: "completed",
                turnCount: 3,
                maxTurns: 6,
                updatedAt: now,
              },
            ],
          }),
        }),
      }),
    } as never);
    vi.spyOn(BrandProgressModel, "find").mockReturnValue({
      sort: () => ({
        lean: () => ({
          exec: async () => [
            {
              activityId: "discover-strengths",
              languageCode: "hi-IN",
              status: "completed",
              answers: { acknowledged: "Calm" },
              updatedAt: now,
            },
          ],
        }),
      }),
    } as never);
    vi.spyOn(CompanionProgressModel, "find").mockReturnValue({
      sort: () => ({
        lean: () => ({
          exec: async () => [
            {
              exerciseId: "burger-model-feedback",
              areaId: "communication",
              languageCode: "en-IN",
              status: "in_progress",
              attemptCount: 2,
              updatedAt: now,
            },
          ],
        }),
      }),
    } as never);

    const res = await request(app).get("/api/v1/companion/history").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(3);
  });

  it("deletes all user-owned Companion records on DELETE /history/all", async () => {
    const sessDel = vi
      .spyOn(CompanionSessionModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 2 }) } as never);
    const brandDel = vi
      .spyOn(BrandProgressModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    const profileDel = vi
      .spyOn(BrandProfileModel, "deleteOne")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    const progDel = vi
      .spyOn(CompanionProgressModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    const draftDel = vi
      .spyOn(CompanionDraftModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    const studioDel = vi
      .spyOn(StudioDubbingJobModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 2 }) } as never);

    const res = await request(app)
      .delete("/api/v1/companion/history/all")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(sessDel).toHaveBeenCalledWith({ userId });
    expect(brandDel).toHaveBeenCalledWith({ userId });
    expect(profileDel).toHaveBeenCalledWith({ userId });
    expect(progDel).toHaveBeenCalledWith({ userId });
    expect(draftDel).toHaveBeenCalledWith({ userId });
    expect(studioDel).toHaveBeenCalledWith({ userId });
    expect(res.body.data.deletedCount).toBe(8);
  });

  it("reports PARTIAL_DELETE_FAILURE instead of claiming success when a collection delete fails", async () => {
    vi.spyOn(CompanionSessionModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 2 }) } as never);
    vi.spyOn(BrandProgressModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    vi.spyOn(BrandProfileModel, "deleteOne")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    vi.spyOn(CompanionProgressModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 1 }) } as never);
    vi.spyOn(StudioDubbingJobModel, "deleteMany")
      .mockReturnValue({ exec: async () => ({ deletedCount: 0 }) } as never);
    vi.spyOn(CompanionDraftModel, "deleteMany").mockReturnValue({
      exec: async () => {
        throw new Error("Simulated write failure");
      },
    } as never);

    const res = await request(app)
      .delete("/api/v1/companion/history/all")
      .set("Cookie", cookie);

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("PARTIAL_DELETE_FAILURE");
    expect(res.body.data.failedTargets).toEqual(["drafts"]);
    expect(res.body.data.deletedCount).toBe(5);
  });

  it("creates and deletes user-scoped Content Studio drafts", async () => {
    const now = new Date();
    const draftId = new mongoose.Types.ObjectId();
    vi.spyOn(CompanionDraftModel, "create").mockResolvedValue({
      _id: draftId,
      type: "polished_response",
      title: "Burger Model",
      content: "Clear constructive feedback draft.",
      languageCode: "en-IN",
      sourceLabel: "Burger Model",
      createdAt: now,
      updatedAt: now,
    } as never);
    vi.spyOn(CompanionDraftModel, "findOneAndDelete").mockReturnValue({
      exec: async () => ({ _id: draftId }),
    } as never);

    const createRes = await request(app)
      .post("/api/v1/companion/drafts")
      .set("Cookie", cookie)
      .send({
        type: "polished_response",
        title: "Burger Model",
        content: "Clear constructive feedback draft.",
        languageCode: "en-IN",
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.draft.title).toBe("Burger Model");

    const delRes = await request(app)
      .delete(`/api/v1/companion/drafts/${draftId.toString()}`)
      .set("Cookie", cookie);

    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedId).toBe(draftId.toString());
  });
});

