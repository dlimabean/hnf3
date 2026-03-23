import { CardFace } from "@/components/cards/card-face";
import { getStackCardFrameClass } from "@/components/cards/card-visuals";
import type { GameCardSnapshot } from "@/components/cards/types";

export function DiscardPreview({
  cards,
  disabled,
  isPickingUp,
  onClick,
}: {
  cards: GameCardSnapshot[];
  disabled: boolean;
  isPickingUp: boolean;
  onClick: () => void;
}) {
  if (cards.length === 0) {
    return <div className="text-sm text-cream/60">Empty</div>;
  }

  return (
    <div className="flex min-h-[124px] items-end overflow-hidden py-1">
      {cards.map((card, index) => {
        const isTopCard = index === cards.length - 1;

        return (
          <div
            key={card.id}
            className={index === 0 ? "" : "-ml-8"}
            style={{ transform: `translateY(${isTopCard ? "-6px" : "0px"})`, zIndex: index + 1 }}
          >
            <CardFace
              card={card}
              className={`w-[84px] rounded-[1rem] px-2 py-2 ${
                getStackCardFrameClass({
                  isTopCard,
                  interactive: isTopCard && !disabled,
                })
              } ${isTopCard ? (disabled ? "cursor-not-allowed" : "cursor-pointer") : "cursor-default"}`}
              disabled={!isTopCard || disabled}
              onClick={isTopCard ? onClick : undefined}
              topRight={
                isTopCard ? (
                  <div className="rounded-full bg-brass/20 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-ink">
                    {isPickingUp ? "Picking" : "Top"}
                  </div>
                ) : null
              }
              centerClassName="text-[2rem]"
            />
          </div>
        );
      })}
    </div>
  );
}
