import { describe, expect, it } from "vitest";
import type { RepoFacts } from "../src/modules/repolens/repolens.analyze.js";
import {
  buildEvidenceBasedSlidesFallback,
  detectRepoArchetype,
} from "../src/modules/repolens/repolens.slides.js";

function makeFacts(overrides: Partial<RepoFacts> = {}): RepoFacts {
  return {
    fileCount: 12,
    languages: [{ name: "TypeScript", files: 12 }],
    dependencies: [],
    stack: [],
    routes: [],
    models: [],
    calls: [],
    flowChains: [],
    graph: { nodes: [{ id: "src", files: 12 }], edges: [] },
    keyFiles: ["src/index.ts"],
    approxTokens: 4000,
    skipReport: {
      totalInTree: 20,
      selectedCount: 12,
      ignoredDir: 8,
      secret: 0,
      binary: 0,
      lockfile: 0,
      oversized: 0,
      nonCode: 0,
      overBudget: 0,
    },
    edgeProofs: [],
    ...overrides,
  };
}

describe("RepoLens Slides V3", () => {
  it("detects distinct repository archetypes accurately", () => {
    expect(
      detectRepoArchetype(makeFacts({ stack: ["React", "Express"], routes: ["GET /api/health"] })),
    ).toBe("fullstack");

    expect(
      detectRepoArchetype(makeFacts({ dependencies: ["pytorch", "pandas"], languages: [{ name: "Python", files: 10 }] })),
    ).toBe("ml_ai");

    expect(
      detectRepoArchetype(makeFacts({ dependencies: ["commander"], keyFiles: ["bin/cli.ts"] })),
    ).toBe("cli");
  });

  it("builds the restored 5-slide story without unsupported claims", () => {
    const result = buildEvidenceBasedSlidesFallback({
      fullName: "acme/ml-pipeline",
      repoUrl: "https://github.com/acme/ml-pipeline",
      commitSha: "abcdef1234567890",
      summary: "Trains a text classifier on cleaned datasets. Exports ONNX models.",
      facts: makeFacts({
        dependencies: ["pytorch", "pandas"],
        languages: [{ name: "Python", files: 12 }],
      }),
    });

    expect(result.archetype).toBe("ml_ai");
    expect(result.slides).toHaveLength(5);
    expect(result.slides.map((s) => s.layout)).toEqual([
      "hero",
      "problem",
      "architecture",
      "stack",
      "structure",
    ]);

    const allText = result.slides.map((s) => `${s.title} ${s.bullets.join(" ")}`).join(" ");
    expect(allText.toLowerCase()).not.toContain("verified strengths");
    expect(allText.toLowerCase()).not.toContain("verified gaps");
    expect(allText).toContain("https://github.com/acme/ml-pipeline");
  });
});
