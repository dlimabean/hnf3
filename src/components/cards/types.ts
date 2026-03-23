export type CardRank =
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "J"
  | "Q"
  | "K"
  | "A"
  | "2"
  | "JOKER";

export type CardSuit = "CLUBS" | "DIAMONDS" | "HEARTS" | "SPADES" | "JOKER";

export type GameCardSnapshot = {
  id: string;
  rank: CardRank;
  suit: CardSuit;
  isWild: boolean;
  deckIndex: number;
  pointValue: number;
};

export type MeldSnapshot = {
  rank: string;
  cardIds: string[];
  cards?: GameCardSnapshot[];
  isRedBook: boolean;
  wildCount: number;
  naturalCount: number;
};
