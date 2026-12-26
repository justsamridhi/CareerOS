const FILLER_WORDS = [
  "um",
  "uh",
  "er",
  "ah",
  "like",
  "basically",
  "actually",
  "literally",
  "you know",
  "i mean",
  "sort of",
  "kind of",
] as const;

export interface TranscriptAnalysisResult {
  wordCount: number;
  wordsPerMinute: number | null;
  fillerWordCount: number;
  fillerWordsFound: string[];
  repeatedPhrases: string[];
  pauseMetrics: { available: boolean; note: string };
  pitchMetrics: { available: boolean; note: string };
  volumeMetrics: { available: boolean; note: string };
  analysisConfidence: "high" | "limited" | "insufficient_audio";
}

/**
 * Deterministic transcript-level analysis.
 * IMPORTANT: Never infers pitch, pause timestamps, or volume from transcript text.
 * Those remain explicitly marked unavailable until the optional Python FastAPI audio service responds.
 */
export function analyzeTranscriptDeterministically(
  transcript: string,
  durationSec?: number | null,
): TranscriptAnalysisResult {
  const cleaned = transcript.trim();
  if (!cleaned) {
    return {
      wordCount: 0,
      wordsPerMinute: null,
      fillerWordCount: 0,
      fillerWordsFound: [],
      repeatedPhrases: [],
      pauseMetrics: { available: false, note: "Insufficient audio for pause analysis." },
      pitchMetrics: { available: false, note: "Pitch requires acoustic analysis." },
      volumeMetrics: { available: false, note: "Volume requires acoustic analysis." },
      analysisConfidence: "insufficient_audio",
    };
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  const lower = cleaned.toLowerCase();

  let fillerWordCount = 0;
  const foundSet = new Set<string>();
  for (const filler of FILLER_WORDS) {
    const pattern = new RegExp(`\\b${filler.replace(/\s+/g, "\\s+")}\\b`, "gi");
    const matches = lower.match(pattern);
    if (matches && matches.length > 0) {
      fillerWordCount += matches.length;
      foundSet.add(filler);
    }
  }

  // Detect repeated 2-word bigrams
  const bigramCounts = new Map<string, number>();
  const normalizedWords = words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean);
  for (let i = 0; i < normalizedWords.length - 1; i++) {
    const bg = `${normalizedWords[i]} ${normalizedWords[i + 1]}`;
    bigramCounts.set(bg, (bigramCounts.get(bg) ?? 0) + 1);
  }
  const repeatedPhrases = Array.from(bigramCounts.entries())
    .filter(([, count]) => count >= 2)
    .map(([phrase]) => phrase)
    .slice(0, 5);

  const wordsPerMinute =
    typeof durationSec === "number" && durationSec > 0
      ? Math.round((words.length / durationSec) * 60)
      : null;

  return {
    wordCount: words.length,
    wordsPerMinute,
    fillerWordCount,
    fillerWordsFound: Array.from(foundSet),
    repeatedPhrases,
    pauseMetrics: {
      available: false,
      note: "Pause duration requires acoustic analysis (Python FastAPI service not connected).",
    },
    pitchMetrics: {
      available: false,
      note: "Pitch variation requires acoustic analysis (Praat/Parselmouth service not connected).",
    },
    volumeMetrics: {
      available: false,
      note: "Volume variation requires acoustic analysis (Python FastAPI service not connected).",
    },
    analysisConfidence: words.length >= 15 ? "limited" : "insufficient_audio",
  };
}

