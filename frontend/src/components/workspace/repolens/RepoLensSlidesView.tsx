import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Folder,
  Loader2,
  Maximize2,
  Minimize2,
  Printer,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  repolensApi,
  type RepoAnalysisDetailDto,
  type SlideV2Dto,
  type SlideVisualDto,
} from "../../../services/repolensApi";
import { exportSlidesPdf, exportSlidesPptx } from "./exportSlides";

function buildClientFallbackSlides(analysis: RepoAnalysisDetailDto): SlideV2Dto[] {
  const firstSentence = analysis.summary.split(/(?<=[.!?])\s+/)[0] ?? analysis.summary;
  const flow = analysis.facts.flowChains?.[0];
  const folders = (
    analysis.overview?.folderTree ??
    analysis.facts.graph.nodes.map((n) => ({ path: n.id, files: n.files }))
  )
    .filter((f) => f.path && f.path !== "(root)")
    .slice(0, 8);

  return [
    {
      id: "slide_1_overview",
      section: "Project Overview",
      title: analysis.fullName,
      subtitle: `Commit ${analysis.commitSha.slice(0, 7)}`,
      layout: "hero",
      bullets: [
        firstSentence,
        analysis.overview?.whoItIsFor
          ? `Intended users: ${analysis.overview.whoItIsFor}`
          : "Intended users: not explicitly stated in scanned files.",
        `${analysis.filesRead} source files analysed across ${analysis.facts.languages.length} language(s).`,
      ],
      speakerNotes: `${analysis.fullName}. ${firstSentence}`,
      visual: {
        kind: "metrics",
        items: [
          { label: "Files", value: String(analysis.filesRead) },
          { label: "API Routes", value: String(analysis.facts.routes.length) },
          { label: "Models", value: String(analysis.facts.models.length) },
          { label: "Modules", value: String(analysis.facts.graph.nodes.length) },
        ],
      },
      evidence: [`commit:${analysis.commitSha.slice(0, 7)}`],
    },
    {
      id: "slide_2_problem",
      section: "Problem Statement & Pain Points",
      title: "What problem this repository addresses",
      layout: "problem",
      bullets: [
        analysis.overview?.whatItDoes || firstSentence,
        "Only repository evidence is cited here; no external user research is assumed.",
        (analysis.facts.features ?? []).length > 0
          ? `Areas present in code: ${(analysis.facts.features ?? []).slice(0, 4).map((f) => f.id.split("/").pop()).join(", ")}.`
          : "Core functional areas derived from scanned modules.",
      ],
      speakerNotes: `Based on the scanned repository, ${analysis.fullName} addresses the problem described in its overview.`,
      evidence: analysis.facts.keyFiles.slice(0, 2),
    },
    {
      id: "slide_3_architecture",
      section: "Proposed Solution & Architecture",
      title: "How components are organised and connected",
      layout: "architecture",
      bullets: [
        analysis.architectureDiagram?.groups?.length
          ? `Layers: ${analysis.architectureDiagram.groups.map((g) => g.label).join(", ")}.`
          : `${analysis.facts.graph.nodes.length} main module directories identified.`,
        `${(analysis.facts.edgeProofs ?? []).length} verified import or API connection(s).`,
        ...(flow ? [`Verified flow: ${flow.from.split("/").pop()} calls ${flow.url} → ${flow.to.split("/").pop()}.`] : []),
      ],
      speakerNotes: "Each component layer shown reflects verified files and relationships found in static analysis.",
      visual: {
        kind: "layers",
        groups: analysis.architectureDiagram?.groups?.length
          ? analysis.architectureDiagram.groups.map((g) => ({
              label: g.label,
              count: analysis.architectureDiagram!.nodes.filter((n) => n.group === g.id).length,
            }))
          : analysis.facts.graph.nodes.slice(0, 5).map((n) => ({ label: n.id, count: n.files })),
      },
      evidence: (analysis.facts.edgeProofs ?? []).slice(0, 3).map((e) => `${e.fromFile}:${e.fromLine}`),
    },
    {
      id: "slide_4_stack",
      section: "Technology Stack & Implementation",
      title: "Languages, frameworks and implementation details",
      layout: "stack",
      bullets: [
        `Languages: ${analysis.facts.languages.slice(0, 4).map((l) => l.name).join(", ") || "N/A"}.`,
        analysis.facts.models.length > 0
          ? `Data models: ${analysis.facts.models.slice(0, 4).map((m) => m.name).join(", ")}.`
          : "No database schemas detected in scanned files.",
        `${analysis.facts.dependencies.length} package dependencies identified from manifests.`,
      ],
      speakerNotes: "All technologies listed come directly from repository manifests and imports.",
      visual: {
        kind: "stack_groups",
        groups: analysis.overview?.stackGrouped?.length
          ? analysis.overview.stackGrouped.map((g) => ({
              category: g.category,
              items: g.items.map((i) => i.name).slice(0, 5),
            }))
          : [{ category: "Detected Stack", items: analysis.facts.stack.slice(0, 8) }],
      },
      evidence: analysis.facts.models.slice(0, 2).map((m) => m.file),
    },
    {
      id: "slide_5_structure",
      section: "Project Structure & References",
      title: "Key directories, entry files and references",
      layout: "structure",
      bullets: [
        folders.length > 0
          ? `Major directories: ${folders.slice(0, 4).map((f) => f.path).join(", ")}.`
          : "Flat repository structure.",
        analysis.facts.keyFiles.length > 0
          ? `Entry files: ${analysis.facts.keyFiles.slice(0, 3).map((f) => f.split("/").pop()).join(", ")}.`
          : "Entry files not identified.",
        `Repository: ${analysis.repoUrl}`,
      ],
      speakerNotes: `Reference links and key directories to explore ${analysis.fullName} directly on GitHub.`,
      visual: { kind: "folders", items: folders },
      evidence: analysis.facts.keyFiles.slice(0, 3),
    },
  ];
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function SlideVisualBlock({ visual }: { visual?: SlideVisualDto }) {
  if (!visual) return null;

  if (visual.kind === "metrics") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {visual.items.map((item) => (
          <div key={item.label} className="rounded-2xl border border-[#2E6F9E]/20 bg-white/90 p-3 text-center">
            <p className="text-2xl font-bold text-[#0B2545]">{item.value}</p>
            <p className="text-[11px] font-medium text-[#5A6470]">{item.label}</p>
          </div>
        ))}
      </div>
    );
  }

  if (visual.kind === "layers") {
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {visual.groups.map((g) => (
          <div key={g.label} className="rounded-xl border border-[#88B4D6]/60 bg-[#E8F2FA]/75 px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#1C4B6E]">{g.label}</p>
            <p className="mt-0.5 text-xs font-semibold text-[#0B2545]">
              {g.count} item{g.count === 1 ? "" : "s"}
            </p>
          </div>
        ))}
      </div>
    );
  }

  if (visual.kind === "stack_groups") {
    return (
      <div className="flex flex-wrap gap-3 rounded-2xl border border-[#0B2545]/10 bg-white/90 p-3.5">
        {visual.groups.map((g) => (
          <div key={g.category} className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-[#5A6470]">{g.category}</p>
            <div className="flex flex-wrap gap-1">
              {g.items.map((name) => (
                <span key={name} className="rounded-full bg-[#DCEBF5] px-2.5 py-0.5 text-[11px] font-medium text-[#0B2545]">
                  {name}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (visual.kind === "workflow") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {visual.steps.map((step, i, arr) => (
          <div key={`${step.label}-${i}`} className="flex items-center gap-2">
            <div className="rounded-xl border border-[#2E6F9E]/25 bg-white/90 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-[#2E6F9E]">{step.label}</p>
              <p className="font-mono text-xs font-medium text-[#0B2545]">{step.detail}</p>
            </div>
            {i < arr.length - 1 && <ArrowRight className="h-4 w-4 shrink-0 text-[#5A6470]" />}
          </div>
        ))}
      </div>
    );
  }

  if (visual.kind === "folders" && visual.items.length > 0) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {visual.items.map((f) => (
          <div key={f.path} className="flex items-center gap-2 rounded-xl border border-[#0B2545]/10 bg-white/90 px-3 py-2 text-xs">
            <Folder className="h-3.5 w-3.5 shrink-0 text-[#2E6F9E]" />
            <div className="min-w-0">
              <p className="truncate font-mono text-[11px] font-medium text-[#0B2545]">{f.path}</p>
              <p className="text-[10px] text-[#5A6470]">{f.files} files</p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return null;
}

function exportSingleSlidePng(slide: SlideV2Dto, slideNum: number, total: number, repo: string) {
  const width = 1280;
  const height = 720;
  const bulletsSvg = slide.bullets
    .map(
      (b, i) =>
        `<text x="88" y="${275 + i * 68}" font-family="system-ui, sans-serif" font-size="23" fill="#1E242B">• ${escapeXml(b.slice(0, 88))}</text>`,
    )
    .join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FAF6F0"/><stop offset="100%" stop-color="#DCEBF5"/></linearGradient></defs>` +
    `<rect width="${width}" height="${height}" fill="url(#bg)" />` +
    `<rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="24" fill="none" stroke="#2E6F9E" stroke-opacity="0.45" stroke-width="2" />` +
    `<text x="88" y="88" font-family="system-ui, sans-serif" font-size="15" font-weight="700" letter-spacing="2" fill="#2E6F9E">${escapeXml(slide.section.toUpperCase())}</text>` +
    `<text x="88" y="160" font-family="system-ui, sans-serif" font-size="40" font-weight="700" fill="#0B2545">${escapeXml(slide.title.slice(0, 56))}</text>` +
    bulletsSvg +
    `<text x="88" y="660" font-family="system-ui, sans-serif" font-size="14" fill="#5A6470">Slide ${slideNum} of ${total}</text>` +
    `<text x="${width - 88}" y="660" text-anchor="end" font-family="system-ui, sans-serif" font-size="13" fill="#0B2545" opacity="0.45">Generated by CareerOS</text>` +
    `</svg>`;

  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `${repo}-slide-${slideNum}.png`;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

interface RepoLensSlidesViewProps {
  analysis: RepoAnalysisDetailDto;
  onSpeak: (text: string) => void;
  onStopAudio: () => void;
  voicePlaying: boolean;
}

export function RepoLensSlidesView({
  analysis,
  onSpeak,
  onStopAudio,
  voicePlaying,
}: RepoLensSlidesViewProps) {
  const [slides, setSlides] = useState<SlideV2Dto[]>(() =>
    analysis.slidesV2 && analysis.slidesV2.length > 0
      ? analysis.slidesV2
      : buildClientFallbackSlides(analysis),
  );
  const [slideIdx, setSlideIdx] = useState(0);
  const [fullScreen, setFullScreen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sourceNote, setSourceNote] = useState<string | null>(null);

  useEffect(() => {
    setSlides(
      analysis.slidesV2 && analysis.slidesV2.length > 0
        ? analysis.slidesV2
        : buildClientFallbackSlides(analysis),
    );
    setSlideIdx(0);
  }, [analysis.id, analysis.slidesV2]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
      if (ev.key === "ArrowRight") setSlideIdx((p) => Math.min(slides.length - 1, p + 1));
      if (ev.key === "ArrowLeft") setSlideIdx((p) => Math.max(0, p - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length]);

  const handleGenerate = async (force = false) => {
    setGenerating(true);
    setSourceNote(null);
    const res = await repolensApi.generateSlidesV2(analysis.id, force);
    setGenerating(false);
    if (!res.ok) {
      setSourceNote("Could not enrich slides right now; showing evidence-based slides.");
      return;
    }
    setSlides(res.data.slidesV2);
    setSourceNote(
      res.data.source === "deterministic_fallback"
        ? "AI unavailable; showing deterministic evidence-based slides."
        : null,
    );
  };

  const current = slides[slideIdx] ?? slides[0]!;

  const updateTitle = (val: string) => {
    setSlides((prev) => prev.map((s, i) => (i === slideIdx ? { ...s, title: val } : s)));
  };

  const updateBullet = (bIdx: number, val: string) => {
    setSlides((prev) =>
      prev.map((s, i) =>
        i === slideIdx
          ? { ...s, bullets: s.bullets.map((b, j) => (j === bIdx ? val : b)) }
          : s,
      ),
    );
  };

  const updateNotes = (val: string) => {
    setSlides((prev) => prev.map((s, i) => (i === slideIdx ? { ...s, speakerNotes: val } : s)));
  };

  const downloadJson = () => {
    const deck = {
      generator: "CareerOS RepoLens",
      repository: analysis.fullName,
      commit: analysis.commitSha,
      slides,
    };
    const blob = new Blob([JSON.stringify(deck, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${analysis.repo}-slides.json`;
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className={fullScreen ? "fixed inset-0 z-50 overflow-auto bg-[#FAF6F0] p-6" : "space-y-4"}>
      {/* Print stylesheet: static flow (never fixed!) so exactly 1 branded slide fits per landscape page */}
      <style>{`
        @media print {
          @page { size: landscape; margin: 10mm; }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * { visibility: hidden !important; }
          .rl-print-deck, .rl-print-deck * { visibility: visible !important; }
          .rl-print-deck {
            display: block !important;
            position: static !important;
            width: 100% !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          .rl-print-slide {
            box-sizing: border-box !important;
            width: 100% !important;
            height: 185mm !important;
            padding: 12mm 14mm !important;
            margin: 0 !important;
            border: 2px solid #2E6F9E !important;
            border-radius: 12px !important;
            background: linear-gradient(135deg, #FAF6F0 0%, #DCEBF5 100%) !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            overflow: hidden !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .rl-print-slide:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
        }
      `}</style>

      {sourceNote && (
        <p className="rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-900">
          {sourceNote}
        </p>
      )}

      {/* Active Editable Slide Card */}
      <div className="space-y-5 rounded-3xl border-2 border-[#2E6F9E]/30 bg-gradient-to-br from-[#FAF6F0] via-[#FCFBF8] to-[#DCEBF5]/55 p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0B2545]/10 pb-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#2E6F9E]">
            {current.section}
          </p>
        </div>

        <input
          type="text"
          aria-label="Slide title"
          value={current.title}
          onChange={(e) => updateTitle(e.target.value)}
          className="w-full rounded-lg bg-transparent px-1 text-2xl font-bold text-[#0B2545] focus:outline-none focus:ring-1 focus:ring-[#2E6F9E]/30 sm:text-3xl"
        />

        <SlideVisualBlock visual={current.visual} />

        <ul className="space-y-2 text-sm text-[#1E242B]">
          {current.bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-1 text-[#2E6F9E]">•</span>
              <input
                type="text"
                aria-label={`Slide bullet ${i + 1}`}
                value={b}
                onChange={(e) => updateBullet(i, e.target.value)}
                className="w-full rounded bg-transparent px-1 py-0.5 text-sm text-[#1E242B] focus:bg-white/75 focus:outline-none"
              />
            </li>
          ))}
        </ul>

        <div className="space-y-1 border-t border-[#0B2545]/10 pt-3">
          <label className="text-[10px] font-semibold uppercase tracking-wide text-[#5A6470]">
            Presenter narration
          </label>
          <textarea
            rows={2}
            value={current.speakerNotes}
            onChange={(e) => updateNotes(e.target.value)}
            className="w-full rounded-xl border border-[#0B2545]/10 bg-white/70 p-2 text-xs text-[#45515E] focus:border-[#2E6F9E] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6470]">
          <span>
            Slide {slideIdx + 1} of {slides.length} · {analysis.fullName}
          </span>
          <span className="font-medium text-[#0B2545]/45">Generated by CareerOS</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back
          </button>
          <button
            type="button"
            disabled={slideIdx >= slides.length - 1}
            onClick={() => setSlideIdx((p) => Math.min(slides.length - 1, p + 1))}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#2E6F9E]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#2E6F9E] disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span>{generating ? "Enriching…" : "AI Polish"}</span>
          </button>
          <button
            type="button"
            onClick={() => onSpeak(current.speakerNotes || `${current.title}. ${current.bullets.join(". ")}`)}
            className="inline-flex items-center gap-1 rounded-full bg-[#2E6F9E] px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            <Volume2 className="h-3.5 w-3.5" /> Narrate
          </button>
          {voicePlaying && (
            <button
              type="button"
              onClick={onStopAudio}
              className="inline-flex items-center gap-1 rounded-full bg-red-700 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <VolumeX className="h-3.5 w-3.5" /> Stop
            </button>
          )}
          <button
            type="button"
            onClick={() => exportSingleSlidePng(current, slideIdx + 1, slides.length, analysis.repo)}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545]"
          >
            <Download className="h-3.5 w-3.5" /> PNG
          </button>
          <button
            type="button"
            onClick={() => exportSlidesPdf(slides, analysis.repo)}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545]"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() => void exportSlidesPptx(slides, analysis.repo)}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545]"
          >
            <Download className="h-3.5 w-3.5" /> PPTX
          </button>
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545]"
          >
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
          <button
            type="button"
            aria-label={fullScreen ? "Exit full screen" : "Full screen"}
            onClick={() => setFullScreen((f) => !f)}
            className="rounded-full border border-[#0B2545]/15 bg-white p-1.5 text-[#0B2545]"
          >
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Thumbnails */}
      <div className="grid grid-cols-5 gap-2">
        {slides.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSlideIdx(idx)}
            className={`rounded-xl border p-2 text-left text-[10px] transition-colors ${
              slideIdx === idx
                ? "border-[#2E6F9E] bg-[#DCEBF5]/60 font-semibold text-[#0B2545]"
                : "border-[#0B2545]/10 bg-white text-[#5A6470] hover:bg-[#FAF6F0]"
            }`}
          >
            <span className="block text-[9px] text-[#2E6F9E]">Slide {idx + 1}</span>
            <span className="line-clamp-1">{s.title}</span>
          </button>
        ))}
      </div>

      {/* Dedicated Print-Only 5 Branded Landscape Pages (static flow, zero overlap) */}
      <div className="rl-print-deck hidden">
        {slides.map((s, idx) => (
          <div key={s.id} className="rl-print-slide">
            <div className="flex items-center justify-between border-b border-[#2E6F9E]/30 pb-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#2E6F9E]">
                {s.section}
              </p>
            </div>

            <div className="space-y-4">
              <h2 className="text-3xl font-bold leading-tight text-[#0B2545]">{s.title}</h2>
              <SlideVisualBlock visual={s.visual} />
              <ul className="space-y-2.5 text-base leading-snug text-[#1E242B]">
                {s.bullets.map((b, j) => (
                  <li key={j}>• {b}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between border-t border-[#2E6F9E]/25 pt-3 text-xs text-[#5A6470]">
              <span>
                Slide {idx + 1} of {slides.length} · {analysis.fullName}
              </span>
              <span className="font-medium text-[#0B2545]/60">Generated by CareerOS</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
