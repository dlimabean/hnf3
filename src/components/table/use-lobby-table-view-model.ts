"use client";

import { useMemo } from "react";
import { compareCardsForHand } from "@/components/cards/card-visuals";
import type { GameCardSnapshot, MeldSnapshot } from "@/components/cards/types";

export type PlayerZoneSnapshot = {
  melds: MeldSnapshot[];
  redBooks: string[];
  footCards: GameCardSnapshot[];
  handCards: GameCardSnapshot[];
  hasOpened: boolean;
  openingPointsThisTurn: number;
  hasPickedUpDiscardThisTurn: boolean;
  discardPickupHistoryThisTurn: null | {
    pickedCardIds: string[];
    sourceStackKey: "handCards" | "footCards";
  };
  meldHistoryThisTurn: Array<{
    cardIds: string[];
    rank: string;
  }>;
  pendingDiscardPickup: null | {
    rank: string;
    topCardId: string;
  };
};

export type ApiRoomResponse = {
  room: {
    id: string;
    code: string;
    status: string;
    seats: Array<{
      seatIndex: number;
      playerId: string;
      displayName: string;
      isConnected: boolean;
    }>;
    match: null | {
      id: string;
      status: string;
      currentRoundNumber: number;
      currentTurnSeat: number | null;
      scores: Array<{
        playerId: string;
        totalScore: number;
      }>;
      rounds: Array<{
        id: string;
        roundNumber: number;
        status: string;
        openingThreshold: number;
        activeSeat: number | null;
        playerStates: Array<{
          playerId: string;
          seatIndex: number;
          hasOpened: boolean;
          hasRedBook: boolean;
          handCount: number;
          footCount: number;
          activeStack: string;
          roundScoreDelta: number;
        }>;
        roundState: null | {
          currentTurnSeat: number;
          turnPhase: string;
          drawPileCount: number;
          discardPileCount: number;
          discardPreview: GameCardSnapshot[];
          topDiscard: GameCardSnapshot | null;
          playerZones: Record<string, PlayerZoneSnapshot>;
        };
      }>;
    };
  };
  playerId?: string;
  status?: string;
  draw?: {
    card?: GameCardSnapshot;
  };
};

export type SeatSnapshot = ApiRoomResponse["room"]["seats"][number];
type MatchSnapshot = NonNullable<ApiRoomResponse["room"]["match"]>;
export type RoundSnapshot = MatchSnapshot["rounds"][number];
export type PlayerStateSnapshot = RoundSnapshot["playerStates"][number];
export type SeatPosition = "north" | "east" | "south" | "west";
export type TableSeatView = {
  position: SeatPosition;
  seat: SeatSnapshot | null;
  playerState: PlayerStateSnapshot | null;
  playerZone: PlayerZoneSnapshot | null;
  statusLabel: string;
  isConnected: boolean;
  isActive: boolean;
  isPerspective: boolean;
};
export type TeamZoneView = {
  key: "northEast" | "southWest";
  label: string;
  members: TableSeatView[];
  memberNames: string[];
  melds: MeldSnapshot[];
  redBooks: string[];
  isActive: boolean;
};

export function useLobbyTableViewModel({
  roomResponse,
  localPlayerId,
  selectedCardIds,
  targetMeldRank,
}: {
  roomResponse: ApiRoomResponse | null;
  localPlayerId: string | null;
  selectedCardIds: string[];
  targetMeldRank: string | null;
}) {
  return useMemo(() => {
    const currentRound = roomResponse?.room.match?.rounds.at(-1) ?? null;
    const roomSeats = roomResponse?.room.seats ?? [];
    const localSeat = localPlayerId
      ? roomSeats.find((seat) => seat.playerId === localPlayerId) ?? null
      : null;
    const perspectiveSeat = localSeat ?? roomSeats[0] ?? null;
    const remainingSeats = perspectiveSeat
      ? roomSeats.filter((seat) => seat.playerId !== perspectiveSeat.playerId)
      : roomSeats;
    const seatAssignments: Record<SeatPosition, SeatSnapshot | null> = {
      north: remainingSeats[0] ?? null,
      east: remainingSeats[1] ?? null,
      south: perspectiveSeat,
      west: remainingSeats[2] ?? null,
    };
    const activeSeatIndex = currentRound?.roundState?.currentTurnSeat ?? null;
    const activeSeat =
      activeSeatIndex !== null ? roomSeats.find((seat) => seat.seatIndex === activeSeatIndex) ?? null : null;
    const isMyTurn = !!perspectiveSeat && perspectiveSeat.seatIndex === activeSeatIndex;
    const localPlayerState =
      perspectiveSeat && currentRound
        ? currentRound.playerStates.find((playerState) => playerState.playerId === perspectiveSeat.playerId) ??
          null
        : null;
    const localPlayerZone =
      perspectiveSeat && currentRound?.roundState
        ? currentRound.roundState.playerZones[String(perspectiveSeat.seatIndex)] ?? null
        : null;
    const currentStackKey = localPlayerState?.activeStack === "FOOT" ? "footCards" : "handCards";
    const visibleCards = localPlayerZone ? localPlayerZone[currentStackKey] : [];
    const sortedVisibleCards = [...visibleCards].sort(compareCardsForHand);
    const selectedCards = sortedVisibleCards.filter((card) => selectedCardIds.includes(card.id));
    const selectedNaturalCards = selectedCards.filter((card) => !card.isWild);
    const selectedPoints = selectedCards.reduce((sum, card) => sum + card.pointValue, 0);
    const wildOnlySelection = selectedCards.length > 0 && selectedNaturalCards.length === 0;
    const availableMeldTargets = (localPlayerZone?.melds ?? []).filter((meld) => meld.wildCount < 2);
    const inferredTargetMeldRank =
      selectedNaturalCards.length > 0 ? selectedNaturalCards[0]?.rank ?? null : null;
    const resolvedTargetMeldRank = inferredTargetMeldRank ?? targetMeldRank;
    const openingThreshold = currentRound?.openingThreshold ?? 0;
    const openingPointsSoFar = localPlayerZone?.openingPointsThisTurn ?? 0;
    const openingPointsAfterSelection =
      localPlayerState?.hasOpened ? openingPointsSoFar : openingPointsSoFar + selectedPoints;
    const canDraw = isMyTurn && currentRound?.roundState?.turnPhase === "WAITING_FOR_DRAW";
    const topDiscard = currentRound?.roundState?.topDiscard ?? null;
    const activeStackCards = localPlayerZone ? localPlayerZone[currentStackKey] : [];
    const matchingNaturalsInActiveStack =
      topDiscard
        ? activeStackCards.filter((card) => !card.isWild && card.rank === topDiscard.rank)
        : [];
    const wildCardsInActiveStack = activeStackCards.filter((card) => card.isWild);
    const canPickupDiscard =
      canDraw &&
      (currentRound?.roundState?.discardPileCount ?? 0) >= 5 &&
      localPlayerState?.activeStack !== "FINISHED" &&
      !!topDiscard &&
      !topDiscard.isWild &&
      matchingNaturalsInActiveStack.length >= 1 &&
      matchingNaturalsInActiveStack.length + wildCardsInActiveStack.length >= 2;
    const canMeld =
      isMyTurn &&
      currentRound?.roundState?.turnPhase !== "WAITING_FOR_DRAW" &&
      selectedCardIds.length > 0 &&
      (!wildOnlySelection || !!resolvedTargetMeldRank);
    const canDiscard =
      isMyTurn &&
      currentRound?.roundState?.turnPhase !== "WAITING_FOR_DRAW" &&
      selectedCardIds.length === 1;
    const canUndoMeld =
      isMyTurn &&
      currentRound?.roundState?.turnPhase !== "WAITING_FOR_DRAW" &&
      (localPlayerZone?.meldHistoryThisTurn?.length ?? 0) > 0;
    const pickupHistory = localPlayerZone?.discardPickupHistoryThisTurn ?? null;
    const pickedUpDiscardCardIds = pickupHistory?.pickedCardIds ?? [];
    const pickupSourceCardIds = new Set(
      pickupHistory
        ? localPlayerZone?.[pickupHistory.sourceStackKey].map((card) => card.id) ?? []
        : [],
    );
    const canUndoPickup =
      isMyTurn &&
      currentRound?.roundState?.turnPhase !== "WAITING_FOR_DRAW" &&
      (localPlayerZone?.meldHistoryThisTurn.length ?? 0) === 0 &&
      pickedUpDiscardCardIds.length > 0 &&
      pickedUpDiscardCardIds.every((cardId) => pickupSourceCardIds.has(cardId));
    const localPlayerIsFloating =
      !!localPlayerState &&
      !localPlayerState.hasRedBook &&
      localPlayerState.handCount === 0 &&
      localPlayerState.footCount === 0;
    const latestStatus = roomResponse?.status ?? null;
    const actionNotice = buildActionNotice({
      isMyTurn,
      currentRound,
      localPlayerState,
      localPlayerZone,
      openingThreshold,
      openingPointsSoFar,
      openingPointsAfterSelection,
      selectedCardIds,
      wildOnlySelection,
      resolvedTargetMeldRank,
      canPickupDiscard,
      localPlayerIsFloating,
    });
    const scoreCards = (roomResponse?.room.match?.scores ?? []).map((score) => {
      const seat = roomSeats.find((candidate) => candidate.playerId === score.playerId);
      const playerState = currentRound?.playerStates.find(
        (candidate) => candidate.playerId === score.playerId,
      );

      return {
        playerId: score.playerId,
        name: seat?.displayName ?? score.playerId,
        status: localPlayerStatus(playerState ?? null),
        totalScore: score.totalScore,
      };
    });
    const leadingScore = scoreCards.reduce(
      (highest, score) => (score.totalScore > highest ? score.totalScore : highest),
      Number.NEGATIVE_INFINITY,
    );
    const seatsByPosition = {
      north: createSeatView("north", seatAssignments.north, currentRound, activeSeatIndex, false),
      east: createSeatView("east", seatAssignments.east, currentRound, activeSeatIndex, false),
      south: createSeatView("south", seatAssignments.south, currentRound, activeSeatIndex, true),
      west: createSeatView("west", seatAssignments.west, currentRound, activeSeatIndex, false),
    };
    const teamZones = {
      northEast: createTeamZoneView("northEast", [seatsByPosition.north, seatsByPosition.east]),
      southWest: createTeamZoneView("southWest", [seatsByPosition.south, seatsByPosition.west]),
    };
    const activeSeatView =
      Object.values(seatsByPosition).find((seatView) => seatView.seat?.seatIndex === activeSeatIndex) ?? null;

    return {
      activeSeat,
      activeSeatIndex,
      activeSeatView,
      actionNotice,
      availableMeldTargets,
      canDiscard,
      canDraw,
      canMeld,
      canPickupDiscard,
      canUndoMeld,
      canUndoPickup,
      currentRound,
      inferredTargetMeldRank,
      isMyTurn,
      latestStatus,
      leadingScore,
      localPlayerIsFloating,
      localPlayerState,
      localPlayerZone,
      northEastTeamZone: teamZones.northEast,
      perspectiveSeat,
      resolvedTargetMeldRank,
      roomSeats,
      scoreCards,
      selectedNaturalCards,
      seatsByPosition,
      sortedVisibleCards,
      southSeatView: seatsByPosition.south,
      northSeatView: seatsByPosition.north,
      eastSeatView: seatsByPosition.east,
      southWestTeamZone: teamZones.southWest,
      westSeatView: seatsByPosition.west,
      visibleCards,
      wildOnlySelection,
    };
  }, [localPlayerId, roomResponse, selectedCardIds, targetMeldRank]);
}

function createSeatView(
  position: SeatPosition,
  seat: SeatSnapshot | null,
  currentRound: RoundSnapshot | null,
  activeSeatIndex: number | null,
  isPerspective: boolean,
): TableSeatView {
  const playerState =
    seat && currentRound
      ? currentRound.playerStates.find((candidate) => candidate.playerId === seat.playerId) ?? null
      : null;
  const playerZone =
    seat && currentRound?.roundState
      ? currentRound.roundState.playerZones[String(seat.seatIndex)] ?? null
      : null;

  return {
    position,
    seat,
    playerState,
    playerZone,
    statusLabel: localPlayerStatus(playerState),
    isConnected: seat?.isConnected ?? false,
    isActive: seat?.seatIndex === activeSeatIndex,
    isPerspective,
  };
}

function createTeamZoneView(
  key: TeamZoneView["key"],
  members: TableSeatView[],
): TeamZoneView {
  const filledMembers = members.filter((member) => member.seat !== null);
  const melds = filledMembers.flatMap((member) => member.playerZone?.melds ?? []);
  const redBooks = Array.from(
    new Set(filledMembers.flatMap((member) => member.playerZone?.redBooks ?? [])),
  );

  return {
    key,
    label: filledMembers.some((member) => member.isPerspective) ? "Your Team" : "Opposing Team",
    members: filledMembers,
    memberNames: filledMembers.map((member) => member.seat?.displayName ?? member.position),
    melds,
    redBooks,
    isActive: filledMembers.some((member) => member.isActive),
  };
}

function buildActionNotice({
  isMyTurn,
  currentRound,
  localPlayerState,
  localPlayerZone,
  openingThreshold,
  openingPointsSoFar,
  openingPointsAfterSelection,
  selectedCardIds,
  wildOnlySelection,
  resolvedTargetMeldRank,
  canPickupDiscard,
  localPlayerIsFloating,
}: {
  isMyTurn: boolean;
  currentRound: RoundSnapshot | null;
  localPlayerState: PlayerStateSnapshot | null;
  localPlayerZone: PlayerZoneSnapshot | null;
  openingThreshold: number;
  openingPointsSoFar: number;
  openingPointsAfterSelection: number;
  selectedCardIds: string[];
  wildOnlySelection: boolean;
  resolvedTargetMeldRank: string | null;
  canPickupDiscard: boolean;
  localPlayerIsFloating: boolean;
}) {
  if (!currentRound || !localPlayerState) {
    return "Create or join a room to start playing.";
  }

  if (!isMyTurn) {
    return "Watch the table for now. Your actions will unlock when your turn begins.";
  }

  if (localPlayerIsFloating && currentRound.roundState?.turnPhase === "WAITING_FOR_DRAW") {
    return "You are floating. Draw a card and try to build a red book before the round can end.";
  }

  if (currentRound.roundState?.turnPhase === "WAITING_FOR_DRAW") {
    return canPickupDiscard
      ? "Choose either the deck or the discard pile to begin your turn."
      : "Draw one card from the deck to begin your turn.";
  }

  if (localPlayerZone?.pendingDiscardPickup) {
    return `Your next meld must use ${localPlayerZone.pendingDiscardPickup.topCardId} and complete ${localPlayerZone.pendingDiscardPickup.rank}s.`;
  }

  if (wildOnlySelection && !resolvedTargetMeldRank) {
    return "Choose which existing meld should receive these wild cards before playing them.";
  }

  if (!localPlayerState.hasOpened) {
    if (selectedCardIds.length === 0) {
      return `You need ${openingThreshold} points to open. Current turn total: ${openingPointsSoFar}.`;
    }

    if (openingPointsAfterSelection >= openingThreshold) {
      return `This selection would open with ${openingPointsAfterSelection} total points this turn.`;
    }

    return `This selection would bring your opening total to ${openingPointsAfterSelection}, still short of ${openingThreshold}.`;
  }

  if (selectedCardIds.length === 1) {
    return "You can discard the selected card, or keep melding before ending your turn.";
  }

  return "You are open. Keep building melds or select one card to discard.";
}

function localPlayerStatus(playerState: PlayerStateSnapshot | null) {
  if (!playerState) {
    return "Waiting";
  }

  if (!playerState.hasRedBook && playerState.handCount === 0 && playerState.footCount === 0) {
    return "Floating";
  }

  if (playerState.activeStack === "FOOT") {
    return "In Foot";
  }

  if (playerState.activeStack === "FINISHED") {
    return "Finished";
  }

  return "In Hand";
}
