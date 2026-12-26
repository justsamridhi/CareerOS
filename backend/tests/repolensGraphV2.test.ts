import { describe, expect, it } from "vitest";
import type { RepoFacts } from "../src/modules/repolens/repolens.analyze.js";
import {
  buildFallbackArchitecture,
  classifyFileWithConfidence,
} from "../src/modules/repolens/repolens.architecture.js";
import {
  buildCompleteDirectoryTree,
  buildTypedDependencyEdges,
  stableGraphId,
} from "../src/modules/repolens/repolens.graph.js";
import {
  buildDirectoryMermaid,
  buildLayeredMermaid,
  escapeMermaidLabel,
} from "../src/modules/repolens/repolens.mermaid.js";

function makeBaseFacts(overrides: Partial<RepoFacts> = {}): RepoFacts {
  return {
    fileCount: 4,
    languages: [{ name: "TypeScript", files: 4 }],
    dependencies: [],
    stack: ["TypeScript"],
    routes: [],
    models: [],
    calls: [],
    flowChains: [],
    graph: { nodes: [], edges: [] },
    keyFiles: [],
    approxTokens: 1000,
    skipReport: {
      totalInTree: 4,
      selectedCount: 4,
      ignoredDir: 0,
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

describe("Architecture Engine V2: Directory Tree, Graph, Classification & Mermaid", () => {
  it("builds a complete nested tree with >24 directories and deduplicates paths", () => {
    const files = Array.from({ length: 30 }, (_, i) => ({
      path: `packages/mod-${i}/src/sub/index.ts`,
      size: 200,
    }));
    // Duplicate path + ignored node_modules path
    files.push({ path: "packages/mod-0/src/sub/index.ts", size: 200 });
    files.push({ path: "node_modules/react/index.js", size: 100 });
    files.push({ path: "cli/run.py", size: 300 });

    const tree = buildCompleteDirectoryTree(files, makeBaseFacts());
    const packages = tree.folders.find((f) => f.name === "packages");
    expect(packages?.folders.length).toBe(30); // NOT truncated to 24!
    expect(packages?.fileCount).toBe(30); // Duplicate deduplicated
    expect(tree.folders.some((f) => f.name === "node_modules")).toBe(false);
    expect(tree.folders.some((f) => f.name === "cli")).toBe(true);
    expect(tree.fileCount).toBe(31);
  });

  it("produces deduplicated, typed dependency edges including cyclic imports without crashing", () => {
    const facts = makeBaseFacts({
      models: [{ name: "User", file: "backend/src/models/User.ts", line: 1, kind: "mongoose" }],
      flowChains: [
        {
          from: "frontend/src/App.tsx",
          fromLine: 10,
          url: "/api/users",
          to: "backend/src/routes/users.ts",
          toLine: 20,
          model: "User",
        },
      ],
      edgeProofs: [
        {
          fromModule: "backend/src/services",
          toModule: "backend/src/services",
          fromFile: "backend/src/services/a.ts",
          fromLine: 1,
          toFile: "backend/src/services/b.ts",
          kind: "import",
          label: "imports",
        },
        {
          fromModule: "backend/src/services",
          toModule: "backend/src/services",
          fromFile: "backend/src/services/b.ts",
          fromLine: 1,
          toFile: "backend/src/services/a.ts",
          kind: "import",
          label: "imports",
        },
        // Self import must be dropped
        {
          fromModule: "backend/src/services",
          toModule: "backend/src/services",
          fromFile: "backend/src/services/a.ts",
          fromLine: 2,
          toFile: "backend/src/services/a.ts",
          kind: "import",
          label: "imports",
        },
      ],
    });

    const edges = buildTypedDependencyEdges(facts);
    expect(edges.some((e) => e.from === e.to)).toBe(false);
    expect(edges.find((e) => e.from === "frontend/src/App.tsx")?.type).toBe("ROUTES_TO");
    expect(edges.find((e) => e.to === "backend/src/models/User.ts")?.type).toBe("CONNECTS_TO");
    expect(edges.find((e) => e.from === "backend/src/services/a.ts")?.type).toBe("USES_SERVICE");
    expect(edges.every((e) => e.id.startsWith("e_") && e.verified)).toBe(true);
  });

  it("classifies multi-signal files accurately and places low-confidence files in 'other'", () => {
    const facts = makeBaseFacts({
      models: [{ name: "Invoice", file: "src/billing/core.ts", line: 1, kind: "mongoose" }],
    });
    expect(classifyFileWithConfidence("src/billing/core.ts", facts).group).toBe("data");
    expect(classifyFileWithConfidence("scripts/cleanup.sh", facts)).toEqual({
      group: "other",
      confidence: "low",
    });
  });

  it("generates deterministic fallback architecture (same input -> identical output)", () => {
    const facts = makeBaseFacts({
      keyFiles: ["frontend/src/App.tsx", "backend/src/routes/auth.ts"],
      flowChains: [
        {
          from: "frontend/src/App.tsx",
          url: "/api/auth",
          to: "backend/src/routes/auth.ts",
          model: null,
        },
      ],
    });
    const run1 = buildFallbackArchitecture(facts);
    const run2 = buildFallbackArchitecture(facts);
    expect(run1).toEqual(run2);
    expect(stableGraphId("n", "a/b.ts")).toBe(stableGraphId("n", "a/b.ts"));
  });

  it("generates valid, escaped Mermaid for both Layered and nested Directory modes", () => {
    expect(escapeMermaidLabel('auth ["v2"] | <test>\nline')).toBe("auth 'v2' / 'test' line");

    const facts = makeBaseFacts({
      keyFiles: ["frontend/src/index.ts", "backend/src/routes/items.ts"],
      edgeProofs: [
        {
          fromModule: "frontend/src",
          toModule: "backend/src/routes",
          fromFile: "frontend/src/index.ts",
          fromLine: 1,
          toFile: "backend/src/routes/items.ts",
          kind: "api",
          label: "calls /api/items",
        },
        {
          fromModule: "frontend/src",
          toModule: "backend/src",
          fromFile: "frontend/src/index.ts",
          fromLine: 2,
          toFile: "backend/src/index.ts",
          kind: "api",
          label: "calls helper",
        },
      ],
    });

    const tree = buildCompleteDirectoryTree(
      [
        { path: "frontend/src/index.ts", size: 100 },
        { path: "backend/src/routes/items.ts", size: 100 },
        { path: "backend/src/index.ts", size: 100 },
      ],
      facts,
    );

    const dirMermaid = buildDirectoryMermaid(tree, facts);
    expect(dirMermaid).toContain("flowchart LR");
    expect(dirMermaid).toContain("subgraph ");
    expect(dirMermaid).toContain('-->|"ROUTES_TO"|');
    expect(dirMermaid).toContain('-->|"CALLS"|');

    const arch = buildFallbackArchitecture(facts);
    const layeredMermaid = buildLayeredMermaid(arch);
    expect(layeredMermaid).toContain("flowchart TB");
    expect(layeredMermaid).toContain("classDef ");
  });
});

