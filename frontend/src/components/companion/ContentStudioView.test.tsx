import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companionApi, type CompanionLanguageCapability } from "../../services/companionApi";
import { ContentStudioView } from "./ContentStudioView";

const LANGS: CompanionLanguageCapability[] = [
  { code: "en-IN", displayName: "English", nativeName: "English", nativeScript: "Latin", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "simran_en_customer", verifiedVoiceLabel: "Simran", ttsFallbackNote: null },
  { code: "hi-IN", displayName: "Hindi", nativeName: "हिन्दी", nativeScript: "Devanagari", sttSupported: true, chatSupported: true, ttsSupported: true, ttsVerified: true, ttsVoiceSource: "native_persona", verifiedVoiceId: "kavya_hi_conversational", verifiedVoiceLabel: "Kavya", ttsFallbackNote: null },
];

describe("ContentStudioView", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(URL, "createObjectURL", {
      writable: true,
      configurable: true,
      value: vi.fn(() => "blob:http://localhost/mock-media"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      writable: true,
      configurable: true,
      value: vi.fn(),
    });
  });

  it("keeps submit disabled until file, title, and explicit consent are provided", async () => {
    vi.spyOn(companionApi, "listDubbingJobs").mockResolvedValue({
      ok: true,
      data: { jobs: [] },
    });

    render(<ContentStudioView languages={LANGS} defaultLanguageCode="en-IN" />);
    await screen.findByText(/no dubbing jobs yet/i);

    const submit = screen.getByRole("button", { name: /create localized intro/i });
    expect(submit).toBeDisabled();
  });

  it("never calls startDubbingJob when the signed upload PUT fails", async () => {
    vi.spyOn(companionApi, "listDubbingJobs").mockResolvedValue({
      ok: true,
      data: { jobs: [] },
    });
    vi.spyOn(companionApi, "createDubbingJob").mockResolvedValue({
      ok: true,
      data: {
        job: {
          id: "507f1f77bcf86cd799439011",
          sarvamJobId: "sarvam-1",
          title: "Intro",
          sourceLanguageCode: "auto",
          targetLanguageCodes: ["hi-IN"],
          estimatedDurationSeconds: 60,
          estimatedCostInr: 40,
          status: "created",
          progressPercent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        uploadUrl: "https://upload.example.com/signed",
      },
    });
    const startSpy = vi.spyOn(companionApi, "startDubbingJob");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("fail", { status: 500 }));

    render(<ContentStudioView languages={LANGS} defaultLanguageCode="en-IN" />);
    await screen.findByText(/no dubbing jobs yet/i);

    fireEvent.change(screen.getByPlaceholderText(/60-second intro/i), {
      target: { value: "Intro" },
    });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array(128)], "intro.mp4", { type: "video/mp4" });
    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /create localized intro/i }));

    await waitFor(() => {
      expect(screen.getByText(/Processing was NOT started/i)).toBeInTheDocument();
    });
    expect(startSpy).not.toHaveBeenCalled();
  });
});

