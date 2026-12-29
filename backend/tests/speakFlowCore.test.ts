import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import {
  generateDebateReport,
  scoreDebateWithPrism,
  verifyPracticeFeedbackQuotes,
} from "../src/modules/speakflow/core/speakFlowCore.sarvam.js";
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

describe("generateDebateReport error handling and grounded summary", () => {
  const sampleHistory = [
    {
      sender: "user" as const,
      content: "Remote work saves commuting time so engineers can focus deeply.",
      turnNumber: 1,
      timestamp: new Date(),
    },
    {
      sender: "assistant" as const,
      content: "Early-career engineers may miss informal mentoring in remote setups.",
      turnNumber: 1,
      timestamp: new Date(),
    },
    {
      sender: "user" as const,
      content: "Companies can fix that with scheduled pairing sessions.",
      turnNumber: 2,
      timestamp: new Date(),
    },
  ];

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns EMPTY_OR_TRUNCATED when AI returns empty content on both attempts", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(
        JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("EMPTY_OR_TRUNCATED");
  });

  it("preserves EMPTY_OR_TRUNCATED when empty first response is followed by invalid JSON on retry", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response("not-json-body", { status: 200, headers: { "Content-Type": "application/json" } }),
      );

    const res = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("EMPTY_OR_TRUNCATED");
  });

  it("succeeds when empty first response is followed by valid response on retry", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    const fetchSpy = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                finish_reason: "stop",
                message: {
                  content: JSON.stringify({
                    mainArgument: "Remote work helps deep focus.",
                    didWell: "Clear opening claim.",
                    strength: {
                      evidenceQuote: "saves commuting time",
                      explanation: "Grounded practical benefit.",
                    },
                    improvement: "Add one concrete example.",
                    nextPractice: "Support your next rebuttal with an example.",
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const res = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.report.strength.evidenceQuote).toBe("saves commuting time");
  });

  it("returns INVALID_JSON when response HTTP body is malformed JSON", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response("{bad json", { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const res = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("INVALID_JSON");
  });

  it("returns INVALID_OUTPUT when AI returns invalid JSON or invalid schema", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: "not valid json" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const resJson = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    expect(resJson.ok).toBe(false);
    if (!resJson.ok) expect(resJson.code).toBe("INVALID_OUTPUT");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: { content: JSON.stringify({ mainArgument: "Too short" }) },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const resSchema = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(resSchema.ok).toBe(false);
    if (!resSchema.ok) expect(resSchema.code).toBe("INVALID_OUTPUT");
  });

  it("returns TIMEOUT when AI call aborts on timeout", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    const abortErr = new Error("Request aborted");
    abortErr.name = "AbortError";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(abortErr);

    const res = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("TIMEOUT");
  });

  it("returns richer structured summary and strips fabricated quotes", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  mainArgument: "Remote work supports deep focus and can include pairing.",
                  didWell: "You linked remote work directly to fewer interruptions.",
                  strength: {
                    evidenceQuote: "saves commuting time",
                    explanation: "Clear practical benefit.",
                  },
                  weakestClaim: {
                    quote: "invented phrase not in transcript",
                    missing: "example",
                    explanation: "Pairing sessions were asserted without a concrete example.",
                    strongerVersion: "Scheduled pairing can help when teams pair juniors with mentors each week.",
                    evidenceToFind: "Look for a team case study or survey on remote mentoring.",
                  },
                  improvement: "Back your rebuttal with a concrete example.",
                  nextPractice: "Give one 2-sentence rebuttal using a real example.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await generateDebateReport({
      topic: "Remote work",
      userPosition: "for",
      language: "en-IN",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.report.didWell).toContain("fewer interruptions");
      expect(res.report.strength.evidenceQuote).toBe("saves commuting time");
      expect(res.report.weakestClaim?.quote).toBe("");
      expect(res.report.weakestClaim?.missing).toBe("example");
      expect(res.report.weakestClaim?.evidenceToFind).toContain("case study");
      expect(res.report.nextPractice).toContain("rebuttal");
    }
  });

  it("scores claim, evidence, and rebuttal with Sarvam Prism and calculates total in code", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          model: "sarvam-prism",
          answers: {
            claim: { score: 3.2 },
            evidence: { score: 2.4 },
            rebuttal: { score: 4.0 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const card = await scoreDebateWithPrism({
      topic: "Remote work",
      userPosition: "for",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.sarvam.ai/v2/systemone",
      expect.objectContaining({ method: "POST" }),
    );
    expect(card).not.toBeNull();
    expect(card?.claim.score).toBe(4);
    expect(card?.evidence.score).toBe(3);
    expect(card?.rebuttal.score).toBe(5);
    expect(card?.totalScore).toBe(80);
    expect(card?.model).toBe("sarvam-prism");
  });

  it("returns null gracefully when Sarvam Prism fails", async () => {
    const prevKey = env.SARVAM_API_KEY;
    env.SARVAM_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Service Unavailable", { status: 503 }),
    );

    const card = await scoreDebateWithPrism({
      topic: "Remote work",
      userPosition: "for",
      history: sampleHistory,
    });
    env.SARVAM_API_KEY = prevKey;

    expect(card).toBeNull();
  });
});

