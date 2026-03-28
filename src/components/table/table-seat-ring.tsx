import type { ReactNode } from "react";
import { SeatZone } from "@/components/table/seat-zone";
import type { TableSeatView } from "@/components/table/use-lobby-table-view-model";

export function TableSeatRing({
  center,
  eastSeat,
  northSeat,
  westSeat,
}: {
  center: ReactNode;
  eastSeat: TableSeatView;
  northSeat: TableSeatView;
  westSeat: TableSeatView;
}) {
  return (
    <section className="grid gap-4">
      <div className="mx-auto w-full max-w-md">
        <SeatZone seatView={northSeat} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_220px] xl:items-start">
        <SeatZone seatView={westSeat} />
        {center}
        <SeatZone seatView={eastSeat} />
      </div>
    </section>
  );
}
