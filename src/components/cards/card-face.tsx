import type { CSSProperties, ReactNode } from "react";
import {
  formatCardLabel,
  getCardCenterClass,
  getCardRankClass,
  getCardVisualStyle,
  suitColor,
  suitGlyph,
} from "@/components/cards/card-visuals";
import type { GameCardSnapshot } from "@/components/cards/types";

type CardFaceProps = {
  card: GameCardSnapshot;
  className: string;
  disabled?: boolean;
  isNewlyDrawn?: boolean;
  onClick?: () => void;
  topRight?: ReactNode;
  bottomRight?: ReactNode;
  centerClassName?: string;
  style?: CSSProperties;
};

export function CardFace({
  card,
  className,
  disabled,
  isNewlyDrawn = false,
  onClick,
  topRight,
  bottomRight,
  centerClassName,
  style,
}: CardFaceProps) {
  const cardColorStyle = { color: suitColor(card.suit) };
  const content = (
    <div className="relative flex min-h-[120px] flex-col">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div
            className={`playing-card-rank font-semibold leading-none ${getCardRankClass(card.rank)}`}
            style={cardColorStyle}
          >
            {card.rank}
          </div>
          <div className="playing-card-suit mt-0.5 text-base leading-none" style={cardColorStyle}>
            {suitGlyph(card.suit)}
          </div>
        </div>
        {topRight ?? null}
      </div>

      <div
        className={`playing-card-center mt-5 flex-1 text-center leading-none ${
          centerClassName ?? getCardCenterClass(card.rank)
        }`}
        style={cardColorStyle}
      >
        {suitGlyph(card.suit)}
      </div>

      <div className="mt-4 flex items-end justify-between">
        <div />
        {bottomRight ?? null}
      </div>
    </div>
  );

  const combinedStyle = {
    ...getCardVisualStyle(card, { isNewlyDrawn }),
    ...style,
  };

  if (onClick) {
    return (
      <button
        aria-label={formatCardLabel(card)}
        className={`playing-card-face relative rounded-[1.4rem] border px-3 py-4 text-left shadow-card transition ${className}`}
        disabled={disabled}
        onClick={onClick}
        style={combinedStyle}
        type="button"
      >
        {content}
      </button>
    );
  }

  return (
    <div
      aria-label={formatCardLabel(card)}
      className={`playing-card-face relative rounded-[1.4rem] border px-3 py-4 text-left shadow-card ${className}`}
      style={combinedStyle}
    >
      {content}
    </div>
  );
}
