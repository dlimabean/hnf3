export function FaceDownCard({
  label,
  count,
  compact = false,
}: {
  label: string;
  count: number;
  compact?: boolean;
}) {
  return (
    <div
      className={`card-back relative flex items-center justify-center rounded-[1.2rem] border border-brass/30 ${
        compact ? "h-16 w-14" : "h-24 w-20"
      }`}
    >
      <div className="relative text-center">
        <div className={`${compact ? "text-[10px]" : "text-xs"} uppercase tracking-[0.2em] text-brass`}>{label}</div>
        <div className={`${compact ? "mt-0.5 text-base" : "mt-1 text-lg"} font-semibold text-cream`}>{count}</div>
      </div>
    </div>
  );
}
