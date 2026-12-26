import type { FsrsRating, FsrsState } from "./vocabulary.types.js";

/**
 * Official FSRS-4.5 default parameter weights published by Open Spaced Repetition.
 * Note: Once `ts-fsrs` can be installed locally in this environment, this pure module
 * can delegate directly to `ts-fsrs` while keeping the exact same stored schema.
 */
export const FSRS_SCHEDULER_VERSION = "fsrs-4.5-spec";
export const FSRS_DEFAULT_RETENTION = 0.9;
export const FSRS_DECAY = -0.5;
export const FSRS_FACTOR = Math.pow(0.9, 1 / FSRS_DECAY) - 1; // 19 / 81

export const FSRS_DEFAULT_WEIGHTS = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
  1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755,
] as const;

export const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;

export interface FsrsCardState {
  due: Date;
  lastReview: Date | null;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: FsrsState; // 0=New, 1=Learning, 2=Review, 3=Relearning
  learningSteps: number;
  schedulerVersion: string;
}

export function createInitialFsrsState(now: Date = new Date()): FsrsCardState {
  return {
    due: now,
    lastReview: null,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 0,
    learningSteps: 0,
    schedulerVersion: FSRS_SCHEDULER_VERSION,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function initStability(rating: FsrsRating): number {
  return Math.max(0.1, FSRS_DEFAULT_WEIGHTS[rating - 1]!);
}

function initDifficulty(rating: FsrsRating): number {
  const w = FSRS_DEFAULT_WEIGHTS;
  return clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(d: number, rating: FsrsRating): number {
  const w = FSRS_DEFAULT_WEIGHTS;
  const nextD = d - w[6] * (rating - 3);
  // Official FSRS-4.5 mean reversion targets D0(4) (Easy baseline).
  const meanReverted = w[7] * initDifficulty(4) + (1 - w[7]) * nextD;
  return clamp(meanReverted, 1, 10);
}

export function computeRetrievability(elapsedDays: number, stability: number): number | null {
  if (stability <= 0) return null;
  const r = Math.pow(1 + (FSRS_FACTOR * Math.max(0, elapsedDays)) / stability, FSRS_DECAY);
  return Number(clamp(r, 0, 1).toFixed(4));
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: FsrsRating,
): number {
  const w = FSRS_DEFAULT_WEIGHTS;
  const hardPenalty = rating === 2 ? w[15] : 1;
  const easyBonus = rating === 4 ? w[16] : 1;
  const nextS =
    s *
    (1 +
      Math.exp(w[8]) *
        (11 - d) *
        Math.pow(s, -w[9]) *
        (Math.exp((1 - r) * w[10]) - 1) *
        hardPenalty *
        easyBonus);
  return Number(Math.max(0.1, nextS).toFixed(4));
}

function nextForgetStability(d: number, s: number, r: number): number {
  const w = FSRS_DEFAULT_WEIGHTS;
  const nextS =
    w[11] *
    Math.pow(d, -w[12]) *
    (Math.pow(s + 1, w[13]) - 1) *
    Math.exp((1 - r) * w[14]);
  return Number(Math.max(0.1, Math.min(s, nextS)).toFixed(4));
}

function intervalDaysFromStability(stability: number, desiredRetention = FSRS_DEFAULT_RETENTION): number {
  const raw = (stability / FSRS_FACTOR) * (Math.pow(desiredRetention, 1 / FSRS_DECAY) - 1);
  return Math.max(1, Math.min(3650, Math.round(raw)));
}

/**
 * Pure server-side FSRS-4.5 review scheduler.
 * Updates stability, difficulty, state, reps, lapses, and next due timestamp for one user + card.
 */
export function scheduleFsrsReview(
  current: FsrsCardState,
  rating: FsrsRating,
  now: Date = new Date(),
  desiredRetention = FSRS_DEFAULT_RETENTION,
): { nextState: FsrsCardState; previousDue: Date; elapsedDays: number; scheduledDays: number } {
  const previousDue = current.due;
  const elapsedDays =
    current.lastReview !== null
      ? Math.max(0, (now.getTime() - current.lastReview.getTime()) / MS_PER_DAY)
      : 0;

  let nextStability = current.stability;
  let nextDiff = current.difficulty;
  let nextStateCode: FsrsState = current.state;
  let nextLapses = current.lapses;
  let nextSteps = current.learningSteps;
  let scheduledDays = 0;
  let nextDue = new Date(now.getTime());

  if (current.state === 0) {
    // New card
    nextStability = initStability(rating);
    nextDiff = initDifficulty(rating);

    if (rating === 1) {
      nextStateCode = 1;
      nextSteps = 0;
      nextDue = new Date(now.getTime() + 1 * MS_PER_MINUTE);
    } else if (rating === 2) {
      nextStateCode = 1;
      nextSteps = 0;
      nextDue = new Date(now.getTime() + 5 * MS_PER_MINUTE);
    } else if (rating === 3) {
      nextStateCode = 1;
      nextSteps = 1;
      nextDue = new Date(now.getTime() + 10 * MS_PER_MINUTE);
    } else {
      nextStateCode = 2;
      nextSteps = 0;
      scheduledDays = intervalDaysFromStability(nextStability, desiredRetention);
      nextDue = new Date(now.getTime() + scheduledDays * MS_PER_DAY);
    }
  } else if (current.state === 1 || current.state === 3) {
    // Learning or Relearning
    const r = computeRetrievability(elapsedDays, Math.max(0.1, current.stability)) ?? 0.9;
    nextDiff = nextDifficulty(current.difficulty || initDifficulty(rating), rating);

    if (rating === 1) {
      nextStability =
        current.state === 3
          ? nextForgetStability(nextDiff, Math.max(0.1, current.stability), r)
          : initStability(1);
      nextSteps = 0;
      nextDue = new Date(now.getTime() + 5 * MS_PER_MINUTE);
    } else if (rating === 2) {
      nextStability = Math.max(0.1, current.stability);
      nextDue = new Date(now.getTime() + 10 * MS_PER_MINUTE);
    } else {
      nextStateCode = 2;
      nextSteps = 0;
      nextStability =
        current.stability > 0
          ? nextRecallStability(nextDiff, current.stability, r, rating)
          : initStability(rating);
      scheduledDays = intervalDaysFromStability(nextStability, desiredRetention);
      nextDue = new Date(now.getTime() + scheduledDays * MS_PER_DAY);
    }
  } else {
    // Review state (handles overdue cards using actual elapsedDays)
    const r = computeRetrievability(elapsedDays, Math.max(0.1, current.stability)) ?? 0.9;
    nextDiff = nextDifficulty(current.difficulty, rating);

    if (rating === 1) {
      nextLapses += 1;
      nextStateCode = 3;
      nextSteps = 0;
      nextStability = nextForgetStability(nextDiff, current.stability, r);
      scheduledDays = 0;
      nextDue = new Date(now.getTime() + 10 * MS_PER_MINUTE);
    } else {
      nextStateCode = 2;
      nextStability = nextRecallStability(nextDiff, current.stability, r, rating);
      scheduledDays = intervalDaysFromStability(nextStability, desiredRetention);
      if (rating === 2) {
        scheduledDays = Math.max(1, Math.min(scheduledDays, Math.max(1, Math.round(current.scheduledDays * 1.2 || 1))));
      }
      nextDue = new Date(now.getTime() + scheduledDays * MS_PER_DAY);
    }
  }

  return {
    previousDue,
    elapsedDays: Number(elapsedDays.toFixed(4)),
    scheduledDays,
    nextState: {
      due: nextDue,
      lastReview: now,
      stability: Number(nextStability.toFixed(4)),
      difficulty: Number(nextDiff.toFixed(4)),
      elapsedDays: Number(elapsedDays.toFixed(4)),
      scheduledDays,
      reps: current.reps + 1,
      lapses: nextLapses,
      state: nextStateCode,
      learningSteps: nextSteps,
      schedulerVersion: FSRS_SCHEDULER_VERSION,
    },
  };
}

