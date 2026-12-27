import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { analyzeRepo } from "../src/modules/repolens/repolens.analyze.js";
import {
  buildCoverageReport,
  buildTopLevelBlocks,
  isUnsupportedLanguageRepo,
} from "../src/modules/repolens/repolens.coverage.js";
import {
  parseTarStream,
  sanitizeTarPath,
} from "../src/modules/repolens/repolens.tarball.js";

function makeTarBuffer(entries: Array<{ name: string; content: string; type?: string }>): Buffer {
  const blocks: Buffer[] = [];
  for (const entry of entries) {
    const data = Buffer.from(entry.content, "utf8");
    const header = Buffer.alloc(512);
    header.write(entry.name.slice(0, 99), 0, "utf8");
    header.write(data.length.toString(8).padStart(11, "0"), 124, "ascii");
    header.write(entry.type ?? "0", 156, "ascii");
    blocks.push(header);
    if (data.length > 0) {
      blocks.push(data);
      const pad = (512 - (data.length % 512)) % 512;
      if (pad > 0) blocks.push(Buffer.alloc(pad));
    }
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

describe("Universal RepoLens (tarball safety, coverage, multi-language & monorepo)", () => {
  it("blocks path traversal and absolute paths in tar entries", () => {
    expect(sanitizeTarPath("repo-sha/../../etc/passwd")).toBeNull();
    expect(sanitizeTarPath("/etc/passwd")).toBeNull();
    expect(sanitizeTarPath("repo-sha/src/index.ts")).toBe("src/index.ts");
  });

  it("stream-extracts valid entries, skips symlinks and enforces archive-bomb limits", async () => {
    const tar = makeTarBuffer([
      { name: "demo-abc/README.md", content: "# Demo" },
      { name: "demo-abc/src/main.py", content: "print('hello')" },
      { name: "demo-abc/../../evil.js", content: "bad" },
      { name: "demo-abc/link.js", content: "", type: "2" },
    ]);

    const res = await parseTarStream(Readable.from(tar));
    expect(res.files.map((f) => f.path)).toEqual(["README.md", "src/main.py"]);
    expect(res.contents["src/main.py"]).toBe("print('hello')");
    expect(res.skippedSecurity).toBe(2);

    const bomb = await parseTarStream(Readable.from(tar), { maxTotalBytes: 4 });
    expect(bomb.truncated).toBe(true);
  });

  it("handles empty, tiny, Python, Java, monorepo (>25 blocks), and coverage reporting", () => {
    // Empty
    const emptyFacts = analyzeRepo([], {});
    expect(emptyFacts.fileCount).toBe(0);

    // Tiny Python
    const pyFacts = analyzeRepo(
      [{ path: "app.py", size: 40 }],
      { "app.py": "def run():\n  return 1\n" },
    );
    expect(pyFacts.languages.some((l) => l.name === "Python")).toBe(true);
    expect(isUnsupportedLanguageRepo(pyFacts)).toBe(false);

    // Java (flagged for folder + README + dotted AI diagram fallback)
    const javaFacts = analyzeRepo(
      [{ path: "src/Main.java", size: 80 }],
      { "src/Main.java": "public class Main { public static void main(String[] args) {} }" },
    );
    expect(javaFacts.languages.some((l) => l.name === "Java")).toBe(true);
    expect(isUnsupportedLanguageRepo(javaFacts)).toBe(true);

    // Monorepo capped at 25 top-level blocks
    const monoFiles = Array.from({ length: 40 }, (_, i) => ({
      path: `pkg-${i}/index.ts`,
      size: 100,
    }));
    const blocks = buildTopLevelBlocks(monoFiles, 25);
    expect(blocks).toHaveLength(25);

    const cov = buildCoverageReport(20, {
      totalInTree: 50,
      selectedCount: 20,
      ignoredDir: 10,
      secret: 1,
      binary: 2,
      lockfile: 1,
      oversized: 2,
      nonCode: 4,
      overBudget: 10,
    });
    expect(cov.label).toBe("Analysed 20 of 32 code files");
  });
});

