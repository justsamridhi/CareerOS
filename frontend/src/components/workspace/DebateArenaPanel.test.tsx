import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DebateArenaPanel } from "./DebateArenaPanel";

describe("DebateArenaPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads topics, lets users create an AI practice 2v2 debate, and shows preparation notes", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/debate/topics")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              topics: [
                {
                  id: "tech-ai-code-review",
                  category: "technology_ai",
                  categoryLabel: "Technology & AI",
                  motion: "Should AI-generated code be accepted in production without a human review?",
                  neutralBriefing: "Balanced briefing.",
                  suggestedAnglesFor: ["Velocity"],
                  suggestedAnglesAgainst: ["Risk"],
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/debate/sessions") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            data: { sessionId: "507f1f77bcf86cd799439088", mode: "ai_practice", currentPhase: "preparation" },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/debate/sessions/507f1f77bcf86cd799439088")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              session: {
                id: "507f1f77bcf86cd799439088",
                mode: "ai_practice",
                category: "technology_ai",
                motion: "Should AI-generated code be accepted in production without a human review?",
                neutralBriefing: "Balanced briefing.",
                language: "en-IN",
                status: "active",
                currentPhase: "preparation",
                currentTurnIndex: 0,
                currentSeat: null,
                phaseEndsAt: null,
                isHost: true,
                votingClosed: false,
                moderatorAnnouncements: [
                  {
                    phase: "preparation",
                    text: "Preparation has begun.",
                    timestamp: "2026-12-26T10:00:00.000Z",
                  },
                ],
              },
              myRole: "debater",
              mySeat: "for-1",
              participants: [
                { id: "p1", displayName: "Sam", role: "debater", team: "for", seatSlot: "for-1", isReady: true, isMe: true },
                { id: "p2", displayName: "Aarav (AI)", role: "ai_debater", team: "against", seatSlot: "against-1", isReady: true, isMe: false },
              ],
              turns: [],
              myPreparation: null,
              report: null,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: { sessions: [] } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<DebateArenaPanel />);

    await waitFor(() => {
      expect(screen.getByLabelText(/Motion \/ Topic/i)).toHaveValue("tech-ai-code-review");
    });

    fireEvent.click(screen.getByRole("button", { name: /Enter Debate Arena/i }));
    await screen.findByText(/Preparation has begun/i);
    expect(screen.getByText(/Private preparation/i)).toBeInTheDocument();
  });
});

