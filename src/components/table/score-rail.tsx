export function ScoreRail({
  leadingScore,
  scoreCards,
}: {
  leadingScore: number;
  scoreCards: Array<{
    playerId: string;
    name: string;
    status: string;
    totalScore: number;
  }>;
}) {
  return (
    <div className="mt-5 rounded-[1.45rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.015))] px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-[0.24em] text-brass/84">Scoreboard</div>
        <div className="text-xs uppercase tracking-[0.18em] text-cream/42">Match Total</div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {scoreCards.map((score) => {
          const isLeader = score.totalScore === leadingScore && scoreCards.length > 0;

          return (
            <div
              key={score.playerId}
              className={`rounded-[1.15rem] border px-4 py-3 transition ${
                isLeader
                  ? "border-brass/45 bg-[linear-gradient(180deg,rgba(200,169,107,0.14),rgba(255,255,255,0.03))] shadow-[0_0_18px_rgba(200,169,107,0.1)]"
                  : "border-white/8 bg-white/[0.03]"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.22em] text-brass/78">
                    {score.name}
                  </div>
                  <div className="mt-1 text-xs uppercase tracking-[0.18em] text-cream/48">
                    {score.status}
                  </div>
                  <div className="mt-2 text-2xl font-semibold leading-none text-cream">
                    {score.totalScore}
                  </div>
                </div>
                {isLeader ? (
                  <div className="rounded-full bg-brass/18 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-brass">
                    Leading
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
