import { EmptyState } from "../EmptyState";

interface ActivityEntry {
  id: string;
  label: string;
  detail: string;
  timestamp: string;
}

interface ActivityTimelineProps {
  entries: ActivityEntry[];
}

export function ActivityTimeline({ entries }: ActivityTimelineProps) {
  return (
    <section
      aria-label="Recent activity"
      className="flex h-full flex-col rounded-3xl border border-[#0B2545]/10 bg-white/75 p-6 shadow-[0_12px_36px_-24px_rgba(11,37,69,0.2)] sm:p-7"
    >
      <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2E6F9E] uppercase">
        Timeline
      </p>
      <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#0B2545]">
        Recent activity
      </h2>

      <div className="mt-5 flex-1">
        {entries.length === 0 ? (
          <EmptyState
            title="No activity yet"
            description="Completed simulations, SpeakFlow sessions, RepoLens analyses, and application updates will appear here."
          />
        ) : (
          <ol className="relative space-y-4 border-l border-[#0B2545]/12 pl-5">
            {entries.map((entry) => (
              <li key={entry.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-[24.5px] h-2.5 w-2.5 rounded-full border-2 border-white bg-[#2E6F9E]"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-[#0B2545]">{entry.label}</p>
                  <span className="text-[11px] text-[#5A6470]">{entry.timestamp}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#5A6470]">{entry.detail}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

