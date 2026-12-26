import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VocabularyPanel } from "./VocabularyPanel";

describe("VocabularyPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders real overview stats and runs reveal-then-rate study flow", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/vocabulary/progress")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              wordsLearned: 4,
              cardsDueToday: 1,
              overdueCount: 0,
              cardsReviewedToday: 2,
              newCardsAvailable: 1,
              totalReviews: 6,
              reviewAccuracyPercent: 83,
              currentStreakDays: 3,
              recentActivity: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/vocabulary/study/due")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              dueCards: [
                {
                  card: {
                    id: "507f1f77bcf86cd799439051",
                    deckId: "507f1f77bcf86cd799439050",
                    word: "concise",
                    nativeScript: "",
                    meaning: "clear and brief",
                    partOfSpeech: "adjective",
                    pronunciation: "",
                    exampleSentence: "Keep your answer concise.",
                    exampleTranslation: "",
                    usageNote: "",
                    synonyms: [],
                    difficulty: "intermediate",
                    tags: [],
                    source: "manual",
                    createdAt: "2026-12-26T10:00:00.000Z",
                    updatedAt: "2026-12-26T10:00:00.000Z",
                  },
                  deckTitle: "Interview Prep",
                  deckLanguage: "en-IN",
                  state: {
                    due: "2026-12-26T10:00:00.000Z",
                    stability: 0,
                    difficulty: 0,
                    reps: 0,
                    lapses: 0,
                    fsrsState: 0,
                    lastReview: null,
                    retrievability: null,
                  },
                  distractors: [],
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/vocabulary/reviews") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              cardId: "507f1f77bcf86cd799439051",
              nextDue: "2026-12-27T10:00:00.000Z",
              scheduledDays: 1,
              stability: 3.7,
              difficulty: 5.1,
              reps: 1,
              lapses: 0,
              state: 1,
              schedulerVersion: "fsrs-4.5-spec",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: { decks: [] } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<VocabularyPanel />);

    await waitFor(() => {
      expect(screen.getByText("3d")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Study now/i }));
    await screen.findByText("concise");

    // Answer must NOT be visible before reveal
    expect(screen.queryByText(/clear and brief/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));
    expect(screen.getByText(/clear and brief/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Good/i }));
    await screen.findByText(/All caught up!/i);
  });
});

