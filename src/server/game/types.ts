export type Rank =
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

export type Suit = "CLUBS" | "DIAMONDS" | "HEARTS" | "SPADES" | "JOKER";

export type TurnPhase =
  | "WAITING_FOR_DRAW"
  | "AFTER_DRAW"
  | "MELDING"
  | "MUST_DISCARD"
  | "ROUND_COMPLETE";

export interface GameCard {
  id: string;
  rank: Rank;
  suit: Suit;
  deckIndex: number;
  isWild: boolean;
  pointValue: number;
}

export interface MeldState {
  rank: Rank;
  cardIds: string[];
  wildCount: number;
  naturalCount: number;
  isRedBook: boolean;
}

export interface MeldHistoryEntry {
  cardIds: string[];
  rank: Rank;
  naturalCount: number;
  wildCount: number;
  selectedPoints: number;
  sourceStackKey: "handCards" | "footCards";
  hasOpenedBefore: boolean;
  openingPointsBefore: number;
  pendingDiscardPickupBefore: null | {
    rank: Rank;
    topCardId: string;
  };
  hasPickedUpDiscardThisTurnBefore: boolean;
  redBooksBefore: Rank[];
  activeStackBefore: "HAND" | "FOOT" | "FINISHED";
  hasRedBookBefore: boolean;
}

export interface PlayerZoneState {
  handCards: GameCard[];
  footCards: GameCard[];
  melds: MeldState[];
  redBooks: Rank[];
  hasOpened: boolean;
  openingPointsThisTurn: number;
  hasPickedUpDiscardThisTurn: boolean;
  discardPickupHistoryThisTurn: null | {
    pickedCardIds: string[];
    sourceStackKey: "handCards" | "footCards";
  };
  meldHistoryThisTurn: MeldHistoryEntry[];
  pendingDiscardPickup: null | {
    rank: Rank;
    topCardId: string;
  };
}

export interface RoundStateSnapshot {
  drawPile: GameCard[];
  discardPile: GameCard[];
  playerZones: Record<string, PlayerZoneState>;
  currentTurnSeat: number;
  turnPhase: TurnPhase;
}
