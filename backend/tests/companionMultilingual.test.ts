import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { UserModel } from "../src/models/User.js";
import { getCompanionLanguageMatrix } from "../src/modules/companion/companion.config.js";
import * as sarvamLang from "../src/modules/speakflow/language/sarvamLanguage.service.js";
import { AUTH_COOKIE_NAME, signSessionToken } from "../src/utils/auth.js";

function makeCookie(userId: string): string {
  if (!env.JWT_SECRET) {
    (env as { JWT_SECRET?: string }).JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
  }
  const token = signSessionToken({ sub: userId, role: "student", tv: 0 });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe("Companion Multilingual Intelligence", () => {
  const app = createApp();
  const userId = new mongoose.Types.ObjectId().toString();
  const cookie = makeCookie(userId);

  beforeEach(() => {
    vi.restoreAllMocks();
    const now = new Date();
    vi.spyOn(UserModel, "findById").mockReturnValue({
      exec: async () => ({
        _id: new mongoose.Types.ObjectId(userId),
        fullName: "Test Student",
        email: "student@example.com",
        role: "student",
        profileCompleted: true,
        tokenVersion: 0,
        createdAt: now,
        updatedAt: now,
      }),
    } as never);
  });

  it("requires authentication on POST /api/v1/companion/translate", async () => {
    const res = await request(app)
      .post("/api/v1/companion/translate")
      .send({ text: "नमस्ते", targetLanguageCode: "en-IN" });
    expect(res.status).toBe(401);
  });

  it("preserves original text and routes conversational translation through mayura:v1", async () => {
    const spy = vi.spyOn(sarvamLang, "translateWithSarvam").mockResolvedValue({
      ok: true,
      translatedText: "Hello, let us practise your introduction.",
      model: "mayura:v1",
      detectedSource: "hi-IN",
    });

    const res = await request(app)
      .post("/api/v1/companion/translate")
      .set("Cookie", cookie)
      .send({
        text: "नमस्ते, आइए परिचय का अभ्यास करें।",
        sourceLanguageCode: "auto",
        targetLanguageCode: "en-IN",
        mode: "conversational",
      });

    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.body.data.originalText).toBe("नमस्ते, आइए परिचय का अभ्यास करें।");
    expect(res.body.data.translatedText).toContain("practise");
    expect(res.body.data.detectedSource).toBe("hi-IN");
    expect(res.body.data.model).toBe("mayura:v1");
  });

  it("propagates 402 QUOTA_EXHAUSTED cleanly from translation", async () => {
    vi.spyOn(sarvamLang, "translateWithSarvam").mockResolvedValue({
      ok: false,
      code: "QUOTA_EXHAUSTED",
    });

    const res = await request(app)
      .post("/api/v1/companion/translate")
      .set("Cookie", cookie)
      .send({
        text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ",
        sourceLanguageCode: "pa-IN",
        targetLanguageCode: "en-IN",
      });

    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe("QUOTA_EXHAUSTED");
  });

  it("covers all 11 intended Indian languages with explicit voice metadata", () => {
    const matrix = getCompanionLanguageMatrix();
    expect(matrix).toHaveLength(11);
    for (const entry of matrix) {
      expect(entry.sttSupported).toBe(true);
      expect(entry.chatSupported).toBe(true);
      expect(entry.ttsSupported).toBe(true);
      expect(entry.verifiedVoiceId).toBeTruthy();
    }
  });
});
