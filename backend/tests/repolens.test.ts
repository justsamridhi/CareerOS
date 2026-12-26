import { describe, expect, it } from "vitest";
import {
  analyzeRepo,
  chunkFilesByFolder,
  featureOf,
  filterAndRankFiles,
  selectFeatureChunksWithBudget,
} from "../src/modules/repolens/repolens.analyze.js";
import { parseRepoUrl } from "../src/modules/repolens/repolens.github.js";
import {
  buildRepoDigest,
  buildValidatedMermaidDiagram,
} from "../src/modules/repolens/repolens.jobs.js";

describe("RepoLens Step 1 — URL validation, ranking, chunking & static analysis", () => {
  it("accepts public github.com URLs and rejects invalid hosts", () => {
    const parsed = parseRepoUrl("https://github.com/justsamridhi/CareerOS.git");
    expect(parsed.owner).toBe("justsamridhi");
    expect(parsed.repo).toBe("CareerOS");
    expect(parsed.fullName).toBe("justsamridhi/careeros");

    expect(() => parseRepoUrl("https://gitlab.com/owner/repo")).toThrow(/github/i);
    expect(() => parseRepoUrl("not-a-url")).toThrow(/github/i);
  });

  it("skips secrets, node_modules, builds, lockfiles, and binaries while tracking skip counts", () => {
    const files = [
      { path: "README.md", size: 200 },
      { path: "package.json", size: 300 },
      { path: "src/index.ts", size: 400 },
      { path: ".env", size: 50 },
      { path: "keys/server.pem", size: 200 },
      { path: "node_modules/react/index.js", size: 500 },
      { path: "dist/bundle.js", size: 500 },
      { path: "package-lock.json", size: 5000 },
      { path: "public/logo.png", size: 8000 },
    ];

    const result = filterAndRankFiles(files);
    expect(result.selected).toEqual(["README.md", "package.json", "src/index.ts"]);
    expect(result.skipReport.secret).toBe(2);
    expect(result.skipReport.ignoredDir).toBe(2);
    expect(result.skipReport.lockfile).toBe(1);
    expect(result.skipReport.binary).toBe(1);
  });

  it("handles large repos beyond 60 files up to configured budget", () => {
    const files = Array.from({ length: 120 }, (_, i) => ({
      path: `src/mod${i % 4}/file${i}.ts`,
      size: 200,
    }));
    const result = filterAndRankFiles(files);
    expect(result.selected.length).toBe(120);
  });

  it("detects stack, routes, models, imports, axios baseURL & helper chains", () => {
    const src: Record<string, string> = {
      "package.json": '{"dependencies":{"next":"1","express":"5","mongoose":"9","axios":"1"}}',
      "app/api/x/route.ts": 'import { a } from "@/lib/a";\nexport async function POST() {}',
      "web/page.tsx": 'fetch("/api/x", { method: "POST" })',
      "web/client.ts":
        'const http = axios.create({ baseURL: "/api/v1" });\nexport const getUsers = () => http.get("/users");',
      "server/routes/users.ts":
        'import { UserModel } from "../models/User";\nrouter.get("/users", async () => UserModel.find());',
      "server/models/User.ts": 'export const UserModel = mongoose.model("User", userSchema);',
      "lib/a.ts": "export const a = 1;",
      "server/main.py": "from .db.models import Item\n",
      "server/db/models.py": "class Item(Base): pass",
      ".env": "SECRET=1",
      "node_modules/z/index.js": "",
    };

    const files = Object.keys(src).map((path) => ({ path, size: src[path]!.length }));
    const { selected } = filterAndRankFiles(files);
    const filteredContents = Object.fromEntries(selected.map((p) => [p, src[p]!]));
    const facts = analyzeRepo(files, filteredContents);

    expect(facts.stack).toContain("Next.js");
    expect(facts.stack).toContain("Express");
    expect(facts.stack).toContain("MongoDB");
    expect(facts.routes).toContain("POST /api/x");
    expect(facts.routes).toContain("GET /users");
    expect(facts.models.map((m) => m.name)).toContain("User");
    expect(facts.models.map((m) => m.name)).toContain("Item");
    expect(facts.graph.edges.some((e) => e.from === "app/api" && e.to === "lib")).toBe(true);
    expect(facts.graph.edges.some((e) => e.from === "server" && e.to === "server/db")).toBe(true);
    expect(facts.calls).toContain("web/page.tsx → /api/x → app/api/x/route.ts");
    expect(
      facts.calls.some((c) => c.includes("web/client.ts → /api/v1/users → server/routes/users.ts → User")),
    ).toBe(true);
  });

  it("chunks files by folder for map-reduce summarization", () => {
    const chunks = chunkFilesByFolder({
      "src/a/one.ts": "export function alpha() { return 1; }",
      "src/a/two.ts": "export function beta() { return 2; }",
      "src/b/three.ts": "export function gamma() { return 3; }",
    });
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.some((c) => c.folder === "src/a")).toBe(true);
    expect(chunks.some((c) => c.folder === "src/b")).toBe(true);
  });

  it("builds a validated Mermaid diagram from real edges only and a Gitingest-style digest", () => {
    const src: Record<string, string> = {
      "src/web/page.ts": 'import { helper } from "../lib/helper";',
      "src/lib/helper.ts": "export const helper = () => 1;",
    };
    const files = Object.keys(src).map((path) => ({ path, size: src[path]!.length }));
    const facts = analyzeRepo(files, src);

    const mermaid = buildValidatedMermaidDiagram(facts);
    expect(mermaid).toContain("flowchart LR");
    expect(mermaid).toContain("src/web");
    expect(mermaid).toContain("src/lib");
    expect(mermaid).toContain("-->|1|");

    const digest = buildRepoDigest("owner/demo", src);
    expect(digest).toContain("# Repository Digest: owner/demo");
    expect(digest).toContain("Files included: 2");
    expect(digest).toContain("=== src/web/page.ts ===");
  });

  it("traces frontend API helper -> app.use prefix mount -> router -> Mongoose model with line numbers", () => {
    const src: Record<string, string> = {
      "backend/package.json":
        '{"engines":{"node":">=20"},"dependencies":{"express":"5","mongoose":"9"},"devDependencies":{"typescript":"5","vite":"6","vitest":"3","@types/node":"24"}}',
      "backend/src/services/sarvamClient.ts":
        'export const ENDPOINT = "https://api.sarvam.ai/v2/chat/completions";',
      "backend/src/app.ts":
        'import { rehearseRouter } from "./modules/speakflow/rehearse/rehearse.routes.js";\napp.use("/api/v1/speakflow/rehearse", rehearseRouter);',
      "backend/src/modules/speakflow/rehearse/rehearse.routes.ts":
        'import { RehearseSessionModel } from "./rehearse.model.js";\nrehearseRouter.post("/brief", async () => RehearseSessionModel.find());',
      "backend/src/modules/speakflow/rehearse/rehearse.model.ts":
        'export const RehearseSessionModel = mongoose.model("RehearseSession", schema);',
      "frontend/src/services/rehearseApi.ts":
        'export function getBrief() {\n  return request("/api/v1/speakflow/rehearse/brief");\n}',
    };

    const files = Object.keys(src).map((path) => ({ path, size: src[path]!.length }));
    const facts = analyzeRepo(files, src);

    expect(facts.stack).toContain("TypeScript");
    expect(facts.stack).toContain("Vite");
    expect(facts.stack).toContain("Vitest");
    expect(facts.stack).toContain("Node.js");
    expect(facts.stack).toContain("Sarvam AI");

    expect(facts.mounts?.some((m) => m.prefix === "/api/v1/speakflow/rehearse")).toBe(true);
    expect(facts.routes).toContain("POST /api/v1/speakflow/rehearse/brief");
    expect(
      facts.flowChains.some(
        (c) =>
          c.from === "frontend/src/services/rehearseApi.ts" &&
          c.url === "/api/v1/speakflow/rehearse/brief" &&
          c.to === "backend/src/modules/speakflow/rehearse/rehearse.routes.ts" &&
          c.model === "RehearseSession" &&
          typeof c.fromLine === "number" &&
          c.fromLine === 2,
      ),
    ).toBe(true);
    expect(featureOf("backend/src/modules/speakflow/rehearse/rehearse.routes.ts")).toBe(
      "speakflow/rehearse",
    );
  });

  it("guarantees every feature gets at least one chunk under budget and reports omitted chunks", () => {
    const chunks = [
      { id: "auth#1", folder: "auth", feature: "auth", files: ["src/auth/index.ts"], approxTokens: 1000, content: "a" },
      { id: "auth#2", folder: "auth", feature: "auth", files: ["src/auth/helper.ts"], approxTokens: 1000, content: "b" },
      { id: "billing#1", folder: "billing", feature: "billing", files: ["src/billing/index.ts"], approxTokens: 1000, content: "c" },
      { id: "reports#1", folder: "reports", feature: "reports", files: ["src/reports/index.ts"], approxTokens: 1000, content: "d" },
    ];
    const budgeted = selectFeatureChunksWithBudget(chunks, { maxChunks: 3, maxTokens: 5000 });
    expect(budgeted.selected.map((c) => c.feature).sort()).toEqual(["auth", "billing", "reports"]);
    expect(budgeted.omitted).toHaveLength(1);
    expect(budgeted.omitted[0]?.id).toBe("auth#2");
    expect(budgeted.omitted[0]?.reason).toBe("max_chunks");
    expect(budgeted.estimatedAiCalls).toBe(4);
  });
});

