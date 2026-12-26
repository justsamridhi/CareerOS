import type { RepoFacts, RepoFile } from "./repolens.analyze.js";

/**
 * Explicit relationship types supported by static-analysis evidence.
 * Never fabricate an edge without source evidence.
 */
export type RelationType =
  | "IMPORTS"
  | "CALLS"
  | "USES_SERVICE"
  | "READS_FROM"
  | "WRITES_TO"
  | "ROUTES_TO"
  | "CONNECTS_TO";

export interface DirectoryFileNode {
  id: string;
  name: string;
  path: string;
  size: number;
  language: string | null;
  inDegree: number;
  outDegree: number;
}

export interface DirectoryNode {
  id: string;
  name: string;
  path: string;
  fileCount: number;
  totalSize: number;
  inDegree: number;
  outDegree: number;
  languages: Record<string, number>;
  folders: DirectoryNode[];
  files: DirectoryFileNode[];
}

export interface TypedDependencyEdge {
  id: string;
  from: string;
  to: string;
  type: RelationType;
  label: string;
  verified: boolean;
  evidence: string;
}

const EXT_LANG: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  jsx: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  py: "Python",
  json: "JSON",
  css: "CSS",
  scss: "CSS",
  html: "HTML",
  md: "Markdown",
  yml: "YAML",
  yaml: "YAML",
  sql: "SQL",
  go: "Go",
  rs: "Rust",
  java: "Java",
};

const IGNORED_TREE_DIR = /(^|\/)(node_modules|\.git|dist|build|\.next|coverage|__pycache__)(\/|$)/i;

/**
 * Produces a stable, deterministic, Mermaid-safe identifier from any path or label.
 */
export function stableGraphId(prefix: string, raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
  }
  return `${prefix}_${clean || "node"}_${hash.toString(36).slice(0, 6)}`;
}

function detectLanguage(path: string): string | null {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LANG[ext] ?? null;
}

/**
 * Infers the most accurate verified RelationType from static-analysis evidence.
 */
export function inferRelationType(params: {
  kind: "import" | "api";
  fromFile: string;
  toFile: string;
  label: string;
}): RelationType {
  const toLower = params.toFile.toLowerCase();
  const labelLower = params.label.toLowerCase();
  if (params.kind === "api") {
    if (/route|router|controller/.test(toLower)) return "ROUTES_TO";
    return "CALLS";
  }
  if (/model|schema|prisma|mongo|db\//.test(toLower)) {
    if (/write|save|create|update|delete|insert/.test(labelLower)) return "WRITES_TO";
    if (/read|find|get|list|query/.test(labelLower)) return "READS_FROM";
    return "CONNECTS_TO";
  }
  if (/service|sarvam|client|provider|adapter/.test(toLower)) return "USES_SERVICE";
  return "IMPORTS";
}

/**
 * Builds deduplicated, deterministically ordered typed dependency edges from RepoFacts.
 */
export function buildTypedDependencyEdges(facts: RepoFacts): TypedDependencyEdge[] {
  const byKey = new Map<string, TypedDependencyEdge>();

  for (const e of facts.edgeProofs ?? []) {
    if (!e.fromFile || !e.toFile || e.fromFile === e.toFile) continue;
    const relType = inferRelationType({
      kind: e.kind,
      fromFile: e.fromFile,
      toFile: e.toFile,
      label: e.label,
    });
    const key = `${e.fromFile}|${e.toFile}|${relType}`;
    if (byKey.has(key)) continue;
    byKey.set(key, {
      id: stableGraphId("e", key),
      from: e.fromFile,
      to: e.toFile,
      type: relType,
      label: e.label || relType.toLowerCase().replace(/_/g, " "),
      verified: true,
      evidence: `${e.fromFile}:${e.fromLine} -> ${e.toFile} (${e.label})`,
    });
  }

  for (const c of facts.flowChains ?? []) {
    if (c.from && c.to && c.from !== c.to) {
      const key = `${c.from}|${c.to}|ROUTES_TO`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          id: stableGraphId("e", key),
          from: c.from,
          to: c.to,
          type: "ROUTES_TO",
          label: `calls ${c.url}`,
          verified: true,
          evidence: `${c.from}:${c.fromLine ?? 1} calls ${c.url} -> ${c.to}`,
        });
      }
    }
    if (c.model) {
      const modelDef = facts.models.find((m) => m.name === c.model);
      if (modelDef && modelDef.file !== c.to) {
        const key = `${c.to}|${modelDef.file}|CONNECTS_TO`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            id: stableGraphId("e", key),
            from: c.to,
            to: modelDef.file,
            type: "CONNECTS_TO",
            label: `uses model ${c.model}`,
            verified: true,
            evidence: `${c.to}:${c.toLine ?? 1} uses model ${c.model}`,
          });
        }
      }
    }
  }

  return [...byKey.values()].sort(
    (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.type.localeCompare(b.type),
  );
}

/**
 * Builds the COMPLETE nested repository directory tree (never truncated to 24 nodes).
 * Tracks file counts, language distribution, and verified incoming/outgoing dependency counts.
 */
export function buildCompleteDirectoryTree(
  treeFiles: RepoFile[],
  facts: RepoFacts,
): DirectoryNode {
  const edges = buildTypedDependencyEdges(facts);
  const fileIn = new Map<string, number>();
  const fileOut = new Map<string, number>();
  for (const e of edges) {
    fileOut.set(e.from, (fileOut.get(e.from) ?? 0) + 1);
    fileIn.set(e.to, (fileIn.get(e.to) ?? 0) + 1);
  }

  const root: DirectoryNode = {
    id: stableGraphId("dir", "(root)"),
    name: "(root)",
    path: "",
    fileCount: 0,
    totalSize: 0,
    inDegree: 0,
    outDegree: 0,
    languages: {},
    folders: [],
    files: [],
  };

  const folderMap = new Map<string, DirectoryNode>([["", root]]);
  const seenPaths = new Set<string>();

  const ensureFolder = (folderPath: string): DirectoryNode => {
    const existing = folderMap.get(folderPath);
    if (existing) return existing;

    const parts = folderPath.split("/");
    const name = parts[parts.length - 1] ?? folderPath;
    const parentPath = parts.slice(0, -1).join("/");
    const parent = ensureFolder(parentPath);

    const node: DirectoryNode = {
      id: stableGraphId("dir", folderPath),
      name,
      path: folderPath,
      fileCount: 0,
      totalSize: 0,
      inDegree: 0,
      outDegree: 0,
      languages: {},
      folders: [],
      files: [],
    };
    folderMap.set(folderPath, node);
    parent.folders.push(node);
    return node;
  };

  for (const f of treeFiles) {
    const cleanPath = f.path.replace(/^\/+/, "").replace(/\/+/g, "/");
    if (!cleanPath || seenPaths.has(cleanPath) || IGNORED_TREE_DIR.test(cleanPath)) continue;
    seenPaths.add(cleanPath);

    const parts = cleanPath.split("/");
    const fileName = parts.pop()!;
    const folderPath = parts.join("/");
    const folder = ensureFolder(folderPath);
    const lang = detectLanguage(cleanPath);

    folder.files.push({
      id: stableGraphId("file", cleanPath),
      name: fileName,
      path: cleanPath,
      size: Math.max(0, f.size),
      language: lang,
      inDegree: fileIn.get(cleanPath) ?? 0,
      outDegree: fileOut.get(cleanPath) ?? 0,
    });
  }

  // Roll up counts, sizes, languages, and degrees bottom-up deterministically.
  const rollup = (node: DirectoryNode): void => {
    node.folders.sort((a, b) => a.name.localeCompare(b.name));
    node.files.sort((a, b) => a.name.localeCompare(b.name));

    let fileCount = node.files.length;
    let totalSize = 0;
    let inDegree = 0;
    let outDegree = 0;
    const languages: Record<string, number> = {};

    for (const file of node.files) {
      totalSize += file.size;
      inDegree += file.inDegree;
      outDegree += file.outDegree;
      if (file.language) {
        languages[file.language] = (languages[file.language] ?? 0) + 1;
      }
    }

    for (const child of node.folders) {
      rollup(child);
      fileCount += child.fileCount;
      totalSize += child.totalSize;
      inDegree += child.inDegree;
      outDegree += child.outDegree;
      for (const [lang, count] of Object.entries(child.languages)) {
        languages[lang] = (languages[lang] ?? 0) + count;
      }
    }

    node.fileCount = fileCount;
    node.totalSize = totalSize;
    node.inDegree = inDegree;
    node.outDegree = outDegree;
    node.languages = languages;
  };

  rollup(root);
  return root;
}

