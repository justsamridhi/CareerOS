interface DashboardMetricProps {
  label: string;
  value: string | number;
  hint: string;
  withDivider?: boolean;
}

export function DashboardMetric({
  label,
  value,
  hint,
  withDivider = false,
}: DashboardMetricProps) {
  return (
    <div
      className={
        withDivider
          ? "sm:border-l sm:border-[#0B2545]/10 sm:pl-6"
          : ""
      }
    >
      <p className="text-[11px] font-semibold tracking-[0.12em] text-[#5A6470] uppercase">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-[#0B2545]">
        {value}
      </p>
      <p className="mt-1 text-xs text-[#5A6470]">{hint}</p>
    </div>
  );
}

