import type { TableSeatView } from "@/components/table/use-lobby-table-view-model";

export function SeatZone({
  seatView,
}: {
  seatView: TableSeatView;
}) {
  const displayName = seatView.seat?.displayName ?? "Open Seat";
  const handCount = seatView.playerState?.handCount ?? 0;
  const footCount = seatView.playerState?.footCount ?? 0;
  const connectionLabel = seatView.seat
    ? seatView.isConnected
      ? "Connected"
      : "Disconnected"
    : "Open";
  const connectionStyle = seatView.seat
    ? seatView.isConnected
      ? {
          backgroundColor: "#b9ff66",
          boxShadow: "0 0 16px rgba(185, 255, 102, 0.95)",
        }
      : {
          backgroundColor: "#71717a",
          boxShadow: "none",
        }
    : {
        backgroundColor: "#52525b",
        boxShadow: "none",
      };

  return (
    <section
      className={`rounded-[1.4rem] border px-4 py-3 ${
        seatView.isActive
          ? "border-brass/55 bg-[linear-gradient(180deg,rgba(200,169,107,0.14),rgba(255,255,255,0.04))] shadow-[0_0_22px_rgba(200,169,107,0.12)]"
          : "border-white/10 bg-black/20"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold text-cream">{displayName}</div>
        <div className="flex items-center gap-2">
          <div
            aria-label={connectionLabel}
            className="h-2.5 w-2.5 rounded-full border border-white/20"
            style={connectionStyle}
            title={connectionLabel}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <SeatMetric label="Hand" value={String(handCount)} />
        <SeatMetric label="Foot" value={String(footCount)} />
      </div>
    </section>
  );
}

function SeatMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2">
      <div className="text-[9px] uppercase tracking-[0.18em] text-cream/42">{label}</div>
      <div className="mt-1 text-sm font-semibold text-cream/88">{value}</div>
    </div>
  );
}
