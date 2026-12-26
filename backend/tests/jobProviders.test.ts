import mongoose from "mongoose";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { JobBoardConfig } from "../src/config/jobBoards.js";
import { CareerRoleModel, type CareerRoleDoc } from "../src/models/CareerRole.js";
import { JobPostingModel, type JobPostingDoc } from "../src/models/JobPosting.js";
import { validateAndGroundExtraction } from "../src/services/jdExtractor.js";
import {
  fetchGreenhouseBoard,
  normalizeGreenhouseJobs,
} from "../src/services/jobProviders/greenhouseAdapter.js";
import { normalizeLeverJobs } from "../src/services/jobProviders/leverAdapter.js";
import { normalizeAshbyJobs } from "../src/services/jobProviders/ashbyAdapter.js";
import { linkPostingToCareerRoles } from "../src/services/jobSyncService.js";
import { htmlToSafeText } from "../src/utils/safeText.js";

const SAMPLE_BOARD: JobBoardConfig = {
  companyName: "ExampleCo",
  provider: "greenhouse",
  boardId: "exampleco",
  website: "https://example.com",
  industry: "Technology",
  active: true,
};

describe("Job description safe text & provider adapters", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("strips scripts and HTML tags into safe plain text", () => {
    const clean = htmlToSafeText(
      "<div><script>alert('xss')</script><p>Build APIs &amp; UIs</p><li>TypeScript</li></div>",
    );
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("alert(");
    expect(clean).toContain("Build APIs & UIs");
    expect(clean).toContain("• TypeScript");
  });

  it("normalizes Greenhouse, Lever, and Ashby responses without inventing work modes", () => {
    const gh = normalizeGreenhouseJobs(SAMPLE_BOARD, {
      jobs: [
        {
          id: 101,
          title: "Software Engineer",
          content: "<p>Use TypeScript and REST APIs.</p>",
          absolute_url: "https://boards.greenhouse.io/exampleco/jobs/101",
          location: { name: "Remote - India" },
          departments: [{ name: "Engineering" }],
        },
      ],
    });
    expect(gh).toHaveLength(1);
    expect(gh[0]!.workMode).toBe("remote");
    expect(gh[0]!.externalId).toBe("101");

    const lv = normalizeLeverJobs(
      { ...SAMPLE_BOARD, provider: "lever" },
      [
        {
          id: "lv-1",
          text: "Backend Engineer",
          hostedUrl: "https://jobs.lever.co/exampleco/lv-1",
          descriptionPlain: "Node.js and PostgreSQL",
          categories: { location: "Bengaluru", commitment: "Full-time" },
        },
      ],
    );
    expect(lv).toHaveLength(1);
    expect(lv[0]!.workMode).toBe("not_stated");

    const ash = normalizeAshbyJobs(
      { ...SAMPLE_BOARD, provider: "ashby" },
      {
        jobs: [
          {
            id: "ash-1",
            title: "Product Designer",
            jobUrl: "https://jobs.ashbyhq.com/exampleco/ash-1",
            descriptionPlain: "Figma and UX research",
            location: "London",
            isRemote: true,
          },
        ],
      },
    );
    expect(ash).toHaveLength(1);
    expect(ash[0]!.workMode).toBe("remote");
  });

  it("handles invalid response shapes, rate limits, and timeouts gracefully", async () => {
    expect(() => normalizeGreenhouseJobs(SAMPLE_BOARD, { bad: true })).toThrow();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("", { status: 429 }));
    const rl = await fetchGreenhouseBoard(SAMPLE_BOARD);
    expect(rl.ok).toBe(false);
    expect(rl.errorCode).toBe("RATE_LIMITED");

    const timeoutErr = new Error("Aborted");
    timeoutErr.name = "AbortError";
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(timeoutErr);
    const to = await fetchGreenhouseBoard(SAMPLE_BOARD);
    expect(to.ok).toBe(false);
    expect(to.errorCode).toBe("TIMEOUT");
  });

  it("grounds extracted JD skills strictly against source text", () => {
    const grounded = validateAndGroundExtraction(
      JSON.stringify({
        requiredSkills: ["TypeScript", "InventedQuantumSkill"],
        preferredSkills: ["PostgreSQL", "FakeFramework"],
        responsibilities: ["Build REST APIs"],
        experienceRequirements: "2+ years",
        educationRequirements: "",
      }),
      "We are looking for a developer using TypeScript and PostgreSQL to build REST APIs.",
    );
    expect(grounded.requiredSkills).toEqual(["TypeScript"]);
    expect(grounded.preferredSkills).toEqual(["PostgreSQL"]);
  });

  it("links matching postings to active roles and ignores unrelated titles", () => {
    const roles = [
      {
        slug: "software-engineer",
        title: "Software Engineer",
        typicalRoles: ["Backend Developer"],
        requiredSkills: ["TypeScript", "REST APIs", "Git"],
        isActive: true,
      },
    ] as unknown as CareerRoleDoc[];

    const match = linkPostingToCareerRoles(
      { title: "Senior Software Engineer", descriptionText: "TypeScript and REST APIs" },
      roles,
    );
    expect(match.slugs).toEqual(["software-engineer"]);

    const unrelated = linkPostingToCareerRoles(
      { title: "Office Facilities Coordinator", descriptionText: "Manage building keys." },
      roles,
    );
    expect(unrelated.slugs).toEqual([]);
  });
});

describe("Public Jobs API (/api/v1/jobs and /api/v1/careers/:slug/jobs)", () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists active postings with facets and handles empty career job lists honestly", async () => {
    const now = new Date();
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      provider: "greenhouse",
      externalId: "101",
      companyName: "ExampleCo",
      boardId: "exampleco",
      title: "Software Engineer",
      descriptionText: "TypeScript and REST APIs",
      originalDescription: "<p>TypeScript and REST APIs</p>",
      descriptionHash: "abc",
      location: "Remote",
      workMode: "remote",
      employmentType: "Full-time",
      department: "Engineering",
      industry: "Technology",
      experienceRequirements: "",
      salary: null,
      originalUrl: "https://boards.greenhouse.io/exampleco/jobs/101",
      publishedAt: now,
      fetchedAt: now,
      lastSeenAt: now,
      isActive: true,
      linkedCareerRoleSlugs: ["software-engineer"],
      linkRationale: ["Exact title match"],
      extractedSkills: ["TypeScript"],
      extractedPreferredSkills: [],
      extractedResponsibilities: [],
      extractedExperience: "",
      extractedEducation: "",
      extractionStatus: "completed",
      extractionModel: "sarvam-105b",
      extractionVersion: "1.0",
      extractedAt: now,
      createdAt: now,
      updatedAt: now,
    } as unknown as JobPostingDoc;

    vi.spyOn(JobPostingModel, "find").mockImplementation((() => ({
      sort: () => ({
        skip: () => ({ limit: () => ({ exec: async () => [doc] }) }),
        limit: () => ({ exec: async () => [] }),
      }),
    })) as never);
    vi.spyOn(JobPostingModel, "countDocuments").mockImplementation((() => ({
      exec: async () => 1,
    })) as never);
    vi.spyOn(JobPostingModel, "distinct").mockImplementation((() => ({
      exec: async () => ["ExampleCo"],
    })) as never);

    const listRes = await request(app).get("/api/v1/jobs?workMode=remote");
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.jobs).toHaveLength(1);
    expect(listRes.body.data.jobs[0].companyName).toBe("ExampleCo");

    vi.spyOn(CareerRoleModel, "findOne").mockImplementation((() => ({
      exec: async () => ({ slug: "registered-nurse", title: "Registered Nurse", isActive: true }),
    })) as never);

    const careerJobsRes = await request(app).get("/api/v1/careers/registered-nurse/jobs");
    expect(careerJobsRes.status).toBe(200);
    expect(careerJobsRes.body.data.jobs).toEqual([]);
    expect(careerJobsRes.body.data.emptyMessage).toBe("No live job description found.");
  });
});

