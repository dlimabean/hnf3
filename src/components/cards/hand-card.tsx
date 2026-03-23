import { CardFace } from "@/components/cards/card-face";
import { getHandCardFrameClass } from "@/components/cards/card-visuals";
import type { GameCardSnapshot } from "@/components/cards/types";

export function HandCard({
  card,
  isNewlyDrawn,
  isSelected,
  onClick,
}: {
  card: GameCardSnapshot;
  isNewlyDrawn: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <CardFace
      card={card}
      className={`w-[92px] ${getHandCardFrameClass({ isSelected, isNewlyDrawn })}`}
      isNewlyDrawn={isNewlyDrawn}
      onClick={onClick}
      bottomRight={
        isSelected ? (
          <div className="rounded-full bg-brass/25 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-ink">
            Selected
          </div>
        ) : null
      }
    />
  );
}
