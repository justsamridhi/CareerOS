import { describe, expect, it } from "vitest";
import { analyzeRepo, filterAndRankFiles } from "../src/modules/repolens/repolens.analyze.js";
import { buildFallbackArchitecture } from "../src/modules/repolens/repolens.architecture.js";

describe("RepoLens real-path regression (saral commit 86cd608 pattern)", () => {
  it("keeps >150KB server.js, >250KB saral.html, manifest.json, links sendMessage + template fetch, and drops zero nodes", () => {
    const serverSrc = [
      'const express = require("express");',
      'const app = express();',
      'app.get("/api/health", (req, res) => res.json({ ok: true }));',
      'app.post("/api/trust-gate", (req, res) => supabase.from("trust_checks").insert({}));',
      'app.post("/api/payments/paypal", (req, res) => supabase.from("payments").insert({}));',
      "// padding to exceed 150 KB\n".repeat(6000),
    ].join("\n");
    const htmlSrc = [
      '<!doctype html><html><body><script src="./workspace.js"></script>',
      "<!-- padding to exceed 250 KB -->\n".repeat(8500),
      "</body></html>",
    ].join("\n");

    expect(serverSrc.length).toBeGreaterThan(150_000);
    expect(htmlSrc.length).toBeGreaterThan(250_000);

    const treeFiles = [
      { path: "server.js", size: serverSrc.length },
      { path: "saral.html", size: htmlSrc.length },
      { path: "workspace.js", size: 600 },
      { path: "extension/manifest.json", size: 300 },
      { path: "extension/background.js", size: 300 },
      { path: "extension/content.js", size: 300 },
    ];

    const contents: Record<string, string> = {
      "server.js": serverSrc,
      "saral.html": htmlSrc,
      "workspace.js": 'fetch(`${this.apiBase}/api/trust-gate`, { method: "POST" });',
      "extension/manifest.json": JSON.stringify({
        manifest_version: 3,
        background: { service_worker: "background.js" },
        content_scripts: [{ js: ["content.js"] }],
      }),
      "extension/background.js": "chrome.runtime.onMessage.addListener(() => {});",
      "extension/content.js": 'chrome.runtime.sendMessage({ action: "SCAN" });',
    };

    const filtered = filterAndRankFiles(treeFiles);
    expect(filtered.selected).toContain("server.js");
    expect(filtered.selected).toContain("saral.html");
    expect(filtered.selected).toContain("extension/manifest.json");

    const facts = analyzeRepo(treeFiles, contents);
    expect(facts.routes).toContain("GET /api/health");
    expect(facts.routes).toContain("POST /api/trust-gate");
    expect(facts.routes).toContain("POST /api/payments/paypal");

    const flowUrls = facts.flowChains.map((c) => c.url);
    expect(flowUrls).toContain("/api/trust-gate");

    const labels = (facts.edgeProofs ?? []).map((e) => `${e.fromFile}->${e.toFile}:${e.label}`);
    expect(labels).toContain("extension/content.js->extension/background.js:chrome.runtime.sendMessage");
    expect(labels).toContain("saral.html->workspace.js:loads script");

    const diagram = buildFallbackArchitecture(facts);
    expect(diagram.nodes.length).toBeGreaterThanOrEqual(4);
    expect(diagram.edges.length).toBeGreaterThanOrEqual(2);
    expect(diagram.diagramVersion).toBe("2");
  });
});

