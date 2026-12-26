import type { RepoFacts } from "./repolens.analyze.js";
import type { ArchitectureDiagramData } from "./repolens.architecture.js";
import type { IRepoOverview } from "./repolens.models.js";

export type RepoArchetype =
  | "fullstack"
  | "frontend"
  | "backend"
  | "ml_ai"
  | "library"
  | "cli"
  | "general";

export type SlideLayout =
  | "hero"
  | "problem"
  | "architecture"
  | "stack"
  | "structure";

export type SlideVisual =
  | { kind: "metrics"; items: Array<{ label: string; value: string }> }
  | { kind: "layers"; groups: Array<{ label: string; count: number }> }
  | { kind: "stack_groups"; groups: Array<{ category: string; items: string[] }> }
  | { kind: "workflow"; steps: Array<{ label: string; detail: string }> }
  | { kind: "folders"; items: Array<{ path: string; files: number }> };

export interface SlideV2 {
  id: string;
  section: string;
  title: string;
  subtitle?: string;
  layout: SlideLayout;
  bullets: string[];
  speakerNotes: string;
  visual?: SlideVisual;
  evidence: string[];
}

export function detectRepoArchetype(facts: RepoFacts): RepoArchetype {
  const all = new Set([
    ...facts.stack.map((s) => s.toLowerCase()),
    ...facts.dependencies.map((d) => d.toLowerCase()),
  ]);
  const hasMl =
    all.has("pytorch") ||
    all.has("tensorflow") ||
    all.has("scikit-learn") ||
    all.has("transformers") ||
    all.has("pandas") ||
    all.has("numpy") ||
    facts.languages.some((l) => l.name.toLowerCase() === "jupyter notebook");
  const hasFrontend =
    all.has("react") ||
    all.has("next.js") ||
    all.has("vue") ||
    all.has("svelte") ||
    facts.keyFiles.some((f) => /\.(tsx|jsx|vue|svelte)$/i.test(f));
  const hasBackend =
    facts.routes.length > 0 ||
    all.has("express") ||
    all.has("fastify") ||
    all.has("fastapi") ||
    all.has("flask") ||
    all.has("django");
  const hasCli =
    all.has("commander") ||
    all.has("yargs") ||
    all.has("click") ||
    all.has("typer") ||
    facts.keyFiles.some((f) => /(^|\/)(cli|bin)\//i.test(f));

  if (hasFrontend && hasBackend) return "fullstack";
  if (hasMl && !hasFrontend) return "ml_ai";
  if (hasBackend) return "backend";
  if (hasFrontend) return "frontend";
  if (hasCli) return "cli";
  if (facts.keyFiles.some((f) => /(^|\/)(lib|exports|index)\./i.test(f))) return "library";
  return "general";
}

function archetypeLabel(a: RepoArchetype): string {
  switch (a) {
    case "fullstack":
      return "Full-stack application";
    case "frontend":
      return "Frontend web application";
    case "backend":
      return "Backend API / service";
    case "ml_ai":
      return "AI / Machine Learning project";
    case "library":
      return "Library / Package";
    case "cli":
      return "Command-line tool";
    default:
      return "Software repository";
  }
}

/**
 * Builds the 5-slide story strictly from verified repository facts:
 * 1. Project Overview
 * 2. Problem Statement and Pain Points
 * 3. Proposed Solution and Architecture
 * 4. Technology Stack and Implementation
 * 5. Project Structure and References
 */
export function buildEvidenceBasedSlidesFallback(params: {
  fullName: string;
  repoUrl?: string;
  commitSha: string;
  summary: string;
  facts: RepoFacts;
  overview?: IRepoOverview | null;
  architectureDiagram?: ArchitectureDiagramData | null;
}): { archetype: RepoArchetype; slides: SlideV2[] } {
  const { fullName, repoUrl, commitSha, summary, facts, overview, architectureDiagram } = params;
  const archetype = detectRepoArchetype(facts);
  const firstSentence = summary.split(/(?<=[.!?])\s+/)[0] ?? summary;
  const shortSha = commitSha.slice(0, 7);

  // Slide 1 — Project Overview
  const slide1: SlideV2 = {
    id: "slide_1_overview",
    section: "Project Overview",
    title: fullName,
    subtitle: `${archetypeLabel(archetype)} · commit ${shortSha}`,
    layout: "hero",
    bullets: [
      firstSentence,
      overview?.whatItDoes && overview.whatItDoes !== firstSentence
        ? overview.whatItDoes
        : `Analysed ${facts.fileCount} source files across ${facts.languages.length} language(s).`,
      overview?.whoItIsFor
        ? `Intended users: ${overview.whoItIsFor}`
        : "Intended users: not explicitly stated in scanned files.",
    ].slice(0, 4),
    speakerNotes: `${fullName} is a ${archetypeLabel(archetype).toLowerCase()} analysed at commit ${shortSha}. ${firstSentence}`,
    visual: {
      kind: "metrics",
      items: [
        { label: "Files", value: String(facts.fileCount) },
        { label: "API Routes", value: String(facts.routes.length) },
        { label: "Models", value: String(facts.models.length) },
        { label: "Modules", value: String(facts.graph.nodes.length) },
      ],
    },
    evidence: [`commit:${shortSha}`, ...facts.keyFiles.slice(0, 2)],
  };

  // Slide 2 — Problem Statement and Pain Points (grounded only in repo evidence)
  const problemBullets: string[] = [];
  if (overview?.whatItDoes) {
    problemBullets.push(`Core need addressed: ${overview.whatItDoes}`);
  } else {
    problemBullets.push(firstSentence);
  }
  problemBullets.push(
    "Only repository evidence is cited here; no external user research or survey claims are assumed.",
  );
  if ((facts.features ?? []).length > 0) {
    problemBullets.push(
      `Functional areas present in code: ${(facts.features ?? []).slice(0, 4).map((f) => f.id.split("/").pop()).join(", ")}.`,
    );
  }

  const slide2: SlideV2 = {
    id: "slide_2_problem",
    section: "Problem Statement & Pain Points",
    title: "What problem this repository addresses",
    layout: "problem",
    bullets: problemBullets.slice(0, 4),
    speakerNotes: `Based on the scanned code and README, ${fullName} focuses on solving the need described in its overview without assuming unverified user feedback.`,
    evidence: facts.keyFiles.slice(0, 2),
  };

  // Slide 3 — Proposed Solution and Architecture
  const archGroups = architectureDiagram?.groups?.length
    ? architectureDiagram.groups.map((g) => ({
        label: g.label,
        count: architectureDiagram.nodes.filter((n) => n.group === g.id).length,
      }))
    : facts.graph.nodes.slice(0, 5).map((n) => ({ label: n.id, count: n.files }));

  const sampleFlow = facts.flowChains?.[0];
  const archBullets: string[] = [
    architectureDiagram?.groups?.length
      ? `Component layers identified: ${architectureDiagram.groups.map((g) => g.label).join(", ")}.`
      : `Code is divided across ${facts.graph.nodes.length} main module director${facts.graph.nodes.length === 1 ? "y" : "ies"}.`,
    `${(facts.edgeProofs ?? []).length} import/API relationship(s) derived from static analysis.`,
  ];
  if (sampleFlow) {
    archBullets.push(
      `Example verified flow: ${sampleFlow.from.split("/").pop()} calls ${sampleFlow.url} → ${sampleFlow.to.split("/").pop()}.`,
    );
  }

  const slide3: SlideV2 = {
    id: "slide_3_architecture",
    section: "Proposed Solution & Architecture",
    title: "How components are organised and connected",
    layout: "architecture",
    bullets: archBullets.slice(0, 4),
    speakerNotes: `The solution separates responsibilities into ${archGroups.map((g) => g.label).join(", ") || "core modules"}, with every connection backed by static-analysis evidence.`,
    visual: { kind: "layers", groups: archGroups.slice(0, 6) },
    evidence: (facts.edgeProofs ?? []).slice(0, 3).map((e) => `${e.fromFile}:${e.fromLine}`),
  };

  // Slide 4 — Technology Stack and Implementation
  const stackGroups = overview?.stackGrouped?.length
    ? overview.stackGrouped.map((g) => ({
        category: g.category,
        items: g.items.map((i) => i.name).slice(0, 6),
      }))
    : [{ category: "Detected Stack", items: facts.stack.slice(0, 8) }];

  const stackBullets: string[] = [
    facts.languages.length > 0
      ? `Languages: ${facts.languages.slice(0, 4).map((l) => `${l.name} (${l.files} files)`).join(", ")}.`
      : "No primary languages detected.",
    facts.models.length > 0
      ? `Data schemas: ${facts.models.slice(0, 4).map((m) => m.name).join(", ")} (${facts.models.length} total).`
      : "No database schema definitions identified in scanned files.",
    `${facts.dependencies.length} package dependenc${facts.dependencies.length === 1 ? "y" : "ies"} detected from manifests.`,
  ];

  const slide4: SlideV2 = {
    id: "slide_4_stack",
    section: "Technology Stack & Implementation",
    title: "Languages, frameworks and implementation details",
    layout: "stack",
    bullets: stackBullets.slice(0, 4),
    speakerNotes: "These technologies were detected directly from manifest files and source imports inside the repository.",
    visual: { kind: "stack_groups", groups: stackGroups.filter((g) => g.items.length > 0).slice(0, 5) },
    evidence: facts.models.slice(0, 3).map((m) => m.file),
  };

  // Slide 5 — Project Structure and References
  const folderItems = (overview?.folderTree ?? facts.graph.nodes.map((n) => ({ path: n.id, files: n.files })))
    .filter((f) => f.path && f.path !== "(root)")
    .slice(0, 8);

  const refBullets: string[] = [
    folderItems.length > 0
      ? `Major directories: ${folderItems.slice(0, 4).map((f) => f.path).join(", ")}.`
      : "Flat repository layout with files at root level.",
    facts.keyFiles.length > 0
      ? `Key entry files: ${facts.keyFiles.slice(0, 3).map((f) => f.split("/").pop()).join(", ")}.`
      : "Key entry files not identified.",
    repoUrl ? `Repository reference: ${repoUrl}` : `Analysed commit: ${shortSha}`,
  ];

  const slide5: SlideV2 = {
    id: "slide_5_structure",
    section: "Project Structure & References",
    title: "Key directories, entry files and references",
    layout: "structure",
    bullets: refBullets.slice(0, 4),
    speakerNotes: `To explore ${fullName} further, start with its major directories and the key entry files listed on this slide.`,
    visual: { kind: "folders", items: folderItems },
    evidence: facts.keyFiles.slice(0, 3),
  };

  return {
    archetype,
    slides: [slide1, slide2, slide3, slide4, slide5],
  };
}
