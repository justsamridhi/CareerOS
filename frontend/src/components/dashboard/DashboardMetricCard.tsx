import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, RotateCw } from "lucide-react";

interface DashboardMetricCardProps {
  label: string;
  value: string | number;
  hint: string;
  icon: ReactNode;
  backTitle?: string;
  backDetail?: string;
  backLinkTo?: string;
  backLinkLabel?: string;
  progressPercent?: number;
}

export function DashboardMetricCard({
  label,
  value,
  hint,
  icon,
  backTitle,
  backDetail,
  backLinkTo,
  backLinkLabel,
  progressPercent,
}: DashboardMetricCardProps) {
  const [flipped, setFlipped] = useState(false);
  const canFlip = Boolean(backDetail);

  const frontContent = (
    <div className="flip-face flex h-full min-h-[148px] flex-col justify-between rounded-2xl border border-[#0B2545]/10 bg-white/80 p-5 shadow-[0_8px_28px_-20px_rgba(11,37,69,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2E6F9E]/35 hover:shadow-[0_16px_34px_-18px_rgba(46,111,158,0.28)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-[#5A6470] uppercase">
          {label}
        </p>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DCEBF5]/75 text-[#2E6F9E]">
          {icon}
        </span>
      </div>

      <div className="mt-3">
        <p className="text-3xl font-semibold tracking-tight text-[#0B2545]">{value}</p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-xs text-[#5A6470]">{hint}</p>
          {canFlip && (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              aria-label={`View details for ${label}`}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#2E6F9E] hover:text-[#0B2545]"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              <span>Details</span>
            </button>
          )}
        </div>
        {typeof progressPercent === "number" && (
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#0B2545]/8">
            <div
              className="h-full rounded-full bg-[#2E6F9E] transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );

  if (!canFlip) {
    return frontContent;
  }

  return (
    <div className="flip-card h-full min-h-[148px]">
      <div className={`flip-card-inner ${flipped ? "is-flipped" : ""}`}>
        {frontContent}

        <div className="flip-face flip-face-back flex h-full flex-col justify-between rounded-2xl border border-[#2E6F9E]/30 bg-[#0B2545] p-5 text-[#FAF6F0] shadow-md">
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-[#DCEBF5]">{backTitle ?? label}</p>
              <button
                type="button"
                onClick={() => setFlipped(false)}
                className="text-[11px] font-medium text-[#DCEBF5]/75 hover:text-white"
              >
                Close
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#DCEBF5]/85">{backDetail}</p>
          </div>

          {backLinkTo && backLinkLabel && (
            <Link
              to={backLinkTo}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-white hover:text-[#DCEBF5]"
            >
              <span>{backLinkLabel}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

