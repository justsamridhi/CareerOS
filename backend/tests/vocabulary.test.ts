import { describe, expect, it } from "vitest";
import { parseVocabularyCsv } from "../src/modules/speakflow/vocabulary/csvImport.js";
import {
  FSRS_SCHEDULER_VERSION,
  MS_PER_DAY,
  computeRetrievability,
  createInitialFsrsState,
  scheduleFsrsReview,
} from "../src/modules/speakflow/vocabulary/fsrs.service.js";

describe("SpeakFlow Vocabulary FSRS-4.5 scheduler", () => {
  it("schedules all four ratings from a new card and tracks reps & schedulerVersion", () => {
    const now = new Date("2026-12-26T10:00:00.000Z");
    const initial = createInitialFsrsState(now);

    const again = scheduleFsrsReview(initial, 1, now);
    const hard = scheduleFsrsReview(initial, 2, now);
    const good = scheduleFsrsReview(initial, 3, now);
    const easy = scheduleFsrsReview(initial, 4, now);

    expect(again.nextState.state).toBe(1); // Learning
    expect(hard.nextState.state).toBe(1);
    expect(good.nextState.state).toBe(1);
    expect(easy.nextState.state).toBe(2); // Review immediately on Easy
    expect(easy.scheduledDays).toBeGreaterThanOrEqual(1);
    expect(again.nextState.due.getTime()).toBeLessThan(good.nextState.due.getTime());
    expect(good.nextState.due.getTime()).toBeLessThan(easy.nextState.due.getTime());
    expect(easy.nextState.reps).toBe(1);
    expect(easy.nextState.schedulerVersion).toBe(FSRS_SCHEDULER_VERSION);
  });

  it("handles lapse and relearning on a Review card rated Again", () => {
    const t0 = new Date("2026-12-01T10:00:00.000Z");
    const easy = scheduleFsrsReview(createInitialFsrsState(t0), 4, t0).nextState;

    const overdue = new Date(t0.getTime() + 20 * MS_PER_DAY);
    const lapsed = scheduleFsrsReview(easy, 1, overdue);

    expect(lapsed.nextState.state).toBe(3); // Relearning
    expect(lapsed.nextState.lapses).toBe(1);
    expect(lapsed.nextState.stability).toBeLessThanOrEqual(easy.stability);
  });

  it("computes retrievability decay honestly and returns null when stability is 0", () => {
    expect(computeRetrievability(5, 0)).toBeNull();
    const rFresh = computeRetrievability(0, 10)!;
    const rLater = computeRetrievability(10, 10)!;
    expect(rFresh).toBe(1);
    expect(rLater).toBeCloseTo(0.9, 1);
  });
});

describe("Vocabulary CSV parser", () => {
  it("parses valid CSV rows, strips duplicates, and reports malformed rows", () => {
    const csv = [
      "word,meaning,exampleSentence,synonyms",
      'resilient,"able to recover quickly","She stayed resilient.",strong;adaptable',
      "resilient,duplicate should skip,,",
      "missingMeaning,,,",
    ].join("\n");

    const result = parseVocabularyCsv(csv);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]?.word).toBe("resilient");
    expect(result.cards[0]?.synonyms).toEqual(["strong", "adaptable"]);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });
});

