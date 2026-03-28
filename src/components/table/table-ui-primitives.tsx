import type { ReactNode } from "react";

export type ActionButtonTone = "primary" | "secondary" | "ghost";

export function ActionButton({
  children,
  compact = false,
  disabled,
  onClick,
  tone,
  type,
}: {
  children: ReactNode;
  compact?: boolean;
  disabled: boolean;
  onClick?: () => void;
  tone: ActionButtonTone;
  type: "button" | "submit";
}) {
  const className =
    tone === "primary"
      ? "bg-brass text-ink"
      : tone === "secondary"
        ? "border border-brass/40 bg-felt/55 text-cream"
        : "border border-white/15 bg-white/5 text-cream";

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
        compact ? "px-3 py-2 text-sm" : "px-4 py-3"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function TableStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.2rem] border border-white/8 bg-white/[0.035] px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.22em] text-brass/78">{label}</div>
      <div className="mt-2 text-base font-semibold text-cream/88">{value}</div>
    </div>
  );
}

export function StatusPill({ children, active }: { children: ReactNode; active: boolean }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
        active ? "bg-brass text-ink" : "bg-white/10 text-cream/70"
      }`}
    >
      {children}
    </span>
  );
}
