import { MeldCardStack } from "@/components/cards/meld-card-stack";
import type { MeldSnapshot } from "@/components/cards/types";

export function TeamZone({
  label,
  members,
  melds,
  redBooks,
  highlight,
}: {
  label: string;
  members: string[];
  melds: MeldSnapshot[];
  redBooks: string[];
  highlight: boolean;
}) {
  return (
    <section
      className={`rounded-[1.75rem] border p-4 ${
        highlight
          ? "border-brass/60 bg-[linear-gradient(180deg,rgba(200,169,107,0.12),rgba(0,0,0,0.16))] shadow-[0_0_26px_rgba(200,169,107,0.14)]"
          : "border-white/10 bg-black/20"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-brass/88">{label}</div>
          <div className="mt-2 text-sm text-cream/62">
            {members.length > 0 ? members.join(" + ") : "Waiting for team members"}
          </div>
        </div>
        {highlight ? (
          <div className="rounded-full bg-brass/20 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-brass">
            Active Team
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {melds.length > 0 ? (
          melds.map((meld) => (
            <div
              key={`${label}-${meld.rank}-${meld.cardIds.join("-")}`}
              className="rounded-[1.25rem] border border-white/10 bg-white/5 px-4 py-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-[10px] uppercase tracking-[0.18em] text-cream/45">
                  {redBooks.includes(meld.rank) ? "Book Ready" : "Building"}
                </div>
                {meld.isRedBook ? (
                  <div className="rounded-full bg-brass/20 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-brass">
                    Red Book
                  </div>
                ) : null}
              </div>
              <div className={meld.isRedBook ? "mt-3" : "mt-2"}>
                <MeldCardStack cards={meld.cards ?? []} rank={meld.rank} />
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-[1.25rem] border border-dashed border-white/10 px-4 py-6 text-sm text-cream/60">
            No melds on the table yet.
          </div>
        )}
      </div>
    </section>
  );
}
