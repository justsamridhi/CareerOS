import type {
  ISpeakingMeasures,
  ITranscriptWord,
  SpeakLanguage,
} from "./speakSession.model.js";

/**
 * Configurable pause threshold in seconds (800 ms).
 */
export const PAUSE_THRESHOLD_SEC = 0.8;

const ENGLISH_FILLERS = ["um", "uh", "erm", "ah", "you know", "i mean", "kind of", "sort of"] as const;
const HINDI_FILLERS = ["उम", "अरे", "मतलब", "तो ना", "वो क्या है"] as const;

export function countFillers(
  transcript: string,
  language: SpeakLanguage,
): Array<{ phrase: string; count: number }> {
  const dict = language === "hi-IN" ? HINDI_FILLERS : ENGLISH_FILLERS;
  const lower = transcript.toLowerCase();
  const found: Array<{ phrase: string; count: number }> = [];

  for (const phrase of dict) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const pattern =
      language === "en-IN"
        ? new RegExp(`\\b${escaped}\\b`, "gi")
        : new RegExp(escaped, "gi");
    const matches = lower.match(pattern);
    if (matches && matches.length > 0) {
      found.push({ phrase, count: matches.length });
    }
  }
  return found;
}

/**
 * Joins transcribed chunks while stripping accidental overlapping words at chunk boundaries.
 * Checks up to a 5-word overlap between the end of the accumulated transcript and the start
 * of the next chunk (case-insensitive, punctuation-insensitive) so genuine words are preserved.
 */
export function mergeChunkTranscripts(parts: string[]): string {
  const tokens: string[] = [];
  const normalize = (w: string) => w.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, "");

  for (const rawPart of parts) {
    const partTokens = rawPart.trim().split(/\s+/).filter(Boolean);
    if (partTokens.length === 0) continue;
    if (tokens.length === 0) {
      tokens.push(...partTokens);
      continue;
    }

    const maxOverlap = Math.min(5, tokens.length, partTokens.length);
    let overlapLen = 0;
    for (let k = maxOverlap; k >= 1; k--) {
      let allMatch = true;
      for (let i = 0; i < k; i++) {
        const left = normalize(tokens[tokens.length - k + i]!);
        const right = normalize(partTokens[i]!);
        if (!left || left !== right) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        overlapLen = k;
        break;
      }
    }

    tokens.push(...partTokens.slice(overlapLen));
  }

  return tokens.join(" ").trim();
}

/**
 * Deterministic speaking measurements computed strictly in code.
 * Never fabricates missing values or counts artificial gaps across chunk boundaries.
 */
export function computeSpeakingMeasures(params: {
  transcript: string;
  words: ITranscriptWord[];
  durationSeconds: number | null;
  language: SpeakLanguage;
}): ISpeakingMeasures {
  const trimmed = params.transcript.trim();
  const tokenWords = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = tokenWords.length;

  const paceWpm =
    wordCount > 0 && typeof params.durationSeconds === "number" && params.durationSeconds >= 1
      ? Math.round((wordCount / params.durationSeconds) * 60)
      : null;

  let pauseAvailable = false;
  let pauseCount: number | null = null;
  let totalPauseDuration: number | null = null;
  let longestPause: number | null = null;

  if (params.words.length >= 2) {
    pauseAvailable = true;
    let count = 0;
    let total = 0;
    let longest = 0;

    for (let i = 1; i < params.words.length; i++) {
      const prev = params.words[i - 1]!;
      const curr = params.words[i]!;
      // CRITICAL: Ignore artificial boundaries introduced by splitting audio chunks.
      if (curr.chunkIndex !== prev.chunkIndex) continue;

      const gap = curr.startSec - prev.endSec;
      if (gap >= PAUSE_THRESHOLD_SEC) {
        count += 1;
        total += gap;
        if (gap > longest) longest = gap;
      }
    }

    pauseCount = count;
    totalPauseDuration = Number(total.toFixed(2));
    longestPause = Number(longest.toFixed(2));
  }

  const fillerAvailable = wordCount > 0;
  const detectedFillers = fillerAvailable ? countFillers(trimmed, params.language) : [];
  const fillerWordCount = fillerAvailable
    ? detectedFillers.reduce((sum, item) => sum + item.count, 0)
    : null;

  return {
    paceWpm,
    pauseCount,
    totalPauseDuration,
    longestPause,
    fillerWordCount,
    detectedFillers,
    wordCount,
    pauseAvailable,
    fillerAvailable,
  };
}

export interface AttemptComparisonDto {
  paceChange: { previous: number; current: number; delta: number } | null;
  fillerChange: { previous: number; current: number; delta: number } | null;
  pauseDurationChange: { previous: number; current: number; delta: number } | null;
  pauseCountChange: { previous: number; current: number; delta: number } | null;
  summaryNotes: string[];
}

/**
 * Compares only metrics available in BOTH attempts.
 * Never assumes faster speaking is always better and never introduces arbitrary scores.
 */
export function compareSpeakingAttempts(
  previous: ISpeakingMeasures | null,
  current: ISpeakingMeasures | null,
): AttemptComparisonDto | null {
  if (!previous || !current) return null;

  const paceChange =
    previous.paceWpm !== null && current.paceWpm !== null
      ? {
          previous: previous.paceWpm,
          current: current.paceWpm,
          delta: current.paceWpm - previous.paceWpm,
        }
      : null;

  const fillerChange =
    previous.fillerWordCount !== null && current.fillerWordCount !== null
      ? {
          previous: previous.fillerWordCount,
          current: current.fillerWordCount,
          delta: current.fillerWordCount - previous.fillerWordCount,
        }
      : null;

  const pauseDurationChange =
    previous.pauseAvailable &&
    current.pauseAvailable &&
    previous.totalPauseDuration !== null &&
    current.totalPauseDuration !== null
      ? {
          previous: previous.totalPauseDuration,
          current: current.totalPauseDuration,
          delta: Number((current.totalPauseDuration - previous.totalPauseDuration).toFixed(2)),
        }
      : null;

  const pauseCountChange =
    previous.pauseAvailable &&
    current.pauseAvailable &&
    previous.pauseCount !== null &&
    current.pauseCount !== null
      ? {
          previous: previous.pauseCount,
          current: current.pauseCount,
          delta: current.pauseCount - previous.pauseCount,
        }
      : null;

  const summaryNotes: string[] = [];
  if (paceChange) {
    summaryNotes.push(
      `Speaking pace changed from ${paceChange.previous} WPM to ${paceChange.current} WPM.`,
    );
  }
  if (fillerChange) {
    summaryNotes.push(
      `Detected filler words changed from ${fillerChange.previous} to ${fillerChange.current}.`,
    );
  }
  if (pauseDurationChange) {
    summaryNotes.push(
      `Total pause duration changed by ${pauseDurationChange.delta >= 0 ? "+" : ""}${pauseDurationChange.delta}s.`,
    );
  }

  return {
    paceChange,
    fillerChange,
    pauseDurationChange,
    pauseCountChange,
    summaryNotes,
  };
}

