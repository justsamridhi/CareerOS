import { Link } from "react-router";
import { ArrowRight, Compass } from "lucide-react";
import type { CareerRole } from "../../data/roles";

interface CareerJourneySectionProps {
  enrolledRoles: CareerRole[];
}

export function CareerJourneySection({ enrolledRoles }: CareerJourneySectionProps) {
  return (
    <section
      aria-label="Your career journey"
      className="flex h-full flex-col rounded-3xl border border-[#0B2545]/10 bg-white/75 p-6 shadow-[0_12px_36px_-24px_rgba(11,37,69,0.2)] sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2E6F9E] uppercase">
            Active paths
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#0B2545]">
            Your career journey
          </h2>
        </div>
        <Link
          to="/workspace?tab=explorer"
          className="text-xs font-semibold text-[#2E6F9E] hover:text-[#0B2545] hover:underline"
        >
          Browse all roles
        </Link>
      </div>

      <div className="mt-5 flex-1">
        {enrolledRoles.length === 0 ? (
          <div className="flex h-full min-h-[210px] flex-col items-start justify-center rounded-2xl border border-dashed border-[#0B2545]/18 bg-[#FAF6F0]/75 p-7">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCEBF5] text-[#0B2545]">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-base font-semibold text-[#0B2545]">
              No active career simulation yet
            </p>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#5A6470]">
              Enrolling in a career path unlocks realistic workplace tasks and structured
              practice inside your Career Workspace.
            </p>
            <Link
              to="/workspace?tab=explorer"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] transition-colors hover:bg-[#2E6F9E]"
            >
              <span>Browse career paths</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {enrolledRoles.map((role) => (
              <article
                key={role.id}
                className="group flex flex-col justify-between rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/75 p-5 transition-all hover:-translate-y-0.5 hover:border-[#2E6F9E]/35 hover:bg-white hover:shadow-sm"
              >
                <div>
                  <span className="inline-block rounded-full bg-[#DCEBF5]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B2545]">
                    {role.track}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-[#0B2545]">{role.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A6470]">{role.summary}</p>
                </div>

                <div className="mt-4 border-t border-[#0B2545]/8 pt-4">
                  <div className="flex items-center justify-between text-[11px] text-[#5A6470]">
                    <span>Progress</span>
                    <span className="font-medium text-[#0B2545]">0% complete</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#0B2545]/10">
                    <div className="h-full w-0 rounded-full bg-gradient-to-r from-[#2E6F9E] to-[#8BBAD9]" />
                  </div>
                  <p className="mt-3 text-xs text-[#5A6470]">
                    Next task: <span className="font-medium text-[#0B2545]">{role.sampleTask.title}</span>
                  </p>
                  <Link
                    to="/workspace?tab=simulator"
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E6F9E] hover:text-[#0B2545]"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

