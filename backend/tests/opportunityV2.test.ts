import mongoose from "mongoose";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { JobPostingModel, type JobPostingDoc } from "../src/models/JobPosting.js";
import {
  classifyOpportunityType,
  computeVerificationStatus,
  isExplicitlyIndiaEligible,
} from "../src/services/opportunityClassifier.js";

describe("Opportunity V2 classifier & India eligibility", () => {
  it("classifies internships, research roles, hackathons, fellowships, and entry-level roles", () => {
    expect(classifyOpportunityType("AI Research Intern", "", "AI Lab")).toBe("research_internship");
    expect(classifyOpportunityType("Research Assistant - Cybersecurity", "")).toBe(
      "research_assistant",
    );
    expect(classifyOpportunityType("Frontend Developer Intern", "")).toBe("internship");
    expect(classifyOpportunityType("National AI Hackathon 2026", "")).toBe("hackathon");
    expect(classifyOpportunityType("Graduate ML Fellowship", "")).toBe("fellowship");
    expect(classifyOpportunityType("Junior Software Engineer", "")).toBe("entry_level");
    expect(classifyOpportunityType("Software Engineer", "Full-time")).toBe("full_time");
  });

  it("detects explicit India eligibility without claiming restricted foreign roles", () => {
    expect(isExplicitlyIndiaEligible("Jaipur, Rajasthan", "onsite")).toBe(true);
    expect(isExplicitlyIndiaEligible("Bengaluru, India", "hybrid")).toBe(true);
    expect(isExplicitlyIndiaEligible("Remote - Global", "remote")).toBe(true);
    expect(isExplicitlyIndiaEligible("San Francisco, CA (US Only)", "remote")).toBe(false);
    expect(isExplicitlyIndiaEligible("London, UK", "onsite")).toBe(false);
  });

  it("computes verified, stale, expired, unverified, and unavailable states accurately", () => {
    const now = new Date("2026-12-26T10:00:00Z");
    const recent = new Date("2026-12-26T06:00:00Z");
    const old = new Date("2026-12-20T06:00:00Z");
    const pastDeadline = new Date("2026-12-25T00:00:00Z");

    expect(
      computeVerificationStatus({
        isActive: false,
        deadline: null,
        lastVerifiedAt: recent,
        lastSeenAt: recent,
        now,
      }),
    ).toBe("unavailable");
    expect(
      computeVerificationStatus({
        isActive: true,
        deadline: pastDeadline,
        lastVerifiedAt: recent,
        lastSeenAt: recent,
        now,
      }),
    ).toBe("expired");
    expect(
      computeVerificationStatus({
        isActive: true,
        deadline: null,
        lastVerifiedAt: null,
        lastSeenAt: recent,
        now,
      }),
    ).toBe("unverified");
    expect(
      computeVerificationStatus({
        isActive: true,
        deadline: null,
        lastVerifiedAt: old,
        lastSeenAt: old,
        now,
      }),
    ).toBe("stale");
    expect(
      computeVerificationStatus({
        isActive: true,
        deadline: null,
        lastVerifiedAt: recent,
        lastSeenAt: recent,
        now,
      }),
    ).toBe("verified");
  });
});

describe("Jobs API V2 filters (opportunityType, indiaOnly)", () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("filters by opportunityType and indiaOnly safely", async () => {
    const now = new Date();
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      provider: "ashby",
      externalId: "int-1",
      companyName: "ExampleLabs",
      boardId: "examplelabs",
      title: "ML Research Intern",
      opportunityType: "research_internship",
      descriptionText: "Work on ML systems",
      originalDescription: "Work on ML systems",
      descriptionHash: "h1",
      location: "Bengaluru, India",
      isIndiaEligible: true,
      workMode: "hybrid",
      employmentType: "Internship",
      department: "Research",
      industry: "AI",
      experienceRequirements: "Final-year B.Tech/M.Tech",
      eligibility: "",
      deadline: null,
      salary: null,
      originalUrl: "https://jobs.ashbyhq.com/examplelabs/int-1",
      publishedAt: now,
      fetchedAt: now,
      lastSeenAt: now,
      lastVerifiedAt: now,
      verificationStatus: "verified",
      isActive: true,
      linkedCareerRoleSlugs: ["ai-ml-engineer"],
      linkRationale: [],
      extractedSkills: ["Python"],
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
      }),
    })) as never);
    vi.spyOn(JobPostingModel, "countDocuments").mockImplementation((() => ({
      exec: async () => 1,
    })) as never);
    vi.spyOn(JobPostingModel, "distinct").mockImplementation((() => ({
      exec: async () => ["ExampleLabs"],
    })) as never);

    const res = await request(app).get(
      "/api/v1/jobs?opportunityType=research_internship&indiaOnly=true",
    );
    expect(res.status).toBe(200);
    expect(res.body.data.jobs[0].opportunityType).toBe("research_internship");
    expect(res.body.data.jobs[0].isIndiaEligible).toBe(true);
    expect(res.body.data.jobs[0].verificationStatus).toBe("verified");
  });
});

