import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import type { RepoFile } from "./repolens.analyze.js";

export interface TarballLimits {
  maxEntries?: number;
  maxTotalBytes?: number;
  maxFileBytes?: number;
  maxSelectedFiles?: number;
  timeoutMs?: number;
}

export interface TarballExtractResult {
  files: RepoFile[];
  contents: Record<string, string>;
  truncated: boolean;
  skippedSecurity: number;
  skippedOversized: number;
}

const DEFAULT_LIMITS: Required<TarballLimits> = {
  maxEntries: 5_000,
  maxTotalBytes: 40 * 1024 * 1024, // 40 MB uncompressed cap protects 512 MB Render free container
  maxFileBytes: 600_000,
  maxSelectedFiles: 350,
  timeoutMs: 25_000,
};

const SKIP_DIR =
  /(^|\/)(node_modules|dist|build|out|vendor|\.git|\.next|coverage|__pycache__|venv|\.venv|target|bin|obj)\//i;
const SECRET_FILE =
  /(^|\/)(\.env(\..*)?|.*\.(pem|key|p12|pfx|keystore|jks)|id_rsa(\.pub)?|id_ed25519|credentials.*\.json|serviceAccount.*\.json|secrets?\.(json|ya?ml|toml))$/i;
const BINARY_FILE =
  /\.(png|jpe?g|gif|webp|ico|bmp|svg|woff2?|ttf|eot|otf|mp3|mp4|wav|webm|mov|zip|tar|gz|7z|rar|pdf|docx?|xlsx?|pptx?|exe|dll|so|dylib|class|pyc|jar)$/i;
const TEXT_CODE_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|java|go|rs|cpp|c|h|hpp|cs|php|rb|kt|swift|dart|sql|prisma|html?|css|scss|json|md|toml|ya?ml|txt|sh)$/i;

/**
 * Validates and normalizes a tar entry path. Returns null if unsafe (path traversal / absolute).
 */
export function sanitizeTarPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes("\0")) return null;
  const normalized = rawPath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) return null;
  const parts = normalized.split("/");
  // Strip GitHub's single top-level "<repo>-<sha>/" wrapper folder
  if (parts.length <= 1) return null;
  const inner = parts.slice(1).filter(Boolean);
  if (inner.length === 0) return null;
  if (inner.some((seg) => seg === ".." || seg === ".")) return null;
  return inner.join("/");
}

/**
 * Minimal streaming POSIX ustar tar parser over an uncompressed readable buffer stream.
 * Never writes extracted files to disk and never executes repository code.
 */
export async function parseTarStream(
  gunzipStream: NodeJS.ReadableStream,
  limits: TarballLimits = {},
): Promise<TarballExtractResult> {
  const cfg = { ...DEFAULT_LIMITS, ...limits };
  const files: RepoFile[] = [];
  const contents: Record<string, string> = {};
  let truncated = false;
  let skippedSecurity = 0;
  let skippedOversized = 0;
  let totalBytesRead = 0;
  let selectedCount = 0;

  let buffer: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  let activeFile: { path: string; size: number; remaining: number; chunks: Buffer<ArrayBufferLike>[] } | null = null;
  let skipPadding = 0;
  let entryCount = 0;

  const parseOctal = (slice: Buffer): number => {
    const str = slice.toString("ascii").replace(/\0.*$/, "").trim();
    if (!str) return 0;
    const val = Number.parseInt(str, 8);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  };

  for await (const rawChunk of gunzipStream) {
    const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
    buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk]);

    while (true) {
      if (activeFile) {
        if (buffer.length === 0) break;
        const take = Math.min(activeFile.remaining, buffer.length);
        if (activeFile.chunks.length >= 0) {
          activeFile.chunks.push(buffer.subarray(0, take));
        }
        buffer = buffer.subarray(take);
        activeFile.remaining -= take;
        totalBytesRead += take;

        if (totalBytesRead > cfg.maxTotalBytes) {
          truncated = true;
          return { files, contents, truncated, skippedSecurity, skippedOversized };
        }

        if (activeFile.remaining === 0) {
          const joined = Buffer.concat(activeFile.chunks);
          contents[activeFile.path] = joined.toString("utf8");
          selectedCount += 1;
          activeFile = null;
        }
        continue;
      }

      if (skipPadding > 0) {
        if (buffer.length === 0) break;
        const drop = Math.min(skipPadding, buffer.length);
        buffer = buffer.subarray(drop);
        skipPadding -= drop;
        continue;
      }

      if (buffer.length < 512) break;
      const header = buffer.subarray(0, 512);
      buffer = buffer.subarray(512);

      // End-of-archive zero block
      if (header.every((b) => b === 0)) {
        return { files, contents, truncated, skippedSecurity, skippedOversized };
      }

      entryCount += 1;
      if (entryCount > cfg.maxEntries) {
        truncated = true;
        return { files, contents, truncated, skippedSecurity, skippedOversized };
      }

      const nameField = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
      const prefixField = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
      const fullRawName = prefixField ? `${prefixField}/${nameField}` : nameField;
      const typeFlag = String.fromCharCode(header[156] ?? 0);
      const size = parseOctal(header.subarray(124, 136));
      const paddedSize = Math.ceil(size / 512) * 512;

      // Skip directories, symlinks, hardlinks, and special devices safely
      if (typeFlag !== "0" && typeFlag !== "\0") {
        if (typeFlag === "1" || typeFlag === "2") skippedSecurity += 1;
        skipPadding = paddedSize;
        continue;
      }

      const safePath = sanitizeTarPath(fullRawName);
      if (!safePath) {
        skippedSecurity += 1;
        skipPadding = paddedSize;
        continue;
      }

      if (SKIP_DIR.test(safePath)) {
        skipPadding = paddedSize;
        continue;
      }

      files.push({ path: safePath, size });

      const shouldRead =
        selectedCount < cfg.maxSelectedFiles &&
        !SECRET_FILE.test(safePath) &&
        !BINARY_FILE.test(safePath) &&
        TEXT_CODE_EXT.test(safePath);

      if (!shouldRead) {
        skipPadding = paddedSize;
        continue;
      }

      if (size > cfg.maxFileBytes) {
        skippedOversized += 1;
        skipPadding = paddedSize;
        continue;
      }

      const remainderPad = paddedSize - size;
      activeFile = { path: safePath, size, remaining: size, chunks: [] };
      skipPadding = remainderPad;
    }
  }

  return { files, contents, truncated, skippedSecurity, skippedOversized };
}

/**
 * Downloads a GitHub repository tarball once via codeload.github.com and stream-extracts it.
 */
export async function fetchAndExtractRepoTarball(
  owner: string,
  repo: string,
  commitSha: string,
  limits: TarballLimits = {},
): Promise<TarballExtractResult> {
  const cfg = { ...DEFAULT_LIMITS, ...limits };
  const url = `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tar.gz/${encodeURIComponent(commitSha)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const headers: Record<string, string> = { "User-Agent": "CareerOS-RepoLens" };
    if (process.env.GITHUB_TOKEN?.trim()) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
    }

    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok || !res.body) {
      throw new Error(`Could not download repository archive (HTTP ${res.status}).`);
    }

    const nodeReadable = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
    const gunzip = createGunzip();
    nodeReadable.pipe(gunzip);

    return await parseTarStream(gunzip, cfg);
  } finally {
    clearTimeout(timer);
  }
}

