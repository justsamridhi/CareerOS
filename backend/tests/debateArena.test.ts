import { describe, expect, it } from "vitest";
import {
  computeWeightedRubricTotal,
  verifyVerbatimQuote,
} from "../src/modules/speakflow/debate/debate.ai.service.js";
import { deriveAnonymousVoterKey } from "../src/modules/speakflow/debate/debate.routes.js";
import {
  canAssignDebaterSeat,
  canTransitionPhase,
  getSpeakingOrderForPhase,
  isTurnExpired,
} from "../src/modules/speakflow/debate/debate.state-machine.js";
import type { DebateSeatSlot } from "../src/modules/speakflow/debate/debate.types.js";

describe("Debate Arena state machine & seat controls", () => {
  it("allows exactly four human debater seats and rejects a fifth or duplicate seat", () => {
    const occupied = new Set<DebateSeatSlot>(["for-1", "against-1", "for-2"]);
    expect(canAssignDebaterSeat(occupied, "for-1")).toEqual({ ok: false, code: "SEAT_TAKEN" });
    expect(canAssignDebaterSeat(occupied, "against-2")).toEqual({ ok: true });

    occupied.add("against-2");
    expect(canAssignDebaterSeat(occupied, "for-1")).toEqual({ ok: false, code: "DEBATE_FULL" });
  });

  it("enforces valid phase transitions and deterministic speaking orders", () => {
    expect(canTransitionPhase("lobby", "preparation")).toBe(true);
    expect(canTransitionPhase("lobby", "voting")).toBe(false);
    expect(canTransitionPhase("closing", "voting")).toBe(true);
    expect(canTransitionPhase("closing", "evaluation")).toBe(true);
    expect(getSpeakingOrderForPhase("opening")).toEqual(["for-1", "against-1"]);
    expect(getSpeakingOrderForPhase("cross_examination")).toHaveLength(4);
  });

  it("detects expired turns accurately", () => {
    const past = new Date("2026-01-01T00:00:00.000Z");
    const now = new Date("2026-01-01T00:01:00.000Z");
    expect(isTurnExpired(past, now)).toBe(true);
    expect(isTurnExpired(now, past)).toBe(false);
    expect(isTurnExpired(null, now)).toBe(false);
  });
});

describe("Debate Arena rubric scoring, quote checks & anonymous voting", () => {
  it("computes deterministic weighted 100-point rubric totals on the backend", () => {
    const allFive = computeWeightedRubricTotal([
      { key: "argument_construction", rawScore: 5 },
      { key: "evidence_reasoning", rawScore: 5 },
      { key: "rebuttal_responsiveness", rawScore: 5 },
      { key: "logical_consistency", rawScore: 5 },
      { key: "clarity_organisation", rawScore: 5 },
      { key: "respectful_engagement", rawScore: 5 },
    ]);
    expect(allFive.totalScore).toBe(100);

    const mixed = computeWeightedRubricTotal([
      { key: "argument_construction", rawScore: 4 }, // 20
      { key: "evidence_reasoning", rawScore: 3 }, // 12
      { key: "rebuttal_responsiveness", rawScore: 2 }, // 8
      { key: "logical_consistency", rawScore: 5 }, // 15
      { key: "clarity_organisation", rawScore: 4 }, // 8
      { key: "respectful_engagement", rawScore: 5 }, // 10
    ]);
    expect(mixed.totalScore).toBe(73);
  });

  it("discards unsupported transcript quotes", () => {
    const transcript = "Automated tests catch regressions faster than manual spot checks.";
    expect(verifyVerbatimQuote("catch regressions faster", transcript)).toBe(
      "catch regressions faster",
    );
    expect(verifyVerbatimQuote("made up fabricated sentence", transcript)).toBeNull();
  });

  it("derives anonymous, poll-scoped HMAC voter keys without leaking user IDs", () => {
    const userId = "507f1f77bcf86cd799439011";
    const k1 = deriveAnonymousVoterKey("sess-1", userId, "final_winner");
    const k2 = deriveAnonymousVoterKey("sess-1", userId, "final_winner");
    const k3 = deriveAnonymousVoterKey("sess-1", userId, "pre_poll");
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).not.toContain(userId);
    expect(k1).toMatch(/^[a-f0-9]{64}$/);
  });
});

