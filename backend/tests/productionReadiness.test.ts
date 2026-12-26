import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("Production readiness checks", () => {
  const app = createApp();

  it("returns HTTP 503 on /api/v1/health when database is not connected", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe("degraded");
    expect(res.body.data.database).toBe("disconnected");
  });

  it("enforces 1MB JSON limit on normal routes with clean 413 JSON", async () => {
    const huge = "a".repeat(1_200_000);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send({ email: "test@example.com", password: huge });

    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("keeps unrelated RepoLens and SpeakFlow routes at the 1MB global limit", async () => {
    const over1mb = "c".repeat(1_200_000);

    const repolensSpeak = await request(app)
      .post("/api/v1/repolens/speak")
      .set("Content-Type", "application/json")
      .send({ text: over1mb, language: "en-IN" });
    expect(repolensSpeak.status).toBe(413);

    const speakflowTts = await request(app)
      .post("/api/v1/speakflow/tts")
      .set("Content-Type", "application/json")
      .send({ text: over1mb, language: "en-IN" });
    expect(speakflowTts.status).toBe(413);
  });

  it("accepts >1MB JSON payloads on both RepoLens audio endpoints", async () => {
    const audioPayload = "b".repeat(2_000_000);

    const answerRes = await request(app)
      .post("/api/v1/repolens/analyses/000000000000000000000001/answer")
      .set("Content-Type", "application/json")
      .send({ questionIndex: 0, audioBase64: audioPayload });
    expect(answerRes.status).not.toBe(413);

    const pitchRes = await request(app)
      .post("/api/v1/repolens/analyses/000000000000000000000001/pitch-feedback")
      .set("Content-Type", "application/json")
      .send({ mode: "30s", audioBase64: audioPayload });
    expect(pitchRes.status).not.toBe(413);
  });

  it("accepts large multi-chunk audio JSON payloads on SpeakFlow transcribe endpoint", async () => {
    const audioPayload = "d".repeat(5_000_000);
    const res = await request(app)
      .post("/api/v1/speakflow/sessions/000000000000000000000001/transcribe")
      .set("Content-Type", "application/json")
      .send({
        durationSeconds: 30,
        consentGiven: true,
        chunks: [
          {
            audioBase64: audioPayload,
            fileName: "chunk.wav",
            mimeType: "audio/wav",
            offsetSeconds: 0,
          },
        ],
      });
    expect(res.status).not.toBe(413);
  });

  it("does not invoke sweepOrphanedRepoJobs during server startup", () => {
    const serverSrc = readFileSync(resolve(process.cwd(), "src/server.ts"), "utf8");
    expect(serverSrc).not.toContain("sweepOrphanedRepoJobs");
  });
});
