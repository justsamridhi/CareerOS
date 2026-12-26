import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { CAREER_SEED_DATA } from "../src/data/careerSeedData.js";
import { CareerRoleModel, type CareerRoleDoc } from "../src/models/CareerRole.js";

function toMockDocs(): CareerRoleDoc[] {
  const now = new Date();
  return CAREER_SEED_DATA.map((item) => ({
    ...item,
    _id: new mongoose.Types.ObjectId(),
    createdAt: now,
    updatedAt: now,
  })) as unknown as CareerRoleDoc[];
}

function matchesFilter(doc: CareerRoleDoc, filter: Record<string, unknown>): boolean {
  if (filter.isActive !== undefined && doc.isActive !== filter.isActive) return false;
  if (filter.industry && doc.industry !== filter.industry) return false;
  if (filter.experienceLevel && doc.experienceLevel !== filter.experienceLevel) return false;
  if (filter.slug && doc.slug !== filter.slug) return false;

  if (Array.isArray(filter.$or)) {
    const anyMatch = filter.$or.some((clause) => {
      const record = clause as Record<string, RegExp>;
      if (record.title) return record.title.test(doc.title);
      if (record.industry) return record.industry.test(doc.industry);
      if (record.description) return record.description.test(doc.description);
      if (record.requiredSkills) {
        return doc.requiredSkills.some((s) => record.requiredSkills!.test(s));
      }
      return false;
    });
    if (!anyMatch) return false;
  }

  return true;
}

describe("Backend Careers API (/api/v1/careers)", () => {
  const app = createApp();
  let dataset: CareerRoleDoc[];

  beforeEach(() => {
    dataset = toMockDocs();

    vi.spyOn(CareerRoleModel, "find").mockImplementation(((filter: Record<string, unknown>) => {
      let rows = dataset.filter((d) => matchesFilter(d, filter));
      const chain = {
        sort: () => {
          rows = [...rows].sort((a, b) =>
            a.industry === b.industry
              ? a.title.localeCompare(b.title)
              : a.industry.localeCompare(b.industry),
          );
          return chain;
        },
        skip: (n: number) => {
          rows = rows.slice(n);
          return chain;
        },
        limit: (n: number) => {
          rows = rows.slice(0, n);
          return chain;
        },
        exec: async () => rows,
      };
      return chain;
    }) as never);

    vi.spyOn(CareerRoleModel, "countDocuments").mockImplementation(((
      filter: Record<string, unknown>,
    ) => ({
      exec: async () => dataset.filter((d) => matchesFilter(d, filter)).length,
    })) as never);

    vi.spyOn(CareerRoleModel, "distinct").mockImplementation((() => ({
      exec: async () => Array.from(new Set(dataset.map((d) => d.industry))),
    })) as never);

    vi.spyOn(CareerRoleModel, "findOne").mockImplementation(((filter: Record<string, unknown>) => ({
      exec: async () => dataset.find((d) => matchesFilter(d, filter)) ?? null,
    })) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists careers with pagination and distinct industries", async () => {
    const res = await request(app).get("/api/v1/careers?page=1&limit=5");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.careers).toHaveLength(5);
    expect(res.body.data.pagination.total).toBe(CAREER_SEED_DATA.length);
    expect(res.body.data.pagination.totalPages).toBe(Math.ceil(CAREER_SEED_DATA.length / 5));
    expect(res.body.data.industries).toContain("Healthcare");
    expect(res.body.data.industries).toContain("Skilled Trades");
  });

  it("filters careers by industry and search term", async () => {
    const industryRes = await request(app).get("/api/v1/careers?industry=Healthcare");
    expect(industryRes.status).toBe(200);
    expect(industryRes.body.data.careers.length).toBeGreaterThanOrEqual(2);
    expect(
      industryRes.body.data.careers.every((c: { industry: string }) => c.industry === "Healthcare"),
    ).toBe(true);

    const searchRes = await request(app).get("/api/v1/careers?search=nurse");
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.careers).toHaveLength(1);
    expect(searchRes.body.data.careers[0].slug).toBe("registered-nurse");
  });

  it("returns 400 on invalid query parameters", async () => {
    const res = await request(app).get("/api/v1/careers?limit=500");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns individual career details by slug and 404 when missing", async () => {
    const ok = await request(app).get("/api/v1/careers/electrical-technician");
    expect(ok.status).toBe(200);
    expect(ok.body.data.career.industry).toBe("Skilled Trades");

    const missing = await request(app).get("/api/v1/careers/non-existent-role");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("CAREER_NOT_FOUND");
  });
});

