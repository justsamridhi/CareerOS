import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RepoAnalysisDetailDto } from "../../../services/repolensApi";
import { RepoLensOverview } from "./RepoLensOverview";

const sampleAnalysis: RepoAnalysisDetailDto = {
  id: "a1",
  repoUrl: "https://github.com/acme/careeros",
  owner: "acme",
  repo: "careeros",
  fullName: "acme/careeros",
  commitSha: "abcdef1234567890",
  language: "en-IN",
  analyzerVersion: "2",
  truncated: false,
  filesRead: 42,
  summary: "Helps students explore careers and practise skills. Built with React and Express.",
  modules: [],
  slides: [],
  questions: [],
  digestText: "",
  mermaidDiagram: "flowchart LR",
  createdAt: "2026-12-26T10:00:00.000Z",
  facts: {
    fileCount: 42,
    languages: [{ name: "TypeScript", files: 30 }],
    dependencies: ["react", "express"],
    stack: ["React", "Express"],
    routes: ["GET /api/v1/debate/sessions"],
    models: [{ name: "DebateSession", file: "backend/src/modules/debate/debate.models.ts", kind: "mongoose" }],
    calls: [],
    graph: { nodes: [], edges: [] },
    features: [
      { id: "backend", files: ["backend/src/server.ts"], fileCount: 10 },
      { id: "speakflow/debate", files: ["backend/src/modules/debate/debate.routes.ts"], fileCount: 4 },
    ],
    keyFiles: [],
    approxTokens: 12000,
    skipReport: {
      totalInTree: 100,
      selectedCount: 42,
      ignoredDir: 40,
      secret: 1,
      binary: 5,
      lockfile: 2,
      oversized: 0,
      nonCode: 10,
      overBudget: 0,
    },
  },
  overview: {
    whatItDoes: "Analyses GitHub repositories for interview prep.",
    whoItIsFor: "Students and developers.",
    inferredNote: null,
    pitch30s: "",
    pitch2m: "",
    startHere: [],
    health: [],
    stackGrouped: [
      { category: "Frontend", items: [{ name: "React", file: "frontend/package.json" }] },
    ],
    folderTree: [],
    userFeatures: [
      {
        id: "speakflow/debate",
        name: "Debate",
        summary: "Practise structured debates and receive clear feedback.",
        howItWorks: "Routes turns to the debate controller and saves transcripts.",
        keyFiles: ["backend/src/modules/debate/debate.routes.ts"],
        routes: ["GET /api/v1/debate/sessions"],
        models: ["DebateSession"],
      },
    ],
  },
};

describe("RepoLensOverview (clean layout)", () => {
  it("renders the 4 sections, opens Details drawer with short file names, and opens Analysis details", () => {
    const onSeeInDiagram = vi.fn();
    render(<RepoLensOverview analysis={sampleAnalysis} onSeeInDiagram={onSeeInDiagram} />);

    // 4-number slim row + Features section heading
    expect(screen.getAllByText("Features").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("heading", { name: "Features" })).toBeInTheDocument();
    expect(screen.getByText("API routes")).toBeInTheDocument();
    expect(screen.getByText("Database models")).toBeInTheDocument();
    expect(screen.getByText("Files")).toBeInTheDocument();

    // User-facing feature name (no raw backend/frontend/path)
    expect(screen.getByText("Debate")).toBeInTheDocument();
    expect(screen.getByText(/Practise structured debates/i)).toBeInTheDocument();

    // Tech stack proof click
    fireEvent.click(screen.getByRole("button", { name: "React" }));
    expect(screen.getByText("frontend/package.json")).toBeInTheDocument();

    // Analysis details link
    fireEvent.click(screen.getByRole("button", { name: /Analysis details/i }));
    expect(screen.getByRole("dialog", { name: /Analysis details/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close analysis details/i }));

    // Feature Details side drawer
    fireEvent.click(screen.getByRole("button", { name: /^Details$/i }));
    expect(screen.getByRole("dialog", { name: /Debate details/i })).toBeInTheDocument();
    const shortChip = screen.getByText("debate.routes.ts");
    expect(shortChip).toHaveAttribute("title", "backend/src/modules/debate/debate.routes.ts");

    fireEvent.click(screen.getByRole("button", { name: /See in diagram/i }));
    expect(onSeeInDiagram).toHaveBeenCalledWith("debate");
  });
});
