import type { CSSProperties } from "react";
import type { CardRank, CardSuit, GameCardSnapshot } from "@/components/cards/types";

const SUIT_GLYPHS: Record<CardSuit, string> = {
  CLUBS: "\u2663",
  DIAMONDS: "\u2666",
  HEARTS: "\u2665",
  SPADES: "\u2660",
  JOKER: "\u2605",
};

const SUIT_COLORS: Record<CardSuit, string> = {
  CLUBS: "#0f172a",
  SPADES: "#0f172a",
  DIAMONDS: "#b91c1c",
  HEARTS: "#b91c1c",
  JOKER: "#b45309",
};

const CARD_FACE_BACKGROUNDS = {
  standard: "linear-gradient(180deg, rgba(255,255,254,1), rgba(244,237,223,0.99))",
  wild:
    "radial-gradient(circle at top left, rgba(255,255,255,0.9), transparent 30%), linear-gradient(180deg, rgba(255,250,236,1), rgba(246,232,197,0.99))",
  joker:
    "radial-gradient(circle at top left, rgba(255,255,255,0.9), transparent 30%), linear-gradient(180deg, rgba(255,248,237,1), rgba(247,225,191,0.99))",
  drawn:
    "radial-gradient(circle at top left, rgba(255,255,255,0.92), transparent 30%), linear-gradient(180deg, rgba(245,255,241,1), rgba(220,245,209,0.98))",
} as const;

export function suitGlyph(suit: CardSuit) {
  return SUIT_GLYPHS[suit];
}

export function suitColor(suit: CardSuit) {
  return SUIT_COLORS[suit];
}

export function formatCardLabel(card: GameCardSnapshot) {
  return `${card.rank} of ${toTitleCase(card.suit)}`;
}

export function getCardVisualStyle(
  card: GameCardSnapshot,
  options: { isNewlyDrawn?: boolean } = {},
): CSSProperties {
  const background = options.isNewlyDrawn
    ? CARD_FACE_BACKGROUNDS.drawn
    : card.rank === "JOKER"
      ? CARD_FACE_BACKGROUNDS.joker
      : card.isWild
        ? CARD_FACE_BACKGROUNDS.wild
        : CARD_FACE_BACKGROUNDS.standard;

  return {
    background,
  } as CSSProperties;
}

export function getCardRankClass(rank: CardRank) {
  if (rank === "JOKER") {
    return "text-[1.1rem]";
  }

  if (rank === "10") {
    return "text-[1.45rem]";
  }

  return "text-[1.65rem]";
}

export function getCardCenterClass(rank: CardRank) {
  return rank === "JOKER" ? "text-[2.95rem]" : "text-[2.6rem]";
}

export function getCompactCardCenterClass(rank: CardRank) {
  return rank === "JOKER" ? "text-[2.2rem]" : "text-3xl";
}

export function getHandCardFrameClass({
  isSelected,
  isNewlyDrawn,
}: {
  isSelected: boolean;
  isNewlyDrawn: boolean;
}) {
  if (isSelected && isNewlyDrawn) {
    return "z-20 -translate-y-3 border-lime-500 shadow-[0_0_0_1px_rgba(132,204,22,0.45),0_10px_22px_rgba(0,0,0,0.2)]";
  }

  if (isSelected) {
    return "z-20 -translate-y-3 border-brass";
  }

  if (isNewlyDrawn) {
    return "border-lime-400 shadow-[0_0_0_1px_rgba(163,230,53,0.35),0_10px_22px_rgba(0,0,0,0.2)] hover:-translate-y-2";
  }

  return "border-black/10 hover:-translate-y-2";
}

export function getStackCardFrameClass({
  isTopCard,
  interactive,
}: {
  isTopCard: boolean;
  interactive?: boolean;
}) {
  return [
    isTopCard
      ? "border-brass/80 shadow-[0_12px_24px_rgba(0,0,0,0.26)]"
      : "border-black/10",
    isTopCard && interactive ? "hover:-translate-y-2" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function compareCardsForHand(left: GameCardSnapshot, right: GameCardSnapshot) {
  const rankDifference = rankSortValue(left.rank) - rankSortValue(right.rank);

  if (rankDifference !== 0) {
    return rankDifference;
  }

  const suitDifference = suitSortValue(left.suit) - suitSortValue(right.suit);

  if (suitDifference !== 0) {
    return suitDifference;
  }

  return left.deckIndex - right.deckIndex;
}

export function sortMeldCards(cards: GameCardSnapshot[]) {
  return [...cards].sort((left, right) => {
    if (left.isWild !== right.isWild) {
      return left.isWild ? -1 : 1;
    }

    return compareCardsForHand(left, right);
  });
}

function rankSortValue(rank: CardRank) {
  const order: Record<CardRank, number> = {
    "3": 0,
    "4": 1,
    "5": 2,
    "6": 3,
    "7": 4,
    "8": 5,
    "9": 6,
    "10": 7,
    J: 8,
    Q: 9,
    K: 10,
    A: 11,
    "2": 12,
    JOKER: 13,
  };

  return order[rank];
}

function suitSortValue(suit: CardSuit) {
  const order: Record<CardSuit, number> = {
    CLUBS: 0,
    DIAMONDS: 1,
    HEARTS: 2,
    SPADES: 3,
    JOKER: 4,
  };

  return order[suit];
}

function toTitleCase(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase();
}
