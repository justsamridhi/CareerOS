import { useMemo, useState } from "react";
import { Check, Copy, Download, Filter, FolderTree } from "lucide-react";
import type { RepoAnalysisDetailDto } from "../../../services/repolensApi";

interface ParsedDigestFile {
  path: string;
  content: string;
  sizeBytes: number;
}

const PREVIEW_CHAR_LIMIT = 45_000;

function redactSensitiveText(input: string): string {
  return input
    .replace(/(["']?(?:api[_-]?key|token|secret|password|authorization)["']?\s*[:=]\s*["'])[^"'\n]{6,}(["'])/gi, "$1[REDACTED]$2")
    .replace(/\b(sk-[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{16,}|AKIA[0-9A-Z]{16})\b/g, "[REDACTED]");
}

function parseDigestFiles(digestText: string): ParsedDigestFile[] {
  const sections = digestText.split(/\n\n=== (.+?) ===\n/);
  const files: ParsedDigestFile[] = [];
  for (let i = 1; i < sections.length; i += 2) {
    const path = sections[i]?.trim() ?? "";
    const content = sections[i + 1] ?? "";
    if (!path) continue;
    files.push({ path, content, sizeBytes: content.length });
  }
  return files;
}

interface RepoLensDigestViewProps {
  analysis: RepoAnalysisDetailDto;
  onCopy: (text: string, label: string) => void;
}

export function RepoLensDigestView({ analysis, onCopy }: RepoLensDigestViewProps) {
  const [includeFilter, setIncludeFilter] = useState("");
  const [excludeFilter, setExcludeFilter] = useState("test, .lock, .map");
  const [maxKb, setMaxKb] = useState(120);
  const [maskSecrets, setMaskSecrets] = useState(true);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const allFiles = useMemo(() => parseDigestFiles(analysis.digestText), [analysis.digestText]);

  const filteredFiles = useMemo(() => {
    const includes = includeFilter
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const excludes = excludeFilter
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const maxBytes = maxKb * 1024;

    return allFiles.filter((f) => {
      const p = f.path.toLowerCase();
      if (f.sizeBytes > maxBytes) return false;
      if (includes.length > 0 && !includes.some((inc) => p.includes(inc))) return false;
      if (excludes.some((exc) => p.includes(exc))) return false;
      return true;
    });
  }, [allFiles, includeFilter, excludeFilter, maxKb]);

  const folderTreeText = useMemo(
    () => filteredFiles.map((f) => `- ${f.path}`).join("\n"),
    [filteredFiles],
  );

  const fullExportText = useMemo(() => {
    const body = filteredFiles
      .map((f) => {
        const text = maskSecrets ? redactSensitiveText(f.content) : f.content;
        return `\n\n=== ${f.path} ===\n${text}`;
      })
      .join("");
    const approxTokens = Math.ceil(body.length / 4);
    return [
      `# Code Digest: ${analysis.fullName}`,
      `Commit: ${analysis.commitSha}`,
      `Files included: ${filteredFiles.length} / ${allFiles.length}`,
      `Approx tokens: ${approxTokens}`,
      "",
      "## Folder tree",
      folderTreeText || "(no files match current filters)",
      "",
      "## File contents",
      body,
    ].join("\n");
  }, [analysis.fullName, analysis.commitSha, filteredFiles, allFiles.length, folderTreeText, maskSecrets]);

  const approxTokens = Math.ceil(fullExportText.length / 4);
  const previewTruncated = fullExportText.length > PREVIEW_CHAR_LIMIT;
  const previewText = previewTruncated
    ? `${fullExportText.slice(0, PREVIEW_CHAR_LIMIT)}\n\n... [Preview truncated — use Download .txt to get the full digest]`
    : fullExportText;

  const downloadTxt = () => {
    const blob = new Blob([fullExportText], { type: "text/plain;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${analysis.repo}-digest.txt`;
    a.click();
    URL.revokeObjectURL(href);
  };

  const handleCopyFile = (file: ParsedDigestFile) => {
    const content = maskSecrets ? redactSensitiveText(file.content) : file.content;
    onCopy(content, file.path);
    setCopiedPath(file.path);
    window.setTimeout(() => setCopiedPath(null), 1500);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2E6F9E]/20 bg-[#FAF6F0]/80 p-4">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-[#0B2545]">{analysis.fullName}</p>
          <p className="text-[11px] text-[#5A6470]">
            Commit <span className="font-mono">{analysis.commitSha.slice(0, 7)}</span> ·{" "}
            <strong>{filteredFiles.length}</strong> / {allFiles.length} files · ~
            <strong>{approxTokens.toLocaleString()}</strong> tokens (zero AI calls when filtering)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onCopy(fullExportText, "Full code digest")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0]"
          >
            <Copy className="h-3.5 w-3.5" /> Copy all
          </button>
          <button
            type="button"
            onClick={downloadTxt}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-4 py-1.5 font-semibold text-[#0B2545]"
          >
            <Download className="h-3.5 w-3.5" /> Download .txt
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-[#0B2545]/10 bg-white p-4 sm:grid-cols-4">
        <label className="space-y-1">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-[#0B2545]">
            <Filter className="h-3 w-3" /> Include paths
          </span>
          <input
            type="text"
            value={includeFilter}
            onChange={(e) => setIncludeFilter(e.target.value)}
            placeholder="e.g. src, routes"
            className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-1.5 text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[#0B2545]">Exclude paths</span>
          <input
            type="text"
            value={excludeFilter}
            onChange={(e) => setExcludeFilter(e.target.value)}
            placeholder="e.g. test, .lock"
            className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-1.5 text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[#0B2545]">Max file size: {maxKb} KB</span>
          <input
            type="range"
            min={5}
            max={250}
            value={maxKb}
            onChange={(e) => setMaxKb(Number(e.target.value))}
            className="w-full accent-[#2E6F9E]"
          />
        </label>
        <label className="flex items-center gap-2 pt-4 text-[11px] font-medium text-[#0B2545]">
          <input
            type="checkbox"
            checked={maskSecrets}
            onChange={(e) => setMaskSecrets(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#2E6F9E]"
          />
          <span>Mask secret values</span>
        </label>
      </div>

      {/* Folder tree + per-file copy list */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-2 rounded-2xl border border-[#0B2545]/10 bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 font-semibold text-[#0B2545]">
              <FolderTree className="h-3.5 w-3.5 text-[#2E6F9E]" /> Folder tree
            </p>
            <button
              type="button"
              onClick={() => onCopy(folderTreeText, "Folder tree")}
              className="rounded-full border border-[#0B2545]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#0B2545]"
            >
              Copy tree
            </button>
          </div>
          <ul className="max-h-80 space-y-1 overflow-auto font-mono text-[10px] text-[#45515E]">
            {filteredFiles.map((f) => (
              <li key={f.path} className="flex items-center justify-between gap-2 rounded px-1 py-0.5 hover:bg-[#FAF6F0]">
                <span className="truncate">{f.path}</span>
                <button
                  type="button"
                  aria-label={`Copy ${f.path}`}
                  onClick={() => handleCopyFile(f)}
                  className="shrink-0 text-[#2E6F9E]"
                >
                  {copiedPath === f.path ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                </button>
              </li>
            ))}
            {filteredFiles.length === 0 && (
              <li className="text-[#5A6470]">No files match the active filters.</li>
            )}
          </ul>
        </div>

        <div className="space-y-2 lg:col-span-2">
          <p className="font-semibold text-[#0B2545]">
            Preview {previewTruncated ? "(truncated for display — Download .txt has everything)" : ""}
          </p>
          <pre className="max-h-96 overflow-auto rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0] p-4 font-mono text-[10px] leading-relaxed text-[#1E242B]">
            {previewText}
          </pre>
        </div>
      </div>
    </div>
  );
}

