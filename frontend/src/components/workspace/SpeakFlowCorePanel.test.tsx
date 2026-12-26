import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpeakFlowCorePanel } from "./SpeakFlowCorePanel";

const completedPracticeSession = {
  id: "507f1f77bcf86cd799439011",
  activityType: "practice" as const,
  purpose: "interview" as const,
  topic: "Tell me about a time you solved a difficult problem.",
  language: "en-IN" as const,
  status: "completed" as const,
  transcript: "I fixed a database bottleneck by adding an index on user email.",
  transcriptWords: [],
  recordingDurationSeconds: 12,
  measures: {
    paceWpm: 115,
    pauseCount: null,
    totalPauseDuration: null,
    longestPause: null,
    fillerWordCount: 0,
    detectedFillers: [],
    wordCount: 12,
    pauseAvailable: false,
    fillerAvailable: true,
  },
  feedback: {
    grammarCorrections: [],
    betterPhrases: [],
    structureFeedback: {
      observation: "Clear problem-and-action opening.",
      suggestion: "Close with the measurable outcome.",
    },
    strength: {
      title: "Concrete technical action",
      evidenceQuote: "by adding an index on user email",
      explanation: "Names the exact fix clearly.",
    },
    improvement: {
      title: "Add the result",
      evidenceQuote: "fixed a database bottleneck",
      actionableStep: "Mention how much faster queries became.",
    },
  },
  attemptGroupId: "grp-1",
  previousAttemptId: null,
  attemptNumber: 1,
  debatePosition: null,
  debateMessages: [],
  debateReport: null,
  createdAt: "2026-12-26T10:00:00.000Z",
  updatedAt: "2026-12-26T10:00:00.000Z",
};

const sampleComparison = {
  paceChange: { previous: 130, current: 115, delta: -15 },
  fillerChange: { previous: 2, current: 0, delta: -2 },
  pauseDurationChange: null,
  pauseCountChange: null,
  summaryNotes: [
    "Speaking pace changed from 130 WPM to 115 WPM.",
    "Detected filler words changed from 2 to 0.",
  ],
};

describe("SpeakFlowCorePanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders practice setup and validates missing topic before recording", async () => {
    render(<SpeakFlowCorePanel initialMode="practice" />);

    expect(
      screen.getByRole("heading", {
        name: /Record up to 60 seconds and get grounded feedback/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start Recording/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Enter a topic/i);
  });

  it("opens a saved report without scores and preserves topic/language on Try again", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/v1/speakflow/sessions")) {
          return new Response(
            JSON.stringify({ success: true, data: { sessions: [completedPracticeSession] } }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: { session: completedPracticeSession, comparison: sampleComparison },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    render(<SpeakFlowCorePanel initialMode="history" />);

    await screen.findByText(completedPracticeSession.topic);
    fireEvent.click(screen.getByRole("button", { name: /^Open$/i }));

    await waitFor(() => {
      expect(screen.getByText("115 WPM")).toBeInTheDocument();
    });
    expect(screen.getByText(/Word timestamps were not returned/i)).toBeInTheDocument();
    // Phrase intentionally appears in both the strength evidence quote and the transcript.
    expect(screen.getAllByText(/by adding an index on user email/i)).toHaveLength(2);
    expect(screen.getByText(/Speaking pace changed from 130 WPM to 115 WPM/i)).toBeInTheDocument();

    // Ensure no confidence/overall score language appears
    expect(screen.queryByText(/confidence score/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/overall grade/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(screen.getByText(/Retry Attempt 2/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Topic/i)).toHaveValue(completedPracticeSession.topic);
  });

  it("runs a 3-turn debate session and displays TTS Play control on AI reply", async () => {
    const debateSession = {
      id: "507f1f77bcf86cd799439022",
      activityType: "debate" as const,
      purpose: null,
      topic: "Remote work helps early-career developers grow faster.",
      language: "en-IN" as const,
      status: "created" as const,
      transcript: "",
      transcriptWords: [],
      recordingDurationSeconds: null,
      measures: null,
      feedback: null,
      attemptGroupId: "grp-2",
      previousAttemptId: null,
      attemptNumber: 1,
      debatePosition: "for" as const,
      debateMessages: [],
      debateReport: null,
      createdAt: "2026-12-26T10:05:00.000Z",
      updatedAt: "2026-12-26T10:05:00.000Z",
    };

    const afterTurn1 = {
      ...debateSession,
      debateMessages: [
        {
          sender: "user" as const,
          content: "Remote work gives focused time for learning.",
          turnNumber: 1,
          timestamp: "2026-12-26T10:05:10.000Z",
        },
        {
          sender: "assistant" as const,
          content: "In-person mentorship accelerates feedback loops for junior staff.",
          turnNumber: 1,
          timestamp: "2026-12-26T10:05:12.000Z",
        },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/turns")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                session: afterTurn1,
                latestReply: afterTurn1.debateMessages[1]!.content,
                audioBase64: null,
                completedExchanges: 1,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({ success: true, data: { session: debateSession } }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    render(<SpeakFlowCorePanel initialMode="debate" />);

    fireEvent.change(screen.getByLabelText(/Debate topic/i), {
      target: { value: debateSession.topic },
    });
    fireEvent.click(screen.getByRole("button", { name: /Start 3-turn debate/i }));

    await screen.findByText(/Exchange 0 of 3/i);
    fireEvent.change(screen.getByPlaceholderText(/Write your argument for turn 1/i), {
      target: { value: "Remote work gives focused time for learning." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send argument/i }));

    await screen.findByText(/In-person mentorship accelerates feedback loops/i);
    expect(screen.getByRole("button", { name: /^Play$/i })).toBeInTheDocument();
    expect(screen.getByText(/Exchange 1 of 3/i)).toBeInTheDocument();
  });
});

