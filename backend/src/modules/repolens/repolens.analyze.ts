import ts from "typescript";

/**
 * Deterministic static code analysis for RepoLens using the TypeScript compiler API.
 * Zero AI here — every fact, import, mount, route, model, and call chain is read from code.
 * Never executes repository code.
 */

export const ANALYZER_VERSION = "3";

export interface RepoFile {
  path: string;
  size: number;
}

export interface GraphNode {
  id: string;
  files: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  count: number;
}

export interface RepoGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ModelDef {
  name: string;
  file: string;
  line: number;
  kind: "mongoose" | "prisma" | "sqlalchemy" | "sql";
}

export interface RouterMount {
  prefix: string;
  routerSymbol: string;
  routerFile: string | null;
  mountFile: string;
  mountLine: number;
}

export interface RouteHandler {
  method: string;
  path: string;
  fullUrl: string;
  file: string;
  line: number;
  model: string | null;
}

export interface RepoFlowChain {
  from: string;
  fromLine?: number;
  url: string;
  to: string;
  toLine?: number;
  model: string | null;
}

export interface EdgeProof {
  fromModule: string;
  toModule: string;
  fromFile: string;
  fromLine: number;
  toFile: string;
  kind: "import" | "api";
  label: string;
}

export interface FeatureSummaryItem {
  id: string;
  files: string[];
  fileCount: number;
}

export interface SkipReport {
  totalInTree: number;
  selectedCount: number;
  ignoredDir: number;
  secret: number;
  binary: number;
  lockfile: number;
  oversized: number;
  nonCode: number;
  overBudget: number;
}

export interface CodeChunk {
  id: string;
  folder: string;
  feature: string;
  files: string[];
  approxTokens: number;
  content: string;
}

export interface ChunkBudgetLimits {
  maxChunks?: number;
  maxTokens?: number;
}

export interface OmittedChunkInfo {
  id: string;
  feature: string;
  files: string[];
  approxTokens: number;
  reason: "max_chunks" | "max_tokens";
}

export const DEFAULT_CHUNK_BUDGET: Required<ChunkBudgetLimits> = {
  maxChunks: 28,
  maxTokens: 90_000,
};

/**
 * Selects chunks within configurable maxChunks & maxTokens budgets:
 *   Pass 1: guarantees EVERY distinct feature gets at least one chunk (if possible).
 *   Pass 2: fills remaining budget with highest-priority chunks first.
 * Reports every omitted chunk and the exact reason it was left out.
 */
export function selectFeatureChunksWithBudget(
  chunks: CodeChunk[],
  limits: ChunkBudgetLimits = {},
): {
  selected: CodeChunk[];
  omitted: OmittedChunkInfo[];
  totalTokens: number;
  estimatedAiCalls: number;
} {
  const maxChunks = Math.max(1, limits.maxChunks ?? DEFAULT_CHUNK_BUDGET.maxChunks);
  const maxTokens = Math.max(1000, limits.maxTokens ?? DEFAULT_CHUNK_BUDGET.maxTokens);

  const scoreChunk = (c: CodeChunk) =>
    Math.min(...c.files.map((f) => fileImportanceScore(f)));

  const sorted = [...chunks].sort(
    (a, b) => scoreChunk(a) - scoreChunk(b) || b.files.length - a.files.length || a.id.localeCompare(b.id),
  );

  const selected: CodeChunk[] = [];
  const selectedIds = new Set<string>();
  const coveredFeatures = new Set<string>();
  const omitted: OmittedChunkInfo[] = [];
  let totalTokens = 0;

  // Pass 1: guarantee at least one chunk per distinct feature.
  for (const ch of sorted) {
    if (coveredFeatures.has(ch.feature)) continue;
    if (selected.length >= maxChunks) break;
    if (totalTokens + ch.approxTokens > maxTokens && selected.length > 0) continue;
    selected.push(ch);
    selectedIds.add(ch.id);
    coveredFeatures.add(ch.feature);
    totalTokens += ch.approxTokens;
  }

  // Pass 2: fill remaining budget with highest-priority chunks.
  for (const ch of sorted) {
    if (selectedIds.has(ch.id)) continue;
    if (selected.length >= maxChunks) {
      omitted.push({
        id: ch.id,
        feature: ch.feature,
        files: ch.files,
        approxTokens: ch.approxTokens,
        reason: "max_chunks",
      });
      continue;
    }
    if (totalTokens + ch.approxTokens > maxTokens) {
      omitted.push({
        id: ch.id,
        feature: ch.feature,
        files: ch.files,
        approxTokens: ch.approxTokens,
        reason: "max_tokens",
      });
      continue;
    }
    selected.push(ch);
    selectedIds.add(ch.id);
    totalTokens += ch.approxTokens;
  }

  return {
    selected,
    omitted,
    totalTokens,
    // chunk summaries + 1 final repo story call
    estimatedAiCalls: selected.length + 1,
  };
}

export interface RepoFacts {
  fileCount: number;
  languages: Array<{ name: string; files: number }>;
  dependencies: string[];
  stack: string[];
  routes: string[];
  models: ModelDef[];
  calls: string[];
  flowChains: RepoFlowChain[];
  graph: RepoGraph;
  keyFiles: string[];
  approxTokens: number;
  skipReport: SkipReport;
  features?: FeatureSummaryItem[];
  mounts?: RouterMount[];
  edgeProofs?: EdgeProof[];
  omittedChunks?: OmittedChunkInfo[];
}

export interface BudgetLimits {
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
  maxApproxTokens?: number;
}

export const DEFAULT_REPO_LIMITS: Required<BudgetLimits> = {
  maxFiles: 350,
  maxFileBytes: 600_000,
  maxTotalBytes: 6_000_000,
  maxApproxTokens: 1_200_000,
};

const SKIP_DIR =
  /(^|\/)(node_modules|dist|build|out|vendor|\.git|\.next|coverage|__pycache__|venv|\.venv|target|bin|obj)\//i;

const SECRET_FILE =
  /(^|\/)(\.env(\..*)?|.*\.(pem|key|p12|pfx|keystore|jks)|id_rsa(\.pub)?|id_ed25519|credentials.*\.json|serviceAccount.*\.json|secrets?\.(json|ya?ml|toml))$/i;

const LOCK_FILE =
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|Cargo\.lock|poetry\.lock|Gemfile\.lock|composer\.lock)$/i;

const BINARY_FILE =
  /\.(png|jpe?g|gif|webp|ico|bmp|svg|woff2?|ttf|eot|otf|mp3|mp4|wav|webm|mov|zip|tar|gz|7z|rar|pdf|docx?|xlsx?|pptx?|exe|dll|so|dylib|class|pyc|jar)$/i;

const LANG_MAP: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  jsx: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  py: "Python",
  java: "Java",
  go: "Go",
  rs: "Rust",
  cpp: "C++",
  c: "C",
  cs: "C#",
  php: "PHP",
  rb: "Ruby",
  kt: "Kotlin",
  swift: "Swift",
  dart: "Dart",
  html: "HTML",
  css: "CSS",
  sql: "SQL",
  prisma: "Prisma",
};

const JS_TS_FILE = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;
const CODE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs|py|prisma|sql)$/i;
const HTML_FILE = /\.html?$/i;
const EXTENSION_MANIFEST_FILE = /(^|\/)manifest\.json$/i;
const MANIFEST_FILE =
  /(^|\/)(package\.json|requirements\.txt|pyproject\.toml|go\.mod|pom\.xml|Cargo\.toml)$/i;
const README_FILE = /(^|\/)readme(\.[a-z0-9]+)?$/i;

const KNOWN_STACK: Record<string, string> = {
  next: "Next.js",
  react: "React",
  vue: "Vue",
  svelte: "Svelte",
  express: "Express",
  fastify: "Fastify",
  "@nestjs/core": "NestJS",
  mongoose: "MongoDB",
  mongodb: "MongoDB",
  pg: "PostgreSQL",
  prisma: "Prisma",
  "@prisma/client": "Prisma",
  "@supabase/supabase-js": "Supabase",
  firebase: "Firebase",
  tailwindcss: "Tailwind CSS",
  "@tailwindcss/vite": "Tailwind CSS",
  flask: "Flask",
  django: "Django",
  fastapi: "FastAPI",
  streamlit: "Streamlit",
  sqlalchemy: "SQLAlchemy",
  sarvamai: "Sarvam AI",
  "livekit-client": "LiveKit",
  "livekit-server-sdk": "LiveKit",
  axios: "Axios",
  zod: "Zod",
  zustand: "Zustand",
  typescript: "TypeScript",
  vite: "Vite",
  vitest: "Vitest",
  jest: "Jest",
  supertest: "Supertest",
  "@types/node": "Node.js",
};

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function fileImportanceScore(path: string): number {
  if (README_FILE.test(path)) return 0;
  if (MANIFEST_FILE.test(path)) return 1;
  if (/(^|\/)(main|index|app|server|page|layout|route|manage|schema)\.(ts|tsx|js|jsx|py|prisma)$/i.test(path)) {
    return 2;
  }
  if (/(api|route|routes|model|models|schema|controller|service|db|client|helper)/i.test(path)) {
    return 3;
  }
  return 4;
}

export function moduleOf(path: string): string {
  return path.split("/").slice(0, -1).slice(0, 2).join("/") || "(root)";
}

/**
 * Groups files by logical feature instead of blindly stopping at 2 folder levels.
 * Preserves module separation for nested structures like `backend/src/modules/speakflow/rehearse/*`.
 */
export function featureOf(path: string): string {
  const parts = path.split("/").filter(Boolean);
  const modIdx = parts.indexOf("modules");
  if (modIdx >= 0 && parts.length > modIdx + 1) {
    const first = parts[modIdx + 1]!;
    const second = parts[modIdx + 2];
    if (second && !second.includes(".")) {
      return `${first}/${second}`;
    }
    return first;
  }
  if (parts.length >= 2) {
    return parts.slice(0, Math.min(2, parts.length - 1)).join("/");
  }
  return "(root)";
}

function isLikelyMinified(text: string): boolean {
  return text.length > 20_000 && text.split("\n").length < 20;
}

export function filterAndRankFiles(
  files: RepoFile[],
  limits: BudgetLimits = {},
): { selected: string[]; keptFiles: RepoFile[]; skipReport: SkipReport } {
  const maxFiles = limits.maxFiles ?? DEFAULT_REPO_LIMITS.maxFiles;
  const maxFileBytes = limits.maxFileBytes ?? DEFAULT_REPO_LIMITS.maxFileBytes;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_REPO_LIMITS.maxTotalBytes;
  const maxApproxTokens = limits.maxApproxTokens ?? DEFAULT_REPO_LIMITS.maxApproxTokens;

  const skipReport: SkipReport = {
    totalInTree: files.length,
    selectedCount: 0,
    ignoredDir: 0,
    secret: 0,
    binary: 0,
    lockfile: 0,
    oversized: 0,
    nonCode: 0,
    overBudget: 0,
  };

  const keptFiles: RepoFile[] = [];
  const candidates: RepoFile[] = [];

  for (const f of files) {
    if (SKIP_DIR.test(f.path)) {
      skipReport.ignoredDir++;
      continue;
    }
    if (SECRET_FILE.test(f.path)) {
      skipReport.secret++;
      continue;
    }
    if (LOCK_FILE.test(f.path)) {
      skipReport.lockfile++;
      continue;
    }
    if (BINARY_FILE.test(f.path)) {
      skipReport.binary++;
      continue;
    }
    if (f.size > maxFileBytes) {
      skipReport.oversized++;
      continue;
    }
    keptFiles.push(f);
    if (
      CODE_FILE.test(f.path) ||
      MANIFEST_FILE.test(f.path) ||
      README_FILE.test(f.path) ||
      HTML_FILE.test(f.path) ||
      EXTENSION_MANIFEST_FILE.test(f.path)
    ) {
      candidates.push(f);
    } else {
      skipReport.nonCode++;
    }
  }

  candidates.sort(
    (a, b) =>
      fileImportanceScore(a.path) - fileImportanceScore(b.path) ||
      a.path.split("/").length - b.path.split("/").length ||
      a.path.localeCompare(b.path),
  );

  const selected: string[] = [];
  let totalBytes = 0;
  let totalTokens = 0;

  for (const f of candidates) {
    const estTok = Math.max(1, Math.ceil(f.size / 4));
    if (
      selected.length >= maxFiles ||
      totalBytes + f.size > maxTotalBytes ||
      totalTokens + estTok > maxApproxTokens
    ) {
      skipReport.overBudget++;
      continue;
    }
    selected.push(f.path);
    totalBytes += f.size;
    totalTokens += estTok;
  }

  skipReport.selectedCount = selected.length;
  return { selected, keptFiles, skipReport };
}

/**
 * Ranks downloaded files by entry-point priority + incoming dependency count (in-degree).
 */
export function rankFilesByImportance(
  contents: Record<string, string>,
  inDegree: Map<string, number>,
): string[] {
  return Object.keys(contents).sort((a, b) => {
    const scoreDiff = fileImportanceScore(a) - fileImportanceScore(b);
    if (scoreDiff !== 0) return scoreDiff;
    const degDiff = (inDegree.get(b) ?? 0) - (inDegree.get(a) ?? 0);
    if (degDiff !== 0) return degDiff;
    return a.localeCompare(b);
  });
}

/**
 * Chunks files by logical feature, keeping functions and classes whole where possible.
 */
export function chunkFilesByFolder(
  contents: Record<string, string>,
  maxChunkTokens = 3200,
): CodeChunk[] {
  const byFeature = new Map<string, string[]>();
  for (const path of Object.keys(contents).sort()) {
    const feature = featureOf(path);
    const list = byFeature.get(feature) ?? [];
    list.push(path);
    byFeature.set(feature, list);
  }

  const chunks: CodeChunk[] = [];
  const splitLargeFile = (text: string, maxChars: number): string[] => {
    if (text.length <= maxChars) return [text];
    const parts: string[] = [];
    let cursor = 0;
    while (cursor < text.length) {
      let end = Math.min(text.length, cursor + maxChars);
      if (end < text.length) {
        const slice = text.slice(cursor, end);
        const boundary = Math.max(
          slice.lastIndexOf("\nexport "),
          slice.lastIndexOf("\nfunction "),
          slice.lastIndexOf("\nclass "),
          slice.lastIndexOf("\ndef "),
          slice.lastIndexOf("\n\n"),
        );
        if (boundary > maxChars * 0.4) {
          end = cursor + boundary;
        }
      }
      if (end <= cursor) end = Math.min(text.length, cursor + maxChars);
      parts.push(text.slice(cursor, end));
      cursor = end;
    }
    return parts;
  };

  const maxCharsPerChunk = maxChunkTokens * 4;
  for (const [feature, paths] of byFeature) {
    let buffer = "";
    let bufFiles: string[] = [];
    let chunkIdx = 1;

    const flush = () => {
      if (!buffer.trim()) return;
      chunks.push({
        id: `${feature}#${chunkIdx++}`,
        folder: moduleOf(bufFiles[0] ?? feature),
        feature,
        files: [...new Set(bufFiles)],
        approxTokens: estimateTokens(buffer),
        content: buffer,
      });
      buffer = "";
      bufFiles = [];
    };

    for (const p of paths) {
      const text = contents[p] ?? "";
      const pieces = isLikelyMinified(text)
        ? [text.slice(0, maxCharsPerChunk - 100)]
        : splitLargeFile(text, maxCharsPerChunk - 100);
      for (const piece of pieces) {
        const block = `--- ${p}\n${piece}\n`;
        if (buffer && buffer.length + block.length > maxCharsPerChunk) {
          flush();
        }
        buffer += block;
        bufFiles.push(p);
      }
    }
    flush();
  }

  return chunks;
}

function normalise(parts: string[]): string {
  const out: string[] = [];
  for (const s of parts) {
    if (s === "..") out.pop();
    else if (s !== "." && s !== "") out.push(s);
  }
  return out.join("/");
}

function resolveImport(from: string, spec: string, all: Set<string>): string | null {
  const dir = from.split("/").slice(0, -1);
  let bases: string[];
  if (from.endsWith(".py")) {
    const dots = (spec.match(/^\.*/) ?? [""])[0].length;
    const rest = spec.slice(dots).split(".").filter(Boolean);
    bases = dots
      ? [normalise([...dir.slice(0, dir.length - (dots - 1)), ...rest])]
      : [rest.join("/"), normalise([...dir, ...rest])];
  } else if (spec.startsWith(".")) {
    bases = [normalise([...dir, ...spec.split("/")])];
  } else if (spec.startsWith("@/") || spec.startsWith("~/")) {
    const root = from.includes("/src/") ? from.slice(0, from.indexOf("/src/") + 1) : "";
    bases = [root + "src/" + spec.slice(2), root + spec.slice(2), spec.slice(2)];
  } else {
    return null;
  }

  const ends = [
    "",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".py",
    "/index.ts",
    "/index.tsx",
    "/index.js",
    "/__init__.py",
  ];
  for (const b of bases) {
    const tries = [
      ...ends.map((e) => b + e),
      ...(/\.js$/.test(b) ? [b.replace(/\.js$/, ".ts")] : []),
    ];
    const hit = tries.find((t) => all.has(t));
    if (hit) return hit;
  }
  return null;
}

interface ParsedImport {
  specifier: string;
  line: number;
  namedSymbols: string[];
}

function lineOf(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

function scriptKindFor(filePath: string): ts.ScriptKind {
  if (filePath.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (filePath.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (filePath.endsWith(".js") || filePath.endsWith(".mjs") || filePath.endsWith(".cjs")) {
    return ts.ScriptKind.JS;
  }
  return ts.ScriptKind.TS;
}

/**
 * Parses JS/TS imports safely using the TypeScript compiler AST (never executes code).
 */
function extractImportsAst(filePath: string, src: string): ParsedImport[] {
  if (filePath.endsWith(".py")) {
    const out: ParsedImport[] = [];
    const lines = src.split("\n");
    lines.forEach((line, idx) => {
      const m = line.match(/^\s*(?:from\s+([.\w]+)\s+import|import\s+([\w.]+))/);
      if (m) {
        out.push({ specifier: m[1] ?? m[2] ?? "", line: idx + 1, namedSymbols: [] });
      }
    });
    return out;
  }

  if (!JS_TS_FILE.test(filePath) || isLikelyMinified(src) || src.length > 600_000) return [];

  const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true, scriptKindFor(filePath));
  const out: ParsedImport[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const namedSymbols: string[] = [];
      if (node.importClause?.name) namedSymbols.push(node.importClause.name.text);
      if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
        for (const el of node.importClause.namedBindings.elements) {
          namedSymbols.push(el.name.text);
        }
      }
      out.push({
        specifier: node.moduleSpecifier.text,
        line: lineOf(sf, node.getStart(sf)),
        namedSymbols,
      });
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      out.push({
        specifier: node.moduleSpecifier.text,
        line: lineOf(sf, node.getStart(sf)),
        namedSymbols: [],
      });
    } else if (
      ts.isCallExpression(node) &&
      node.arguments.length >= 1 &&
      ts.isStringLiteral(node.arguments[0]!) &&
      ((ts.isIdentifier(node.expression) && node.expression.text === "require") ||
        node.expression.kind === ts.SyntaxKind.ImportKeyword)
    ) {
      out.push({
        specifier: node.arguments[0]!.text,
        line: lineOf(sf, node.getStart(sf)),
        namedSymbols: [],
      });
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return out;
}

function extractDependenciesAndStack(contents: Record<string, string>): {
  dependencies: string[];
  stack: string[];
} {
  const deps = new Set<string>();
  const stack = new Set<string>();

  for (const [p, text] of Object.entries(contents)) {
    if (p.endsWith("package.json")) {
      try {
        const j = JSON.parse(text) as {
          engines?: { node?: string };
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        if (j.engines?.node) stack.add("Node.js");
        Object.keys({ ...j.dependencies, ...j.devDependencies }).forEach((d) => deps.add(d));
      } catch {
        // Ignore malformed package.json
      }
    } else if (p.endsWith("requirements.txt")) {
      for (const line of text.split("\n")) {
        const pkg = line.trim().match(/^[A-Za-z][\w.-]*/)?.[0];
        if (pkg) deps.add(pkg.toLowerCase());
      }
    } else if (p.endsWith("pyproject.toml")) {
      for (const k of Object.keys(KNOWN_STACK)) {
        if (new RegExp(`["']${k}[\\[<>=~"' ]`, "i").test(text)) deps.add(k);
      }
    } else if (/api\.sarvam\.ai|SARVAM_API_KEY/i.test(text)) {
      stack.add("Sarvam AI");
    }
  }

  for (const dep of deps) {
    const label = KNOWN_STACK[dep];
    if (label) stack.add(label);
  }

  return {
    dependencies: [...deps].sort(),
    stack: [...stack].sort(),
  };
}

function extractModels(contents: Record<string, string>): ModelDef[] {
  const out: ModelDef[] = [];
  const seen = new Set<string>();

  for (const [file, text] of Object.entries(contents)) {
    if (text.length > 600_000 || isLikelyMinified(text)) continue;

    for (const m of text.matchAll(/mongoose\.model(?:<[^>]*>)?\(\s*["']([A-Za-z0-9_]+)["']/g)) {
      const key = `mongoose:${m[1]}`;
      if (!seen.has(key)) {
        seen.add(key);
        const line = text.slice(0, m.index ?? 0).split("\n").length;
        out.push({ name: m[1]!, file, line, kind: "mongoose" });
      }
    }
    // SQL tables (CREATE TABLE [IF NOT EXISTS] [schema.]table_name)
    for (const m of text.matchAll(
      /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:["'`]?[A-Za-z0-9_]+["'`]?\.)?["'`]?([A-Za-z_][A-Za-z0-9_]*)["'`]?/gi,
    )) {
      const table = m[1]!;
      const key = `sql:${table.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        const line = text.slice(0, m.index ?? 0).split("\n").length;
        out.push({ name: table, file, line, kind: "sql" });
      }
    }
    // Supabase .from("table_name") references
    for (const m of text.matchAll(/\.from\(\s*["']([a-zA-Z_][a-zA-Z0-9_]*)["']\s*\)/g)) {
      const table = m[1]!;
      const key = `sql:${table.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        const line = text.slice(0, m.index ?? 0).split("\n").length;
        out.push({ name: table, file, line, kind: "sql" });
      }
    }
    if (file.endsWith(".prisma")) {
      for (const m of text.matchAll(/^\s*model\s+([A-Za-z0-9_]+)\s*\{/gm)) {
        const key = `prisma:${m[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          const line = text.slice(0, m.index ?? 0).split("\n").length;
          out.push({ name: m[1]!, file, line, kind: "prisma" });
        }
      }
    }
    if (file.endsWith(".py")) {
      for (const m of text.matchAll(/^\s*class\s+([A-Za-z0-9_]+)\s*\([^)]*Base[^)]*\)\s*:/gm)) {
        const key = `sqlalchemy:${m[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          const line = text.slice(0, m.index ?? 0).split("\n").length;
          out.push({ name: m[1]!, file, line, kind: "sqlalchemy" });
        }
      }
    }
  }
  return out;
}

function joinUrl(prefix: string, subpath: string): string {
  const cleanP = prefix.replace(/\/$/, "");
  const cleanS = subpath.startsWith("/") ? subpath : `/${subpath}`;
  if (!cleanP) return cleanS;
  if (cleanS === "/") return cleanP;
  return `${cleanP}${cleanS}`.replace(/\/+/g, "/");
}

/**
 * Extracts Express `app.use("/prefix", routerSymbol)` mounts and maps them back
 * to the imported router file using AST import bindings.
 */
function extractRouterMounts(
  contents: Record<string, string>,
  allPaths: Set<string>,
  importsByFile: Map<string, ParsedImport[]>,
): RouterMount[] {
  const mounts: RouterMount[] = [];

  for (const [mountFile, text] of Object.entries(contents)) {
    if (!JS_TS_FILE.test(mountFile) || isLikelyMinified(text) || text.length > 600_000) continue;
    const fileImports = importsByFile.get(mountFile) ?? [];
    const symbolToFile = new Map<string, string>();
    for (const imp of fileImports) {
      const target = resolveImport(mountFile, imp.specifier, allPaths);
      if (!target) continue;
      for (const sym of imp.namedSymbols) {
        symbolToFile.set(sym, target);
      }
    }

    for (const m of text.matchAll(/\b(?:app|router)\.use\(\s*["'](\/[^"']*)["']\s*,\s*([A-Za-z0-9_]+)/g)) {
      const prefix = m[1]!;
      const routerSymbol = m[2]!;
      const mountLine = text.slice(0, m.index ?? 0).split("\n").length;
      mounts.push({
        prefix,
        routerSymbol,
        routerFile: symbolToFile.get(routerSymbol) ?? null,
        mountFile,
        mountLine,
      });
    }
  }

  return mounts;
}

function extractRoutesAndHandlers(
  contents: Record<string, string>,
  mounts: RouterMount[],
): { labels: string[]; handlers: RouteHandler[] } {
  const labels = new Set<string>();
  const handlers: RouteHandler[] = [];
  const models = extractModels(contents);
  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const modelMatchers = models.map((mod) => ({
    name: mod.name,
    regex: new RegExp(`\\b${escapeRegex(mod.name)}(?:Model)?\\b`),
  }));

  const findModelInText = (text: string): string | null => {
    for (const matcher of modelMatchers) {
      if (matcher.regex.test(text)) return matcher.name;
    }
    return null;
  };

  const prefixesByFile = new Map<string, string[]>();
  for (const m of mounts) {
    if (!m.routerFile) continue;
    const list = prefixesByFile.get(m.routerFile) ?? [];
    if (!list.includes(m.prefix)) list.push(m.prefix);
    prefixesByFile.set(m.routerFile, list);
  }

  for (const [file, text] of Object.entries(contents)) {
    if (text.length > 600_000 || isLikelyMinified(text)) continue;
    const model = findModelInText(text);
    const next = file.match(/(?:^|\/)app\/(.*?\/)?route\.(ts|js)$/);
    if (next) {
      const url = "/" + (next[1] ?? "").replace(/\/$/, "");
      for (const m of text.matchAll(
        /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g,
      )) {
        const line = text.slice(0, m.index ?? 0).split("\n").length;
        labels.add(`${m[1]} ${url}`);
        handlers.push({ method: m[1]!, path: url, fullUrl: url, file, line, model });
      }
    }

    const filePrefixes = prefixesByFile.get(file) ?? [""];
    for (const m of text.matchAll(
      /\b(?:app|router|api|[A-Za-z0-9_]+Router)\.(get|post|put|patch|delete)\(\s*["'](\/[^"']*)["']/g,
    )) {
      const method = m[1]!.toUpperCase();
      const subpath = m[2]!;
      const line = text.slice(0, m.index ?? 0).split("\n").length;
      for (const prefix of filePrefixes) {
        const fullUrl = joinUrl(prefix, subpath);
        labels.add(`${method} ${fullUrl}`);
        handlers.push({ method, path: subpath, fullUrl, file, line, model });
      }
    }
  }

  return { labels: [...labels].slice(0, 200), handlers };
}

function urlMatchesHandler(calledUrl: string, handlerFullUrl: string): boolean {
  if (calledUrl === handlerFullUrl) return true;
  // Support Express dynamic params like /api/v1/repolens/jobs/:id
  if (handlerFullUrl.includes(":")) {
    const escaped = handlerFullUrl
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/:[A-Za-z0-9_]+/g, "[^/]+");
    return new RegExp(`^${escaped}$`).test(calledUrl);
  }
  return handlerFullUrl !== "/" && calledUrl.startsWith("/api/") && calledUrl.endsWith(handlerFullUrl);
}

function extractFlowChains(
  contents: Record<string, string>,
  handlers: RouteHandler[],
): RepoFlowChain[] {
  const chains: RepoFlowChain[] = [];
  const seen = new Set<string>();

  for (const [from, text] of Object.entries(contents)) {
    if (!CODE_FILE.test(from) && !HTML_FILE.test(from)) continue;
    if (text.length > 600_000 || isLikelyMinified(text)) continue;

    const baseMatch = text.match(
      /axios\.create\(\s*\{[\s\S]{0,200}?baseURL\s*:\s*["'`](\/[^"'`$]+)["'`]/,
    );
    const baseUrl = baseMatch ? baseMatch[1]!.replace(/\/$/, "") : "";

    // Matches direct "/api/...", template `${this.apiBase}/api/...`, or axios/helper calls.
    const callRegex =
      /\b(?:fetch|request|apiClient(?:\.\w+)?|http(?:\.\w+)?|axios(?:\.\w+)?|api(?:\.\w+)?)\s*(?:<[^>]*>)?\(\s*[`"'](?:\$\{[^}]*\})?(\/[^`"'?$]+)/g;

    for (const m of text.matchAll(callRegex)) {
      const rawPath = m[1]!.replace(/\/$/, "");
      const fromLine = text.slice(0, m.index ?? 0).split("\n").length;
      const candidateUrls = [rawPath];
      if (baseUrl && !rawPath.startsWith(baseUrl)) {
        candidateUrls.unshift(`${baseUrl}${rawPath}`);
      }

      for (const url of candidateUrls) {
        const hit =
          handlers.find((h) => h.fullUrl === url) ??
          handlers.find((h) => urlMatchesHandler(url, h.fullUrl));
        if (hit && hit.file !== from) {
          const key = `${from}|${url}|${hit.file}`;
          if (!seen.has(key)) {
            seen.add(key);
            chains.push({
              from,
              fromLine,
              url,
              to: hit.file,
              toLine: hit.line,
              model: hit.model,
            });
          }
          break;
        }
      }
    }
  }

  return chains.slice(0, 60);
}

/**
 * Main deterministic AST-backed repository analyzer.
 */
export function analyzeRepo(
  files: RepoFile[],
  contents: Record<string, string>,
  limits: BudgetLimits = {},
): RepoFacts {
  const { keptFiles, skipReport } = filterAndRankFiles(files, limits);
  const all = new Set(keptFiles.map((f) => f.path));
  const langs = new Map<string, number>();
  const nodes = new Map<string, number>();
  const featureFiles = new Map<string, string[]>();

  for (const f of keptFiles) {
    const ext = f.path.split(".").pop()?.toLowerCase() ?? "";
    const lang = LANG_MAP[ext];
    if (!lang) continue;
    langs.set(lang, (langs.get(lang) ?? 0) + 1);
    const mod = moduleOf(f.path);
    nodes.set(mod, (nodes.get(mod) ?? 0) + 1);

    const feat = featureOf(f.path);
    const list = featureFiles.get(feat) ?? [];
    list.push(f.path);
    featureFiles.set(feat, list);
  }

  const importsByFile = new Map<string, ParsedImport[]>();
  const inDegree = new Map<string, number>();
  const edges = new Map<string, number>();
  const edgeProofs: EdgeProof[] = [];

  for (const [path, src] of Object.entries(contents)) {
    if (!CODE_FILE.test(path)) continue;
    const imps = extractImportsAst(path, src);
    importsByFile.set(path, imps);

    for (const imp of imps) {
      const to = resolveImport(path, imp.specifier, all);
      if (!to) continue;
      inDegree.set(to, (inDegree.get(to) ?? 0) + 1);

      const fromMod = moduleOf(path);
      const toMod = moduleOf(to);
      if (fromMod === toMod) continue;
      const key = `${fromMod}\n${toMod}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
      if (edgeProofs.length < 120) {
        edgeProofs.push({
          fromModule: fromMod,
          toModule: toMod,
          fromFile: path,
          fromLine: imp.line,
          toFile: to,
          kind: "import",
          label: "imports",
        });
      }
    }
  }

  const mounts = extractRouterMounts(contents, all, importsByFile);
  const models = extractModels(contents);
  const { labels: routes, handlers } = extractRoutesAndHandlers(contents, mounts);
  const flowChains = extractFlowChains(contents, handlers);

  // Detect HTML <script src>, importScripts(), Chrome extension manifest.json, and sendMessage links.
  const serviceWorkers = new Set<string>();
  for (const [path, src] of Object.entries(contents)) {
    if (path.toLowerCase().endsWith("manifest.json")) {
      try {
        const manifest = JSON.parse(src) as {
          background?: { service_worker?: string };
        };
        if (manifest.background?.service_worker) {
          const dirPrefix = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
          const full = `${dirPrefix}${manifest.background.service_worker.replace(/^\.?\//, "")}`;
          if (all.has(full)) serviceWorkers.add(full);
        }
      } catch {
        // Ignore malformed manifest.json
      }
    }
  }
  if (serviceWorkers.size === 0) {
    for (const p of all) {
      if (/(^|\/)background\.js$/i.test(p)) serviceWorkers.add(p);
    }
  }

  for (const [path, src] of Object.entries(contents)) {
    if (src.length > 600_000 || isLikelyMinified(src)) continue;
    const lowerPath = path.toLowerCase();

    if (JS_TS_FILE.test(path) && /\bchrome\.(?:runtime|tabs)\.sendMessage\s*\(/.test(src)) {
      const m = src.match(/\bchrome\.(?:runtime|tabs)\.sendMessage\s*\(/);
      const line = m ? src.slice(0, m.index ?? 0).split("\n").length : 1;
      for (const sw of serviceWorkers) {
        if (sw === path) continue;
        if (edgeProofs.length < 260) {
          edgeProofs.push({
            fromModule: moduleOf(path),
            toModule: moduleOf(sw),
            fromFile: path,
            fromLine: line,
            toFile: sw,
            kind: "api",
            label: "chrome.runtime.sendMessage",
          });
        }
        const fromMod = moduleOf(path);
        const toMod = moduleOf(sw);
        if (fromMod !== toMod) {
          const key = `${fromMod}\n${toMod}`;
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
    }

    if (lowerPath.endsWith(".html") || lowerPath.endsWith(".htm")) {
      for (const m of src.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)) {
        const rawSrc = m[1]!;
        if (/^https?:\/\//i.test(rawSrc)) continue;
        const cleaned = rawSrc.replace(/^\.?\//, "").split("?")[0]!;
        const target = resolveImport(path, `./${cleaned}`, all) ?? (all.has(cleaned) ? cleaned : null);
        if (!target) continue;
        const fromMod = moduleOf(path);
        const toMod = moduleOf(target);
        const line = src.slice(0, m.index ?? 0).split("\n").length;
        if (edgeProofs.length < 220) {
          edgeProofs.push({
            fromModule: fromMod,
            toModule: toMod,
            fromFile: path,
            fromLine: line,
            toFile: target,
            kind: "import",
            label: "loads script",
          });
        }
        if (fromMod !== toMod) {
          const key = `${fromMod}\n${toMod}`;
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
    }

    if (JS_TS_FILE.test(path)) {
      for (const m of src.matchAll(/\bimportScripts\(\s*["']([^"']+)["']/g)) {
        const target = resolveImport(path, m[1]!.startsWith(".") ? m[1]! : `./${m[1]!}`, all);
        if (!target) continue;
        const line = src.slice(0, m.index ?? 0).split("\n").length;
        if (edgeProofs.length < 220) {
          edgeProofs.push({
            fromModule: moduleOf(path),
            toModule: moduleOf(target),
            fromFile: path,
            fromLine: line,
            toFile: target,
            kind: "import",
            label: "importScripts",
          });
        }
      }
    }

    if (lowerPath.endsWith("manifest.json")) {
      try {
        const manifest = JSON.parse(src) as {
          background?: { service_worker?: string };
          action?: { default_popup?: string };
          content_scripts?: Array<{ js?: string[] }>;
        };
        const dirPrefix = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
        const targets: Array<{ rel: string; label: string }> = [];
        if (manifest.background?.service_worker) {
          targets.push({ rel: manifest.background.service_worker, label: "service worker" });
        }
        if (manifest.action?.default_popup) {
          targets.push({ rel: manifest.action.default_popup, label: "popup UI" });
        }
        for (const cs of manifest.content_scripts ?? []) {
          for (const js of cs.js ?? []) {
            targets.push({ rel: js, label: "content script" });
          }
        }
        for (const t of targets) {
          const full = `${dirPrefix}${t.rel.replace(/^\.?\//, "")}`;
          if (!all.has(full)) continue;
          if (edgeProofs.length < 220) {
            edgeProofs.push({
              fromModule: moduleOf(path),
              toModule: moduleOf(full),
              fromFile: path,
              fromLine: 1,
              toFile: full,
              kind: "import",
              label: t.label,
            });
          }
        }
      } catch {
        // Ignore malformed manifest.json
      }
    }
  }

  for (const c of flowChains) {
    const fromMod = moduleOf(c.from);
    const toMod = moduleOf(c.to);
    if (fromMod === toMod) continue;
    const key = `${fromMod}\n${toMod}`;
    edges.set(key, (edges.get(key) ?? 0) + 1);
    if (edgeProofs.length < 160) {
      edgeProofs.push({
        fromModule: fromMod,
        toModule: toMod,
        fromFile: c.from,
        fromLine: c.fromLine ?? 1,
        toFile: c.to,
        kind: "api",
        label: `calls ${c.url}`,
      });
    }
  }

  const linked = new Set([...edges.keys()].flatMap((k) => k.split("\n")));
  const top = [...nodes]
    .sort((a, b) => Number(linked.has(b[0])) - Number(linked.has(a[0])) || b[1] - a[1])
    .slice(0, 24);
  const shown = new Set(top.map((n) => n[0]));
  const { dependencies, stack } = extractDependenciesAndStack(contents);
  const approxTokens = Object.values(contents).reduce((s, t) => s + estimateTokens(t), 0);

  const rankedKeys = rankFilesByImportance(contents, inDegree).slice(0, 40);
  const features: FeatureSummaryItem[] = [...featureFiles.entries()]
    .map(([id, filesList]) => ({ id, files: filesList.slice(0, 30), fileCount: filesList.length }))
    .sort((a, b) => b.fileCount - a.fileCount);

  return {
    fileCount: keptFiles.length,
    languages: [...langs].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, files: n })),
    dependencies: dependencies.slice(0, 100),
    stack,
    routes,
    models,
    calls: flowChains.map(
      (c) => `${c.from} → ${c.url} → ${c.to}${c.model ? ` → ${c.model}` : ""}`,
    ),
    flowChains,
    graph: {
      nodes: top.map(([id, n]) => ({ id, files: n })),
      edges: [...edges]
        .map(([k, count]) => {
          const [from, to] = k.split("\n");
          return { from: from!, to: to!, count };
        })
        .filter((e) => shown.has(e.from) && shown.has(e.to)),
    },
    keyFiles: rankedKeys,
    approxTokens,
    skipReport,
    features,
    mounts,
    edgeProofs,
  };
}
