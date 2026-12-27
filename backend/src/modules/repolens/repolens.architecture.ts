import type { RepoFacts } from "./repolens.analyze.js";
import {
  buildTypedDependencyEdges,
  stableGraphId,
  type RelationType,
} from "./repolens.graph.js";

export type ArchGroupId = string;

export const DIAGRAM_VERSION = "2";

export interface ArchGroup {
  id: ArchGroupId;
  label: string;
}

export interface ArchNode {
  id: string;
  group: ArchGroupId;
  name: string;
  file: string;
  line?: number;
  description?: string;
  isActor?: boolean;
  confidence?: "high" | "medium" | "low";
}

export interface ArchEdge {
  id?: string;
  from: string;
  to: string;
  verb: string;
  relationType?: RelationType;
  inferred?: boolean;
  proof?: string;
  verbVerified?: boolean;
}

export interface ArchitectureDiagramData {
  diagramVersion?: string;
  source: "ai_validated" | "fallback";
  notice: string | null;
  groups: ArchGroup[];
  nodes: ArchNode[];
  edges: ArchEdge[];
}

export const ARCH_GROUP_LABELS: Record<ArchGroupId, string> = {
  people: "People",
  experience: "Experience",
  api: "API",
  intelligence: "Intelligence",
  data: "Data",
  other: "Other",
};

const GROUP_ORDER: ArchGroupId[] = [
  "people",
  "experience",
  "api",
  "intelligence",
  "data",
  "other",
];

/**
 * Multi-signal classification using path, flowChains, models, routes, and imports.
 * Low-confidence files are honestly placed in "other" instead of forced into "experience".
 */
export function classifyFileWithConfidence(
  filePath: string,
  facts?: RepoFacts,
): { group: ArchGroupId; confidence: "high" | "medium" | "low" } {
  const s = filePath.toLowerCase();
  const scores: { experience: number; api: number; intelligence: number; data: number } = {
    experience: 0,
    api: 0,
    intelligence: 0,
    data: 0,
  };

  // Signal 1: structural role from static analysis facts
  if (facts) {
    if (facts.models.some((m) => m.file === filePath)) scores.data += 4;
    if ((facts.flowChains ?? []).some((c) => c.from === filePath)) scores.experience += 3;
    if ((facts.flowChains ?? []).some((c) => c.to === filePath)) scores.api += 3;
    if (facts.routes.some((r) => r.toLowerCase().includes((s.split("/").pop() ?? "").replace(/\..*$/, "")))) {
      scores.api += 1;
    }
  }

  // Signal 2: file path / extension conventions
  if (/\.(tsx|jsx|vue|svelte|css|html)$/.test(s) || /(^|\/)(pages|components|ui|frontend|web|client)\//.test(s)) {
    scores.experience += 2;
  }
  if (/(^|\/)(routes?|controllers?|api|endpoints?|middleware)\b|\.routes?\./.test(s)) {
    scores.api += 2;
  }
  if (/(^|\/)(services?|ai|sarvam|jobs?|analyz|engine|match|providers?|adapters?|orchestrat)\b|\.service\./.test(s)) {
    scores.intelligence += 2;
  }
  if (/(^|\/)(models?|schemas?|prisma|mongo|db|database|entities?|migrations?)\b|\.models?\./.test(s)) {
    scores.data += 2;
  }

  const ranked: Array<["experience" | "api" | "intelligence" | "data", number]> = [
    ["experience", scores.experience],
    ["api", scores.api],
    ["intelligence", scores.intelligence],
    ["data", scores.data],
  ];
  ranked.sort((a, b) => b[1] - a[1]);
  const [bestGroup, bestScore] = ranked[0]!;

  if (bestScore === 0) return { group: "other", confidence: "low" };
  if (bestScore >= 3) return { group: bestGroup, confidence: "high" };
  return { group: bestGroup, confidence: "medium" };
}

export function classifyFileGroup(filePath: string, facts?: RepoFacts): ArchGroupId {
  return classifyFileWithConfidence(filePath, facts).group;
}

function humanNodeName(filePath: string): string {
  const base = (filePath.split("/").pop() ?? filePath)
    .replace(/\.(ts|tsx|js|jsx|mjs|cjs|py)$/i, "")
    .replace(/\.(routes?|service|model|models|controller|panel|page|view|api)$/i, (m) => {
      const tag = m.slice(1);
      return ` ${tag}`;
    })
    .replace(/[-_.]/g, " ");
  return base.replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Collects every real file path visible in RepoFacts so we can strictly validate AI output.
 */
export function collectKnownFiles(facts: RepoFacts): Set<string> {
  const set = new Set<string>();
  for (const f of facts.keyFiles) set.add(f);
  for (const m of facts.models) set.add(m.file);
  for (const e of facts.edgeProofs ?? []) {
    set.add(e.fromFile);
    set.add(e.toFile);
  }
  for (const c of facts.flowChains ?? []) {
    set.add(c.from);
    set.add(c.to);
  }
  for (const feat of facts.features ?? []) {
    for (const f of feat.files) set.add(f);
  }
  return set;
}

function buildFilePairProofMap(facts: RepoFacts): Map<string, { proof: string; relationType: RelationType }> {
  const map = new Map<string, { proof: string; relationType: RelationType }>();
  for (const e of buildTypedDependencyEdges(facts)) {
    const key = `${e.from}|${e.to}`;
    if (!map.has(key)) {
      map.set(key, { proof: e.evidence, relationType: e.type });
    }
  }
  return map;
}

function isEdgeProven(
  fromNode: ArchNode,
  toNode: ArchNode,
  proofMap: Map<string, { proof: string; relationType: RelationType }>,
  facts: RepoFacts,
): { proven: boolean; inferred: boolean; proof?: string; relationType?: RelationType } {
  if (fromNode.group === "people" && toNode.group === "experience") {
    return {
      proven: true,
      inferred: true,
      proof: `Inferred user flow to ${toNode.file}`,
      relationType: "CALLS",
    };
  }
  const direct = proofMap.get(`${fromNode.file}|${toNode.file}`);
  if (direct) {
    return {
      proven: true,
      inferred: false,
      proof: direct.proof,
      relationType: direct.relationType,
    };
  }

  const moduleProof = (facts.edgeProofs ?? []).find(
    (p) => fromNode.file.startsWith(p.fromModule) && toNode.file.startsWith(p.toModule),
  );
  if (moduleProof) {
    return {
      proven: true,
      inferred: false,
      proof: `${moduleProof.fromFile}:${moduleProof.fromLine} -> ${moduleProof.toFile} (${moduleProof.label})`,
      relationType: moduleProof.kind === "api" ? "ROUTES_TO" : "IMPORTS",
    };
  }

  return { proven: false, inferred: false };
}

/**
 * Validates AI-returned nodes & edges against real code facts.
 * Produces stable deterministic IDs and sorted ordering.
 */
export function validateArchitectureDraft(
  draft: {
    groups?: Array<{ id: string; label: string }>;
    nodes: Array<{ id: string; group: ArchGroupId; name: string; file: string; line?: number; description?: string }>;
    edges: Array<{ from: string; to: string; verb: string }>;
  },
  facts: RepoFacts,
): ArchitectureDiagramData {
  const knownFiles = collectKnownFiles(facts);
  const proofMap = buildFilePairProofMap(facts);

  const validNodes: ArchNode[] = [];
  const nodeById = new Map<string, ArchNode>();

  for (const n of draft.nodes.slice(0, 30)) {
    if (nodeById.has(n.id)) continue;
    const isActor = n.group === "people" || n.file === "(actor)";
    if (!isActor && !knownFiles.has(n.file)) continue;
    const classified = isActor
      ? { group: "people", confidence: "high" as const }
      : classifyFileWithConfidence(n.file, facts);

    const archNode: ArchNode = {
      id: n.id,
      group: n.group.trim() || classified.group,
      name: n.name.trim().slice(0, 60) || (isActor ? "User" : humanNodeName(n.file)),
      file: isActor ? "(actor)" : n.file,
      line: typeof n.line === "number" && n.line > 0 ? n.line : undefined,
      description: n.description?.trim().slice(0, 200),
      isActor,
      confidence: classified.confidence,
    };
    validNodes.push(archNode);
    nodeById.set(archNode.id, archNode);
  }

  if (
    !validNodes.some((n) => n.group === "people") &&
    validNodes.some((n) => n.group === "experience")
  ) {
    const student: ArchNode = {
      id: "student",
      group: "people",
      name: "Student",
      file: "(actor)",
      description: "Interacts with pages in the browser.",
      isActor: true,
      confidence: "high",
    };
    validNodes.unshift(student);
    nodeById.set(student.id, student);
  }

  const validEdges: ArchEdge[] = [];
  const seenEdges = new Set<string>();
  for (const e of draft.edges) {
    const from = nodeById.get(e.from);
    const to = nodeById.get(e.to);
    if (!from || !to || from.id === to.id) continue;
    const key = `${from.id}->${to.id}`;
    if (seenEdges.has(key)) continue;

    const check = isEdgeProven(from, to, proofMap, facts);
    if (!check.proven) continue;

    seenEdges.add(key);
    validEdges.push({
      id: stableGraphId("e", key),
      from: from.id,
      to: to.id,
      verb: e.verb.trim().slice(0, 36) || "calls",
      relationType: check.relationType,
      inferred: check.inferred,
      proof: check.proof,
    });
  }

  const studentNode = validNodes.find((n) => n.group === "people");
  if (studentNode && !validEdges.some((e) => e.from === studentNode.id)) {
    for (const fe of validNodes.filter((n) => n.group === "experience").slice(0, 2)) {
      const key = `${studentNode.id}->${fe.id}`;
      validEdges.push({
        id: stableGraphId("e", key),
        from: studentNode.id,
        to: fe.id,
        verb: "uses",
        relationType: "CALLS",
        inferred: true,
        proof: `Inferred user flow to ${fe.file}`,
      });
    }
  }

  validNodes.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  validEdges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));

  const usedGroups = new Set(validNodes.map((n) => n.group));
  const draftGroupLabels = new Map(
    (draft.groups ?? []).map((g) => [g.id, g.label.trim() || g.id]),
  );
  const orderedIds = [
    ...GROUP_ORDER.filter((g) => usedGroups.has(g)),
    ...[...usedGroups].filter((g) => !GROUP_ORDER.includes(g)).sort(),
  ];
  const groups = orderedIds.map((id) => ({
    id,
    label: draftGroupLabels.get(id) ?? ARCH_GROUP_LABELS[id] ?? id,
  }));

  return {
    diagramVersion: DIAGRAM_VERSION,
    source: "ai_validated",
    notice: null,
    groups,
    nodes: validNodes,
    edges: validEdges,
  };
}

/**
 * Deterministic architecture diagram built strictly from code facts (no AI needed).
 * Same facts always produce the exact same node IDs, edge IDs, and ordering.
 */
export function buildFallbackArchitecture(
  facts: RepoFacts,
  notice = "AI architecture grouping is temporarily unavailable; showing diagram built directly from code facts.",
): ArchitectureDiagramData {
  const proofMap = buildFilePairProofMap(facts);
  const chosenFiles = new Map<string, ArchNode>();

  const addFile = (file: string, forcedGroup?: ArchGroupId, name?: string) => {
    if (!file || chosenFiles.has(file) || chosenFiles.size >= 24) return;
    const classified = classifyFileWithConfidence(file, facts);
    chosenFiles.set(file, {
      id: stableGraphId("n", file),
      group: forcedGroup ?? classified.group,
      name: name ?? humanNodeName(file),
      file,
      confidence: classified.confidence,
    });
  };

  for (const c of [...(facts.flowChains ?? [])].sort((a, b) => a.from.localeCompare(b.from)).slice(0, 10)) {
    addFile(c.from, "experience");
    addFile(c.to, "api");
    if (c.model) {
      const modelDef = facts.models.find((m) => m.name === c.model);
      if (modelDef) addFile(modelDef.file, "data", modelDef.name);
    }
  }

  for (const f of [...facts.keyFiles].sort()) {
    if (chosenFiles.size >= 22) break;
    if (classifyFileGroup(f, facts) === "intelligence") addFile(f, "intelligence");
  }

  for (const m of [...facts.models].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 5)) {
    addFile(m.file, "data", m.name);
  }
  for (const f of [...facts.keyFiles].sort()) {
    if (chosenFiles.size >= 24) break;
    addFile(f);
  }

  const nodes: ArchNode[] = [...chosenFiles.values()].sort(
    (a, b) => a.group.localeCompare(b.group) || a.file.localeCompare(b.file),
  );
  const hasFrontend = nodes.some((n) => n.group === "experience");
  const student: ArchNode | null = hasFrontend
    ? {
        id: "student",
        group: "people",
        name: "Student",
        file: "(actor)",
        description: "Interacts with pages in the browser.",
        isActor: true,
        confidence: "high",
      }
    : null;
  if (student) nodes.unshift(student);

  const edges: ArchEdge[] = [];
  const seen = new Set<string>();

  if (student) {
    for (const fe of nodes.filter((n) => n.group === "experience").slice(0, 2)) {
      const key = `${student.id}->${fe.id}`;
      edges.push({
        id: stableGraphId("e", key),
        from: student.id,
        to: fe.id,
        verb: "uses",
        relationType: "CALLS",
        inferred: true,
        proof: `Inferred user flow to ${fe.file}`,
      });
    }
  }

  for (const a of nodes) {
    if (a.isActor) continue;
    for (const b of nodes) {
      if (b.isActor || a.id === b.id) continue;
      const hit = proofMap.get(`${a.file}|${b.file}`);
      if (!hit) continue;
      const key = `${a.id}->${b.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({
        id: stableGraphId("e", key),
        from: a.id,
        to: b.id,
        verb:
          hit.relationType === "ROUTES_TO"
            ? "calls API"
            : hit.relationType === "CONNECTS_TO"
              ? "reads / writes"
              : hit.relationType === "USES_SERVICE"
                ? "uses service"
                : "imports",
        relationType: hit.relationType,
        inferred: false,
        proof: hit.proof,
      });
    }
  }

  edges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));

  const usedGroups = new Set(nodes.map((n) => n.group));
  const groups = GROUP_ORDER.filter((g) => usedGroups.has(g)).map((id) => ({
    id,
    label: ARCH_GROUP_LABELS[id] ?? id,
  }));

  return {
    diagramVersion: DIAGRAM_VERSION,
    source: "fallback",
    notice,
    groups,
    nodes,
    edges,
  };
}
