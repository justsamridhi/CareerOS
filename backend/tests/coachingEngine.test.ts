import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COACHING_FRAMEWORKS,
  evaluateExerciseWithCoachingEngine,
  getFrameworkRubric,
} from "../src/modules/companion/coachingEngine.js";
import { getCurriculumExercise } from "../src/modules/companion/curriculum.data.js";
import * as sarvamClient from "../src/services/sarvamClient.js";

describe("Context-Aware Coaching Engine", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("defines dedicated evaluation rubrics for every core Communication & EQ framework", () => {
    const required = [
      "burger-model-feedback",
      "clear-feedback",
      "active-listening-drill",
      "blooms-questions",
      "ladder-of-inference",
      "storytelling-structure",
      "emotional-awareness",
      "empathy-perspective-taking",
      "stress-triggers-pause",
      "conflict-style-explorer",
      "interview-workplace-roleplays",
    ];
    for (const id of required) {
      expect(COACHING_FRAMEWORKS[id]).toBeDefined();
      expect(COACHING_FRAMEWORKS[id]!.criteria.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("verifies verbatim evidence quotes and drops fabricated quotes", async () => {
    const exercise = getCurriculumExercise("burger-model-feedback")!;
    vi.spyOn(sarvamClient, "callSarvam105b").mockResolvedValue({
      ok: true,
      content: JSON.stringify({
        summary: "Good balance of praise and specificity.",
        strengths: ["Specific positive opener"],
        evidence: "this quote was definitely not said by the user",
        improvedPhrasing: "Try naming one concrete example.",
        retryInstruction: "Shorten to three sentences.",
        attemptComparison: "",
        followUpQuestion: "What impact did that section have?",
      }),
    });

    const res = await evaluateExerciseWithCoachingEngine({
      exercise,
      languageCode: "en-IN",
      currentResponse: "Your slides were clear. Add error handling next. Great effort overall.",
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.feedback.evidence).toBe("");
      expect(res.feedback.frameworkId).toBe("burger-model-feedback");
    }
  });

  it("includes previous_attempt and attemptComparison on retries and keeps language consistent", async () => {
    const exercise = getCurriculumExercise("conflict-style-explorer")!;
    let sentSystem = "";
    let sentUser = "";

    vi.spyOn(sarvamClient, "callSarvam105b").mockImplementation(async (params) => {
      sentSystem = params.messages[0]?.content ?? "";
      sentUser = params.messages[1]?.content ?? "";
      return {
        ok: true,
        content: JSON.stringify({
          summary: "Better collaborative framing.",
          strengths: ["Acknowledged deadline"],
          evidence: "Let us split the testing",
          improvedPhrasing: "Can we pair on testing tomorrow?",
          retryInstruction: "Try keeping it under 2 sentences.",
          attemptComparison: "Moved from blaming to collaborative planning.",
          followUpQuestion: "What if they still disagree?",
        }),
      };
    });

    const res = await evaluateExerciseWithCoachingEngine({
      exercise,
      languageCode: "hi-IN",
      currentResponse: "Let us split the testing evenly so we hit Friday.",
      previousResponse: "You are always late with your part.",
      brandContext: { coreStrengths: ["Calm planning"], personalValues: ["Teamwork"] },
    });

    expect(sentSystem).toContain("Hindi (hi-IN)");
    expect(sentSystem).toContain("Thomas-Kilmann Conflict Styles");
    expect(sentSystem).toContain("Calm planning");
    expect(sentUser).toContain("<previous_attempt>");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.feedback.evidence).toBe("Let us split the testing");
      expect(res.feedback.attemptComparison).toContain("collaborative");
      expect(res.feedback.languageCode).toBe("hi-IN");
    }
  });

  it("rejects malformed AI JSON cleanly", async () => {
    const exercise = getCurriculumExercise("blooms-questions")!;
    vi.spyOn(sarvamClient, "callSarvam105b").mockResolvedValue({
      ok: true,
      content: "Not valid JSON response",
    });

    const res = await evaluateExerciseWithCoachingEngine({
      exercise,
      languageCode: "en-IN",
      currentResponse: "What trade-offs drove SQL over NoSQL?",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("INVALID_AI_OUTPUT");
  });

  it("falls back safely to exercise metadata for any rubric without a custom entry", () => {
    const custom = getCurriculumExercise("online-id-audit")!;
    const rubric = getFrameworkRubric(custom);
    expect(rubric.name).toBe(custom.title);
    expect(rubric.criteria).toEqual(custom.feedbackCriteria);
  });
});
