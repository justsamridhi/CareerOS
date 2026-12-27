import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companionApi, type CompanionLanguageCapability, type CompanionSession } from "../../services/companionApi";
import { CompanionDrawer } from "./CompanionDrawer";

const TEST_LANGUAGES: CompanionLanguageCapability[] = [
  { code: "en-IN", displayName: "English", nativeName: "English", nativeScript: "Latin", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "simran_en_customer", verifiedVoiceLabel: "Simran", ttsFallbackNote: null },
  { code: "hi-IN", displayName: "Hindi", nativeName: "हिन्दी", nativeScript: "Devanagari", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: null },
  { code: "bn-IN", displayName: "Bengali", nativeName: "বাংলা", nativeScript: "Bengali", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "gu-IN", displayName: "Gujarati", nativeName: "ગુજરાતી", nativeScript: "Gujarati", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "kn-IN", displayName: "Kannada", nativeName: "ಕನ್ನಡ", nativeScript: "Kannada", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "ml-IN", displayName: "Malayalam", nativeName: "മലയാളം", nativeScript: "Malayalam", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "mr-IN", displayName: "Marathi", nativeName: "मराठी", nativeScript: "Devanagari", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "od-IN", displayName: "Odia", nativeName: "ଓଡ଼ିଆ", nativeScript: "Odia", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "pa-IN", displayName: "Punjabi", nativeName: "ਪੰਜਾਬੀ", nativeScript: "Gurmukhi", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "ta-IN", displayName: "Tamil", nativeName: "தமிழ்", nativeScript: "Tamil", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
  { code: "te-IN", displayName: "Telugu", nativeName: "తెలుగు", nativeScript: "Telugu", sttSupported: true, chatSupported: true, ttsSupported: false, ttsVerified: false, ttsVoiceSource: "none", verifiedVoiceId: null, verifiedVoiceLabel: null, ttsFallbackNote: "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language." },
];

const TEST_USAGE = {
  dailyLimitEnforced: false,
  sessionsUsedToday: 0,
  maxTurnsPerSession: 6,
  maxSessionDurationMinutes: 10,
  maxAudioDurationSeconds: 30,
};

const TEST_LIMITS = {
  dailySessionLimitEnabled: false,
  maxTurnsPerSession: 6,
  maxSessionDurationMinutes: 10,
  maxMessageChars: 1500,
  maxContextHistoryTurns: 10,
  maxAudioDurationSeconds: 30,
  maxAudioJsonLimit: "8mb",
  maxTtsChars: 2500,
  maxStoredMessages: 24,
};

function renderDrawer() {
  return render(
    <MemoryRouter>
      <CompanionDrawer />
    </MemoryRouter>,
  );
}

describe("CompanionDrawer", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("loads all 11 languages from backend and shows honest text-only notice for unverified TTS", async () => {
    vi.spyOn(companionApi, "getLanguages").mockResolvedValue({
      ok: true,
      data: { languages: TEST_LANGUAGES, limits: TEST_LIMITS },
    });
    vi.spyOn(companionApi, "getUsage").mockResolvedValue({
      ok: true,
      data: { usage: TEST_USAGE },
    });
    vi.spyOn(companionApi, "listSessions").mockResolvedValue({
      ok: true,
      data: { sessions: [] },
    });

    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /open careeros ai companion/i }));

    const select = await screen.findByLabelText(/practice language/i);
    expect(select.querySelectorAll("option")).toHaveLength(11);

    fireEvent.change(select, { target: { value: "bn-IN" } });
    expect(
      await screen.findByText(/awaiting a verified Bulbul v4 Flash voice ID/i),
    ).toBeInTheDocument();
  });

  it("creates a real session and exchanges a message via the backend API", async () => {
    const newSession: CompanionSession = {
      id: "507f1f77bcf86cd799439011",
      task: "self_intro",
      languageCode: "en-IN",
      detectedLanguages: [],
      status: "active",
      turnCount: 0,
      maxTurns: 6,
      startedAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 600_000).toISOString(),
      ttsSupported: true,
      ttsVerified: true,
      ttsVoiceSource: "native_persona",
      ttsFallbackNote: null,
      messages: [],
      feedback: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const repliedSession: CompanionSession = {
      ...newSession,
      turnCount: 1,
      messages: [
        { role: "user", content: "Hi, I am a CS student.", inputMode: "text", detectedLanguage: null, createdAt: new Date().toISOString() },
        { role: "assistant", content: "Welcome! Tell me about one project you built.", inputMode: "text", detectedLanguage: null, createdAt: new Date().toISOString() },
      ],
    };

    vi.spyOn(companionApi, "getLanguages").mockResolvedValue({
      ok: true,
      data: { languages: TEST_LANGUAGES, limits: TEST_LIMITS },
    });
    vi.spyOn(companionApi, "getUsage").mockResolvedValue({
      ok: true,
      data: { usage: TEST_USAGE },
    });
    vi.spyOn(companionApi, "listSessions").mockResolvedValue({
      ok: true,
      data: { sessions: [] },
    });
    vi.spyOn(companionApi, "createSession").mockResolvedValue({
      ok: true,
      data: { session: newSession, usage: { ...TEST_USAGE, sessionsUsedToday: 1 } },
    });
    vi.spyOn(companionApi, "sendMessage").mockResolvedValue({
      ok: true,
      data: {
        session: repliedSession,
        reply: "Welcome! Tell me about one project you built.",
        model: "sarvam-105b-conversations",
        usage: { ...TEST_USAGE, sessionsUsedToday: 1 },
      },
    });

    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /open careeros ai companion/i }));
    fireEvent.click(await screen.findByText("Self-Introduction"));

    const input = await screen.findByPlaceholderText(/type your answer/i);
    fireEvent.change(input, { target: { value: "Hi, I am a CS student." } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText("Welcome! Tell me about one project you built.")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /listen to reply/i })).toBeInTheDocument();
  });

  it("shows an actionable error and retry button when bootstrap fails", async () => {
    vi.spyOn(companionApi, "getLanguages").mockResolvedValue({
      ok: false,
      code: "BACKEND_UNAVAILABLE",
      message: "The server is temporarily unavailable.",
      status: 503,
    });
    vi.spyOn(companionApi, "getUsage").mockResolvedValue({
      ok: true,
      data: { usage: TEST_USAGE },
    });
    vi.spyOn(companionApi, "listSessions").mockResolvedValue({
      ok: true,
      data: { sessions: [] },
    });

    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /open careeros ai companion/i }));

    expect(await screen.findByText(/temporarily unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
