import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { profileApi } from "../../services/profileApi";
import { rehearseApi } from "../../services/rehearseApi";
import { speakFlowCoreApi } from "../../services/speakFlowCoreApi";
import { SpeakFlowShell } from "./SpeakFlowShell";

describe("SpeakFlowShell restructured English-only navigation", () => {
  it("shows one side menu (Rehearse, Debate, Dictionary, History) with no language box or Vocabulary", () => {
    render(<SpeakFlowShell />);

    expect(screen.getByRole("tab", { name: "Rehearse" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Debate" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Dictionary" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "History" })).toBeInTheDocument();

    expect(screen.queryByText(/Practice language/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Vocabulary/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/3-Turn Debate/i)).not.toBeInTheDocument();
  });

  it("navigates Rehearse cards and Back button cleanly", async () => {
    vi.spyOn(profileApi, "getProfile").mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Sign in required",
      status: 401,
    });

    render(<SpeakFlowShell />);

    expect(screen.getByRole("heading", { name: "Prepare for a situation" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Speak for a minute" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("heading", { name: "Speak for a minute" }));
    expect(await screen.findByRole("button", { name: /Back/i })).toBeInTheDocument();
    expect(screen.queryByText(/Voice Practice/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    expect(screen.getByRole("heading", { name: "Prepare for a situation" })).toBeInTheDocument();
  });

  it("navigates Debate cards (Debate the AI & Live Rooms) and Back button cleanly", () => {
    render(<SpeakFlowShell initialSection="debate" />);

    expect(screen.getByRole("heading", { name: "Debate the AI" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Live Rooms" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("heading", { name: "Debate the AI" }));
    expect(screen.getByRole("button", { name: /Back/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    expect(screen.getByRole("heading", { name: "Live Rooms" })).toBeInTheDocument();
  });

  it("opens Dictionary and displays an AI-generated lookup result", async () => {
    vi.spyOn(rehearseApi, "lookupDictionary").mockResolvedValue({
      ok: true,
      data: {
        entry: {
          word: "articulate",
          meaning: "Able to express ideas clearly and effectively.",
          synonyms: ["eloquent", "clear"],
          antonyms: ["unclear"],
          example: "She gave an articulate summary of the sprint plan.",
          aiGenerated: true,
        },
      },
    });

    render(<SpeakFlowShell initialSection="dictionary" />);
    fireEvent.change(screen.getByLabelText(/Word to look up/i), {
      target: { value: "articulate" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Look up/i }));

    expect(await screen.findByRole("heading", { name: "articulate" })).toBeInTheDocument();
    expect(screen.getByText(/express ideas clearly/i)).toBeInTheDocument();
    expect(screen.getByText("eloquent")).toBeInTheDocument();
    expect(screen.getByText("unclear")).toBeInTheDocument();
    expect(screen.getAllByText("AI-generated").length).toBeGreaterThanOrEqual(1);
  });

  it("opens History without duplicate tabs", async () => {
    vi.spyOn(speakFlowCoreApi, "listSessions").mockResolvedValue({
      ok: true,
      data: { sessions: [] },
    });

    render(<SpeakFlowShell initialSection="history" />);
    expect(await screen.findByText(/No saved SpeakFlow sessions yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "3-Turn Debate" })).not.toBeInTheDocument();
  });
});
