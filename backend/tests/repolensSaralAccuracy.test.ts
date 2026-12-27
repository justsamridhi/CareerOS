import { describe, expect, it } from "vitest";
import { analyzeRepo } from "../src/modules/repolens/repolens.analyze.js";

describe("RepoLens accuracy on saral-style mixed repositories", () => {
  it("detects root server.js Express routes, SQL/Supabase tables, HTML script tags, importScripts, and Chrome extension manifest links", () => {
    const files = [
      { path: "server.js", size: 2400 },
      { path: "saral.html", size: 1200 },
      { path: "app.js", size: 800 },
      { path: "schema.sql", size: 600 },
      { path: "extension/manifest.json", size: 400 },
      { path: "extension/background.js", size: 500 },
      { path: "extension/shared.js", size: 300 },
      { path: "extension/content.js", size: 300 },
    ];

    const contents: Record<string, string> = {
      "server.js": `
        const express = require("express");
        const app = express();
        app.get("/api/health", (req, res) => res.json({ ok: true }));
        app.post("/api/items", (req, res) => supabase.from("items").insert({}));
        app.get("/api/users", (req, res) => supabase.from("profiles").select("*"));
      `,
      "saral.html": `<!doctype html><html><body><script src="./app.js"></script></body></html>`,
      "app.js": `fetch("/api/items", { method: "POST" });`,
      "schema.sql": `CREATE TABLE IF NOT EXISTS public.applications (id uuid primary key);`,
      "extension/manifest.json": JSON.stringify({
        manifest_version: 3,
        name: "Saral",
        background: { service_worker: "background.js" },
        content_scripts: [{ matches: ["<all_urls>"], js: ["content.js"] }],
      }),
      "extension/background.js": `importScripts("shared.js");`,
      "extension/shared.js": `export const VERSION = "1";`,
      "extension/content.js": `chrome.runtime.sendMessage({ type: "PING" });`,
    };

    const facts = analyzeRepo(files, contents);

    expect(facts.routes).toContain("GET /api/health");
    expect(facts.routes).toContain("POST /api/items");
    expect(facts.routes).toContain("GET /api/users");

    const modelNames = facts.models.map((m) => m.name);
    expect(modelNames).toContain("applications");
    expect(modelNames).toContain("items");
    expect(modelNames).toContain("profiles");

    const labels = (facts.edgeProofs ?? []).map((e) => `${e.fromFile}->${e.toFile}:${e.label}`);
    expect(labels).toContain("saral.html->app.js:loads script");
    expect(labels).toContain("extension/background.js->extension/shared.js:importScripts");
    expect(labels).toContain("extension/manifest.json->extension/background.js:service worker");
    expect(labels).toContain("extension/manifest.json->extension/content.js:content script");
  });
});

