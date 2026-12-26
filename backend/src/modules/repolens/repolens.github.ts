import { createHash } from "node:crypto";
import { filterAndRankFiles, type RepoFile, type SkipReport } from "./repolens.analyze.js";

export class RepoLensUserError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 400,
  ) {
    super(message);
    this.name = "RepoLensUserError";
  }
}

export interface ParsedRepoRef {
  owner: string;
  repo: string;
  fullName: string;
  url: string;
}

/**
 * Validates and parses a public GitHub repository URL.
 * Rejects non-github.com hosts, credentials in URLs, or malformed paths.
 */
export function parseRepoUrl(input: string): ParsedRepoRef {
  const trimmed = input.trim();
  const match = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?(?:[?#].*)?$/i,
  );
  if (!match) {
    throw new RepoLensUserError("Paste a public GitHub link like https://github.com/owner/repo");
  }
  const owner = match[1]!;
  const repo = match[2]!;
  if (owner === ".." || repo === ".." || owner.includes("..") || repo.includes("..")) {
    throw new RepoLensUserError("Invalid GitHub repository path.");
  }
  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`.toLowerCase(),
    url: `https://github.com/${owner}/${repo}`,
  };
}

export function hashContent(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

interface GitHubRepoInfo {
  private?: boolean;
  default_branch?: string;
  description?: string | null;
}

interface GitHubCommitInfo {
  sha?: string;
}

interface GitHubTreeItem {
  path?: string;
  type?: string;
  size?: number;
}

interface GitHubTreeResponse {
  tree?: GitHubTreeItem[];
  truncated?: boolean;
}

async function githubApi<T>(path: string): Promise<T> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "CareerOS-RepoLens",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      throw new RepoLensUserError("Repository not found. Make sure it is public.", 404);
    }
    if (res.status === 403 || res.status === 429) {
      throw new RepoLensUserError(
        "GitHub rate limit reached. Please try again in a few minutes.",
        429,
      );
    }
    if (!res.ok) {
      throw new RepoLensUserError(`GitHub returned HTTP ${res.status}.`, 502);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof RepoLensUserError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new RepoLensUserError("GitHub took too long to respond. Please retry.", 504);
    }
    throw new RepoLensUserError("Could not reach GitHub. Please check your connection.", 502);
  } finally {
    clearTimeout(timer);
  }
}

export async function loadRepoTree(owner: string, repo: string): Promise<{
  sha: string;
  files: RepoFile[];
  truncated: boolean;
  description: string;
}> {
  const info = await githubApi<GitHubRepoInfo>(`/repos/${owner}/${repo}`);
  // Even if the server has a GITHUB_TOKEN, never read or expose private repositories.
  if (info.private) {
    throw new RepoLensUserError("Only public repositories are supported.", 403);
  }
  const branch = info.default_branch || "main";
  const commit = await githubApi<GitHubCommitInfo>(
    `/repos/${owner}/${repo}/commits/${encodeURIComponent(branch)}`,
  );
  if (!commit.sha) {
    throw new RepoLensUserError("Could not resolve default branch commit SHA.", 502);
  }
  const tree = await githubApi<GitHubTreeResponse>(
    `/repos/${owner}/${repo}/git/trees/${commit.sha}?recursive=1`,
  );
  const files: RepoFile[] = (tree.tree ?? [])
    .filter((t) => t.type === "blob" && typeof t.path === "string")
    .map((t) => ({ path: t.path!, size: typeof t.size === "number" ? t.size : 0 }));

  return {
    sha: commit.sha,
    files,
    truncated: Boolean(tree.truncated),
    description: info.description ?? "",
  };
}

export interface LoadContentsOptions {
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
  maxApproxTokens?: number;
  concurrency?: number;
  onProgress?: (loaded: number, total: number) => void;
}

export async function loadRepoContents(
  owner: string,
  repo: string,
  sha: string,
  files: RepoFile[],
  options: LoadContentsOptions = {},
): Promise<{
  contents: Record<string, string>;
  hashes: Record<string, string>;
  selectedPaths: string[];
  skipReport: SkipReport;
}> {
  const ranked = filterAndRankFiles(files, {
    maxFiles: options.maxFiles,
    maxFileBytes: options.maxFileBytes,
    maxTotalBytes: options.maxTotalBytes,
    maxApproxTokens: options.maxApproxTokens,
  });

  const concurrency = Math.min(Math.max(options.concurrency ?? 10, 1), 16);
  const contents: Record<string, string> = {};
  const hashes: Record<string, string> = {};
  const paths = ranked.selected;

  for (let i = 0; i < paths.length; i += concurrency) {
    const batch = paths.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (p) => {
        const encoded = p.split("/").map(encodeURIComponent).join("/");
        const url = `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${encoded}`;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12_000);
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(timer);
          return [p, res.ok ? await res.text() : null] as const;
        } catch {
          return [p, null] as const;
        }
      }),
    );

    for (const [p, text] of results) {
      if (text !== null) {
        contents[p] = text;
        hashes[p] = hashContent(text);
      }
    }
    options.onProgress?.(Math.min(i + batch.length, paths.length), paths.length);
  }

  return {
    contents,
    hashes,
    selectedPaths: paths,
    skipReport: ranked.skipReport,
  };
}

