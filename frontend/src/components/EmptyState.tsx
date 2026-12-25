import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/60 p-6">
      <p className="text-sm font-semibold text-[#0B2545]">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-[#5A6470]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

