import { EmptyState } from "../EmptyState";

export function ApplicationPreview() {
  return (
    <section
      id="applications"
      aria-label="Application Tracker preview"
      className="flex h-full flex-col rounded-3xl border border-[#0B2545]/10 bg-white/75 p-6 shadow-[0_12px_36px_-24px_rgba(11,37,69,0.2)] sm:p-7"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2E6F9E] uppercase">
            Opportunities
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#0B2545]">
            Application Tracker
          </h2>
        </div>
        <span className="rounded-full bg-[#DCEBF5]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6F9E]">
          Upcoming
        </span>
      </div>

      <div className="mt-5 flex-1">
        <EmptyState
          title="Application tracking is not live yet"
          description="Once the Application Tracker backend is added, your saved roles, stages, and upcoming deadlines will appear here."
        />
      </div>
    </section>
  );
}

