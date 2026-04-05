import type { Prisma } from "@prisma/client";
import { GAME_CONFIG, ROUND_OPENING_THRESHOLDS } from "./config";
import type {
  GameCard,
  PlayerZoneState,
  Rank,
  RoundStateSnapshot,
  Suit,
} from "./types";

const STANDARD_SUITS: Suit[] = ["CLUBS", "DIAMONDS", "HEARTS", "SPADES"];
const STANDARD_RANKS: Exclude<Rank, "JOKER">[] = [
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
  "2",
];

export function getOpeningThreshold(roundNumber: number): number {
  return ROUND_OPENING_THRESHOLDS[roundNumber - 1] ?? ROUND_OPENING_THRESHOLDS[0];
}

export function buildShuffledDeck(): GameCard[] {
  const deck: GameCard[] = [];

  for (let deckIndex = 0; deckIndex < GAME_CONFIG.decks; deckIndex += 1) {
    for (const suit of STANDARD_SUITS) {
      for (const rank of STANDARD_RANKS) {
        deck.push({
          id: `${deckIndex}-${suit}-${rank}`,
          rank,
          suit,
          deckIndex,
          isWild: rank === "2",
          pointValue: getCardPointValue(rank, suit),
        });
      }
    }

    for (let jokerIndex = 0; jokerIndex < GAME_CONFIG.jokersPerDeck; jokerIndex += 1) {
      deck.push({
        id: `${deckIndex}-JOKER-${jokerIndex}`,
        rank: "JOKER",
        suit: "JOKER",
        deckIndex,
        isWild: true,
        pointValue: 50,
      });
    }
  }

  return shuffle(deck);
}

export function createInitialRoundState(): RoundStateSnapshot {
  const deck = buildShuffledDeck();
  const playerZones: Record<string, PlayerZoneState> = {};

  for (let seatIndex = 0; seatIndex < GAME_CONFIG.players; seatIndex += 1) {
    playerZones[String(seatIndex)] = {
      handCards: deck.splice(0, GAME_CONFIG.handSize),
      footCards: deck.splice(0, GAME_CONFIG.footSize),
      melds: [],
      redBooks: [],
      hasOpened: false,
      openingPointsThisTurn: 0,
      hasPickedUpDiscardThisTurn: false,
      discardPickupHistoryThisTurn: null,
      meldHistoryThisTurn: [],
      pendingDiscardPickup: null,
    };
  }

  return {
    drawPile: deck,
    discardPile: [],
    playerZones,
    currentTurnSeat: 0,
    turnPhase: "WAITING_FOR_DRAW",
  };
}

export function createRoundStateJson(): Prisma.InputJsonValue {
  return createInitialRoundState() as unknown as Prisma.InputJsonValue;
}

function getCardPointValue(rank: Rank, suit: Suit): number {
  if (rank === "JOKER") {
    return 50;
  }

  if (rank === "2" || rank === "A") {
    return 20;
  }

  if (rank === "3") {
    return suit === "HEARTS" || suit === "DIAMONDS" ? -300 : 5;
  }

  if (rank === "4" || rank === "5" || rank === "6" || rank === "7") {
    return 5;
  }

  return 10;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
}
