import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import {
  mapSarvamErrorToHttp,
  parseSarvamJsonClean,
  postSarvamJson,
  SARVAM_CHAT_ENDPOINT,
} from "../src/services/sarvamClient.js";

describe("Sarvam HTTP error classification", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function mockStatus(status: number, body = "error") {
    const originalKey = env.SARVAM_API_KEY;
    (env as { SARVAM_API_KEY?: string }).SARVAM_API_KEY = "test-key-not-real";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(body, { status }));
    try {
      const res = await postSarvamJson(SARVAM_CHAT_ENDPOINT, { test: true }, 5000, 1);
      return { res, calls: fetchSpy.mock.calls.length };
    } finally {
      (env as { SARVAM_API_KEY?: string }).SARVAM_API_KEY = originalKey;
    }
  }

  it("classifies HTTP 402 as QUOTA_EXHAUSTED without retrying", async () => {
    const { res, calls } = await mockStatus(402, "insufficient_quota_error");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("QUOTA_EXHAUSTED");
    expect(calls).toBe(1);
    expect(mapSarvamErrorToHttp("QUOTA_EXHAUSTED").status).toBe(402);
  });

  it("classifies HTTP 429 as RATE_LIMITED without retrying", async () => {
    const { res, calls } = await mockStatus(429, "rate limit exceeded");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("RATE_LIMITED");
    expect(calls).toBe(1);
    expect(mapSarvamErrorToHttp("RATE_LIMITED").status).toBe(429);
  });

  it("classifies HTTP 401 and 403 as AUTH_ERROR without retrying", async () => {
    const r401 = await mockStatus(401, "unauthorized");
    vi.restoreAllMocks();
    const r403 = await mockStatus(403, "forbidden");
    expect(!r401.res.ok && r401.res.code).toBe("AUTH_ERROR");
    expect(r401.calls).toBe(1);
    expect(!r403.res.ok && r403.res.code).toBe("AUTH_ERROR");
    expect(r403.calls).toBe(1);
  });

  it("classifies HTTP 400 as BAD_REQUEST without retrying", async () => {
    const { res, calls } = await mockStatus(400, "invalid parameter");
    expect(!res.ok && res.code).toBe("BAD_REQUEST");
    expect(calls).toBe(1);
    expect(mapSarvamErrorToHttp("BAD_REQUEST").status).toBe(400);
  });

  it("classifies HTTP 500/502 as UPSTREAM_ERROR", async () => {
    const r500 = await mockStatus(500, "internal error");
    vi.restoreAllMocks();
    const r502 = await mockStatus(502, "bad gateway");
    expect(!r500.res.ok && r500.res.code).toBe("UPSTREAM_ERROR");
    expect(!r502.res.ok && r502.res.code).toBe("UPSTREAM_ERROR");
    expect(r502.calls).toBe(2); // transient status retries once
  });
});

describe("parseSarvamJsonClean", () => {
  it("parses raw JSON objects and arrays", () => {
    expect(parseSarvamJsonClean('{"summary":"ok"}')).toEqual({
      ok: true,
      data: { summary: "ok" },
    });
    expect(parseSarvamJsonClean('["a","b"]')).toEqual({
      ok: true,
      data: ["a", "b"],
    });
  });

  it("strips Markdown code fences and surrounding prose safely", () => {
    expect(parseSarvamJsonClean('```json\n{"strengths":["clarity"]}\n```')).toEqual({
      ok: true,
      data: { strengths: ["clarity"] },
    });
    expect(
      parseSarvamJsonClean('Here is your feedback:\n{"summary":"clear"}\nGood luck!'),
    ).toEqual({
      ok: true,
      data: { summary: "clear" },
    });
  });

  it("rejects empty or invalid JSON instead of returning success", () => {
    expect(parseSarvamJsonClean("   ")).toEqual({
      ok: false,
      code: "EMPTY_CONTENT",
    });
    expect(parseSarvamJsonClean("not json at all {broken")).toEqual({
      ok: false,
      code: "INVALID_AI_OUTPUT",
    });
  });
});

