import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import type { DashboardRecommendation } from "../../services/dashboardApi";

interface RecommendedActionsProps {
  recommendations: DashboardRecommendation[];
}

export function RecommendedActions({ recommendations }: RecommendedActionsProps) {
  return (
    <section
      aria-label="Recommended for you"
      className="flex h-full flex-col rounded-3xl border border-[#0B2545]/10 bg-white/75 p-6 shadow-[0_12px_36px_-24px_rgba(11,37,69,0.2)] sm:p-7"
    >
      <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2E6F9E] uppercase">
        Tailored next steps
      </p>
      <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#0B2545]">
        Recommended for you
      </h2>

      {recommendations.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-[#5A6470]">
          Visit Career Workspace to explore paths or complete your profile for tailored
          suggestions.
        </p>
      ) : (
        <ul className="mt-5 flex-1 space-y-2.5">
          {recommendations.slice(0, 3).map((action) => (
            <li key={action.id}>
              <Link
                to={action.to}
                className="group flex items-start justify-between gap-3 rounded-2xl border border-[#0B2545]/8 bg-[#FAF6F0]/75 p-4 transition-all hover:-translate-y-0.5 hover:border-[#2E6F9E]/35 hover:bg-white hover:shadow-xs"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0B2545] group-hover:text-[#2E6F9E]">
                    {action.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A6470]">{action.detail}</p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#5A6470]/70 transition-transform group-hover:translate-x-0.5 group-hover:text-[#2E6F9E]" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

