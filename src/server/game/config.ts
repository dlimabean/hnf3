export const ROUND_OPENING_THRESHOLDS = [60, 90, 120, 150] as const;

export const GAME_CONFIG = {
  players: 2,
  rounds: 4,
  handSize: 11,
  footSize: 11,
  decks: 5,
  jokersPerDeck: 2,
  drawCountPerTurn: 1,
  discardPickupCount: 5,
  maxWildsPerMeld: 2,
} as const;

