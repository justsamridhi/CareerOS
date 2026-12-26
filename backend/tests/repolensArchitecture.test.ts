import { describe, expect, it } from "vitest";
import type { RepoFacts } from "../src/modules/repolens/repolens.analyze.js";
import {
  buildFallbackArchitecture,
  validateArchitectureDraft,
} from "../src/modules/repolens/repolens.architecture.js";

const careerOsFacts: RepoFacts = {
  fileCount: 4,
  languages: [{ name: "TypeScript", files: 4 }],
  dependencies: ["react", "express", "mongoose"],
  stack: ["React", "Express", "Mongoose"],
  routes: ["POST /api/v1/repolens/analyze"],
  models: [{ name: "RepoAnalysis", file: "backend/src/models/repolens.models.ts", line: 10, kind: "mongoose" }],
  calls: [],
  flowChains: [
    {
      from: "frontend/src/pages/WorkspacePage.tsx",
      fromLine: 18,
      url: "/api/v1/repolens/analyze",
      to: "backend/src/routes/repolens.routes.ts",
      toLine: 42,
      model: "RepoAnalysis",
    },
  ],
  graph: { nodes: [], edges: [] },
  keyFiles: [
    "frontend/src/pages/WorkspacePage.tsx",
    "backend/src/routes/repolens.routes.ts",
    "backend/src/services/repolens.sarvam.ts",
    "backend/src/models/repolens.models.ts",
  ],
  approxTokens: 5000,
  skipReport: {
    totalInTree: 10,
    selectedCount: 4,
    ignoredDir: 6,
    secret: 0,
    binary: 0,
    lockfile: 0,
    oversized: 0,
    nonCode: 0,
    overBudget: 0,
  },
  edgeProofs: [
    {
      fromModule: "backend/src/routes",
      toModule: "backend/src/services",
      fromFile: "backend/src/routes/repolens.routes.ts",
      fromLine: 20,
      toFile: "backend/src/services/repolens.sarvam.ts",
      kind: "import",
      label: "imports",
    },
  ],
};

describe("RepoLens 3-step Architecture validation", () => {
  it("drops hallucinated files/edges, marks People edges inferred, and keeps real CareerOS connections", () => {
    const validated = validateArchitectureDraft(
      {
        nodes: [
          { id: "student", group: "people", name: "Student", file: "(actor)" },
          { id: "ui", group: "experience", name: "Workspace Page", file: "frontend/src/pages/WorkspacePage.tsx" },
          { id: "api", group: "api", name: "RepoLens API", file: "backend/src/routes/repolens.routes.ts" },
          { id: "ai", group: "intelligence", name: "RepoLens AI service", file: "backend/src/services/repolens.sarvam.ts" },
          { id: "db", group: "data", name: "RepoAnalysis Model", file: "backend/src/models/repolens.models.ts" },
          { id: "fake", group: "api", name: "Fake Service", file: "backend/src/does-not-exist.ts" },
        ],
        edges: [
          { from: "student", to: "ui", verb: "opens app" },
          { from: "ui", to: "api", verb: "starts analysis" },
          { from: "api", to: "ai", verb: "calls Sarvam" },
          { from: "api", to: "db", verb: "saves report" },
          { from: "ui", to: "db", verb: "skips api" },
        ],
      },
      careerOsFacts,
    );

    expect(validated.source).toBe("ai_validated");
    expect(validated.nodes.some((n) => n.id === "fake")).toBe(false);
    expect(validated.edges.some((e) => e.from === "ui" && e.to === "db")).toBe(false);
    expect(validated.edges.find((e) => e.from === "student" && e.to === "ui")?.inferred).toBe(true);
    expect(validated.edges.find((e) => e.from === "ui" && e.to === "api")?.inferred).toBe(false);
    expect(validated.edges.find((e) => e.from === "api" && e.to === "ai")).toBeDefined();
    expect(validated.edges.find((e) => e.from === "api" && e.to === "db")).toBeDefined();
  });

  it("builds a connected fallback diagram directly from code facts when AI fails", () => {
    const fallback = buildFallbackArchitecture(careerOsFacts);
    expect(fallback.source).toBe("fallback");
    expect(fallback.notice).toBeTruthy();
    expect(fallback.groups.map((g) => g.id)).toEqual(
      expect.arrayContaining(["people", "experience", "api", "intelligence", "data"]),
    );
    expect(fallback.edges.length).toBeGreaterThanOrEqual(3);
  });
});

