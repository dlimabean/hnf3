export function TableHeader({
  isRefreshing,
  onRefresh,
  onLeaveTable,
  roomCode,
  roundNumber,
  scoreCards,
}: {
  isRefreshing: boolean;
  onRefresh: () => void;
  onLeaveTable: () => void;
  roomCode: string;
  roundNumber: number;
  scoreCards: Array<{
    playerId: string;
    name: string;
    totalScore: number;
  }>;
}) {
  const scoreLine = scoreCards.map((score) => `${score.name}: ${score.totalScore}`).join(", ");

  return (
    <section className="overflow-x-auto pt-[5px]">
      <div className="flex min-w-max items-center gap-3 text-sm text-cream/74">
        <p className="text-[11px] uppercase tracking-[0.3em] text-brass/85">Room {roomCode}</p>
        <button
          className="text-[11px] uppercase tracking-[0.24em] text-cream/62 transition hover:text-cream"
          onClick={onRefresh}
          type="button"
        >
          {isRefreshing ? "Refreshing..." : "Refresh Table"}
        </button>
        <button
          className="text-[11px] uppercase tracking-[0.24em] text-cream/62 transition hover:text-cream"
          onClick={onLeaveTable}
          type="button"
        >
          Leave Table
        </button>
        <span className="text-cream/30">/</span>
        <p>Round {roundNumber}</p>
        <span className="text-cream/30">/</span>
        <p>{scoreLine}</p>
      </div>
    </section>
  );
}
