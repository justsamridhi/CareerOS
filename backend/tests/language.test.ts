import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import {
  LanguagePreferenceModel,
  type LanguagePreferenceDoc,
} from "../src/modules/speakflow/language/language.models.js";
import {
  getLanguageEntry,
  isCapabilitySupported,
  LANGUAGE_REGISTRY,
} from "../src/modules/speakflow/language/language.registry.js";
import { UserModel, type UserDoc } from "../src/models/User.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

describe("SpeakFlow Language Registry & API", () => {
  const app = createApp();

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
    env.SARVAM_API_KEY = "mock-key-never-logged";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("includes all 11 end-to-end languages with accurate capability flags", () => {
    expect(LANGUAGE_REGISTRY).toHaveLength(11);
    const hindi = getLanguageEntry("hi-IN");
    expect(hindi?.nativeName).toBe("हिन्दी");
    expect(isCapabilitySupported("hi-IN", "transliterate")).toBe(true);
    expect(isCapabilitySupported("en-IN", "transliterate")).toBe(false);
    expect(isCapabilitySupported("xx-XX", "chat")).toBe(false);
  });

  it("serves public registry and requires auth on preferences/translate", async () => {
    const pubRes = await request(app).get("/api/v1/speakflow/languages");
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.languages).toHaveLength(11);

    expect((await request(app).get("/api/v1/speakflow/language/preferences")).status).toBe(401);
    expect(
      (
        await request(app)
          .post("/api/v1/speakflow/language/translate")
          .send({ text: "Hello", targetLanguageCode: "hi-IN" })
      ).status,
    ).toBe(401);
  });

  it("persists user preferences and translates text using mocked Sarvam Mayura", async () => {
    const userId = new mongoose.Types.ObjectId();
    const userDoc = {
      _id: userId,
      fullName: "Lang User",
      email: "lang@example.com",
      role: "student",
      profileCompleted: true,
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as UserDoc;

    const token = signSessionToken({ sub: userId.toString(), role: "student", tv: 0 });
    vi.spyOn(UserModel, "findById").mockImplementation((() => ({
      exec: async () => userDoc,
    })) as never);

    const savedPref = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      uiLanguage: "en-IN",
      preferredLanguage: "hi-IN",
      preferredPracticeLanguage: "hi-IN",
      preferredInputScript: "codemix",
      preferredOutputScript: "roman",
      codeMixEnabled: true,
      autoDetectEnabled: false,
      speechOutputEnabled: false,
      preferredVoice: "kavya_hi_conversational",
      updatedAt: new Date(),
    } as unknown as LanguagePreferenceDoc;

    vi.spyOn(LanguagePreferenceModel, "findOneAndUpdate").mockImplementation((() => ({
      exec: async () => savedPref,
    })) as never);

    const putRes = await request(app)
      .put("/api/v1/speakflow/language/preferences")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({
        preferredPracticeLanguage: "hi-IN",
        preferredInputScript: "codemix",
        preferredOutputScript: "roman",
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.preferences.preferredPracticeLanguage).toBe("hi-IN");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ translated_text: "नमस्ते", source_language_code: "en-IN" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const transRes = await request(app)
      .post("/api/v1/speakflow/language/translate")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ text: "Hello", targetLanguageCode: "hi-IN", mode: "conversational" });
    expect(transRes.status).toBe(200);
    expect(transRes.body.data.translatedText).toBe("नमस्ते");
    expect(transRes.body.data.model).toBe("mayura:v1");

    // Transliteration works independently of translation
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ transliterated_text: "Namaste" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const tlRes = await request(app)
      .post("/api/v1/speakflow/language/transliterate")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({ text: "नमस्ते", sourceLanguageCode: "hi-IN", targetLanguageCode: "en-IN" });
    expect(tlRes.status).toBe(200);
    expect(tlRes.body.data.transliteratedText).toBe("Namaste");

    // Batch STT init -> upload-files -> PUT presigned -> start
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ job_id: "batch-1", job_state: "Accepted" }), { status: 202 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            upload_urls: {
              "long.webm": { file_url: "https://example.blob.core.windows.net/c/long.webm?sas=1" },
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response("", { status: 201 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ job_id: "batch-1", job_state: "Running" }), { status: 200 }),
      );

    const batchRes = await request(app)
      .post("/api/v1/speakflow/language/speech-to-text/batch")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`)
      .send({
        audioBase64: Buffer.from("fake-audio-payload-123456").toString("base64"),
        fileName: "long.webm",
        mimeType: "audio/webm",
        mode: "verbatim",
      });
    expect(batchRes.status).toBe(202);
    expect(batchRes.body.data.jobId).toBe("batch-1");
    expect(batchRes.body.data.state).toBe("Running");
  });
});

