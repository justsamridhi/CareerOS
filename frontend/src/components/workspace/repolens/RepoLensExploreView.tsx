import { useMemo, useState } from "react";
import { ArrowRight, FolderTree } from "lucide-react";
import type { RepoAnalysisDetailDto } from "../../../services/repolensApi";

interface RepoLensExploreViewProps {
  analysis: RepoAnalysisDetailDto;
  onSeeInDiagram: (query: string) => void;
}

function shortName(file: string): string {
  return file.split("/").pop() ?? file;
}

export function RepoLensExploreView({ analysis, onSeeInDiagram }: RepoLensExploreViewProps) {
  const [selectedFlowIdx, setSelectedFlowIdx] = useState(0);

  const flowChains = analysis.facts.flowChains ?? [];
  const activeFlow = flowChains[selectedFlowIdx] ?? null;

  const totalLangFiles = useMemo(
    () => analysis.facts.languages.reduce((s, l) => s + l.files, 0) || 1,
    [analysis.facts.languages],
  );

  const folderTree = useMemo(() => {
    if (analysis.overview?.folderTree && analysis.overview.folderTree.length > 0) {
      return analysis.overview.folderTree;
    }
    return analysis.facts.graph.nodes.map((n) => ({ path: n.id, files: n.files }));
  }, [analysis.overview, analysis.facts.graph.nodes]);

  return (
    <div className="space-y-6 text-sm">
      {/* Request flow */}
      <section className="space-y-3 rounded-2xl border border-[#0B2545]/10 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#0B2545]">How a request flows</h3>
          {flowChains.length > 1 && (
            <select
              aria-label="Choose a proven request flow"
              value={selectedFlowIdx}
              onChange={(e) => setSelectedFlowIdx(Number(e.target.value))}
              className="max-w-xs rounded-full border border-[#0B2545]/15 bg-[#FAF6F0] px-3 py-1.5 text-xs font-medium text-[#0B2545]"
            >
              {flowChains.slice(0, 12).map((c, idx) => (
                <option key={`${c.from}-${c.url}-${idx}`} value={idx}>
                  {c.url}
                </option>
              ))}
            </select>
          )}
        </div>

        {activeFlow ? (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {[
              { label: "Page / Client", value: shortName(activeFlow.from), full: `${activeFlow.from}${activeFlow.fromLine ? `:${activeFlow.fromLine}` : ""}` },
              { label: "API", value: activeFlow.url, full: activeFlow.url },
              { label: "Handler", value: shortName(activeFlow.to), full: `${activeFlow.to}${activeFlow.toLine ? `:${activeFlow.toLine}` : ""}` },
              ...(activeFlow.model ? [{ label: "Database", value: activeFlow.model, full: activeFlow.model }] : []),
            ].map((step, i, arr) => (
              <div key={step.label} className="flex items-center gap-2.5">
                <button
                  type="button"
                  title={step.full}
                  onClick={() => onSeeInDiagram(step.value.split("/")[0] ?? "")}
                  className="rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/35 px-3.5 py-2.5 text-left hover:bg-[#DCEBF5]/65"
                >
                  <p className="text-[11px] font-semibold uppercase text-[#2E6F9E]">{step.label}</p>
                  <p className="font-mono text-xs font-medium text-[#0B2545]">{step.value}</p>
                </button>
                {i < arr.length - 1 && <ArrowRight className="h-4 w-4 shrink-0 text-[#5A6470]" />}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#5A6470]">
            No end-to-end frontend-to-API request chain was statically proven in the files read.
          </p>
        )}
      </section>

      {/* Folder tree + Languages */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#0B2545]/10 bg-white p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#0B2545]">
            <FolderTree className="h-4 w-4 text-[#2E6F9E]" /> Folder tree
          </h3>
          <ul className="max-h-72 space-y-1.5 overflow-auto font-mono text-xs text-[#45515E]">
            {folderTree.map((f) => (
              <li key={f.path} className="flex items-center justify-between gap-2 rounded px-1.5 py-0.5 hover:bg-[#FAF6F0]">
                <span className="truncate" title={f.path}>{f.path}</span>
                <span className="shrink-0 text-[#5A6470]">{f.files}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#0B2545]/10 bg-white p-5">
          <h3 className="text-base font-semibold text-[#0B2545]">Languages</h3>
          <div className="space-y-3">
            {analysis.facts.languages.slice(0, 8).map((lang) => {
              const pct = Math.round((lang.files / totalLangFiles) * 100);
              return (
                <div key={lang.name} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-[#0B2545]">{lang.name}</span>
                    <span className="text-[#5A6470]">
                      {pct}% ({lang.files} files)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCEBF5]/60">
                    <div className="h-full rounded-full bg-[#2E6F9E]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

