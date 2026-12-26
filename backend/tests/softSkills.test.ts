import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { analyzeTranscriptDeterministically } from "../src/modules/speakflow/soft-skills/analysis.service.js";
import { DEFAULT_SOFT_SKILL_SCENARIOS } from "../src/modules/speakflow/soft-skills/scenarios/scenario.data.js";
import {
  SoftSkillScenarioModel,
  type SoftSkillScenarioDoc,
} from "../src/modules/speakflow/soft-skills/softskill.models.js";
import mongoose from "mongoose";

describe("SpeakFlow Soft Skills analysis & routes", () => {
  const app = createApp();

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("analyzes filler words, repeated phrases, and WPM without fabricating pitch or volume", () => {
    const result = analyzeTranscriptDeterministically(
      "Um I basically think um we should focus on the user outcome and focus on the launch quality.",
      30,
    );
    expect(result.wordCount).toBe(18);
    expect(result.wordsPerMinute).toBe(36);
    expect(result.fillerWordCount).toBeGreaterThanOrEqual(3);
    expect(result.repeatedPhrases).toContain("focus on");
    expect(result.pitchMetrics.available).toBe(false);
    expect(result.volumeMetrics.available).toBe(false);
    expect(result.pauseMetrics.available).toBe(false);
  });

  it("lists seeded scenarios and enforces auth on session creation and progress", async () => {
    const docs = DEFAULT_SOFT_SKILL_SCENARIOS.map((s) => ({
      ...s,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      updatedAt: new Date(),
    })) as unknown as SoftSkillScenarioDoc[];

    vi.spyOn(SoftSkillScenarioModel, "countDocuments").mockImplementation((() => ({
      exec: async () => docs.length,
    })) as never);
    vi.spyOn(SoftSkillScenarioModel, "find").mockImplementation((() => ({
      sort: () => ({ exec: async () => docs }),
    })) as never);

    const listRes = await request(app).get("/api/v1/speakflow/soft-skills/scenarios");
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.scenarios).toHaveLength(6);

    const unauthSession = await request(app)
      .post("/api/v1/speakflow/soft-skills/sessions")
      .send({ scenarioId: docs[0]!._id.toString() });
    expect(unauthSession.status).toBe(401);

    const unauthProgress = await request(app).get("/api/v1/speakflow/soft-skills/progress");
    expect(unauthProgress.status).toBe(401);
  });
});

