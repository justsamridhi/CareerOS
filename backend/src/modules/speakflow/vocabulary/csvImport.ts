export interface ParsedCsvCard {
  word: string;
  meaning: string;
  nativeScript: string;
  partOfSpeech: string;
  pronunciation: string;
  exampleSentence: string;
  exampleTranslation: string;
  usageNote: string;
  synonyms: string[];
  tags: string[];
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Validates and parses a CSV string of vocabulary cards.
 * Required columns: word, meaning.
 */
export function parseVocabularyCsv(csv: string): {
  cards: ParsedCsvCard[];
  errors: string[];
} {
  const lines = csv
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      cards: [],
      errors: ["CSV must include a header row and at least one vocabulary row."],
    };
  }

  const headers = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const wordIdx = headers.indexOf("word");
  const meaningIdx = headers.indexOf("meaning");

  if (wordIdx === -1 || meaningIdx === -1) {
    return {
      cards: [],
      errors: ["CSV header must include 'word' and 'meaning' columns."],
    };
  }

  const col = (name: string) => headers.indexOf(name.toLowerCase());
  const nativeIdx = col("nativeScript");
  const posIdx = col("partOfSpeech");
  const pronIdx = col("pronunciation");
  const exIdx = col("exampleSentence");
  const exTransIdx = col("exampleTranslation");
  const noteIdx = col("usageNote");
  const synIdx = col("synonyms");
  const tagIdx = col("tags");

  const cards: ParsedCsvCard[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  for (let i = 1; i < lines.length && i <= 200; i++) {
    const row = splitCsvLine(lines[i]!);
    const word = (row[wordIdx] ?? "").trim();
    const meaning = (row[meaningIdx] ?? "").trim();

    if (!word || !meaning) {
      errors.push(`Row ${i + 1}: missing required 'word' or 'meaning'.`);
      continue;
    }

    const key = word.toLowerCase();
    if (seen.has(key)) {
      errors.push(`Row ${i + 1}: duplicate word '${word}' skipped.`);
      continue;
    }
    seen.add(key);

    const listField = (idx: number) =>
      idx >= 0 && row[idx]
        ? row[idx]!
            .split(";")
            .map((x) => x.trim())
            .filter(Boolean)
        : [];

    cards.push({
      word,
      meaning,
      nativeScript: nativeIdx >= 0 ? (row[nativeIdx] ?? "") : "",
      partOfSpeech: posIdx >= 0 ? (row[posIdx] ?? "") : "",
      pronunciation: pronIdx >= 0 ? (row[pronIdx] ?? "") : "",
      exampleSentence: exIdx >= 0 ? (row[exIdx] ?? "") : "",
      exampleTranslation: exTransIdx >= 0 ? (row[exTransIdx] ?? "") : "",
      usageNote: noteIdx >= 0 ? (row[noteIdx] ?? "") : "",
      synonyms: listField(synIdx).slice(0, 8),
      tags: listField(tagIdx).slice(0, 10),
    });
  }

  return { cards, errors };
}

