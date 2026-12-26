import type { RepoFacts, RepoFile } from "./repolens.analyze.js";

export type StackCategory = "Frontend" | "Backend" | "Database" | "AI" | "Testing";

export interface StackEvidenceItem {
  name: string;
  file: string;
}

export interface StackCategoryGroup {
  category: StackCategory;
  items: StackEvidenceItem[];
}

export interface HealthCheckItem {
  id: string;
  label: string;
  status: "pass" | "warn" | "info";
  evidence: string;
  fix: string;
}

export interface StartHereItem {
  file: string;
  reason: string;
}

export interface FolderTreeItem {
  path: string;
  files: number;
}

const STACK_RULES: Array<{
  category: StackCategory;
  name: string;
  pkgMatch: RegExp;
}> = [
  // Frontend
  { category: "Frontend", name: "React", pkgMatch: /^react$/i },
  { category: "Frontend", name: "Next.js", pkgMatch: /^next$/i },
  { category: "Frontend", name: "Vue", pkgMatch: /^vue$/i },
  { category: "Frontend", name: "Vite", pkgMatch: /^vite$/i },
  { category: "Frontend", name: "Tailwind CSS", pkgMatch: /^tailwindcss$/i },
  { category: "Frontend", name: "TypeScript", pkgMatch: /^typescript$/i },
  { category: "Frontend", name: "React Router", pkgMatch: /^react-router/i },
  { category: "Frontend", name: "Zustand", pkgMatch: /^zustand$/i },
  { category: "Frontend", name: "@xyflow/react", pkgMatch: /^@xyflow\/react$/i },
  { category: "Frontend", name: "elkjs", pkgMatch: /^elkjs$/i },
  // Backend
  { category: "Backend", name: "Express", pkgMatch: /^express$/i },
  { category: "Backend", name: "Fastify", pkgMatch: /^fastify$/i },
  { category: "Backend", name: "Node.js", pkgMatch: /^@types\/node$/i },
  { category: "Backend", name: "Zod", pkgMatch: /^zod$/i },
  { category: "Backend", name: "FastAPI", pkgMatch: /^fastapi$/i },
  { category: "Backend", name: "Flask", pkgMatch: /^flask$/i },
  { category: "Backend", name: "Django", pkgMatch: /^django$/i },
  { category: "Backend", name: "LiveKit", pkgMatch: /^livekit/i },
  // Database
  { category: "Database", name: "MongoDB / Mongoose", pkgMatch: /^(mongoose|mongodb)$/i },
  { category: "Database", name: "Prisma", pkgMatch: /^(prisma|@prisma\/client)$/i },
  { category: "Database", name: "PostgreSQL", pkgMatch: /^(pg|psycopg2)/i },
  { category: "Database", name: "Redis", pkgMatch: /^(redis|ioredis)$/i },
  { category: "Database", name: "Supabase", pkgMatch: /^@supabase\//i },
  { category: "Database", name: "SQLAlchemy", pkgMatch: /^sqlalchemy$/i },
  // AI
  { category: "AI", name: "OpenAI SDK", pkgMatch: /^openai$/i },
  { category: "AI", name: "Anthropic SDK", pkgMatch: /^@anthropic-ai\//i },
  { category: "AI", name: "LangChain", pkgMatch: /^langchain/i },
  // Testing
  { category: "Testing", name: "Vitest", pkgMatch: /^vitest$/i },
  { category: "Testing", name: "Jest", pkgMatch: /^jest$/i },
  { category: "Testing", name: "Playwright", pkgMatch: /^@?playwright/i },
  { category: "Testing", name: "Testing Library", pkgMatch: /^@testing-library\//i },
  { category: "Testing", name: "Supertest", pkgMatch: /^supertest$/i },
  { category: "Testing", name: "Pytest", pkgMatch: /^pytest$/i },
];

const CATEGORY_ORDER: StackCategory[] = ["Frontend", "Backend", "Database", "AI", "Testing"];

/**
 * Groups detected technologies into Frontend / Backend / Database / AI / Testing
 * and records the exact file that proved each technology.
 */
export function buildGroupedStack(contents: Record<string, string>): StackCategoryGroup[] {
  const byCategory = new Map<StackCategory, Map<string, string>>();
  const ensure = (cat: StackCategory, name: string, file: string) => {
    let map = byCategory.get(cat);
    if (!map) {
      map = new Map();
      byCategory.set(cat, map);
    }
    if (!map.has(name)) map.set(name, file);
  };

  for (const [file, src] of Object.entries(contents)) {
    const base = file.split("/").pop()?.toLowerCase() ?? "";
    if (base === "package.json") {
      try {
        const pkg = JSON.parse(src) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
          engines?: Record<string, string>;
        };
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        for (const depName of Object.keys(deps)) {
          for (const rule of STACK_RULES) {
            if (rule.pkgMatch.test(depName)) {
              ensure(rule.category, rule.name, file);
            }
          }
        }
        if (pkg.engines?.node) {
          ensure("Backend", "Node.js", file);
        }
      } catch {
        // Malformed package.json — skip safely.
      }
    } else if (base === "requirements.txt" || base === "pyproject.toml") {
      for (const rule of STACK_RULES) {
        const token = rule.name.toLowerCase();
        if (src.toLowerCase().includes(token)) {
          ensure(rule.category, rule.name, file);
        }
      }
    } else if (/\bsarvam\b/i.test(src) && /sarvam\.ai/i.test(src)) {
      ensure("AI", "Sarvam AI", file);
    }
  }

  return CATEGORY_ORDER.map((category) => ({
    category,
    items: [...(byCategory.get(category)?.entries() ?? [])]
      .map(([name, file]) => ({ name, file }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((g) => g.items.length > 0);
}

/**
 * Factual repository health checks — zero made-up scores.
 * Every check cites exact file evidence and gives one actionable fix.
 */
export function buildProjectHealth(
  treeFiles: RepoFile[],
  contents: Record<string, string>,
): HealthCheckItem[] {
  const paths = treeFiles.map((f) => f.path);

  // 1. README
  const readme = paths.find((p) => /(^|\/)readme(\.md|\.txt|\.rst)?$/i.test(p));
  const readmeItem: HealthCheckItem = readme
    ? {
        id: "readme",
        label: "README documentation",
        status: "pass",
        evidence: readme,
        fix: "Keep setup steps and environment variable names up to date.",
      }
    : {
        id: "readme",
        label: "README documentation",
        status: "warn",
        evidence: "No README file found in repository root or folders.",
        fix: "Add a root README.md with purpose, setup commands, and usage.",
      };

  // 2. Tests
  const testFiles = paths.filter((p) =>
    /(^|\/)(__tests__|tests?)\/|\.(test|spec)\.(ts|tsx|js|jsx|py)$/i.test(p),
  );
  const testsItem: HealthCheckItem =
    testFiles.length > 0
      ? {
          id: "tests",
          label: "Automated tests",
          status: "pass",
          evidence: `${testFiles.length} test file${testFiles.length === 1 ? "" : "s"} (e.g. ${testFiles.slice(0, 2).join(", ")})`,
          fix: "Keep critical routes and business rules covered by tests.",
        }
      : {
          id: "tests",
          label: "Automated tests",
          status: "warn",
          evidence: "No test files (*.test.*, *.spec.*, or tests/) detected.",
          fix: "Add unit or integration tests for core flows before shipping.",
        };

  // 3. Env example
  const envExample = paths.find((p) =>
    /(^|\/)\.env\.(example|sample|template)$/i.test(p),
  );
  const envItem: HealthCheckItem = envExample
    ? {
        id: "env_example",
        label: "Environment variable example",
        status: "pass",
        evidence: envExample,
        fix: "Verify every required variable is listed without real values.",
      }
    : {
        id: "env_example",
        label: "Environment variable example",
        status: "info",
        evidence: "No .env.example file found.",
        fix: "Add .env.example listing required variable names with placeholder values.",
      };

  // 4. Secret files committed
  const secretFiles = paths.filter((p) => {
    const lower = p.toLowerCase();
    if (/\.env\.(example|sample|template)$/.test(lower)) return false;
    return /(^|\/)\.env(\.[^/]+)?$|\.(pem|key|p12|pfx)$|(^|\/)id_rsa$/i.test(lower);
  });
  const secretsItem: HealthCheckItem =
    secretFiles.length > 0
      ? {
          id: "secrets",
          label: "Secret files committed",
          status: "warn",
          evidence: `${secretFiles.length} potential secret file${secretFiles.length === 1 ? "" : "s"}: ${secretFiles.slice(0, 3).join(", ")}`,
          fix: "Remove from Git tracking, add to .gitignore, and rotate any exposed keys.",
        }
      : {
          id: "secrets",
          label: "Secret files committed",
          status: "pass",
          evidence: "No .env, .pem, .key, or id_rsa files detected in the tree.",
          fix: "Continue keeping secrets in ignored local .env files or a secrets manager.",
        };

  // 5. Very large files (> 200 KB)
  const LARGE_LIMIT = 200 * 1024;
  const largeFiles = treeFiles
    .filter((f) => f.size > LARGE_LIMIT && !/node_modules|lock\.json|\.lock$/i.test(f.path))
    .sort((a, b) => b.size - a.size);
  const largeItem: HealthCheckItem =
    largeFiles.length > 0
      ? {
          id: "large_files",
          label: "Very large files",
          status: "warn",
          evidence: largeFiles
            .slice(0, 3)
            .map((f) => `${f.path} (${Math.round(f.size / 1024)} KB)`)
            .join(", "),
          fix: "Split oversized source files or move generated/binary assets out of Git.",
        }
      : {
          id: "large_files",
          label: "Very large files",
          status: "pass",
          evidence: "No non-lockfile assets over 200 KB detected.",
          fix: "Keep modules focused and avoid committing generated bundles.",
        };

  // Silence unused param while reserving room for content checks
  void contents;

  return [readmeItem, testsItem, envItem, secretsItem, largeItem];
}

/**
 * Selects the top 5 files a newcomer should read first, in logical order,
 * with a plain-language reason derived strictly from file role and facts.
 */
export function buildStartHereFiles(
  facts: RepoFacts,
  treeFiles: RepoFile[],
): StartHereItem[] {
  const result: StartHereItem[] = [];
  const used = new Set<string>();
  const add = (file: string | undefined, reason: string) => {
    if (!file || used.has(file) || result.length >= 5) return;
    used.add(file);
    result.push({ file, reason });
  };

  const readme = treeFiles.find((f) => /^readme(\.md|\.txt)?$/i.test(f.path))?.path;
  add(readme, "Overview, setup instructions, and how the project is meant to be used.");

  const entry = facts.keyFiles.find((f) =>
    /(^|\/)(server|app|index|main)\.(ts|tsx|js|jsx|py)$/i.test(f),
  );
  add(entry, "Main entry point where the app starts and wires modules together.");

  const routeFile = facts.keyFiles.find((f) => /route|router|controller|api/i.test(f));
  add(routeFile, "Defines API endpoints and how incoming requests are handled.");

  const modelFile = facts.models[0]?.file;
  add(modelFile, `Defines the ${facts.models[0]?.name ?? "data"} schema stored by the backend.`);

  const uiFile = facts.keyFiles.find((f) =>
    /(page|panel|app|dashboard)\.(tsx|jsx|vue)$/i.test(f),
  );
  add(uiFile, "Core screen where users interact with the main workflow.");

  for (const kf of facts.keyFiles) {
    if (result.length >= 5) break;
    add(kf, "High-importance file referenced by other modules in this repository.");
  }

  return result.slice(0, 5);
}

/**
 * Compact folder tree summary (top 2 directory levels) with file counts.
 */
export function buildFolderTreePreview(treeFiles: RepoFile[]): FolderTreeItem[] {
  const counts = new Map<string, number>();
  for (const f of treeFiles) {
    if (/(^|\/)(node_modules|\.git|dist|build|\.next|coverage)\//i.test(f.path)) continue;
    const parts = f.path.split("/");
    const key = parts.length <= 1 ? "(root)" : parts.slice(0, Math.min(2, parts.length - 1)).join("/");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, 30)
    .map(([path, files]) => ({ path, files }));
}
