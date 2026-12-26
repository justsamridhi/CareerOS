import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageExchangePanel } from "./LanguageExchangePanel";

describe("LanguageExchangePanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows reciprocal matches and handles Connect action", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/api/v1/speakflow/languages")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                languages: [
                  { code: "en-IN", displayName: "English", nativeName: "English" },
                  { code: "hi-IN", displayName: "Hindi", nativeName: "हिन्दी" },
                ],
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.endsWith("/api/v1/speakflow/community/profile")) {
          return new Response(
            JSON.stringify({ success: true, data: { profile: null } }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/api/v1/speakflow/community/connections") && init?.method === "POST") {
          return new Response(
            JSON.stringify({ success: true, data: { connectionId: "c1", status: "pending" } }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              profileRequired: false,
              reciprocalMatches: [
                {
                  profile: {
                    id: "507f1f77bcf86cd799439099",
                    displayName: "Ananya R.",
                    avatarInitials: "AR",
                    languagesSpoken: ["hi-IN"],
                    languagesLearning: ["en-IN"],
                    proficiencyByLanguage: {},
                    interests: ["technology"],
                    learningGoals: [],
                    availability: [],
                    timezone: "Asia/Kolkata",
                    preferredFormats: ["text"],
                    feedbackPreferences: ["suggest_expressions"],
                    bio: "Practising English for interviews.",
                    updatedAt: "2026-12-26T10:00:00.000Z",
                  },
                  matchType: "reciprocal",
                  compatibilityScore: 88,
                  reasons: ["Both want to practise each other's languages"],
                  sharedInterests: ["technology"],
                  connectionStatus: "none",
                  connectionId: null,
                },
              ],
              oneWayMatches: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    render(<LanguageExchangePanel />);

    await screen.findByText("Ananya R.");
    expect(screen.getByText(/Both want to practise each other's languages/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Connect$/i }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/Connection request sent/i);
    });
  });

  it("switches to Voice Rooms tab and renders invitation code join form", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            rooms: [],
            reciprocalMatches: [],
            oneWayMatches: [],
            profile: null,
            languages: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<LanguageExchangePanel />);
    fireEvent.click(screen.getByRole("button", { name: /Voice Rooms/i }));

    expect(await screen.findByPlaceholderText(/Private invite code/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create room/i })).toBeInTheDocument();
    await screen.findByText(/No open audio rooms right now/i);
    await waitFor(() => {
      // Ensure mount & tab-switch fetches (languages, profile, matches, rooms) settle inside act()
      expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(4);
    });
  });
});

