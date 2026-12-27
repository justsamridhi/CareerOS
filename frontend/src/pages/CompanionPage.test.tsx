import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  companionApi,
  type CompanionLanguageCapability,
  type CompanionSession,
} from "../services/companionApi";
import { CompanionPage } from "./CompanionPage";

const TEST_LANGUAGES: CompanionLanguageCapability[] = [
  { code: "en-IN", displayName: "English", nativeName: "English", nativeScript: "Latin", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "simran_en_customer", verifiedVoiceLabel: "Simran", ttsFallbackNote: null },
  { code: "hi-IN", displayName: "Hindi", nativeName: "हिन्दी", nativeScript: "Devanagari", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: null },
  { code: "bn-IN", displayName: "Bengali", nativeName: "বাংলা", nativeScript: "Bengali", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact bn-IN language code." },
  { code: "gu-IN", displayName: "Gujarati", nativeName: "ગુજરાતી", nativeScript: "Gujarati", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact gu-IN language code." },
  { code: "kn-IN", displayName: "Kannada", nativeName: "ಕನ್ನಡ", nativeScript: "Kannada", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact kn-IN language code." },
  { code: "ml-IN", displayName: "Malayalam", nativeName: "മലയാളം", nativeScript: "Malayalam", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact ml-IN language code." },
  { code: "mr-IN", displayName: "Marathi", nativeName: "मराठी", nativeScript: "Devanagari", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact mr-IN language code." },
  { code: "od-IN", displayName: "Odia", nativeName: "ଓଡ଼ିଆ", nativeScript: "Odia", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact od-IN language code." },
  { code: "pa-IN", displayName: "Punjabi", nativeName: "ਪੰਜਾਬੀ", nativeScript: "Gurmukhi", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact pa-IN language code." },
  { code: "ta-IN", displayName: "Tamil", nativeName: "தமிழ்", nativeScript: "Tamil", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact ta-IN language code." },
  { code: "te-IN", displayName: "Telugu", nativeName: "తెలుగు", nativeScript: "Telugu", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses Bulbul v4 Flash cross-lingual voice synthesis with exact te-IN language code." },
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

function renderPage() {
  return render(
    <MemoryRouter>
      <CompanionPage />
    </MemoryRouter>,
  );
}

describe("CompanionPage (/companion)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("renders the centerpiece cat, 11 backend languages, and honest TTS notice", async () => {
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

    renderPage();

    expect(await screen.findByText(/let's practise together/i)).toBeInTheDocument();
    const dock = screen.getByRole("navigation", { name: /companion sections/i });
    expect(within(dock).getByRole("button", { name: "Voice" })).toBeInTheDocument();
    expect(within(dock).getByRole("button", { name: "Personal Brand" })).toBeInTheDocument();
    expect(within(dock).getByRole("button", { name: "Content Studio" })).toBeInTheDocument();
    expect(within(dock).getByRole("button", { name: "History" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Communication Lab" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: /careeros cat companion is idle/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start voice recording/i })).toBeInTheDocument();

    const select = screen.getByLabelText(/practice language/i);
    expect(select.querySelectorAll("option")).toHaveLength(11);

    fireEvent.change(select, { target: { value: "pa-IN" } });
    expect(screen.queryByText(/left today/i)).not.toBeInTheDocument();
    expect(screen.getByText(/speak naturally in Punjabi/i)).toBeInTheDocument();

    // Contextual secondary navigation appears only after selecting Personal Brand
    fireEvent.click(within(dock).getByRole("button", { name: "Personal Brand" }));
    expect(await screen.findByRole("tab", { name: "Brand Journey" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Communication Lab" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Emotional Intelligence" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Real-World Practice" })).toBeInTheDocument();
  });

  it("creates a real session on first text turn and displays the reply with Listen button", async () => {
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
        { role: "assistant", content: "Nice to meet you! What project are you proudest of?", inputMode: "text", detectedLanguage: null, createdAt: new Date().toISOString() },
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
        reply: "Nice to meet you! What project are you proudest of?",
        model: "sarvam-105b-conversations",
        usage: { ...TEST_USAGE, sessionsUsedToday: 1 },
      },
    });

    renderPage();
    await screen.findByText(/let's practise together/i);

    fireEvent.click(screen.getByRole("button", { name: /type instead/i }));
    const input = screen.getByPlaceholderText(/type your answer/i);
    fireEvent.change(input, { target: { value: "Hi, I am a CS student." } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText(/What project are you proudest of/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /listen to reply/i })).toBeInTheDocument();
  });

  it("shows error cat state and retry action when API bootstrap fails", async () => {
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

    renderPage();
    expect(await screen.findByText(/temporarily unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /careeros cat companion is error/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});

