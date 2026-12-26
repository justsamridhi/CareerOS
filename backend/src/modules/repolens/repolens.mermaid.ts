import type { RepoFacts } from "./repolens.analyze.js";
import type { ArchitectureDiagramData } from "./repolens.architecture.js";
import {
  buildTypedDependencyEdges,
  stableGraphId,
  type DirectoryNode,
} from "./repolens.graph.js";

/**
 * Safely escapes characters that could break Mermaid node or edge label syntax.
 */
export function escapeMermaidLabel(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/["`<>]/g, "'")
    .replace(/[[\]{}()]/g, " ")
    .replace(/\|/g, "/")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);
}

/**
 * Generates Mermaid matching the Layered architecture view with subgraphs,
 * category styling, typed relationships, and deterministic ordering.
 */
export function buildLayeredMermaid(diagram: ArchitectureDiagramData): string {
  const lines: string[] = ["flowchart TB"];

  lines.push("  classDef people fill:#E2EEFA,stroke:#6D9BC7,color:#0B2545");
  lines.push("  classDef experience fill:#FDFBF6,stroke:#D5BE98,color:#0B2545");
  lines.push("  classDef api fill:#F7FBFA,stroke:#8EB8AE,color:#0B2545");
  lines.push("  classDef intelligence fill:#F6FAFE,stroke:#88B4D6,color:#0B2545");
  lines.push("  classDef data fill:#F8F9FC,stroke:#9EAAC0,color:#0B2545");
  lines.push("  classDef other fill:#F5F5F4,stroke:#A8A29E,color:#0B2545");

  const nodeIdMap = new Map<string, string>();
  const sortedGroups = [...diagram.groups].sort((a, b) => a.id.localeCompare(b.id));

  for (const g of sortedGroups) {
    const items = diagram.nodes
      .filter((n) => n.group === g.id)
      .sort((a, b) => a.name.localeCompare(b.name) || a.file.localeCompare(b.file));
    if (items.length === 0) continue;

    const sgId = stableGraphId("sg", g.id);
    lines.push(`  subgraph ${sgId}["${escapeMermaidLabel(g.label.toUpperCase())}"]`);
    for (const n of items) {
      const mId = stableGraphId("n", `${n.id}_${n.file}`);
      nodeIdMap.set(n.id, mId);
      const label = escapeMermaidLabel(
        n.isActor ? n.name : `${n.name} (${n.file.split("/").pop() ?? n.file})`,
      );
      if (n.isActor) {
        lines.push(`    ${mId}(("${label}")):::${n.group}`);
      } else {
        lines.push(`    ${mId}["${label}"]:::${n.group}`);
      }
    }
    lines.push("  end");
  }

  const sortedEdges = [...diagram.edges].sort(
    (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
  );
  for (const e of sortedEdges) {
    const fromId = nodeIdMap.get(e.from);
    const toId = nodeIdMap.get(e.to);
    if (!fromId || !toId) continue;
    const edgeLabel = escapeMermaidLabel(
      e.relationType ? `${e.relationType}: ${e.verb}` : e.verb,
    );
    const arrow = e.inferred ? "-.->" : "-->";
    lines.push(`  ${fromId} ${arrow}|"${edgeLabel}"| ${toId}`);
  }

  return lines.join("\n");
}

/**
 * Generates Mermaid matching the nested Directory tree + verified dependency links.
 * Explicitly notes when output is filtered for readability on huge repos.
 */
export function buildDirectoryMermaid(
  tree: DirectoryNode,
  facts: RepoFacts,
  maxFolders = 36,
): string {
  const lines: string[] = ["flowchart LR"];
  let emitted = 0;
  let truncated = false;
  const dirIdMap = new Map<string, string>();

  const walk = (node: DirectoryNode, depth: number) => {
    if (depth > 3 || emitted >= maxFolders) {
      if (node.folders.length > 0) truncated = true;
      return;
    }

    const visibleChildren = node.folders.slice(0, 10);
    if (node.folders.length > visibleChildren.length) truncated = true;

    for (const child of visibleChildren) {
      if (emitted >= maxFolders) {
        truncated = true;
        break;
      }
      emitted += 1;
      const sgId = stableGraphId("dir", child.path);
      dirIdMap.set(child.path, sgId);
      const label = escapeMermaidLabel(`${child.name} (${child.fileCount})`);

      if (child.folders.length > 0 && depth < 2) {
        lines.push(`${"  ".repeat(depth + 1)}subgraph ${sgId}["${label}"]`);
        walk(child, depth + 1);
        lines.push(`${"  ".repeat(depth + 1)}end`);
      } else {
        lines.push(`${"  ".repeat(depth + 1)}${sgId}["${label}"]`);
      }
    }
  };

  walk(tree, 0);

  // Add verified folder-to-folder edges
  const edges = buildTypedDependencyEdges(facts);
  const pairSeen = new Set<string>();
  const findMappedDir = (filePath: string): string | null => {
    const parts = filePath.split("/");
    for (let i = parts.length - 1; i >= 1; i--) {
      const candidate = parts.slice(0, i).join("/");
      const id = dirIdMap.get(candidate);
      if (id) return id;
    }
    return null;
  };

  for (const e of edges) {
    const fromDir = findMappedDir(e.from);
    const toDir = findMappedDir(e.to);
    if (!fromDir || !toDir || fromDir === toDir) continue;
    const key = `${fromDir}|${toDir}|${e.type}`;
    if (pairSeen.has(key)) continue;
    pairSeen.add(key);
    lines.push(`  ${fromDir} -->|"${escapeMermaidLabel(e.type)}"| ${toDir}`);
    if (pairSeen.size >= 40) break;
  }

  if (truncated) {
    lines.push("  %% Filtered view: nested repository exceeds display limit.");
  }

  return lines.join("\n");
}

