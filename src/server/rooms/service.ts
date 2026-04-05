import {
  ActiveStack,
  GameEventType,
  MatchStatus,
  Prisma,
  RoomStatus,
  RoundStatus,
  TurnPhase,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GAME_CONFIG } from "@/server/game/config";
import { createInitialRoundState, getOpeningThreshold } from "@/server/game/setup";
import type { GameCard, MeldState, PlayerZoneState, Rank, RoundStateSnapshot } from "@/server/game/types";
import type {
  CreateRoomInput,
  DiscardCardInput,
  DrawCardInput,
  JoinRoomInput,
  PlayMeldInput,
  UndoDiscardPickupInput,
  UndoLastMeldInput,
} from "./schemas";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const DISCARD_PREVIEW_LIMIT = 12;

export async function createRoom(input: CreateRoomInput) {
  const roomCode = await generateUniqueRoomCode();

  return prisma.$transaction(async (tx) => {
    const player = await tx.player.create({
      data: {
        displayName: input.displayName,
      },
    });

    const match = await tx.match.create({
      data: {
        status: MatchStatus.WAITING_FOR_PLAYERS,
        currentRoundNumber: 1,
        currentTurnSeat: null,
        scores: {
          create: {
            playerId: player.id,
            totalScore: 0,
          },
        },
      },
      include: {
        scores: true,
      },
    });

    const room = await tx.room.create({
      data: {
        code: roomCode,
        status: RoomStatus.WAITING,
        matchId: match.id,
        seats: {
          create: {
            playerId: player.id,
            seatIndex: 0,
            isConnected: true,
          },
        },
      },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
          },
        },
      },
    });

    return {
      room: formatRoomResponse(room),
      playerId: player.id,
      status: "waiting_for_opponent" as const,
    };
  });
}

export async function joinRoom(input: JoinRoomInput) {
  const room = await prisma.room.findUnique({
    where: { code: input.code },
    include: {
      seats: {
        include: {
          player: true,
        },
        orderBy: {
          seatIndex: "asc",
        },
      },
      match: {
        include: {
          scores: true,
          rounds: {
            orderBy: {
              roundNumber: "asc",
            },
          },
        },
      },
    },
  });

  if (!room || !room.match) {
    throw new RoomServiceError(404, "Room not found.");
  }

  const match = room.match;

  if (room.status !== RoomStatus.WAITING) {
    throw new RoomServiceError(409, "Room is no longer available to join.");
  }

  if (room.seats.length >= GAME_CONFIG.players) {
    throw new RoomServiceError(409, "Room is already full.");
  }

  return prisma.$transaction(async (tx) => {
    const player = await tx.player.create({
      data: {
        displayName: input.displayName,
      },
    });

    await tx.roomSeat.create({
      data: {
        roomId: room.id,
        playerId: player.id,
        seatIndex: room.seats.length,
        isConnected: true,
      },
    });

    await tx.matchScore.create({
      data: {
        matchId: match.id,
        playerId: player.id,
        totalScore: 0,
      },
    });

    const roundState = createInitialRoundState();
    const round = await tx.round.create({
      data: {
        matchId: match.id,
        roundNumber: 1,
        status: RoundStatus.ACTIVE,
        openingThreshold: getOpeningThreshold(1),
        activeSeat: roundState.currentTurnSeat,
        startedAt: new Date(),
        playerStates: {
          create: [
            {
              playerId: room.seats[0]!.playerId,
              seatIndex: 0,
              hasOpened: false,
              hasRedBook: false,
              handCount: roundState.playerZones["0"]!.handCards.length,
              footCount: roundState.playerZones["0"]!.footCards.length,
              activeStack: "HAND",
              roundScoreDelta: 0,
            },
            {
              playerId: player.id,
              seatIndex: 1,
              hasOpened: false,
              hasRedBook: false,
              handCount: roundState.playerZones["1"]!.handCards.length,
              footCount: roundState.playerZones["1"]!.footCards.length,
              activeStack: "HAND",
              roundScoreDelta: 0,
            },
          ],
        },
        roundState: {
          create: {
            drawPile: roundState.drawPile as unknown as Prisma.InputJsonValue,
            discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
            playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
            currentTurnSeat: roundState.currentTurnSeat,
            turnPhase: TurnPhase.WAITING_FOR_DRAW,
            lastActionAt: new Date(),
          },
        },
      },
      include: {
        playerStates: true,
        roundState: true,
      },
    });

    await tx.match.update({
      where: {
        id: match.id,
      },
      data: {
        status: MatchStatus.ROUND_ACTIVE,
        currentRoundNumber: 1,
        currentTurnSeat: roundState.currentTurnSeat,
        gameEvents: {
          create: [
            {
              playerId: player.id,
              type: GameEventType.ROOM_JOINED,
              payload: {
                roomCode: room.code,
                playerId: player.id,
              },
            },
            {
              playerId: null,
              roundId: round.id,
              type: GameEventType.MATCH_STARTED,
              payload: {
                roundNumber: 1,
                currentTurnSeat: roundState.currentTurnSeat,
              },
            },
          ],
        },
      },
    });

    const updatedRoom = await tx.room.update({
      where: {
        id: room.id,
      },
      data: {
        status: RoomStatus.IN_PROGRESS,
      },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: true,
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    return {
      room: formatRoomResponse(updatedRoom),
      playerId: player.id,
      status: "match_started" as const,
    };
  });
}

export async function getRoomByCode(code: string) {
  const room = await prisma.room.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      seats: {
        include: {
          player: true,
        },
        orderBy: {
          seatIndex: "asc",
        },
      },
      match: {
        include: {
          scores: true,
          rounds: {
            include: {
              playerStates: {
                orderBy: {
                  seatIndex: "asc",
                },
              },
              roundState: true,
            },
            orderBy: {
              roundNumber: "asc",
            },
          },
        },
      },
    },
  });

  if (!room) {
    throw new RoomServiceError(404, "Room not found.");
  }

  return {
    room: formatRoomResponse(room),
  };
}

export async function drawCardByRoomCode(code: string, input: DrawCardInput) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!room || !room.match) {
      throw new RoomServiceError(404, "Room not found.");
    }

    if (room.status !== RoomStatus.IN_PROGRESS) {
      throw new RoomServiceError(409, "Room is not currently in progress.");
    }

    const seat = room.seats.find((candidate) => candidate.playerId === input.playerId);

    if (!seat) {
      throw new RoomServiceError(404, "Player is not seated in this room.");
    }

    const currentRound = room.match.rounds.at(-1);

    if (!currentRound || !currentRound.roundState) {
      throw new RoomServiceError(409, "No active round state was found.");
    }

    if (seat.seatIndex !== currentRound.roundState.currentTurnSeat) {
      throw new RoomServiceError(409, "It is not this player's turn.");
    }

    if (currentRound.roundState.turnPhase !== TurnPhase.WAITING_FOR_DRAW) {
      throw new RoomServiceError(409, "The active player has already drawn this turn.");
    }

    const roundState = parseRoundStateSnapshot(currentRound.roundState);
    const actingPlayerState = currentRound.playerStates.find(
      (playerState) => playerState.seatIndex === seat.seatIndex,
    );

    if (!actingPlayerState) {
      throw new RoomServiceError(500, "Active player state is missing.");
    }

    const playerZone = roundState.playerZones[String(seat.seatIndex)];

    if (!playerZone) {
      throw new RoomServiceError(500, "Player zone is missing from round state.");
    }

    if (input.source === "discard") {
      const pickupStackKey =
        actingPlayerState.activeStack === "FOOT" ? "footCards" : "handCards";
      const pickupStack = playerZone[pickupStackKey];

      if (roundState.discardPile.length < GAME_CONFIG.discardPickupCount) {
        throw new RoomServiceError(
          409,
          `Discard pickup requires at least ${GAME_CONFIG.discardPickupCount} cards in the discard pile.`,
        );
      }

      const topDiscard = roundState.discardPile[roundState.discardPile.length - 1];

      if (!topDiscard || topDiscard.isWild) {
        throw new RoomServiceError(409, "The top discard cannot be picked up.");
      }

      const matchingNaturalsInActiveStack = pickupStack.filter(
        (card) => !card.isWild && card.rank === topDiscard.rank,
      );
      const wildCardsInActiveStack = pickupStack.filter((card) => card.isWild);

      if (matchingNaturalsInActiveStack.length < 1) {
        throw new RoomServiceError(
          409,
          "Discard pickup requires at least one matching natural card in the active stack for the top discard.",
        );
      }

      if (matchingNaturalsInActiveStack.length + wildCardsInActiveStack.length < 2) {
        throw new RoomServiceError(
          409,
          "Discard pickup requires two support cards in the active stack: at least one matching natural plus one additional natural or wild card.",
        );
      }

      const pickedCards = roundState.discardPile.splice(-GAME_CONFIG.discardPickupCount);
      pickupStack.push(...pickedCards);
      playerZone.hasPickedUpDiscardThisTurn = true;
      playerZone.discardPickupHistoryThisTurn = {
        pickedCardIds: pickedCards.map((card) => card.id),
        sourceStackKey: pickupStackKey,
      };
      playerZone.pendingDiscardPickup = {
        rank: topDiscard.rank,
        topCardId: topDiscard.id,
      };
      roundState.turnPhase = "MELDING";

      await tx.roundState.update({
        where: {
          roundId: currentRound.id,
        },
        data: {
          drawPile: roundState.drawPile as unknown as Prisma.InputJsonValue,
          discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
          playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
          turnPhase: TurnPhase.MELDING,
          lastActionAt: new Date(),
        },
      });

      await tx.roundPlayerState.update({
        where: {
          id: actingPlayerState.id,
        },
        data:
          pickupStackKey === "footCards"
            ? {
                footCount: { increment: pickedCards.length },
              }
            : {
                handCount: { increment: pickedCards.length },
              },
      });

      await tx.gameEvent.create({
        data: {
          matchId: room.match.id,
          roundId: currentRound.id,
          playerId: input.playerId,
          type: GameEventType.DISCARD_PICKED_UP,
          payload: {
            topCardId: topDiscard.id,
            pickedCardIds: pickedCards.map((card) => card.id),
          },
        },
      });

      const updatedRoom = await tx.room.findUnique({
        where: { id: room.id },
        include: {
          seats: {
            include: {
              player: true,
            },
            orderBy: {
              seatIndex: "asc",
            },
          },
          match: {
            include: {
              scores: true,
              rounds: {
                include: {
                  playerStates: {
                    orderBy: {
                      seatIndex: "asc",
                    },
                  },
                  roundState: true,
                },
                orderBy: {
                  roundNumber: "asc",
                },
              },
            },
          },
        },
      });

      if (!updatedRoom) {
        throw new RoomServiceError(500, "Unable to reload room after picking up discard.");
      }

      return {
        room: formatRoomResponse(updatedRoom),
        draw: {
          source: input.source,
          targetStack: pickupStackKey === "footCards" ? "FOOT" : "HAND",
          card: topDiscard,
        },
        status: "discard_picked_up" as const,
      };
    }

    const drawnCard = roundState.drawPile.shift();

    if (!drawnCard) {
      throw new RoomServiceError(409, "The draw pile is empty.");
    }

    const targetStack =
      actingPlayerState.activeStack === "FOOT" ? "FOOT" : "HAND";

    if (targetStack === "FOOT") {
      playerZone.footCards.push(drawnCard);
    } else {
      playerZone.handCards.push(drawnCard);
    }

    roundState.turnPhase = "AFTER_DRAW";

    await tx.roundState.update({
      where: {
        roundId: currentRound.id,
      },
      data: {
        drawPile: roundState.drawPile as unknown as Prisma.InputJsonValue,
        discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
        playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
        turnPhase: TurnPhase.AFTER_DRAW,
        lastActionAt: new Date(),
      },
    });

    await tx.roundPlayerState.update({
      where: {
        id: actingPlayerState.id,
      },
      data: targetStack === "FOOT" ? { footCount: { increment: 1 } } : { handCount: { increment: 1 } },
    });

    await tx.gameEvent.create({
      data: {
        matchId: room.match.id,
        roundId: currentRound.id,
        playerId: input.playerId,
        type: GameEventType.CARD_DRAWN,
        payload: {
          source: input.source,
          cardId: drawnCard.id,
          targetStack,
        },
      },
    });

    const updatedRoom = await tx.room.findUnique({
      where: { id: room.id },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!updatedRoom) {
      throw new RoomServiceError(500, "Unable to reload room after drawing.");
    }

    return {
      room: formatRoomResponse(updatedRoom),
      draw: {
        source: input.source,
        targetStack,
        card: drawnCard,
      },
      status: "card_drawn" as const,
    };
  });
}

export async function discardCardByRoomCode(code: string, input: DiscardCardInput) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!room || !room.match) {
      throw new RoomServiceError(404, "Room not found.");
    }

    if (room.status !== RoomStatus.IN_PROGRESS) {
      throw new RoomServiceError(409, "Room is not currently in progress.");
    }

    const seat = room.seats.find((candidate) => candidate.playerId === input.playerId);

    if (!seat) {
      throw new RoomServiceError(404, "Player is not seated in this room.");
    }

    const currentRound = room.match.rounds.at(-1);

    if (!currentRound || !currentRound.roundState) {
      throw new RoomServiceError(409, "No active round state was found.");
    }

    if (seat.seatIndex !== currentRound.roundState.currentTurnSeat) {
      throw new RoomServiceError(409, "It is not this player's turn.");
    }

    if (currentRound.roundState.turnPhase === TurnPhase.WAITING_FOR_DRAW) {
      throw new RoomServiceError(409, "The active player must draw before discarding.");
    }

    const roundState = parseRoundStateSnapshot(currentRound.roundState);
    const actingPlayerState = currentRound.playerStates.find(
      (playerState) => playerState.seatIndex === seat.seatIndex,
    );

    if (!actingPlayerState) {
      throw new RoomServiceError(500, "Active player state is missing.");
    }

    const playerZone = roundState.playerZones[String(seat.seatIndex)];

    if (!playerZone) {
      throw new RoomServiceError(500, "Player zone is missing from round state.");
    }

    const sourceStackKey =
      actingPlayerState.activeStack === "FOOT" ? "footCards" : "handCards";
    const sourceStack = playerZone[sourceStackKey];
    const discardIndex = sourceStack.findIndex((card) => card.id === input.cardId);

    if (discardIndex === -1) {
      throw new RoomServiceError(404, "Card not found in the active stack.");
    }

    const [discardedCard] = sourceStack.splice(discardIndex, 1);

    if (!discardedCard) {
      throw new RoomServiceError(500, "Unable to discard the selected card.");
    }

    if (discardedCard.isWild) {
      sourceStack.splice(discardIndex, 0, discardedCard);
      throw new RoomServiceError(409, "Wild cards cannot be discarded.");
    }

    if (!actingPlayerState.hasOpened && playerZone.openingPointsThisTurn > 0) {
      sourceStack.splice(discardIndex, 0, discardedCard);
      throw new RoomServiceError(
        409,
        `You must reach the opening threshold of ${currentRound.openingThreshold} points before ending your turn.`,
      );
    }

    roundState.discardPile.push(discardedCard);

    const actingPlayerUpdate: Prisma.RoundPlayerStateUpdateInput = {};

    if (sourceStackKey === "footCards") {
      actingPlayerUpdate.footCount = { decrement: 1 };
    } else {
      actingPlayerUpdate.handCount = { decrement: 1 };
    }

    const isAttemptingToGoOut =
      sourceStackKey === "footCards" &&
      sourceStack.length === 0 &&
      playerZone.footCards.length === 0 &&
      playerZone.handCards.length === 0;

    if (isAttemptingToGoOut && playerZone.redBooks.length === 0) {
      sourceStack.splice(discardIndex, 0, discardedCard);
      roundState.discardPile.pop();
      throw new RoomServiceError(
        409,
        "You must complete a red book before going out and ending the round.",
      );
    }

    if (sourceStackKey === "handCards" && sourceStack.length === 0 && playerZone.footCards.length > 0) {
      actingPlayerUpdate.activeStack = "FOOT";
    }

    if (sourceStackKey === "footCards" && sourceStack.length === 0) {
      actingPlayerUpdate.activeStack = "FINISHED";
    }

    for (const zone of Object.values(roundState.playerZones)) {
      zone.openingPointsThisTurn = 0;
      zone.hasPickedUpDiscardThisTurn = false;
      zone.discardPickupHistoryThisTurn = null;
      zone.meldHistoryThisTurn = [];
      zone.pendingDiscardPickup = null;
    }

    if (isAttemptingToGoOut) {
      actingPlayerUpdate.activeStack = ActiveStack.FINISHED;

      const finalized = await finalizeRoundAfterGoOut({
        tx,
        room: {
          id: room.id,
          seats: room.seats.map((roomSeat) => ({
            seatIndex: roomSeat.seatIndex,
            playerId: roomSeat.playerId,
          })),
          match: {
            id: room.match.id,
          },
        },
        currentRound,
        roundState,
        winningPlayerId: input.playerId,
        actingPlayerStateId: actingPlayerState.id,
        actingPlayerUpdate,
        finalActionEvent: {
          type: GameEventType.CARD_DISCARDED,
          playerId: input.playerId,
          payload: {
            cardId: discardedCard.id,
            nextTurnSeat: null,
          },
        },
      });

      return {
        room: finalized.room,
        discard: {
          card: discardedCard,
          nextTurnSeat: null,
        },
        status: finalized.status,
      };
    }

    const nextSeat = (seat.seatIndex + 1) % GAME_CONFIG.players;
    roundState.currentTurnSeat = nextSeat;
    roundState.turnPhase = "WAITING_FOR_DRAW";

    await tx.roundState.update({
      where: {
        roundId: currentRound.id,
      },
      data: {
        drawPile: roundState.drawPile as unknown as Prisma.InputJsonValue,
        discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
        playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
        currentTurnSeat: nextSeat,
        turnPhase: TurnPhase.WAITING_FOR_DRAW,
        lastActionAt: new Date(),
      },
    });

    await tx.roundPlayerState.update({
      where: {
        id: actingPlayerState.id,
      },
      data: actingPlayerUpdate,
    });

    await tx.round.update({
      where: {
        id: currentRound.id,
      },
      data: {
        activeSeat: nextSeat,
      },
    });

    await tx.match.update({
      where: {
        id: room.match.id,
      },
      data: {
        currentTurnSeat: nextSeat,
      },
    });

    await tx.gameEvent.create({
      data: {
        matchId: room.match.id,
        roundId: currentRound.id,
        playerId: input.playerId,
        type: GameEventType.CARD_DISCARDED,
        payload: {
          cardId: discardedCard.id,
          nextTurnSeat: nextSeat,
        },
      },
    });

    const updatedRoom = await tx.room.findUnique({
      where: { id: room.id },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!updatedRoom) {
      throw new RoomServiceError(500, "Unable to reload room after discarding.");
    }

    return {
      room: formatRoomResponse(updatedRoom),
      discard: {
        card: discardedCard,
        nextTurnSeat: nextSeat,
      },
      status: "card_discarded" as const,
    };
  });
}

export async function playMeldByRoomCode(code: string, input: PlayMeldInput) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!room || !room.match) {
      throw new RoomServiceError(404, "Room not found.");
    }

    if (room.status !== RoomStatus.IN_PROGRESS) {
      throw new RoomServiceError(409, "Room is not currently in progress.");
    }

    const seat = room.seats.find((candidate) => candidate.playerId === input.playerId);

    if (!seat) {
      throw new RoomServiceError(404, "Player is not seated in this room.");
    }

    const currentRound = room.match.rounds.at(-1);

    if (!currentRound || !currentRound.roundState) {
      throw new RoomServiceError(409, "No active round state was found.");
    }

    if (seat.seatIndex !== currentRound.roundState.currentTurnSeat) {
      throw new RoomServiceError(409, "It is not this player's turn.");
    }

    if (currentRound.roundState.turnPhase === TurnPhase.WAITING_FOR_DRAW) {
      throw new RoomServiceError(409, "The active player must draw before playing a meld.");
    }

    const roundState = parseRoundStateSnapshot(currentRound.roundState);
    const actingPlayerState = currentRound.playerStates.find(
      (playerState) => playerState.seatIndex === seat.seatIndex,
    );

    if (!actingPlayerState) {
      throw new RoomServiceError(500, "Active player state is missing.");
    }

    const playerZone = roundState.playerZones[String(seat.seatIndex)];

    if (!playerZone) {
      throw new RoomServiceError(500, "Player zone is missing from round state.");
    }

    const sourceStackKey =
      actingPlayerState.activeStack === "FOOT" ? "footCards" : "handCards";
    const sourceStack = playerZone[sourceStackKey];
    const uniqueCardIds = [...new Set(input.cardIds)];

    const selectedCards = uniqueCardIds.map((cardId) => {
      const card = sourceStack.find((candidate) => candidate.id === cardId);

      if (!card) {
        throw new RoomServiceError(404, `Card ${cardId} was not found in the active stack.`);
      }

      return card;
    });

    const naturalCards = selectedCards.filter((card) => !card.isWild);
    const wildCards = selectedCards.filter((card) => card.isWild);
    const requestedTargetRank = input.targetRank?.trim().toUpperCase();

    if (wildCards.length > GAME_CONFIG.maxWildsPerMeld) {
      throw new RoomServiceError(409, "A meld cannot contain more than 2 wild cards.");
    }

    let targetRank: Rank;

    if (naturalCards.length === 0) {
      if (!requestedTargetRank) {
        throw new RoomServiceError(
          409,
          "Wild-card-only additions must specify which existing meld they are extending.",
        );
      }

      targetRank = requestedTargetRank as Rank;
    } else {
      targetRank = naturalCards[0]!.rank;

      if (requestedTargetRank && requestedTargetRank !== targetRank) {
        throw new RoomServiceError(
          409,
          "Selected natural cards do not match the target meld rank.",
        );
      }
    }

    if (naturalCards.length > 0 && !naturalCards.every((card) => card.rank === targetRank)) {
      throw new RoomServiceError(409, "All natural cards in a meld must match the same rank.");
    }

    let meld = playerZone.melds.find((candidate) => candidate.rank === targetRank);

    if (naturalCards.length === 0 && !meld) {
      throw new RoomServiceError(
        409,
        "Wild cards can only be added to an existing meld.",
      );
    }

    if (!meld && selectedCards.length < 3) {
      throw new RoomServiceError(
        409,
        "A new meld must start with at least 3 cards. Single cards can only be added to an existing meld of your own.",
      );
    }

    if (playerZone.pendingDiscardPickup) {
      if (targetRank !== playerZone.pendingDiscardPickup.rank) {
        throw new RoomServiceError(
          409,
          "The first meld after picking up the discard pile must use the top discard rank.",
        );
      }

      if (!uniqueCardIds.includes(playerZone.pendingDiscardPickup.topCardId)) {
        throw new RoomServiceError(
          409,
          "The first meld after picking up the discard pile must include the top discard card.",
        );
      }

      const matchingNaturalSupportCards = naturalCards.filter(
        (card) => card.id !== playerZone.pendingDiscardPickup?.topCardId && card.rank === targetRank,
      );

      if (matchingNaturalSupportCards.length < 1) {
        throw new RoomServiceError(
          409,
          "Discard pickup requires the top discard plus at least one matching natural card from hand.",
        );
      }

      if (selectedCards.length < 3) {
        throw new RoomServiceError(
          409,
          "Discard pickup requires the top discard plus two support cards from hand.",
        );
      }
    }

    const selectedPoints = selectedCards.reduce((sum, card) => sum + card.pointValue, 0);
    const openingPointsBefore = playerZone.openingPointsThisTurn;
    const redBooksBefore = [...playerZone.redBooks];
    const pendingDiscardPickupBefore = playerZone.pendingDiscardPickup;
    const hasPickedUpDiscardThisTurnBefore = playerZone.hasPickedUpDiscardThisTurn;
    const openingPointsAfterMeld = actingPlayerState.hasOpened
      ? playerZone.openingPointsThisTurn
      : playerZone.openingPointsThisTurn + selectedPoints;

    if (meld && meld.wildCount + wildCards.length > GAME_CONFIG.maxWildsPerMeld) {
      throw new RoomServiceError(409, "This meld would exceed the 2 wild-card limit.");
    }

    for (const cardId of uniqueCardIds) {
      const sourceIndex = sourceStack.findIndex((card) => card.id === cardId);

      if (sourceIndex === -1) {
        throw new RoomServiceError(500, `Unable to remove card ${cardId} from the active stack.`);
      }

      sourceStack.splice(sourceIndex, 1);
    }

    if (!meld) {
      const newMeld: MeldState = {
        rank: targetRank,
        cardIds: [],
        wildCount: 0,
        naturalCount: 0,
        isRedBook: false,
      };
      playerZone.melds.push(newMeld);
      meld = newMeld;
    }

    const resolvedMeld = meld;

    resolvedMeld.cardIds.push(...selectedCards.map((card) => card.id));
    resolvedMeld.wildCount += wildCards.length;
    resolvedMeld.naturalCount += naturalCards.length;
    resolvedMeld.isRedBook = resolvedMeld.naturalCount >= 7 && resolvedMeld.wildCount === 0;

    if (resolvedMeld.isRedBook && !playerZone.redBooks.includes(targetRank)) {
      playerZone.redBooks.push(targetRank);
    }

    playerZone.openingPointsThisTurn = openingPointsAfterMeld;
    playerZone.hasOpened = actingPlayerState.hasOpened
      ? true
      : openingPointsAfterMeld >= currentRound.openingThreshold;
    playerZone.meldHistoryThisTurn.push({
      cardIds: selectedCards.map((card) => card.id),
      rank: targetRank,
      naturalCount: naturalCards.length,
      wildCount: wildCards.length,
      selectedPoints,
      sourceStackKey,
      hasOpenedBefore: actingPlayerState.hasOpened,
      openingPointsBefore,
      pendingDiscardPickupBefore,
      hasPickedUpDiscardThisTurnBefore,
      redBooksBefore,
      activeStackBefore: actingPlayerState.activeStack as "HAND" | "FOOT" | "FINISHED",
      hasRedBookBefore: actingPlayerState.hasRedBook,
    });
    playerZone.pendingDiscardPickup = null;
    roundState.turnPhase = "MELDING";

    const actingPlayerUpdate: Prisma.RoundPlayerStateUpdateInput =
      sourceStackKey === "footCards"
        ? {
            footCount: { decrement: selectedCards.length },
            hasOpened: playerZone.hasOpened,
            hasRedBook: playerZone.redBooks.length > 0,
            roundScoreDelta: { increment: selectedPoints },
          }
        : {
            handCount: { decrement: selectedCards.length },
            hasOpened: playerZone.hasOpened,
            hasRedBook: playerZone.redBooks.length > 0,
            roundScoreDelta: { increment: selectedPoints },
          };

    const hasNoCardsRemaining = playerZone.handCards.length === 0 && playerZone.footCards.length === 0;

    if (sourceStackKey === "handCards" && sourceStack.length === 0 && playerZone.footCards.length > 0) {
      actingPlayerUpdate.activeStack = ActiveStack.FOOT;
    }

    if (hasNoCardsRemaining) {
      if (playerZone.redBooks.length > 0) {
        actingPlayerUpdate.activeStack = ActiveStack.FINISHED;

        const finalized = await finalizeRoundAfterGoOut({
          tx,
          room: {
            id: room.id,
            seats: room.seats.map((roomSeat) => ({
              seatIndex: roomSeat.seatIndex,
              playerId: roomSeat.playerId,
            })),
            match: {
              id: room.match.id,
            },
          },
          currentRound,
          roundState,
          winningPlayerId: input.playerId,
          actingPlayerStateId: actingPlayerState.id,
          actingPlayerUpdate,
          finalActionEvent: {
            type: GameEventType.MELD_PLAYED,
            playerId: input.playerId,
            payload: {
              rank: targetRank,
              cardIds: selectedCards.map((card) => card.id),
              wildCount: wildCards.length,
              naturalCount: naturalCards.length,
            },
          },
        });

        return {
          room: finalized.room,
          meld: {
            rank: targetRank,
            cardIds: selectedCards.map((card) => card.id),
            wildCount: wildCards.length,
            naturalCount: naturalCards.length,
          },
          status: finalized.status,
        };
      }

      actingPlayerUpdate.activeStack = ActiveStack.HAND;

      for (const zone of Object.values(roundState.playerZones)) {
        zone.openingPointsThisTurn = 0;
        zone.hasPickedUpDiscardThisTurn = false;
        zone.discardPickupHistoryThisTurn = null;
        zone.meldHistoryThisTurn = [];
        zone.pendingDiscardPickup = null;
      }

      const nextSeat = (seat.seatIndex + 1) % GAME_CONFIG.players;
      roundState.currentTurnSeat = nextSeat;
      roundState.turnPhase = "WAITING_FOR_DRAW";

      await tx.roundState.update({
        where: {
          roundId: currentRound.id,
        },
        data: {
          playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
          currentTurnSeat: nextSeat,
          turnPhase: TurnPhase.WAITING_FOR_DRAW,
          lastActionAt: new Date(),
        },
      });

      await tx.roundPlayerState.update({
        where: {
          id: actingPlayerState.id,
        },
        data: actingPlayerUpdate,
      });

      await tx.round.update({
        where: {
          id: currentRound.id,
        },
        data: {
          activeSeat: nextSeat,
        },
      });

      await tx.match.update({
        where: {
          id: room.match.id,
        },
        data: {
          currentTurnSeat: nextSeat,
        },
      });

      await tx.gameEvent.create({
        data: {
          matchId: room.match.id,
          roundId: currentRound.id,
          playerId: input.playerId,
          type: GameEventType.MELD_PLAYED,
          payload: {
            rank: targetRank,
            cardIds: selectedCards.map((card) => card.id),
            wildCount: wildCards.length,
            naturalCount: naturalCards.length,
            floating: true,
            nextTurnSeat: nextSeat,
          },
        },
      });

      const updatedRoom = await tx.room.findUnique({
        where: { id: room.id },
        include: {
          seats: {
            include: {
              player: true,
            },
            orderBy: {
              seatIndex: "asc",
            },
          },
          match: {
            include: {
              scores: true,
              rounds: {
                include: {
                  playerStates: {
                    orderBy: {
                      seatIndex: "asc",
                    },
                  },
                  roundState: true,
                },
                orderBy: {
                  roundNumber: "asc",
                },
              },
            },
          },
        },
      });

      if (!updatedRoom) {
        throw new RoomServiceError(500, "Unable to reload room after entering floating state.");
      }

      return {
        room: formatRoomResponse(updatedRoom),
        meld: {
          rank: targetRank,
          cardIds: selectedCards.map((card) => card.id),
          wildCount: wildCards.length,
          naturalCount: naturalCards.length,
        },
        status: "player_floating" as const,
      };
    }

    await tx.roundState.update({
      where: {
        roundId: currentRound.id,
      },
      data: {
        playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
        turnPhase: TurnPhase.MELDING,
        lastActionAt: new Date(),
      },
    });

    await tx.roundPlayerState.update({
      where: {
        id: actingPlayerState.id,
      },
      data: actingPlayerUpdate,
    });

    await tx.gameEvent.create({
      data: {
        matchId: room.match.id,
        roundId: currentRound.id,
        playerId: input.playerId,
        type: GameEventType.MELD_PLAYED,
        payload: {
          rank: targetRank,
          cardIds: selectedCards.map((card) => card.id),
          wildCount: wildCards.length,
          naturalCount: naturalCards.length,
        },
      },
    });

    const updatedRoom = await tx.room.findUnique({
      where: { id: room.id },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!updatedRoom) {
      throw new RoomServiceError(500, "Unable to reload room after playing a meld.");
    }

    return {
      room: formatRoomResponse(updatedRoom),
      meld: {
        rank: targetRank,
        cardIds: selectedCards.map((card) => card.id),
        wildCount: wildCards.length,
        naturalCount: naturalCards.length,
      },
      status: "meld_played" as const,
    };
  });
}

export async function undoLastMeldByRoomCode(code: string, input: UndoLastMeldInput) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!room || !room.match) {
      throw new RoomServiceError(404, "Room not found.");
    }

    if (room.status !== RoomStatus.IN_PROGRESS) {
      throw new RoomServiceError(409, "Room is not currently in progress.");
    }

    const seat = room.seats.find((candidate) => candidate.playerId === input.playerId);

    if (!seat) {
      throw new RoomServiceError(404, "Player is not seated in this room.");
    }

    const currentRound = room.match.rounds.at(-1);

    if (!currentRound || !currentRound.roundState) {
      throw new RoomServiceError(409, "No active round state was found.");
    }

    if (seat.seatIndex !== currentRound.roundState.currentTurnSeat) {
      throw new RoomServiceError(409, "It is not this player's turn.");
    }

    if (currentRound.roundState.turnPhase === TurnPhase.WAITING_FOR_DRAW) {
      throw new RoomServiceError(409, "There is no meld to undo before drawing.");
    }

    const roundState = parseRoundStateSnapshot(currentRound.roundState);
    const actingPlayerState = currentRound.playerStates.find(
      (playerState) => playerState.seatIndex === seat.seatIndex,
    );

    if (!actingPlayerState) {
      throw new RoomServiceError(500, "Active player state is missing.");
    }

    const playerZone = roundState.playerZones[String(seat.seatIndex)];

    if (!playerZone) {
      throw new RoomServiceError(500, "Player zone is missing from round state.");
    }

    const historyEntry = playerZone.meldHistoryThisTurn.pop();

    if (!historyEntry) {
      throw new RoomServiceError(409, "There is no meld from this turn to undo.");
    }

    const meldIndex = playerZone.melds.findIndex((candidate) => candidate.rank === historyEntry.rank);

    if (meldIndex === -1) {
      throw new RoomServiceError(500, "Unable to find the meld to undo.");
    }

    const meld = playerZone.melds[meldIndex]!;
    const cardsToRestore = historyEntry.cardIds.map((cardId) => hydrateCardFromId(cardId));

    meld.cardIds = meld.cardIds.filter((cardId) => !historyEntry.cardIds.includes(cardId));
    meld.naturalCount -= historyEntry.naturalCount;
    meld.wildCount -= historyEntry.wildCount;
    meld.isRedBook = meld.naturalCount >= 7 && meld.wildCount === 0;

    if (meld.cardIds.length === 0) {
      playerZone.melds.splice(meldIndex, 1);
    }

    playerZone.redBooks = [...historyEntry.redBooksBefore];
    playerZone.hasOpened = historyEntry.hasOpenedBefore;
    playerZone.openingPointsThisTurn = historyEntry.openingPointsBefore;
    playerZone.pendingDiscardPickup = historyEntry.pendingDiscardPickupBefore;
    playerZone.hasPickedUpDiscardThisTurn = historyEntry.hasPickedUpDiscardThisTurnBefore;

    const restoreStack = playerZone[historyEntry.sourceStackKey];
    restoreStack.push(...cardsToRestore);
    roundState.turnPhase = "MELDING";

    await tx.roundState.update({
      where: {
        roundId: currentRound.id,
      },
      data: {
        playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
        turnPhase: TurnPhase.MELDING,
        lastActionAt: new Date(),
      },
    });

    await tx.roundPlayerState.update({
      where: {
        id: actingPlayerState.id,
      },
      data: {
        handCount: historyEntry.sourceStackKey === "handCards" ? { increment: historyEntry.cardIds.length } : undefined,
        footCount: historyEntry.sourceStackKey === "footCards" ? { increment: historyEntry.cardIds.length } : undefined,
        activeStack: historyEntry.activeStackBefore as ActiveStack,
        hasOpened: historyEntry.hasOpenedBefore,
        hasRedBook: historyEntry.hasRedBookBefore,
        roundScoreDelta: { decrement: historyEntry.selectedPoints },
      },
    });

    const updatedRoom = await tx.room.findUnique({
      where: { id: room.id },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!updatedRoom) {
      throw new RoomServiceError(500, "Unable to reload room after undoing the meld.");
    }

    return {
      room: formatRoomResponse(updatedRoom),
      meld: {
        rank: historyEntry.rank,
        cardIds: historyEntry.cardIds,
        wildCount: historyEntry.wildCount,
        naturalCount: historyEntry.naturalCount,
      },
      status: "meld_undone" as const,
    };
  });
}

export async function undoDiscardPickupByRoomCode(code: string, input: UndoDiscardPickupInput) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!room || !room.match) {
      throw new RoomServiceError(404, "Room not found.");
    }

    if (room.status !== RoomStatus.IN_PROGRESS) {
      throw new RoomServiceError(409, "Room is not currently in progress.");
    }

    const seat = room.seats.find((candidate) => candidate.playerId === input.playerId);

    if (!seat) {
      throw new RoomServiceError(404, "Player is not seated in this room.");
    }

    const currentRound = room.match.rounds.at(-1);

    if (!currentRound || !currentRound.roundState) {
      throw new RoomServiceError(409, "No active round state was found.");
    }

    if (seat.seatIndex !== currentRound.roundState.currentTurnSeat) {
      throw new RoomServiceError(409, "It is not this player's turn.");
    }

    if (currentRound.roundState.turnPhase === TurnPhase.WAITING_FOR_DRAW) {
      throw new RoomServiceError(409, "There is no discard pickup to undo before drawing.");
    }

    const roundState = parseRoundStateSnapshot(currentRound.roundState);
    const actingPlayerState = currentRound.playerStates.find(
      (playerState) => playerState.seatIndex === seat.seatIndex,
    );

    if (!actingPlayerState) {
      throw new RoomServiceError(500, "Active player state is missing.");
    }

    const playerZone = roundState.playerZones[String(seat.seatIndex)];

    if (!playerZone) {
      throw new RoomServiceError(500, "Player zone is missing from round state.");
    }

    const pickupHistory = playerZone.discardPickupHistoryThisTurn;

    if (!pickupHistory || pickupHistory.pickedCardIds.length === 0 || !playerZone.hasPickedUpDiscardThisTurn) {
      throw new RoomServiceError(409, "There is no discard pickup from this turn to undo.");
    }

    if (playerZone.meldHistoryThisTurn.length > 0) {
      throw new RoomServiceError(
        409,
        "Undo any melds made after picking up discard before undoing the pickup.",
      );
    }

    const sourceStack = playerZone[pickupHistory.sourceStackKey];
    const sourceCardsById = new Map(sourceStack.map((card) => [card.id, card]));
    const pickedCards = pickupHistory.pickedCardIds.map((cardId) => sourceCardsById.get(cardId) ?? null);

    if (pickedCards.some((card) => card === null)) {
      throw new RoomServiceError(
        409,
        "Undo pickup is only available after all picked-up cards are back in hand.",
      );
    }

    if (pickupHistory.sourceStackKey === "footCards") {
      playerZone.footCards = playerZone.footCards.filter(
        (card) => !pickupHistory.pickedCardIds.includes(card.id),
      );
    } else {
      playerZone.handCards = playerZone.handCards.filter(
        (card) => !pickupHistory.pickedCardIds.includes(card.id),
      );
    }
    roundState.discardPile.push(...(pickedCards as GameCard[]));
    playerZone.hasPickedUpDiscardThisTurn = false;
    playerZone.discardPickupHistoryThisTurn = null;
    playerZone.pendingDiscardPickup = null;
    roundState.turnPhase = TurnPhase.WAITING_FOR_DRAW;

    await tx.roundState.update({
      where: {
        roundId: currentRound.id,
      },
      data: {
        discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
        playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
        turnPhase: TurnPhase.WAITING_FOR_DRAW,
        lastActionAt: new Date(),
      },
    });

    await tx.roundPlayerState.update({
      where: {
        id: actingPlayerState.id,
      },
      data:
        pickupHistory.sourceStackKey === "footCards"
          ? {
              footCount: { decrement: pickupHistory.pickedCardIds.length },
            }
          : {
              handCount: { decrement: pickupHistory.pickedCardIds.length },
            },
    });

    const updatedRoom = await tx.room.findUnique({
      where: { id: room.id },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!updatedRoom) {
      throw new RoomServiceError(500, "Unable to reload room after undoing discard pickup.");
    }

    return {
      room: formatRoomResponse(updatedRoom),
      pickup: {
        cardIds: pickupHistory.pickedCardIds,
      },
      status: "discard_pickup_undone" as const,
    };
  });
}

export async function seedDiscardPickupScenarioByRoomCode(code: string) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!room || !room.match) {
      throw new RoomServiceError(404, "Room not found.");
    }

    const currentRound = room.match.rounds.at(-1);

    if (!currentRound || !currentRound.roundState) {
      throw new RoomServiceError(409, "No active round state was found.");
    }

    const roundState = parseRoundStateSnapshot(currentRound.roundState);
    const candidate = room.match.rounds
      .at(-1)
      ?.playerStates.map((playerState) => {
        const zone = roundState.playerZones[String(playerState.seatIndex)];
        const naturalsByRank = new Map<string, GameCard[]>();

        if (!zone || playerState.activeStack !== "HAND") {
          return null;
        }

        const wildCards = zone.handCards.filter((card) => card.isWild);

        for (const card of zone.handCards) {
          if (card.isWild) {
            continue;
          }
          const existing = naturalsByRank.get(card.rank) ?? [];
          existing.push(card);
          naturalsByRank.set(card.rank, existing);
        }

        const matchingRank = [...naturalsByRank.entries()].find(
          ([, cards]) => cards.length >= 2 || (cards.length >= 1 && wildCards.length >= 1),
        );

        if (!matchingRank) {
          return null;
        }

        return {
          seatIndex: playerState.seatIndex,
          rank: matchingRank[0],
          handCards: matchingRank[1],
        };
      })
      .find(Boolean);

    if (!candidate) {
      throw new RoomServiceError(
        409,
        "No seated player currently has a legal discard-pickup setup in hand.",
      );
    }

    const topDiscardIndex = roundState.drawPile.findIndex(
      (card) => !card.isWild && card.rank === candidate.rank,
    );

    if (topDiscardIndex === -1) {
      throw new RoomServiceError(
        409,
        `Unable to find a matching ${candidate.rank} in the draw pile for the pickup scenario.`,
      );
    }

    const [topDiscard] = roundState.drawPile.splice(topDiscardIndex, 1);

    if (!topDiscard) {
      throw new RoomServiceError(500, "Unable to reserve the top discard card.");
    }

    const fillerCards: GameCard[] = [];
    let drawIndex = 0;

    while (fillerCards.length < GAME_CONFIG.discardPickupCount - 1 && drawIndex < roundState.drawPile.length) {
      const candidateCard = roundState.drawPile[drawIndex];

      if (candidateCard) {
        fillerCards.push(candidateCard);
        roundState.drawPile.splice(drawIndex, 1);
        continue;
      }

      drawIndex += 1;
    }

    if (fillerCards.length < GAME_CONFIG.discardPickupCount - 1) {
      throw new RoomServiceError(409, "Not enough cards remain to seed the discard pile.");
    }

    for (const zone of Object.values(roundState.playerZones)) {
      zone.hasPickedUpDiscardThisTurn = false;
      zone.discardPickupHistoryThisTurn = null;
      zone.meldHistoryThisTurn = [];
      zone.pendingDiscardPickup = null;
    }

    roundState.discardPile = [...fillerCards, topDiscard];
    roundState.currentTurnSeat = candidate.seatIndex;
    roundState.turnPhase = "WAITING_FOR_DRAW";

    await tx.roundState.update({
      where: {
        roundId: currentRound.id,
      },
      data: {
        drawPile: roundState.drawPile as unknown as Prisma.InputJsonValue,
        discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
        playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
        currentTurnSeat: candidate.seatIndex,
        turnPhase: TurnPhase.WAITING_FOR_DRAW,
        lastActionAt: new Date(),
      },
    });

    await tx.round.update({
      where: {
        id: currentRound.id,
      },
      data: {
        activeSeat: candidate.seatIndex,
      },
    });

    await tx.match.update({
      where: {
        id: room.match.id,
      },
      data: {
        currentTurnSeat: candidate.seatIndex,
      },
    });

    const updatedRoom = await tx.room.findUnique({
      where: { id: room.id },
      include: {
        seats: {
          include: {
            player: true,
          },
          orderBy: {
            seatIndex: "asc",
          },
        },
        match: {
          include: {
            scores: true,
            rounds: {
              include: {
                playerStates: {
                  orderBy: {
                    seatIndex: "asc",
                  },
                },
                roundState: true,
              },
              orderBy: {
                roundNumber: "asc",
              },
            },
          },
        },
      },
    });

    if (!updatedRoom) {
      throw new RoomServiceError(500, "Unable to reload room after seeding pickup scenario.");
    }

    return {
      room: formatRoomResponse(updatedRoom),
      seed: {
        activeSeat: candidate.seatIndex,
        rank: candidate.rank,
        topDiscardId: topDiscard.id,
      },
      status: "pickup_scenario_seeded" as const,
    };
  });
}

export class RoomServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "RoomServiceError";
  }
}

function formatRoomResponse(room: {
  id: string;
  code: string;
  status: RoomStatus;
  seats: Array<{
    seatIndex: number;
    playerId: string;
    isConnected: boolean;
    player: {
      displayName: string;
    };
  }>;
  match: null | {
    id: string;
    status: MatchStatus;
    currentRoundNumber: number;
    currentTurnSeat: number | null;
    scores: Array<{
      playerId: string;
      totalScore: number;
    }>;
    rounds?: Array<{
      id: string;
      roundNumber: number;
      status: RoundStatus;
      openingThreshold: number;
      activeSeat: number | null;
      playerStates?: Array<{
        playerId: string;
        seatIndex: number;
        hasOpened: boolean;
        hasRedBook: boolean;
        handCount: number;
        footCount: number;
        activeStack: string;
        roundScoreDelta: number;
      }>;
      roundState?: {
        currentTurnSeat: number;
        turnPhase: TurnPhase;
        drawPile: Prisma.JsonValue;
        discardPile: Prisma.JsonValue;
        playerZones: Prisma.JsonValue;
      } | null;
    }>;
  };
}) {
  return {
    id: room.id,
    code: room.code,
    status: room.status,
    seats: room.seats.map((seat) => ({
      seatIndex: seat.seatIndex,
      playerId: seat.playerId,
      displayName: seat.player.displayName,
      isConnected: seat.isConnected,
    })),
    match: room.match
      ? {
          id: room.match.id,
          status: room.match.status,
          currentRoundNumber: room.match.currentRoundNumber,
          currentTurnSeat: room.match.currentTurnSeat,
          scores: room.match.scores,
          rounds:
            room.match.rounds?.map((round) => ({
              id: round.id,
              roundNumber: round.roundNumber,
              status: round.status,
              openingThreshold: round.openingThreshold,
              activeSeat: round.activeSeat,
              playerStates:
                round.playerStates?.map((playerState) => ({
                  playerId: playerState.playerId,
                  seatIndex: playerState.seatIndex,
                  hasOpened: playerState.hasOpened,
                  hasRedBook: playerState.hasRedBook,
                  handCount: playerState.handCount,
                  footCount: playerState.footCount,
                  activeStack: playerState.activeStack,
                  roundScoreDelta: playerState.roundScoreDelta,
                })) ?? [],
              roundState: round.roundState
                ? summarizeRoundState(round.roundState)
                : null,
            })) ?? [],
        }
      : null,
  };
}

function summarizeRoundState(roundState: {
  currentTurnSeat: number;
  turnPhase: TurnPhase;
  drawPile: Prisma.JsonValue;
  discardPile: Prisma.JsonValue;
  playerZones: Prisma.JsonValue;
}) {
  const drawPile = Array.isArray(roundState.drawPile) ? roundState.drawPile : [];
  const discardPile = Array.isArray(roundState.discardPile) ? roundState.discardPile : [];
  const playerZones =
    roundState.playerZones && typeof roundState.playerZones === "object"
      ? roundState.playerZones
      : {};

  return {
    currentTurnSeat: roundState.currentTurnSeat,
    turnPhase: roundState.turnPhase,
    drawPileCount: drawPile.length,
    discardPileCount: discardPile.length,
    discardPreview: discardPile.slice(-DISCARD_PREVIEW_LIMIT),
    topDiscard:
      discardPile.length > 0 ? discardPile[discardPile.length - 1] : null,
    playerZones: summarizePlayerZones(playerZones),
  };
}

function summarizePlayerZones(playerZones: Prisma.JsonValue | Record<string, unknown>) {
  if (!playerZones || typeof playerZones !== "object") {
    return {};
  }

  const zones = playerZones as Record<string, PlayerZoneState>;

  return Object.fromEntries(
    Object.entries(zones).map(([seatIndex, zone]) => [
      seatIndex,
      {
        ...zone,
        melds: (zone.melds ?? []).map((meld) => ({
          ...meld,
          cards: buildMeldPreviewCards(meld),
        })),
      },
    ]),
  );
}

function buildMeldPreviewCards(meld: MeldState) {
  const cards = meld.cardIds.map((cardId) => hydrateCardFromId(cardId));

  return cards.sort((left, right) => {
    if (left.isWild !== right.isWild) {
      return left.isWild ? -1 : 1;
    }

    return compareCardsForPreview(left, right);
  });
}

function compareCardsForPreview(left: GameCard, right: GameCard) {
  if (left.rank === right.rank) {
    if (left.suit === right.suit) {
      return left.deckIndex - right.deckIndex;
    }

    return left.suit.localeCompare(right.suit);
  }

  return left.rank.localeCompare(right.rank);
}

function parseRoundStateSnapshot(roundState: {
  drawPile: Prisma.JsonValue;
  discardPile: Prisma.JsonValue;
  playerZones: Prisma.JsonValue;
  currentTurnSeat: number;
  turnPhase: TurnPhase;
}): RoundStateSnapshot {
  return {
    drawPile: Array.isArray(roundState.drawPile)
      ? (roundState.drawPile as unknown as GameCard[])
      : [],
    discardPile: Array.isArray(roundState.discardPile)
      ? (roundState.discardPile as unknown as GameCard[])
      : [],
    playerZones:
      roundState.playerZones && typeof roundState.playerZones === "object"
        ? (roundState.playerZones as unknown as RoundStateSnapshot["playerZones"])
        : {},
    currentTurnSeat: roundState.currentTurnSeat,
    turnPhase: roundState.turnPhase,
  };
}

async function finalizeRoundAfterGoOut(params: {
  tx: Prisma.TransactionClient;
  room: {
    id: string;
    seats: Array<{ seatIndex: number; playerId: string }>;
    match: {
      id: string;
    };
  };
  currentRound: {
    id: string;
    roundNumber: number;
    playerStates: Array<{
      id: string;
      playerId: string;
      seatIndex: number;
      hasOpened: boolean;
      hasRedBook: boolean;
      handCount: number;
      footCount: number;
      activeStack: string;
      roundScoreDelta: number;
    }>;
  };
  roundState: RoundStateSnapshot;
  winningPlayerId: string;
  actingPlayerStateId: string;
  actingPlayerUpdate: Prisma.RoundPlayerStateUpdateInput;
  finalActionEvent: {
    type: GameEventType;
    playerId: string;
    payload: Prisma.InputJsonValue;
  };
}) {
  const {
    tx,
    room,
    currentRound,
    roundState,
    winningPlayerId,
    actingPlayerStateId,
    actingPlayerUpdate,
    finalActionEvent,
  } = params;

  const winningSeat = currentRound.playerStates.find(
    (playerState) => playerState.playerId === winningPlayerId,
  )?.seatIndex;

  const roundResults = buildRoundResults(currentRound.playerStates, roundState);
  const isFinalRound = currentRound.roundNumber >= GAME_CONFIG.rounds;

  await tx.roundState.update({
    where: {
      roundId: currentRound.id,
    },
    data: {
      drawPile: roundState.drawPile as unknown as Prisma.InputJsonValue,
      discardPile: roundState.discardPile as unknown as Prisma.InputJsonValue,
      playerZones: roundState.playerZones as unknown as Prisma.InputJsonValue,
      currentTurnSeat: winningSeat ?? 0,
      turnPhase: TurnPhase.ROUND_COMPLETE,
      lastActionAt: new Date(),
    },
  });

  await tx.roundPlayerState.update({
    where: {
      id: actingPlayerStateId,
    },
    data: actingPlayerUpdate,
  });

  for (const result of roundResults) {
    const playerState = currentRound.playerStates.find(
      (candidate) => candidate.playerId === result.playerId,
    );

    if (!playerState) {
      throw new RoomServiceError(500, "Unable to resolve round player state during round end.");
    }

    await tx.roundPlayerState.update({
      where: {
        id: playerState.id,
      },
      data: {
        roundScoreDelta: result.roundScoreDelta,
        hasRedBook: result.hasRedBook,
        activeStack: result.activeStack,
        handCount: result.handCount,
        footCount: result.footCount,
      },
    });

    await tx.matchScore.update({
      where: {
        matchId_playerId: {
          matchId: room.match.id,
          playerId: result.playerId,
        },
      },
      data: {
        totalScore: { increment: result.roundScoreDelta },
      },
    });
  }

  await tx.round.update({
    where: {
      id: currentRound.id,
    },
    data: {
      status: RoundStatus.COMPLETED,
      activeSeat: null,
      endedAt: new Date(),
    },
  });

  const winningScores = await tx.matchScore.findMany({
    where: {
      matchId: room.match.id,
    },
    orderBy: {
      totalScore: "desc",
    },
  });

  if (isFinalRound) {
    await tx.match.update({
      where: {
        id: room.match.id,
      },
      data: {
        status: MatchStatus.COMPLETED,
        currentTurnSeat: null,
        winnerPlayerId: winningScores[0]?.playerId ?? null,
      },
    });

    await tx.room.update({
      where: {
        id: room.id,
      },
      data: {
        status: RoomStatus.COMPLETED,
      },
    });
  } else {
    const nextRoundNumber = currentRound.roundNumber + 1;
    const nextRoundState = createInitialRoundState();

    await tx.round.create({
      data: {
        matchId: room.match.id,
        roundNumber: nextRoundNumber,
        status: RoundStatus.ACTIVE,
        openingThreshold: getOpeningThreshold(nextRoundNumber),
        activeSeat: nextRoundState.currentTurnSeat,
        startedAt: new Date(),
        playerStates: {
          create: room.seats.map((roomSeat) => ({
            playerId: roomSeat.playerId,
            seatIndex: roomSeat.seatIndex,
            hasOpened: false,
            hasRedBook: false,
            handCount: nextRoundState.playerZones[String(roomSeat.seatIndex)]!.handCards.length,
            footCount: nextRoundState.playerZones[String(roomSeat.seatIndex)]!.footCards.length,
            activeStack: ActiveStack.HAND,
            roundScoreDelta: 0,
          })),
        },
        roundState: {
          create: {
            drawPile: nextRoundState.drawPile as unknown as Prisma.InputJsonValue,
            discardPile: nextRoundState.discardPile as unknown as Prisma.InputJsonValue,
            playerZones: nextRoundState.playerZones as unknown as Prisma.InputJsonValue,
            currentTurnSeat: nextRoundState.currentTurnSeat,
            turnPhase: TurnPhase.WAITING_FOR_DRAW,
            lastActionAt: new Date(),
          },
        },
      },
    });

    await tx.match.update({
      where: {
        id: room.match.id,
      },
      data: {
        status: MatchStatus.ROUND_ACTIVE,
        currentRoundNumber: nextRoundNumber,
        currentTurnSeat: nextRoundState.currentTurnSeat,
      },
    });
  }

  await tx.gameEvent.createMany({
    data: [
      {
        matchId: room.match.id,
        roundId: currentRound.id,
        playerId: finalActionEvent.playerId,
        type: finalActionEvent.type,
        payload: finalActionEvent.payload,
      },
      {
        matchId: room.match.id,
        roundId: currentRound.id,
        playerId: winningPlayerId,
        type: GameEventType.ROUND_ENDED,
        payload: {
          winningPlayerId,
          roundNumber: currentRound.roundNumber,
          results: roundResults,
        },
      },
      ...(isFinalRound
        ? [
            {
              matchId: room.match.id,
              roundId: currentRound.id,
              playerId: winningScores[0]?.playerId ?? null,
              type: GameEventType.MATCH_ENDED,
              payload: {
                winnerPlayerId: winningScores[0]?.playerId ?? null,
                finalScores: winningScores.map((score) => ({
                  playerId: score.playerId,
                  totalScore: score.totalScore,
                })),
              },
            },
          ]
        : []),
    ],
  });

  const updatedRoom = await tx.room.findUnique({
    where: { id: room.id },
    include: {
      seats: {
        include: {
          player: true,
        },
        orderBy: {
          seatIndex: "asc",
        },
      },
      match: {
        include: {
          scores: true,
          rounds: {
            include: {
              playerStates: {
                orderBy: {
                  seatIndex: "asc",
                },
              },
              roundState: true,
            },
            orderBy: {
              roundNumber: "asc",
            },
          },
        },
      },
    },
  });

  if (!updatedRoom) {
    throw new RoomServiceError(500, "Unable to reload room after ending the round.");
  }

  return {
    room: formatRoomResponse(updatedRoom),
    status: isFinalRound ? ("match_completed" as const) : ("round_completed" as const),
  };
}

function buildRoundResults(
  playerStates: Array<{
    id: string;
    playerId: string;
    seatIndex: number;
    hasOpened: boolean;
    hasRedBook: boolean;
    handCount: number;
    footCount: number;
    activeStack: string;
    roundScoreDelta: number;
  }>,
  roundState: RoundStateSnapshot,
) {
  return playerStates.map((playerState) => {
    const zone = roundState.playerZones[String(playerState.seatIndex)];

    if (!zone) {
      throw new RoomServiceError(500, "Player zone is missing while building round results.");
    }

    const unplayedCards = [...zone.handCards, ...zone.footCards];
    const unplayedPenalty = unplayedCards.reduce((sum, card) => sum + card.pointValue, 0);
    const playedPoints = calculatePlayedPoints(zone);

    return {
      playerId: playerState.playerId,
      seatIndex: playerState.seatIndex,
      playedPoints,
      unplayedPenalty,
      roundScoreDelta: playedPoints - unplayedPenalty,
      hasRedBook: zone.redBooks.length > 0,
      activeStack:
        zone.handCards.length === 0 && zone.footCards.length === 0
          ? ActiveStack.FINISHED
          : zone.handCards.length === 0 && zone.footCards.length > 0
            ? ActiveStack.FOOT
            : ActiveStack.HAND,
      handCount: zone.handCards.length,
      footCount: zone.footCards.length,
    };
  });
}

function calculatePlayedPoints(zone: PlayerZoneState) {
  const cardIndex = new Map<string, GameCard>();

  for (const card of [...zone.handCards, ...zone.footCards]) {
    cardIndex.set(card.id, card);
  }

  let total = 0;

  for (const meld of zone.melds) {
    for (const cardId of meld.cardIds) {
      const card = cardIndex.get(cardId) ?? hydrateCardFromId(cardId);
      total += card.pointValue;
    }
  }

  return total;
}

function hydrateCardFromId(cardId: string): GameCard {
  const [deckIndexValue, suitValue, rankValue] = cardId.split("-");

  if (!deckIndexValue || !suitValue || !rankValue) {
    throw new RoomServiceError(500, `Unable to parse card id ${cardId}.`);
  }

  const deckIndex = Number(deckIndexValue);

  if (Number.isNaN(deckIndex)) {
    throw new RoomServiceError(500, `Unable to parse deck index from card id ${cardId}.`);
  }

  if (suitValue === "JOKER") {
    return {
      id: cardId,
      deckIndex,
      suit: "JOKER",
      rank: "JOKER",
      isWild: true,
      pointValue: 50,
    };
  }

  const rank = rankValue as GameCard["rank"];
  const suit = suitValue as GameCard["suit"];

  return {
    id: cardId,
    deckIndex,
    suit,
    rank,
    isWild: rank === "2" || rank === "JOKER",
    pointValue: getCardPointValue(rank, suit),
  };
}

function getCardPointValue(rank: GameCard["rank"], suit: GameCard["suit"]) {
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

async function generateUniqueRoomCode(): Promise<string> {
  for (let attempts = 0; attempts < 20; attempts += 1) {
    const code = randomRoomCode();
    const existingRoom = await prisma.room.findUnique({
      where: { code },
      select: { id: true },
    });

    if (!existingRoom) {
      return code;
    }
  }

  throw new Error("Unable to generate a unique room code.");
}

function randomRoomCode(): string {
  let code = "";

  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const index = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[index];
  }

  return code;
}
