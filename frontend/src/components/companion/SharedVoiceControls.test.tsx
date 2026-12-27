import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VoiceRecordButton, VoiceSpeakButton } from "./SharedVoiceControls";

describe("SharedVoiceControls", () => {
  it("reports a clear error when microphone recording is unavailable", async () => {
    const onError = vi.fn();
    render(
      <VoiceRecordButton
        onTranscribe={vi.fn()}
        onResult={vi.fn()}
        onError={onError}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /speak answer/i }));
    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(expect.stringMatching(/unavailable|not supported/i));
    });
  });

  it("handles TTS failure without crashing or hiding the error", async () => {
    const onError = vi.fn();
    const onSpeak = vi.fn().mockResolvedValue({
      ok: false,
      message: "Sarvam AI credits are currently exhausted.",
    });

    render(<VoiceSpeakButton label="Listen" onSpeak={onSpeak} onError={onError} />);
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));

    await waitFor(() => {
      expect(onSpeak).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith("Sarvam AI credits are currently exhausted.");
    });
  });
});
