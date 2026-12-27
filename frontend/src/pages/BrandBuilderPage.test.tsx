import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandApi, type BrandActivityDefinition } from "../services/brandApi";
import type { CompanionLanguageCapability } from "../services/companionApi";
import { BrandBuilderPage } from "./BrandBuilderPage";

const MOCK_ACTIVITIES: BrandActivityDefinition[] = [
  {
    id: "discover-strengths",
    order: 1,
    title: "Discover Your Strengths",
    subtitle: "Spot the skills that energise you.",
    area: "identity",
    estimatedMinutes: 6,
    sensitive: false,
    steps: [
      { key: "acknowledged", prompt: "What strengths do others notice in you?", example: "Staying calm.", tip: "Think back." },
      { key: "energising", prompt: "Which tasks energise you?", example: "Building APIs.", tip: "Notice energy." },
    ],
  },
  {
    id: "understand-yourself",
    order: 4,
    title: "Understand Yourself",
    subtitle: "Private identity reflection.",
    area: "identity",
    estimatedMinutes: 6,
    sensitive: true,
    steps: [
      { key: "personal_lens", prompt: "What personal goals matter most?", example: "Steady growth.", tip: "Optional.", optional: true },
    ],
  },
];

const MOCK_LANGS: CompanionLanguageCapability[] = [
  { code: "en-IN", displayName: "English", nativeName: "English", nativeScript: "Latin", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "simran_en_customer", verifiedVoiceLabel: "Simran", ttsFallbackNote: null },
  { code: "pa-IN", displayName: "Punjabi", nativeName: "ਪੰਜਾਬੀ", nativeScript: "Gurmukhi", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "cross_lingual_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: "Uses cross-lingual synthesis." },
];

const MOCK_LIMITS = {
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
      <BrandBuilderPage />
    </MemoryRouter>,
  );
}

describe("BrandBuilderPage (/brand-builder)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("loads activities, opens one question at a time, and saves progress", async () => {
    vi.spyOn(brandApi, "getActivities").mockResolvedValue({
      ok: true,
      data: { activities: MOCK_ACTIVITIES, languages: MOCK_LANGS, limits: MOCK_LIMITS },
    });
    vi.spyOn(brandApi, "getProgress").mockResolvedValue({
      ok: true,
      data: { progress: [], brandProfile: null },
    });
    const saveSpy = vi.spyOn(brandApi, "saveProgress").mockResolvedValue({
      ok: true,
      data: {
        progress: {
          activityId: "discover-strengths",
          status: "in_progress",
          languageCode: "en-IN",
          answers: { acknowledged: "I stay calm under deadlines" },
          lastStepIndex: 0,
          feedback: null,
          updatedAt: new Date().toISOString(),
        },
      },
    });

    renderPage();
    expect(await screen.findByText("Discover Your Strengths")).toBeInTheDocument();
    expect(screen.getByText("Understand Yourself")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Discover Your Strengths"));
    expect(await screen.findByText("Question 1 of 2")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "I stay calm under deadlines" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/progress saved/i)).toBeInTheDocument();
  });

  it("allows viewing and editing the Personal Brand Profile", async () => {
    vi.spyOn(brandApi, "getActivities").mockResolvedValue({
      ok: true,
      data: { activities: MOCK_ACTIVITIES, languages: MOCK_LANGS, limits: MOCK_LIMITS },
    });
    vi.spyOn(brandApi, "getProgress").mockResolvedValue({
      ok: true,
      data: { progress: [], brandProfile: null },
    });

    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /personal brand profile/i }));
    expect(await screen.findByText("Your Personal Brand Profile")).toBeInTheDocument();
    expect(screen.getByText(/Core Strengths/i)).toBeInTheDocument();
    expect(screen.getByText(/Personal Brand Statement/i)).toBeInTheDocument();
  });
});

