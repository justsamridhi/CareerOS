import type { RepoFacts, RepoFile, SkipReport } from "./repolens.analyze.js";

export interface CoverageReport {
  analysedCodeFiles: number;
  totalCodeFiles: number;
  label: string;
  skipped: {
    ignoredDir: number;
    secret: number;
    binary: number;
    lockfile: number;
    oversized: number;
    nonCode: number;
    overBudget: number;
  };
}

/**
 * Produces a single truthful coverage label ("Analysed X of Y code files")
 * and skip breakdown so every RepoLens tab agrees.
 */
export function buildCoverageReport(
  filesRead: number,
  skipReport: SkipReport,
): CoverageReport {
  const totalCodeFiles = skipReport.selectedCount + skipReport.overBudget + skipReport.oversized;
  const safeTotal = Math.max(filesRead, totalCodeFiles);
  return {
    analysedCodeFiles: filesRead,
    totalCodeFiles: safeTotal,
    label: `Analysed ${filesRead} of ${safeTotal} code files`,
    skipped: {
      ignoredDir: skipReport.ignoredDir,
      secret: skipReport.secret,
      binary: skipReport.binary,
      lockfile: skipReport.lockfile,
      oversized: skipReport.oversized,
      nonCode: skipReport.nonCode,
      overBudget: skipReport.overBudget,
    },
  };
}

/**
 * Returns top-level architectural blocks (capped at maxBlocks, default 25)
 * for large repositories and monorepos.
 */
export function buildTopLevelBlocks(
  treeFiles: RepoFile[],
  maxBlocks = 25,
): Array<{ id: string; label: string; fileCount: number }> {
  const counts = new Map<string, number>();
  for (const f of treeFiles) {
    const seg = f.path.includes("/") ? f.path.split("/")[0]! : "(root)";
    counts.set(seg, (counts.get(seg) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, maxBlocks)
    .map(([id, fileCount]) => ({ id, label: id, fileCount }));
}

export function isUnsupportedLanguageRepo(facts: RepoFacts): boolean {
  const supported = new Set(["TypeScript", "JavaScript", "Python", "SQL", "HTML", "Prisma"]);
  return facts.languages.length > 0 && !facts.languages.some((l) => supported.has(l.name));
}

