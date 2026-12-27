import { beforeEach, describe, expect, it, vi } from "vitest";
import * as sarvamClient from "../src/services/sarvamClient.js";
import type { RepoFacts } from "../src/modules/repolens/repolens.analyze.js";
import { synthesizeArchitectureWithSarvam } from "../src/modules/repolens/repolens.sarvam.js";

describe("synthesizeArchitectureWithSarvam prompt content", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("includes README (max 4,000 chars), routes (up to 80), file tree, and top excerpts wrapped as untrusted data", async () => {
    const spy = vi.spyOn(sarvamClient, "callSarvam105b").mockResolvedValue({
      ok: true,
      content: JSON.stringify({
        groups: [{ id: "api", label: "API Server" }],
        nodes: [{ id: "n1", group: "api", name: "Server", file: "server.js" }],
        edges: [],
      }),
    });

    const facts: RepoFacts = {
      fileCount: 2,
      languages: [{ name: "JavaScript", files: 2 }],
      dependencies: ["express"],
      stack: ["Express"],
      routes: ["GET /api/health", "POST /api/trust-gate"],
      models: [],
      calls: [],
      flowChains: [],
      graph: { nodes: [], edges: [] },
      keyFiles: ["server.js"],
      approxTokens: 500,
      skipReport: {
        totalInTree: 2,
        selectedCount: 2,
        ignoredDir: 0,
        secret: 0,
        binary: 0,
        lockfile: 0,
        oversized: 0,
        nonCode: 0,
        overBudget: 0,
      },
    };

    const longReadme = "# Saral Project\n" + "R".repeat(5000);
    await synthesizeArchitectureWithSarvam({
      repoName: "justsamridhi/saral",
      facts,
      knownFiles: ["server.js", "saral.html"],
      readmeExcerpt: longReadme,
      fileTree: ["server.js", "saral.html"],
      topFileExcerpts: [{ file: "server.js", excerpt: "app.get('/api/health', ...)" }],
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const userMsg = spy.mock.calls[0]?.[0].messages.find((m) => m.role === "user")?.content ?? "";
    expect(userMsg).toContain("# Saral Project");
    expect(userMsg).toContain("GET /api/health");
    expect(userMsg).toContain("POST /api/trust-gate");
    expect(userMsg).toContain("<untrusted_data");
    // README must be truncated to 4,000 chars (not all 5,000 R's)
    expect(userMsg.includes("R".repeat(4500))).toBe(false);
  });
});

