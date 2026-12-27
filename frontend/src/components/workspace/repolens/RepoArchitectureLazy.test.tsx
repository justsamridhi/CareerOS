import { lazy, Suspense } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { RepoAnalysisDetailDto } from "../../../services/repolensApi";
import { RepoLensErrorBoundary } from "./RepoLensErrorBoundary";

// Minimal ResizeObserver & DOMMatrix polyfills required by React Flow inside jsdom
beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof globalThis.DOMMatrixReadOnly === "undefined") {
    globalThis.DOMMatrixReadOnly = class {
      m22 = 1;
      constructor() {}
    } as unknown as typeof DOMMatrixReadOnly;
  }
});

const LazyArchitectureView = lazy(() => import("../RepoArchitectureView"));

// Ensure the real lazy module (including @xyflow/react and its stylesheet) has finished
// Vitest's initial transform before the assertion window starts, without mocking it.
beforeAll(async () => {
  const mod = await import("../RepoArchitectureView");
  expect(typeof mod.default).toBe("function");
});

const sampleAnalysis: RepoAnalysisDetailDto = {
  id: "arch-1",
  repoUrl: "https://github.com/acme/careeros",
  owner: "acme",
  repo: "careeros",
  fullName: "acme/careeros",
  commitSha: "abcdef1234567890",
  language: "en-IN",
  analyzerVersion: "2",
  truncated: false,
  filesRead: 4,
  summary: "Sample repository.",
  modules: [],
  slides: [],
  questions: [],
  digestText: "",
  mermaidDiagram: "flowchart LR\n  a-->b",
  createdAt: "2026-12-26T10:00:00.000Z",
  facts: {
    fileCount: 4,
    languages: [{ name: "TypeScript", files: 4 }],
    dependencies: [],
    stack: ["React", "Express"],
    routes: ["GET /api/v1/test"],
    models: [],
    calls: [],
    graph: { nodes: [], edges: [] },
    keyFiles: [],
    approxTokens: 1000,
    skipReport: {
      totalInTree: 4,
      selectedCount: 4,
      ignoredDir: 0,
      secret: 0,
      binary: 0,
      lockfile: 0,
      oversized: 0,
      nonCode: 0,
      overBudget: 0,
    },
  },
  architectureDiagram: {
    source: "ai_validated",
    notice: null,
    groups: [
      { id: "people", label: "People" },
      { id: "experience", label: "Experience" },
    ],
    nodes: [
      { id: "student", group: "people", name: "Student", file: "(actor)", isActor: true },
      { id: "ui", group: "experience", name: "Workspace Page", file: "frontend/src/WorkspacePage.tsx" },
    ],
    edges: [{ from: "student", to: "ui", verb: "uses", inferred: true }],
  },
};

describe("Lazy RepoArchitectureView & ErrorBoundary", () => {
  it("loads the real lazy RepoArchitectureView default export without mocking", async () => {
    render(
      <RepoLensErrorBoundary>
        <Suspense fallback={<div>Loading diagram…</div>}>
          <LazyArchitectureView analysis={sampleAnalysis} onCopyMermaid={vi.fn()} />
        </Suspense>
      </RepoLensErrorBoundary>,
    );

    // Wait for lazy chunk + ELK layout to render the toolbar and node content
    expect(await screen.findByPlaceholderText(/Filter nodes/i)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^Fit$/i })).toBeInTheDocument();
  });

  it("shows an error card with Retry instead of blanking when a child throws", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onRetry = vi.fn();
    let shouldThrow = true;

    function Bomb() {
      if (shouldThrow) throw new Error("Chunk failed to load");
      return <div>Recovered view</div>;
    }

    render(
      <RepoLensErrorBoundary onRetry={onRetry}>
        <Bomb />
      </RepoLensErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/Chunk failed to load/i);
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Recovered view")).toBeInTheDocument();
    spy.mockRestore();
  });
});

