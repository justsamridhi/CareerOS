/**
 * Deterministic static code analysis for RepoLens.
 * Zero AI here — every fact, route, model, import, and call chain is read from code.
 * Never executes repository code.
 */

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
  kind: "mongoose" | "prisma" | "sqlalchemy";
}

export interface RepoFlowChain {
  from: string;
  url: string;
  to: string;
  model: string | null;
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
  files: string[];
  approxTokens: number;
  content: string;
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
}

export interface BudgetLimits {
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
  maxApproxTokens?: number;
}

/** Generous large-repo budgets (no fixed 60-file cap). */
export const DEFAULT_REPO_LIMITS: Required<BudgetLimits> = {
  maxFiles: 300,
  maxFileBytes: 250_000,
  maxTotalBytes: 3_000_000,
  maxApproxTokens: 600_000,
};

const SKIP_DIR =
  /(^|\/)(node_modules|dist|build|out|vendor|\.git|\.next|coverage|__pycache__|venv|\.venv|target|bin|obj)\//i;

// Never read likely secrets, even if accidentally committed.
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

const CODE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs|py|prisma)$/i;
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
 * Filters out dependencies, builds, binaries, lockfiles, secrets, and oversized files,
 * then ranks remaining code files by importance within size/token/count budgets.
 */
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
    if (CODE_FILE.test(f.path) || MANIFEST_FILE.test(f.path) || README_FILE.test(f.path)) {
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
 * Splits source files into folder-grouped chunks for map-reduce summarization,
 * preferring function/class boundaries when splitting very large files.
 */
export function chunkFilesByFolder(
  contents: Record<string, string>,
  maxChunkTokens = 3500,
): CodeChunk[] {
  const byFolder = new Map<string, string[]>();
  for (const path of Object.keys(contents).sort()) {
    const folder = moduleOf(path);
    const list = byFolder.get(folder) ?? [];
    list.push(path);
    byFolder.set(folder, list);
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
      parts.push(text.slice(cursor, end));
      cursor = end;
    }
    return parts;
  };

  const maxCharsPerChunk = maxChunkTokens * 4;
  for (const [folder, paths] of byFolder) {
    let buffer = "";
    let bufFiles: string[] = [];
    let chunkIdx = 1;

    const flush = () => {
      if (!buffer.trim()) return;
      chunks.push({
        id: `${folder}#${chunkIdx++}`,
        folder,
        files: [...new Set(bufFiles)],
        approxTokens: estimateTokens(buffer),
        content: buffer,
      });
      buffer = "";
      bufFiles = [];
    };

    for (const p of paths) {
      const pieces = splitLargeFile(contents[p] ?? "", maxCharsPerChunk - 100);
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

function extractImports(path: string, src: string): string[] {
  const re = path.endsWith(".py")
    ? /^\s*(?:from\s+([.\w]+)\s+import|import\s+([\w.]+))/gm
    : /(?:\bfrom\s*|\brequire\(\s*|\bimport\(\s*|^\s*import\s+)["']([^"']+)["']/gm;
  return [...src.matchAll(re)].map((m) => m[1] ?? m[2] ?? "").filter(Boolean);
}

function extractDependencies(contents: Record<string, string>): string[] {
  const deps = new Set<string>();
  for (const [p, text] of Object.entries(contents)) {
    if (p.endsWith("package.json")) {
      try {
        const j = JSON.parse(text) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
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
    }
  }
  return [...deps].sort();
}

function extractModels(contents: Record<string, string>): ModelDef[] {
  const out: ModelDef[] = [];
  const seen = new Set<string>();
  for (const [file, text] of Object.entries(contents)) {
    // Mongoose models
    for (const m of text.matchAll(/mongoose\.model(?:<[^>]*>)?\(\s*["']([A-Za-z0-9_]+)["']/g)) {
      const key = `mongoose:${m[1]}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ name: m[1]!, file, kind: "mongoose" });
      }
    }
    // Prisma models
    if (file.endsWith(".prisma")) {
      for (const m of text.matchAll(/^\s*model\s+([A-Za-z0-9_]+)\s*\{/gm)) {
        const key = `prisma:${m[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ name: m[1]!, file, kind: "prisma" });
        }
      }
    }
    // SQLAlchemy models
    if (file.endsWith(".py")) {
      for (const m of text.matchAll(/^\s*class\s+([A-Za-z0-9_]+)\s*\([^)]*Base[^)]*\)\s*:/gm)) {
        const key = `sqlalchemy:${m[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ name: m[1]!, file, kind: "sqlalchemy" });
        }
      }
    }
  }
  return out;
}

function extractRoutesAndHandlers(contents: Record<string, string>): {
  labels: string[];
  handlers: Array<{ url: string; file: string; model: string | null }>;
} {
  const labels = new Set<string>();
  const handlers: Array<{ url: string; file: string; model: string | null }> = [];
  const models = extractModels(contents);

  const findModelInText = (text: string): string | null => {
    for (const mod of models) {
      if (new RegExp(`\\b${mod.name}(?:Model)?\\b`).test(text)) {
        return mod.name;
      }
    }
    return null;
  };

  for (const [file, text] of Object.entries(contents)) {
    const model = findModelInText(text);
    const next = file.match(/(?:^|\/)app\/(.*?\/)?route\.(ts|js)$/);
    if (next) {
      const url = "/" + (next[1] ?? "").replace(/\/$/, "");
      const methods = [
        ...text.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g),
      ].map((m) => m[1]!);
      for (const m of methods) labels.add(`${m} ${url}`);
      handlers.push({ url, file, model });
    }
    for (const m of text.matchAll(
      /\b(?:app|router|api)\.(get|post|put|patch|delete)\(\s*["'](\/[^"']*)["']/g,
    )) {
      const method = m[1]!.toUpperCase();
      const url = m[2]!;
      labels.add(`${method} ${url}`);
      handlers.push({ url, file, model });
    }
  }

  return { labels: [...labels].slice(0, 40), handlers };
}

/**
 * Matches frontend requests — including direct fetch/axios, axios.create({ baseURL }),
 * and API helper functions (`request("/...")`, `api.get("/...")`) — to serving backend routes.
 */
function extractFlowChains(
  contents: Record<string, string>,
  handlers: Array<{ url: string; file: string; model: string | null }>,
): RepoFlowChain[] {
  const chains: RepoFlowChain[] = [];
  const seen = new Set<string>();

  for (const [from, text] of Object.entries(contents)) {
    if (!CODE_FILE.test(from)) continue;

    // Detect local axios.create({ baseURL: "/api/..." }) prefix
    const baseMatch = text.match(
      /axios\.create\(\s*\{[\s\S]{0,200}?baseURL\s*:\s*["'`](\/[^"'`$]+)["'`]/,
    );
    const baseUrl = baseMatch ? baseMatch[1]!.replace(/\/$/, "") : "";

    const callRegex =
      /\b(?:fetch|request|apiClient(?:\.\w+)?|http(?:\.\w+)?|axios(?:\.\w+)?|api(?:\.\w+)?)\s*(?:<[^>]*>)?\(\s*[`"'](?:\$\{[^}]*\})?(\/[^`"'?$]+)/g;

    for (const m of text.matchAll(callRegex)) {
      const rawPath = m[1]!.replace(/\/$/, "");
      const candidateUrls = [rawPath];
      if (baseUrl && !rawPath.startsWith(baseUrl)) {
        candidateUrls.unshift(`${baseUrl}${rawPath}`);
      }

      for (const url of candidateUrls) {
        const hit =
          handlers.find((h) => h.url === url) ??
          handlers.find(
            (h) =>
              h.url !== "/" &&
              url.startsWith("/api/") &&
              url.endsWith(h.url),
          );
        if (hit && hit.file !== from) {
          const key = `${from}|${url}|${hit.file}`;
          if (!seen.has(key)) {
            seen.add(key);
            chains.push({ from, url, to: hit.file, model: hit.model });
          }
          break;
        }
      }
    }
  }

  return chains.slice(0, 40);
}

/**
 * Main deterministic repository analyzer.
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

  for (const f of keptFiles) {
    const ext = f.path.split(".").pop()?.toLowerCase() ?? "";
    const lang = LANG_MAP[ext];
    if (!lang) continue;
    langs.set(lang, (langs.get(lang) ?? 0) + 1);
    const mod = moduleOf(f.path);
    nodes.set(mod, (nodes.get(mod) ?? 0) + 1);
  }

  const edges = new Map<string, number>();
  for (const [path, src] of Object.entries(contents)) {
    if (!CODE_FILE.test(path)) continue;
    for (const spec of extractImports(path, src)) {
      const to = resolveImport(path, spec, all);
      if (!to || moduleOf(to) === moduleOf(path)) continue;
      const key = `${moduleOf(path)}\n${moduleOf(to)}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }

  const models = extractModels(contents);
  const { labels: routes, handlers } = extractRoutesAndHandlers(contents);
  const flowChains = extractFlowChains(contents, handlers);

  for (const c of flowChains) {
    if (moduleOf(c.from) === moduleOf(c.to)) continue;
    const key = `${moduleOf(c.from)}\n${moduleOf(c.to)}`;
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }

  const linked = new Set([...edges.keys()].flatMap((k) => k.split("\n")));
  const top = [...nodes]
    .sort((a, b) => Number(linked.has(b[0])) - Number(linked.has(a[0])) || b[1] - a[1])
    .slice(0, 18);
  const shown = new Set(top.map((n) => n[0]));
  const deps = extractDependencies(contents);
  const approxTokens = Object.values(contents).reduce((s, t) => s + estimateTokens(t), 0);

  return {
    fileCount: keptFiles.length,
    languages: [...langs].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, files: n })),
    dependencies: deps.slice(0, 80),
    stack: [...new Set(deps.map((d) => KNOWN_STACK[d]).filter((x): x is string => Boolean(x)))],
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
    keyFiles: Object.keys(contents).slice(0, 30),
    approxTokens,
    skipReport,
  };
}

