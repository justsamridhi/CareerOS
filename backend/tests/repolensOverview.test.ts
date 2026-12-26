import { describe, expect, it } from "vitest";
import { ANALYZER_VERSION, analyzeRepo } from "../src/modules/repolens/repolens.analyze.js";
import {
  buildFolderTreePreview,
  buildGroupedStack,
  buildProjectHealth,
  buildStartHereFiles,
} from "../src/modules/repolens/repolens.overview.js";

describe("RepoLens overview helpers & analyzer versioning", () => {
  it("exports a non-empty ANALYZER_VERSION string for cache invalidation", () => {
    expect(typeof ANALYZER_VERSION).toBe("string");
    expect(ANALYZER_VERSION.length).toBeGreaterThan(0);
  });

  it("groups detected tech stack with exact file proof", () => {
    const groups = buildGroupedStack({
      "frontend/package.json": JSON.stringify({
        dependencies: { react: "^19.0.0", "@xyflow/react": "^12.0.0" },
        devDependencies: { vitest: "^3.0.0" },
      }),
      "backend/package.json": JSON.stringify({
        dependencies: { express: "^5.0.0", mongoose: "^8.0.0" },
      }),
      "backend/src/services/ai.ts": 'const url = "https://api.sarvam.ai/v2/chat/completions";',
    });

    const findItem = (cat: string, name: string) =>
      groups.find((g) => g.category === cat)?.items.find((i) => i.name === name);

    expect(findItem("Frontend", "React")?.file).toBe("frontend/package.json");
    expect(findItem("Backend", "Express")?.file).toBe("backend/package.json");
    expect(findItem("Database", "MongoDB / Mongoose")?.file).toBe("backend/package.json");
    expect(findItem("AI", "Sarvam AI")?.file).toBe("backend/src/services/ai.ts");
    expect(findItem("Testing", "Vitest")?.file).toBe("frontend/package.json");
  });

  it("produces factual project health checks with evidence and no fake score", () => {
    const treeFiles = [
      { path: "README.md", size: 1200 },
      { path: "backend/.env", size: 200 },
      { path: "src/huge.ts", size: 250 * 1024 },
      { path: "src/app.test.ts", size: 600 },
    ];
    const health = buildProjectHealth(treeFiles, {});

    expect(health.find((h) => h.id === "readme")?.status).toBe("pass");
    expect(health.find((h) => h.id === "tests")?.status).toBe("pass");
    expect(health.find((h) => h.id === "env_example")?.status).toBe("info");
    expect(health.find((h) => h.id === "secrets")?.status).toBe("warn");
    expect(health.find((h) => h.id === "secrets")?.evidence).toContain("backend/.env");
    expect(health.find((h) => h.id === "large_files")?.status).toBe("warn");
  });

  it("returns up to 5 start-here files in order and a compact folder tree", () => {
    const treeFiles = [
      { path: "README.md", size: 500 },
      { path: "src/server.ts", size: 400 },
      { path: "src/routes/users.ts", size: 400 },
      { path: "src/models/User.ts", size: 300 },
      { path: "src/pages/HomePage.tsx", size: 400 },
      { path: "node_modules/pkg/index.js", size: 100 },
    ];
    const contents = {
      "src/server.ts": 'import { usersRouter } from "./routes/users.js";',
      "src/routes/users.ts": 'export const usersRouter = {}; usersRouter.get("/api/users", () => {});',
      "src/models/User.ts": 'export const UserModel = mongoose.model("User", schema);',
      "src/pages/HomePage.tsx": 'export function HomePage() { return null; }',
    };
    const facts = analyzeRepo(treeFiles, contents);
    const startHere = buildStartHereFiles(facts, treeFiles);

    expect(startHere.length).toBeGreaterThan(0);
    expect(startHere.length).toBeLessThanOrEqual(5);
    expect(startHere[0]?.file).toBe("README.md");

    const tree = buildFolderTreePreview(treeFiles);
    expect(tree.some((t) => t.path.includes("node_modules"))).toBe(false);
  });
});
