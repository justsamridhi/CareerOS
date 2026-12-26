import { describe, expect, it } from "vitest";
import { verifyPracticeFeedbackQuotes } from "../src/modules/speakflow/core/speakFlowCore.sarvam.js";
import {
  compareSpeakingAttempts,
  computeSpeakingMeasures,
  mergeChunkTranscripts,
} from "../src/modules/speakflow/core/speakingMetrics.service.js";

describe("SpeakFlow Core deterministic metrics, quote validation, and retry comparison", () => {
  it("computes pace and pauses while ignoring artificial gaps across chunk boundaries", () => {
    const measures = computeSpeakingMeasures({
      transcript: "Um I think we should focus on user clarity",
      durationSeconds: 30,
      language: "en-IN",
      words: [
        { word: "Um", startSec: 0, endSec: 0.3, chunkIndex: 0 },
        { word: "I", startSec: 1.5, endSec: 1.7, chunkIndex: 0 }, // real 1.2s pause
        { word: "think", startSec: 4.0, endSec: 4.4, chunkIndex: 1 }, // chunk boundary -> ignored!
        { word: "we", startSec: 4.5, endSec: 4.7, chunkIndex: 1 },
      ],
    });

    // Transcript has 9 legitimate spoken words:
    // Um(1) I(2) think(3) we(4) should(5) focus(6) on(7) user(8) clarity(9)
    expect(measures.wordCount).toBe(9);
    expect(measures.paceWpm).toBe(18);
    expect(measures.pauseAvailable).toBe(true);
    expect(measures.pauseCount).toBe(1);
    expect(measures.totalPauseDuration).toBe(1.2);
    expect(measures.fillerWordCount).toBe(1);
    expect(measures.detectedFillers).toEqual([{ phrase: "um", count: 1 }]);
  });

  it("handles Hindi fillers and missing timestamps honestly", () => {
    const measures = computeSpeakingMeasures({
      transcript: "उम मुझे लगता है मतलब यह जरूरी है",
      durationSeconds: null,
      language: "hi-IN",
      words: [],
    });
    expect(measures.paceWpm).toBeNull();
    expect(measures.pauseAvailable).toBe(false);
    expect(measures.pauseCount).toBeNull();
    expect(measures.fillerWordCount).toBe(2);
  });

  it("discards hallucinated quotes not present verbatim in the transcript", () => {
    const verified = verifyPracticeFeedbackQuotes(
      {
        grammarCorrections: [
          {
            originalQuote: "I goes there",
            suggestedCorrection: "I go there",
            explanation: "Subject-verb agreement.",
          },
          {
            originalQuote: "invented quote not said",
            suggestedCorrection: "fixed",
            explanation: "Should be dropped.",
          },
        ],
        betterPhrases: [],
        structureFeedback: { observation: "Clear opening.", suggestion: "Add conclusion." },
        strength: {
          title: "Direct claim",
          evidenceQuote: "invented strength quote",
          explanation: "Should drop strength.",
        },
        improvement: {
          title: "Grammar",
          evidenceQuote: "I goes there",
          actionableStep: "Check verb tense.",
        },
      },
      "I goes there every morning to learn.",
    );

    expect(verified.grammarCorrections).toHaveLength(1);
    expect(verified.strength).toBeNull();
    expect(verified.improvement?.evidenceQuote).toBe("I goes there");
  });

  it("compares only metrics present in both attempts", () => {
    const prev = computeSpeakingMeasures({
      transcript: "Um hello world",
      words: [],
      durationSeconds: 10,
      language: "en-IN",
    });
    const curr = computeSpeakingMeasures({
      transcript: "Hello world today",
      words: [],
      durationSeconds: 10,
      language: "en-IN",
    });

    const diff = compareSpeakingAttempts(prev, curr)!;
    expect(diff.fillerChange).toEqual({ previous: 1, current: 0, delta: -1 });
    expect(diff.pauseDurationChange).toBeNull();
    expect(diff.summaryNotes.length).toBeGreaterThanOrEqual(1);
  });

  it("deduplicates overlapping words across adjacent chunk transcripts without dropping real words", () => {
    const merged = mergeChunkTranscripts([
      "I think we should focus",
      "should focus on user clarity",
    ]);
    expect(merged).toBe("I think we should focus on user clarity");
    const measures = computeSpeakingMeasures({
      transcript: merged,
      durationSeconds: 30,
      language: "en-IN",
      words: [],
    });
    expect(measures.wordCount).toBe(8);
    expect(measures.paceWpm).toBe(16);
  });
});

