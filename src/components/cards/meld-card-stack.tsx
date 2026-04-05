import { CardFace } from "@/components/cards/card-face";
import { getCompactCardCenterClass, sortMeldCards } from "@/components/cards/card-visuals";
import type { GameCardSnapshot } from "@/components/cards/types";

export function MeldCardStack({
  cards,
  rank,
}: {
  cards: GameCardSnapshot[];
  rank: string;
}) {
  if (cards.length === 0) {
    return (
      <div className="rounded-[1rem] border border-dashed border-white/10 px-4 py-4 text-sm text-cream/58">
        {rank}s are on the table.
      </div>
    );
  }

  const sortedCards = sortMeldCards(cards);

  return (
    <div className="overflow-visible">
      <div className="flex h-[146px] items-end py-2">
        {sortedCards.map((card, index) => {
          const isTopCard = index === sortedCards.length - 1;

          return (
            <div
              key={card.id}
              className={index === 0 ? "" : "-ml-7"}
              style={{ transform: `translateY(${isTopCard ? "-4px" : "0px"})`, zIndex: index + 1 }}
            >
              <CardFace
                card={card}
                className={`w-[80px] rounded-[1rem] px-2 py-2 ${
                  isTopCard
                    ? "border-brass/60 shadow-[0_8px_18px_rgba(0,0,0,0.18)]"
                    : "border-black/10"
                }`}
                centerClassName={getCompactCardCenterClass(card.rank)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
