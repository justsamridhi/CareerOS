import type { DebatePhase, DebateSeatSlot, DebateTeam } from "./debate.types.js";

/**
 * Exact four active human debater seats for CareerOS 2v2 Structured Debate.
 * AI Moderator and audience listeners NEVER consume any of these slots.
 */
export const DEBATER_SEAT_SLOTS: readonly DebateSeatSlot[] = [
  "for-1",
  "against-1",
  "for-2",
  "against-2",
] as const;

export const PHASE_ORDER: readonly DebatePhase[] = [
  "lobby",
  "preparation",
  "opening",
  "constructive",
  "cross_examination",
  "rebuttal",
  "closing",
  "voting",
  "evaluation",
  "completed",
] as const;

export const VALID_PHASE_TRANSITIONS: Record<DebatePhase, readonly DebatePhase[]> = {
  lobby: ["preparation"],
  preparation: ["opening"],
  opening: ["constructive"],
  constructive: ["cross_examination"],
  cross_examination: ["rebuttal"],
  rebuttal: ["closing"],
  closing: ["voting", "evaluation"], // AI practice may skip audience voting directly to evaluation
  voting: ["evaluation"],
  evaluation: ["completed"],
  completed: [],
};

export function seatTeam(seat: DebateSeatSlot): DebateTeam {
  return seat.startsWith("for") ? "for" : "against";
}

export function seatOrder(seat: DebateSeatSlot): number {
  return DEBATER_SEAT_SLOTS.indexOf(seat);
}

/**
 * Returns the ordered sequence of speaker seats for a given debate phase.
 */
export function getSpeakingOrderForPhase(phase: DebatePhase): DebateSeatSlot[] {
  switch (phase) {
    case "opening":
      return ["for-1", "against-1"];
    case "constructive":
      return ["for-2", "against-2"];
    case "cross_examination":
      return ["for-1", "against-2", "against-1", "for-2"];
    case "rebuttal":
      return ["against-1", "for-1"];
    case "closing":
      return ["for-2", "against-2"];
    default:
      return [];
  }
}

export function canTransitionPhase(from: DebatePhase, to: DebatePhase): boolean {
  return VALID_PHASE_TRANSITIONS[from].includes(to);
}

export function getNextPhase(
  current: DebatePhase,
  options: { skipVoting?: boolean } = {},
): DebatePhase | null {
  if (current === "closing" && options.skipVoting) return "evaluation";
  const allowed = VALID_PHASE_TRANSITIONS[current];
  return allowed[0] ?? null;
}

/**
 * Deterministic check verifying whether a seat slot is currently available in a 2v2 room.
 * Rejects duplicate assignments and prevents any 5th human debater from entering.
 */
export function canAssignDebaterSeat(
  occupiedSeats: Set<DebateSeatSlot>,
  requestedSeat: DebateSeatSlot,
): { ok: true } | { ok: false; code: "DEBATE_FULL" | "SEAT_TAKEN" } {
  if (occupiedSeats.size >= 4) {
    return { ok: false, code: "DEBATE_FULL" };
  }
  if (occupiedSeats.has(requestedSeat)) {
    return { ok: false, code: "SEAT_TAKEN" };
  }
  return { ok: true };
}

/**
 * Server-authoritative turn submission check.
 */
export function isTurnExpired(turnEndsAt: Date | null, now: Date = new Date()): boolean {
  if (!turnEndsAt) return false;
  return now.getTime() > turnEndsAt.getTime();
}

