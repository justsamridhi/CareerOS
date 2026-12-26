import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import { postSarvamJson, SARVAM_CHAT_ENDPOINT } from "../src/services/sarvamClient.js";
import { parseDocumentWithSarvam } from "../src/services/sarvamDocAi.js";
import { fetchEmbeddings } from "../src/services/sarvamEmbeddings.js";

describe("Sarvam centralized client, embeddings, and Document AI", () => {
  beforeAll(() => {
    env.SARVAM_API_KEY = "mock-sarvam-key-never-logged";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries once on transient 503 and does not retry on 429", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const okRes = await postSarvamJson<{ ok: boolean }>(SARVAM_CHAT_ENDPOINT, { model: "test" }, 5000, 1);
    expect(okRes.ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    fetchSpy.mockClear();
    fetchSpy.mockResolvedValueOnce(new Response("", { status: 429 }));
    const rlRes = await postSarvamJson(SARVAM_CHAT_ENDPOINT, { model: "test" }, 5000, 1);
    expect(rlRes.ok).toBe(false);
    if (!rlRes.ok) expect(rlRes.code).toBe("RATE_LIMITED");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("orders embedding vectors by index and rejects mismatched dimensions", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { index: 1, embedding: [0, 1] },
            { index: 0, embedding: [1, 0] },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const ordered = await fetchEmbeddings(["first", "second"]);
    expect(ordered).toEqual([
      [1, 0],
      [0, 1],
    ]);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { index: 0, embedding: [1, 0] },
            { index: 1, embedding: [0, 1, 0] },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const mismatched = await fetchEmbeddings(["first", "second"]);
    expect(mismatched).toBeNull();
  });

  it("runs async Document AI submit -> poll -> results lifecycle and handles failure", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ job_id: "job-123" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "running" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "completed" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            pages: [{ blocks: [{ text: "TypeScript and React Developer" }] }],
          }),
          { status: 200 },
        ),
      );

    const parsed = await parseDocumentWithSarvam({
      buffer: Buffer.from("%PDF-1.7 test"),
      fileName: "sample.pdf",
      mimeType: "application/pdf",
      pollIntervalMs: 0,
      maxPolls: 3,
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.jobId).toBe("job-123");
      expect(parsed.extractedText).toBe("TypeScript and React Developer");
    }

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ job_id: "job-fail" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "failed" }), { status: 200 }),
      );

    const failed = await parseDocumentWithSarvam({
      buffer: Buffer.from("%PDF-1.7 test"),
      fileName: "bad.pdf",
      mimeType: "application/pdf",
      pollIntervalMs: 0,
      maxPolls: 2,
    });
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.code).toBe("JOB_FAILED");
  });
});

