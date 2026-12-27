import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import * as sarvamClient from "../src/services/sarvamClient.js";
import {
  extractProfileWithSarvam,
  mapProfileImportError,
} from "../src/services/profileImportSarvam.js";

describe("Sarvam AI Profile Import", () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("requires authentication on POST /api/v1/profile/import-ai", async () => {
    const res = await request(app)
      .post("/api/v1/profile/import-ai")
      .send({ rawText: "I studied computer science and know TypeScript and React." });

    expect(res.status).toBe(401);
  });

  it("extracts, deduplicates, and validates profile fields from plain text via sarvam-105b", async () => {
    vi.spyOn(sarvamClient, "callSarvam105b").mockResolvedValue({
      ok: true,
      content: JSON.stringify({
        education: "  B.Tech Computer Science  ",
        skills: ["TypeScript", "React", "typescript"],
        projects: "Built CareerOS web application.",
        workExperience: "",
        careerGoals: "Grow into a full-stack engineer building useful developer tools and accessible products.",
        careerInterests: ["Software Engineering", "software engineering"],
        rolesAndCourses: ["Full Stack Developer"],
        workingStyle: ["Remote", "Collaborative"],
        experienceLevel: "beginner",
      }),
    });

    const result = await extractProfileWithSarvam(
      "Hi! I finished B.Tech CS. I build with TypeScript and React.",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.profile.education).toBe("B.Tech Computer Science");
    expect(result.profile.skills).toEqual(["TypeScript", "React"]);
    expect(result.profile.careerInterests).toEqual(["Software Engineering"]);
    expect(result.profile.experienceLevel).toBe("beginner");
    expect(result.profile.workExperience).toBe("");
  });

  it("returns an error without fabricating data when Sarvam fails or returns invalid JSON", async () => {
    vi.spyOn(sarvamClient, "callSarvam105b").mockResolvedValue({
      ok: false,
      code: "HTTP_ERROR",
    });

    const failRes = await extractProfileWithSarvam("Some career notes here.");
    expect(failRes.ok).toBe(false);

    vi.spyOn(sarvamClient, "callSarvam105b").mockResolvedValue({
      ok: true,
      content: "Not valid JSON at all",
    });

    const badJsonRes = await extractProfileWithSarvam("Some career notes here.");
    expect(badJsonRes).toEqual({ ok: false, code: "INVALID_AI_OUTPUT" });
  });

  it("maps Sarvam failure codes to distinct HTTP statuses and actionable messages", () => {
    expect(mapProfileImportError("AI_NOT_CONFIGURED").status).toBe(503);
    expect(mapProfileImportError("RATE_LIMITED").status).toBe(429);
    expect(mapProfileImportError("TIMEOUT").status).toBe(504);
    expect(mapProfileImportError("EMPTY_OR_TRUNCATED").status).toBe(502);
    expect(mapProfileImportError("INVALID_AI_OUTPUT").status).toBe(502);
    expect(mapProfileImportError("HTTP_ERROR").status).toBe(502);
  });
});

