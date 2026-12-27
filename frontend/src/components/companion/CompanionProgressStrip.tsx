import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { companionApi } from "../../services/companionApi";

type CompanionTabTarget = "voice" | "brand" | "communication" | "eq" | "practice";

interface CompanionProgressStripProps {
  activeTab: CompanionTabTarget;
  onSelectTab: (tab: CompanionTabTarget) => void;
}

interface AreaSummary {
  tab: CompanionTabTarget;
  label: string;
  done: number;
  total: number;
  inProgress: number;
}

/**
 * Compact single-request real-data progress overview powered by GET /api/v1/companion/overview.
 * Never invents scores or hardcoded counts.
 */
export function CompanionProgressStrip({
  activeTab,
  onSelectTab,
}: CompanionProgressStripProps) {
  const [summaries, setSummaries] = useState<AreaSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await companionApi.getOverview();
      if (cancelled || !res.ok) return;

      const ov = res.data.overview;
      setSummaries([
        {
          tab: "brand",
          label: "Personal Brand",
          done: ov.personalBrand.completed,
          total: ov.personalBrand.total,
          inProgress: ov.personalBrand.inProgress,
        },
        {
          tab: "communication",
          label: "Communication",
          done: ov.communication.completed,
          total: ov.communication.total,
          inProgress: ov.communication.inProgress,
        },
        {
          tab: "eq",
          label: "Emotional IQ",
          done: ov.emotionalIntelligence.completed,
          total: ov.emotionalIntelligence.total,
          inProgress: ov.emotionalIntelligence.inProgress,
        },
        {
          tab: "practice",
          label: "Practice",
          done: ov.realWorldPractice.completed,
          total: ov.realWorldPractice.total,
          inProgress: ov.realWorldPractice.inProgress,
        },
      ]);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  if (!summaries) return null;

  const totalDone = summaries.reduce((acc, s) => acc + s.done, 0);
  const totalAll = summaries.reduce((acc, s) => acc + s.total, 0);
  const totalInProgress = summaries.reduce((acc, s) => acc + s.inProgress, 0);
  const nextRecommended =
    summaries.find((s) => s.inProgress > 0) ??
    summaries.find((s) => s.done < s.total) ??
    null;

  return (
    <section
      aria-label="Overall learning progress"
      className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/10 bg-white/80 px-4 py-3 text-xs backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="font-semibold text-[#0B2545]">
            {totalDone}/{totalAll} completed
            {totalInProgress > 0 && (
              <span className="ml-1.5 font-normal text-[#45515E]">
                • {totalInProgress} in progress
              </span>
            )}
          </div>
          <div className="hidden flex-wrap items-center gap-3 text-[#45515E] md:flex">
            {summaries.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => onSelectTab(item.tab)}
                className={`rounded-full px-2.5 py-0.5 transition-colors hover:bg-[#DCEBF5]/60 hover:text-[#0B2545] ${
                  activeTab === item.tab ? "bg-[#DCEBF5]/75 font-semibold text-[#0B2545]" : ""
                }`}
              >
                {item.label}: {item.done}/{item.total}
              </button>
            ))}
          </div>
        </div>

        {nextRecommended && nextRecommended.tab !== activeTab && (
          <button
            type="button"
            onClick={() => onSelectTab(nextRecommended.tab)}
            className="inline-flex items-center gap-1 font-semibold text-[#2E6F9E] hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
          >
            <span>Next: {nextRecommended.label}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
