import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { CareerRoleModel, type CareerRoleDoc } from "../src/models/CareerRole.js";
import {
  evaluateExperienceCompatibility,
  runRoleMatch,
  validateResumeUpload,
} from "../src/services/roleMatchService.js";
import {
  evaluateSkillGroup,
  normalizeSkillList,
} from "../src/utils/skillNormalization.js";

function makeRole(overrides: Partial<CareerRoleDoc>): CareerRoleDoc {
  const now = new Date();
  return {
    _id: new mongoose.Types.ObjectId(),
    slug: "test-role",
    title: "Test Role",
    industry: "Technology",
    description: "Build web applications.",
    responsibilities: ["Write code"],
    requiredSkills: ["React", "TypeScript", "Node.js", "PostgreSQL"],
    mustHaveSkills: ["React", "TypeScript"],
    niceToHaveSkills: ["Node.js", "PostgreSQL"],
    competencies: ["Problem solving"],
    experienceLevel: "entry",
    minYearsExperience: 0,
    workEnvironment: "Remote",
    workMode: "remote",
    typicalRoles: ["Developer"],
    dayInLife: "Build features.",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as CareerRoleDoc;
}

describe("Role Match normalization & transferable skills", () => {
  it("normalizes aliases without double counting", () => {
    const normalized = normalizeSkillList([
      "ReactJS",
      "react.js",
      "React",
      "NodeJS",
      "Postgres",
      "JS",
      "TS",
    ]);
    expect(normalized).toEqual(["React", "Node.js", "PostgreSQL", "JavaScript", "TypeScript"]);
  });

  it("identifies transferable skills without treating them as exact matches", () => {
    const breakdown = evaluateSkillGroup(
      ["Vue.js", "MySQL", "JavaScript"],
      ["React", "PostgreSQL", "TypeScript", "Docker"],
    );
    expect(breakdown.exactMatches).toEqual([]);
    expect(breakdown.transferableMatches).toEqual([
      { targetSkill: "React", viaCandidateSkill: "Vue.js" },
      { targetSkill: "PostgreSQL", viaCandidateSkill: "MySQL" },
      { targetSkill: "TypeScript", viaCandidateSkill: "JavaScript" },
    ]);
    expect(breakdown.missingSkills).toEqual(["Docker"]);
  });

  it("distinguishes unknown experience from zero experience and penalizes seniority mismatch", () => {
    const unknown = evaluateExperienceCompatibility("unknown", null, "senior", 5);
    expect(unknown.majorMismatch).toBe(false);
    expect(unknown.note).toMatch(/not specified/i);

    const freshForSenior = evaluateExperienceCompatibility("entry", 0, "senior", 5);
    expect(freshForSenior.majorMismatch).toBe(true);
    expect(freshForSenior.score).toBeLessThan(0.5);
  });
});

describe("Resume upload validation", () => {
  it("accepts valid PDF and DOCX signatures", () => {
    const pdfBuf = Buffer.from("%PDF-1.7\n1 0 obj<<>>endobj\n", "latin1");
    expect(
      validateResumeUpload({
        fileName: "resume.pdf",
        mimeType: "application/pdf",
        sizeBytes: pdfBuf.length,
        base64Content: pdfBuf.toString("base64"),
      }).kind,
    ).toBe("pdf");

    const docxBuf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(
      validateResumeUpload({
        fileName: "resume.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: docxBuf.length,
        base64Content: docxBuf.toString("base64"),
      }).kind,
    ).toBe("docx");
  });

  it("rejects zero-byte, oversized, spoofed, password-protected, and unsupported files", () => {
    expect(() =>
      validateResumeUpload({
        fileName: "empty.pdf",
        mimeType: "application/pdf",
        sizeBytes: 0,
      }),
    ).toThrow(/empty/i);

    expect(() =>
      validateResumeUpload({
        fileName: "huge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 6 * 1024 * 1024,
      }),
    ).toThrow(/5 MB/i);

    expect(() =>
      validateResumeUpload({
        fileName: "malware.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        base64Content: Buffer.from("MZ-not-a-pdf").toString("base64"),
      }),
    ).toThrow(/signature/i);

    expect(() =>
      validateResumeUpload({
        fileName: "locked.pdf",
        mimeType: "application/pdf",
        sizeBytes: 40,
        base64Content: Buffer.from("%PDF-1.7 /Encrypt true").toString("base64"),
      }),
    ).toThrow(/Password-protected/i);

    expect(() =>
      validateResumeUpload({
        fileName: "script.exe",
        mimeType: "application/octet-stream",
        sizeBytes: 10,
      }),
    ).toThrow(/PDF and DOCX/i);
  });
});

describe("Role Match engine & public API routes", () => {
  const app = createApp();
  const originalKey = env.SARVAM_API_KEY;

  beforeEach(() => {
    env.SARVAM_API_KEY = undefined;
  });

  afterEach(() => {
    env.SARVAM_API_KEY = originalKey;
    vi.restoreAllMocks();
  });

  it("excludes inactive roles, prevents Strong Fit on missing must-haves or senior mismatch, and falls back gracefully", async () => {
    const roles = [
      makeRole({
        slug: "inactive-role",
        title: "Inactive Role",
        isActive: false,
      }),
      makeRole({
        slug: "junior-frontend",
        title: "Junior Frontend Developer",
        experienceLevel: "entry",
        minYearsExperience: 0,
        mustHaveSkills: ["React", "TypeScript"],
        niceToHaveSkills: ["CSS"],
      }),
      makeRole({
        slug: "senior-architect",
        title: "Senior Architect",
        experienceLevel: "senior",
        minYearsExperience: 6,
        mustHaveSkills: ["React", "TypeScript"],
        niceToHaveSkills: ["Node.js"],
      }),
      makeRole({
        slug: "data-scientist",
        title: "Data Scientist",
        experienceLevel: "entry",
        mustHaveSkills: ["Python", "SQL", "Statistics"],
        niceToHaveSkills: ["Machine Learning"],
      }),
    ];

    const res = await runRoleMatch({
      candidate: {
        skills: ["ReactJS", "TS", "CSS"],
        experienceLevel: "entry",
        yearsExperience: 0,
      },
      activeRoles: roles,
      useEmbeddings: false,
    });

    expect(res.embeddingUsed).toBe(false);
    expect(res.notice).toMatch(/structured evidence-based skill and experience matching/i);
    expect(res.results.find((r) => r.slug === "inactive-role")).toBeUndefined();

    const junior = res.results.find((r) => r.slug === "junior-frontend")!;
    expect(junior.fitTier).toBe("Strong Fit");
    expect(junior.skillsYouBring).toEqual(["React", "TypeScript", "CSS"]);

    const senior = res.results.find((r) => r.slug === "senior-architect");
    expect(res.categories.strongMatches.find((r) => r.slug === "senior-architect")).toBeUndefined();
    if (senior) {
      expect(senior.fitTier).not.toBe("Strong Fit");
    }

    const ds = res.results.find((r) => r.slug === "data-scientist");
    expect(res.categories.strongMatches.find((r) => r.slug === "data-scientist")).toBeUndefined();
    if (ds) {
      expect(ds.fitTier).not.toBe("Strong Fit");
      expect(ds.importantGaps).toEqual(["Python", "SQL", "Statistics"]);
    }
  });

  it("supports guest POST /api/v1/careers/role-match, /refine, and /skill-suggestions", async () => {
    const mockRoles = [
      makeRole({
        slug: "frontend-dev",
        title: "Frontend Developer",
        requiredSkills: ["React", "TypeScript", "CSS"],
        mustHaveSkills: ["React", "TypeScript"],
        niceToHaveSkills: ["CSS"],
      }),
    ];

    vi.spyOn(CareerRoleModel, "find").mockImplementation((() => ({
      select: () => ({ exec: async () => mockRoles }),
      exec: async () => mockRoles,
    })) as never);

    const suggRes = await request(app).get("/api/v1/careers/skill-suggestions");
    expect(suggRes.status).toBe(200);
    expect(suggRes.body.data.skills).toContain("React");

    // Declared-only skills missing nice-to-have CSS score 0.6375 (< 0.68), so Good Fit (not Strong Fit)
    const matchRes = await request(app)
      .post("/api/v1/careers/role-match")
      .send({ skills: ["ReactJS", "TS"], experienceLevel: "entry", yearsExperience: 0 });
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.ephemeralSessionId).toBeTruthy();
    expect(matchRes.body.data.results[0].slug).toBe("frontend-dev");
    expect(matchRes.body.data.results[0].fitTier).toBe("Good Fit");

    // With demonstrated resume/project evidence for the same skills, score is 0.80 (>= 0.68) -> Strong Fit
    const evidencedRes = await request(app)
      .post("/api/v1/careers/role-match")
      .send({
        skills: ["ReactJS", "TS"],
        skillEvidence: [
          { skill: "ReactJS", source: "project" },
          { skill: "TS", source: "resume" },
        ],
        experienceLevel: "entry",
        yearsExperience: 0,
      });
    expect(evidencedRes.status).toBe(200);
    expect(evidencedRes.body.data.results[0].fitTier).toBe("Strong Fit");
    expect(evidencedRes.body.data.categories.strongMatches[0].slug).toBe("frontend-dev");

    const refineRes = await request(app)
      .post("/api/v1/careers/role-match/refine")
      .send({ skills: [], experienceLevel: "entry", yearsExperience: 0 });
    expect(refineRes.status).toBe(200);
    expect(refineRes.body.data.results[0].fitTier).not.toBe("Strong Fit");
  });

  it("never lets design interests override demonstrated coding skills (and vice versa)", async () => {
    const roles = [
      makeRole({
        slug: "software-engineer",
        title: "Software Engineer",
        industry: "Technology",
        description: "Build backend and web software systems.",
        requiredSkills: ["Python", "JavaScript", "React", "Node.js"],
        mustHaveSkills: ["Python", "JavaScript", "React"],
        niceToHaveSkills: ["Node.js"],
      }),
      makeRole({
        slug: "ui-ux-designer",
        title: "UI/UX Designer",
        industry: "Design",
        description: "Craft visual interfaces, wireframes, and graphic design systems.",
        requiredSkills: ["Figma", "Wireframing", "User Research"],
        mustHaveSkills: ["Figma", "Wireframing", "User Research"],
        niceToHaveSkills: [],
      }),
    ];

    // Software engineer with design interests
    const devRes = await runRoleMatch({
      candidate: {
        skills: ["Python", "JavaScript", "React", "Node.js"],
        skillEvidence: [
          { skill: "Python", source: "project" },
          { skill: "JavaScript", source: "project" },
          { skill: "React", source: "resume" },
          { skill: "Node.js", source: "resume" },
        ],
        experienceLevel: "entry",
        yearsExperience: 1,
        interests: ["Graphic design", "UI design"],
      },
      activeRoles: roles,
      useEmbeddings: false,
    });

    expect(devRes.categories.strongMatches.map((r) => r.slug)).toContain("software-engineer");
    expect(devRes.categories.strongMatches.map((r) => r.slug)).not.toContain("ui-ux-designer");
    expect(devRes.categories.exploratoryCareers.map((r) => r.slug)).toContain("ui-ux-designer");
    expect(devRes.categories.strongMatches[0]!.skillEvidenceUsed[0]!.source).toBe("project");

    // Beginner with interests only and no skills
    const beginnerRes = await runRoleMatch({
      candidate: {
        skills: [],
        experienceLevel: "beginner",
        yearsExperience: 0,
        interests: ["Design", "Visual"],
      },
      activeRoles: roles,
      useEmbeddings: false,
    });
    expect(beginnerRes.categories.strongMatches).toEqual([]);
    expect(beginnerRes.categories.exploratoryCareers.map((r) => r.slug)).toContain("ui-ux-designer");
  });
});

