import { Download, ExternalLink, FileCode2, RefreshCw } from "lucide-react";
import type { RepoAnalysisDetailDto } from "../../../services/repolensApi";

interface RepoLensHeaderProps {
  analysis: RepoAnalysisDetailDto;
  reanalyzing: boolean;
  onReanalyze: () => void;
  onExportCode: () => void;
  onDownloadReport: () => void;
}

export function RepoLensHeader({
  analysis,
  reanalyzing,
  onReanalyze,
  onExportCode,
  onDownloadReport,
}: RepoLensHeaderProps) {
  const shortSha = analysis.commitSha.slice(0, 7);
  const analysedDate = new Date(analysis.createdAt).toLocaleString();

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold text-[#0B2545]">{analysis.fullName}</h2>
          <span className="rounded-full bg-[#DCEBF5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0B2545]">
            {shortSha}
          </span>
          {analysis.analyzerVersion && (
            <span className="rounded-full bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-medium text-[#5A6470]">
              v{analysis.analyzerVersion}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A6470]">
          <a
            href={analysis.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#2E6F9E] hover:underline"
          >
            <span>Open on GitHub</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <span>Last analysed: {analysedDate}</span>
          <span>Language: {analysis.language}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={reanalyzing}
          onClick={onReanalyze}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-[#FAF6F0] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${reanalyzing ? "animate-spin" : ""}`} />
          <span>{reanalyzing ? "Re-analysing…" : "Re-analyse"}</span>
        </button>
        <button
          type="button"
          onClick={onExportCode}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2E6F9E]/30 bg-[#DCEBF5]/60 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-[#DCEBF5]"
        >
          <FileCode2 className="h-3.5 w-3.5" />
          <span>Export code for AI</span>
        </button>
        <button
          type="button"
          onClick={onDownloadReport}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#1E3A5F]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download report</span>
        </button>
      </div>
    </div>
  );
}
