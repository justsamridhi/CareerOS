import { Link } from "react-router";
import { ArrowRight } from "lucide-react";

interface DashboardHeaderProps {
  displayName: string;
  subtitle: string;
  hasActiveWork: boolean;
  profileCompleted: boolean;
}

export function DashboardHeader({
  displayName,
  subtitle,
  hasActiveWork,
  profileCompleted,
}: DashboardHeaderProps) {
  return (
    <header className="hero-enter relative overflow-hidden rounded-3xl border border-[#0B2545]/8 bg-white/65 px-6 py-7 shadow-[0_12px_36px_-24px_rgba(11,37,69,0.22)] backdrop-blur-sm sm:px-9 sm:py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full opacity-45 blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(139,186,217,0.7), transparent 70%)" }}
      />

      <div className="relative z-10 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#2E6F9E] uppercase">
            Dashboard
          </p>
          <h1
            className="mt-2 text-4xl leading-tight font-medium tracking-tight text-[#0B2545] sm:text-5xl"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {displayName ? `Welcome back, ${displayName}.` : "Welcome back."}
          </h1>
          <p className="mt-2 text-sm text-[#5A6470] sm:text-base">{subtitle}</p>

          {!profileCompleted && (
            <p className="mt-3 text-xs text-[#5A6470]">
              Your profile is still incomplete.{" "}
              <Link
                to="/onboarding"
                className="font-semibold text-[#2E6F9E] underline-offset-2 hover:underline"
              >
                Complete profile
              </Link>
            </p>
          )}
        </div>

        <Link
          to={hasActiveWork ? "/workspace?tab=simulator" : "/workspace?tab=explorer"}
          className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-3 text-sm font-semibold text-[#FAF6F0] shadow-xs transition-all hover:-translate-y-0.5 hover:bg-[#2E6F9E] hover:shadow-[0_12px_28px_-12px_rgba(46,111,158,0.45)]"
        >
          <span>{hasActiveWork ? "Continue learning" : "Explore careers"}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </header>
  );
}

