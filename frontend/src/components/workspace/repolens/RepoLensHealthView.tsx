import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { RepoAnalysisDetailDto, RepoOverviewDto } from "../../../services/repolensApi";
import { RepoPitchPractice } from "./RepoPitchPractice";

interface RepoLensHealthViewProps {
  analysis: RepoAnalysisDetailDto;
  onOverviewUpdated: (overview: RepoOverviewDto) => void;
  onSpeak: (text: string) => void;
  onStopAudio: () => void;
  voicePlaying: boolean;
}

export function RepoLensHealthView({
  analysis,
  onOverviewUpdated,
  onSpeak,
  onStopAudio,
  voicePlaying,
}: RepoLensHealthViewProps) {
  const overview = analysis.overview ?? null;

  const startHere = useMemo(() => {
    if (overview?.startHere && overview.startHere.length > 0) return overview.startHere;
    return analysis.facts.keyFiles.slice(0, 5).map((file) => ({
      file,
      reason: "Key file referenced across the repository (re-analyse for tailored order).",
    }));
  }, [overview, analysis.facts.keyFiles]);

  return (
    <div className="space-y-6 text-sm">
      {/* Start here: 5 files */}
      <section className="space-y-3 rounded-2xl border border-[#0B2545]/10 bg-white p-5">
        <h3 className="text-base font-semibold text-[#0B2545]">Start here: 5 files to read first</h3>
        <ol className="space-y-2.5">
          {startHere.map((item, idx) => (
            <li
              key={item.file}
              className="flex items-start gap-3 rounded-xl bg-[#FAF6F0]/80 p-3"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B2545] text-xs font-semibold text-[#FAF6F0]">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-semibold text-[#0B2545]" title={item.file}>
                  {item.file.split("/").pop() ?? item.file}
                </p>
                <p className="mt-0.5 text-sm text-[#45515E]">{item.reason}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Project health checklist (no made-up score) */}
      <section className="space-y-3 rounded-2xl border border-[#0B2545]/10 bg-white p-5">
        <h3 className="text-base font-semibold text-[#0B2545]">Project health</h3>
        {overview?.health && overview.health.length > 0 ? (
          <ul className="space-y-2.5">
            {overview.health.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-3 rounded-xl border border-[#0B2545]/8 bg-[#FAF6F0]/55 p-3.5"
              >
                {item.status === "pass" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
                ) : item.status === "warn" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5A6470]" />
                )}
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#0B2545]">{item.label}</p>
                  <p className="font-mono text-xs text-[#45515E]">{item.evidence}</p>
                  <p className="text-sm text-[#5A6470]">Fix: {item.fix}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#5A6470]">
            Click <strong>Re-analyse</strong> in the header to generate the factual project health checklist.
          </p>
        )}
      </section>

      {/* Pitch practice preserved here so no feature is lost */}
      <RepoPitchPractice
        analysis={analysis}
        onOverviewUpdated={onOverviewUpdated}
        onSpeak={onSpeak}
        onStopAudio={onStopAudio}
        voicePlaying={voicePlaying}
      />
    </div>
  );
}

