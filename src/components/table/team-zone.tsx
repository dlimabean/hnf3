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
      className={`rounded-[1.75rem] border px-4 pt-4 pb-6 ${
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

      <div className="mt-7 inline-flex max-w-full flex-wrap items-start gap-4 pl-5">
        {melds.length > 0 ? (
          melds.map((meld) => (
            <div key={`${label}-${meld.rank}-${meld.cardIds.join("-")}`} className="flex flex-col gap-2">
              {meld.isRedBook || redBooks.includes(meld.rank) ? (
                <div className="flex">
                  <div className="rounded-full bg-brass/20 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-brass">
                    {meld.isRedBook ? "Red Book" : "Book Ready"}
                  </div>
                </div>
              ) : null}
              <MeldCardStack cards={meld.cards ?? []} rank={meld.rank} />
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
