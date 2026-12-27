import { describe, expect, it } from "vitest";
import {
  buildPersonalizedAiPrompt,
  decodeHtmlEntities,
  parseImportedProfile,
} from "./onboardingParser";

describe("AI Profile Import parser & prompt", () => {
  it("builds a concise, generic prompt with all required schema keys and zero personal data", () => {
    const prompt = buildPersonalizedAiPrompt({
      education: "Private University",
      skills: ["SecretSkill"],
      primaryGoal: "Personal Goal",
    });
    for (const key of [
      "education",
      "skills",
      "projects",
      "workExperience",
      "careerGoals",
      "careerInterests",
      "rolesAndCourses",
      "workingStyle",
      "experienceLevel",
    ]) {
      expect(prompt).toContain(`"${key}"`);
    }
    expect(prompt).not.toContain("Private University");
    expect(prompt).not.toContain("SecretSkill");
    expect(prompt).not.toContain("Personal Goal");
    expect(prompt.length).toBeLessThan(650);
  });

  it("parses valid raw JSON and preserves special characters and escaped quotes", () => {
    const raw = JSON.stringify({
      education: 'B.Tech "CS & AI"',
      skills: ["TypeScript", "React", "typeScript"],
      projects: "Built CareerOS — an AI-assisted explorer (v2).",
      workExperience: "",
      careerGoals: "Become a full-stack engineer",
      careerInterests: ["Software Engineering"],
      rolesAndCourses: ["Frontend Engineer"],
      workingStyle: ["Remote"],
      experienceLevel: "beginner",
    });

    const res = parseImportedProfile(raw);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.education).toBe('B.Tech "CS & AI"');
    expect(res.data.skills).toEqual(["TypeScript", "React"]);
    expect(res.data.experienceLevel).toBe("beginner");
    expect(res.detectedFields).toBe(8);
  });

  it("parses JSON wrapped inside Markdown fences", () => {
    const fenced = '```json\n{"education":"BBA","skills":["Excel","SQL"],"experienceLevel":"exploring"}\n```';
    const res = parseImportedProfile(fenced);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.education).toBe("BBA");
    expect(res.data.skills).toEqual(["Excel", "SQL"]);
  });

  it("decodes HTML-encoded whitespace and quotes safely", () => {
    const encoded =
      "{&#x20;&quot;education&quot;:&#32;&quot;M.Sc.&nbsp;Data&quot;,&quot;skills&quot;:[&quot;Python&quot;],&quot;projects&quot;:&quot;It&#39;s&nbsp;live&quot;}";
    expect(decodeHtmlEntities("a&#x20;b&nbsp;c")).toBe("a b c");

    const res = parseImportedProfile(encoded);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.education).toBe("M.Sc. Data");
    expect(res.data.projects).toBe("It's live");
    expect(res.data.skills).toEqual(["Python"]);
  });

  it("accepts valid empty profile fields", () => {
    const res = parseImportedProfile(
      JSON.stringify({
        education: "",
        skills: [],
        projects: "",
        workExperience: "",
        careerGoals: "",
        careerInterests: [],
        rolesAndCourses: [],
        workingStyle: [],
        experienceLevel: "",
      }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.detectedFields).toBe(0);
  });

  it("reports actionable errors for invalid JSON, missing fields, bad types, and bad experienceLevel", () => {
    const badJson = parseImportedProfile("{education: broken");
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error).toMatch(/Invalid JSON syntax/i);

    const missing = parseImportedProfile('{"foo":"bar"}');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toMatch(/Missing required profile fields/i);

    const badString = parseImportedProfile('{"education":123}');
    expect(badString.ok).toBe(false);
    if (!badString.ok) expect(badString.error).toMatch(/Invalid field type for "education"/i);

    const badArray = parseImportedProfile('{"skills":[1,2]}');
    expect(badArray.ok).toBe(false);
    if (!badArray.ok) expect(badArray.error).toMatch(/Invalid field type for "skills"/i);

    const badLevel = parseImportedProfile('{"education":"BA","experienceLevel":"ninja"}');
    expect(badLevel.ok).toBe(false);
    if (!badLevel.ok) expect(badLevel.error).toMatch(/Invalid experienceLevel value/i);
  });
});

