"use client";

import type { ReactNode } from "react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { FaceDownCard } from "@/components/cards/card-back";
import { compareCardsForHand } from "@/components/cards/card-visuals";
import { HandCard } from "@/components/cards/hand-card";
import { MeldCardStack } from "@/components/cards/meld-card-stack";
import { DiscardPileStack, DrawPileStack } from "@/components/cards/pile-stacks";
import type { GameCardSnapshot, MeldSnapshot } from "@/components/cards/types";
import { getSocketClient } from "@/lib/socket-client";

type PlayerZoneSnapshot = {
  melds: MeldSnapshot[];
  redBooks: string[];
  footCards: GameCardSnapshot[];
  handCards: GameCardSnapshot[];
  hasOpened: boolean;
  openingPointsThisTurn: number;
  hasPickedUpDiscardThisTurn: boolean;
  meldHistoryThisTurn: Array<{
    cardIds: string[];
    rank: string;
  }>;
  pendingDiscardPickup: null | {
    rank: string;
    topCardId: string;
  };
};

type ApiRoomResponse = {
  room: {
    id: string;
    code: string;
    status: string;
    seats: Array<{
      seatIndex: number;
      playerId: string;
      displayName: string;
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

type LoadingAction =
  | "create"
  | "join"
  | "refresh"
  | "seed"
  | "draw"
  | "pickup"
  | "meld"
  | "undo"
  | "discard"
  | null;

type SeatSnapshot = ApiRoomResponse["room"]["seats"][number];
type MatchSnapshot = NonNullable<ApiRoomResponse["room"]["match"]>;
type RoundSnapshot = MatchSnapshot["rounds"][number];
type PlayerStateSnapshot = RoundSnapshot["playerStates"][number];

const SESSION_ROOM_CODE_KEY = "hnf3_room_code";
const SESSION_PLAYER_ID_KEY = "hnf3_player_id";

export function LobbyShell() {
  const [createDisplayName, setCreateDisplayName] = useState("");
  const [joinDisplayName, setJoinDisplayName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [roomResponse, setRoomResponse] = useState<ApiRoomResponse | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [targetMeldRank, setTargetMeldRank] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<"offline" | "connecting" | "live">("offline");
  const [lastDrawnCardId, setLastDrawnCardId] = useState<string | null>(null);
  const requestLockRef = useRef(false);
  const previousActiveCardIdsRef = useRef<string[]>([]);

  const currentRound = roomResponse?.room.match?.rounds.at(-1) ?? null;
  const roomSeats = roomResponse?.room.seats ?? [];
  const localSeat = localPlayerId
    ? roomSeats.find((seat) => seat.playerId === localPlayerId) ?? null
    : null;
  const perspectiveSeat = localSeat ?? roomSeats[0] ?? null;
  const localPlayerState =
    perspectiveSeat && currentRound
      ? currentRound.playerStates.find((playerState) => playerState.playerId === perspectiveSeat.playerId) ??
        null
      : null;
  const localPlayerZone =
    perspectiveSeat && currentRound?.roundState
      ? currentRound.roundState.playerZones[String(perspectiveSeat.seatIndex)] ?? null
      : null;
  const opponentSeat =
    perspectiveSeat ? roomSeats.find((seat) => seat.playerId !== perspectiveSeat.playerId) ?? null : null;
  const opponentPlayerState =
    opponentSeat && currentRound
      ? currentRound.playerStates.find((playerState) => playerState.playerId === opponentSeat.playerId) ??
        null
      : null;
  const opponentPlayerZone =
    opponentSeat && currentRound?.roundState
      ? currentRound.roundState.playerZones[String(opponentSeat.seatIndex)] ?? null
      : null;
  const activeSeatIndex = currentRound?.roundState?.currentTurnSeat ?? null;
  const activeSeat =
    activeSeatIndex !== null ? roomSeats.find((seat) => seat.seatIndex === activeSeatIndex) ?? null : null;
  const isMyTurn = !!perspectiveSeat && perspectiveSeat.seatIndex === activeSeatIndex;
  const currentStackKey =
    localPlayerState?.activeStack === "FOOT" ? "footCards" : "handCards";
  const visibleCards = localPlayerZone ? localPlayerZone[currentStackKey] : [];
  const sortedVisibleCards = [...visibleCards].sort(compareCardsForHand);
  const selectedCards = sortedVisibleCards.filter((card) => selectedCardIds.includes(card.id));
  const selectedNaturalCards = selectedCards.filter((card) => !card.isWild);
  const selectedWildCards = selectedCards.filter((card) => card.isWild);
  const selectedPoints = selectedCards.reduce((sum, card) => sum + card.pointValue, 0);
  const wildOnlySelection = selectedCards.length > 0 && selectedNaturalCards.length === 0;
  const availableMeldTargets = (localPlayerZone?.melds ?? []).filter(
    (meld) => meld.wildCount < 2,
  );
  const inferredTargetMeldRank =
    selectedNaturalCards.length > 0 ? selectedNaturalCards[0]?.rank ?? null : null;
  const resolvedTargetMeldRank = inferredTargetMeldRank ?? targetMeldRank;
  const openingThreshold = currentRound?.openingThreshold ?? 0;
  const openingPointsSoFar = localPlayerZone?.openingPointsThisTurn ?? 0;
  const openingPointsAfterSelection =
    localPlayerState?.hasOpened ? openingPointsSoFar : openingPointsSoFar + selectedPoints;
  const canDraw = isMyTurn && currentRound?.roundState?.turnPhase === "WAITING_FOR_DRAW";
  const topDiscard = currentRound?.roundState?.topDiscard ?? null;
  const matchingNaturalsInHand =
    topDiscard && localPlayerZone
      ? localPlayerZone.handCards.filter((card) => !card.isWild && card.rank === topDiscard.rank)
      : [];
  const wildCardsInHand = localPlayerZone
    ? localPlayerZone.handCards.filter((card) => card.isWild)
    : [];
  const canPickupDiscard =
    canDraw &&
    (currentRound?.roundState?.discardPileCount ?? 0) >= 5 &&
    localPlayerState?.activeStack === "HAND" &&
    !!topDiscard &&
    !topDiscard.isWild &&
    matchingNaturalsInHand.length >= 1 &&
    matchingNaturalsInHand.length + wildCardsInHand.length >= 2;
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
  const localPlayerIsFloating =
    !!localPlayerState &&
    !localPlayerState.hasRedBook &&
    localPlayerState.handCount === 0 &&
    localPlayerState.footCount === 0;
  const latestStatus = roomResponse?.status ?? null;
  const discardPickupStatus = localPlayerZone?.pendingDiscardPickup
    ? `Must meld ${localPlayerZone.pendingDiscardPickup.rank}s and include ${localPlayerZone.pendingDiscardPickup.topCardId}.`
    : localPlayerZone?.hasPickedUpDiscardThisTurn
      ? "Discard pile was picked up this turn."
      : "No discard-pickup requirement is pending.";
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
  const scoreCards = useMemo(
    () =>
      (roomResponse?.room.match?.scores ?? []).map((score) => {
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
      }),
    [currentRound?.playerStates, roomResponse?.room.match?.scores, roomSeats],
  );
  const leadingScore = scoreCards.reduce(
    (highest, score) => (score.totalScore > highest ? score.totalScore : highest),
    Number.NEGATIVE_INFINITY,
  );

  useEffect(() => {
    if (!roomResponse) {
      return;
    }

    if (roomResponse.room.status === "IN_PROGRESS" && roomResponse.room.seats.length >= 2) {
      setError(null);
    }
  }, [roomResponse]);

  useEffect(() => {
    const currentCardIds = visibleCards.map((card) => card.id);
    const previousCardIds = previousActiveCardIdsRef.current;
    const turnPhase = currentRound?.roundState?.turnPhase;

    if (!isMyTurn || turnPhase === "WAITING_FOR_DRAW") {
      setLastDrawnCardId(null);
      previousActiveCardIdsRef.current = currentCardIds;
      return;
    }

    const newCardIds = currentCardIds.filter((cardId) => !previousCardIds.includes(cardId));

    if (newCardIds.length === 1) {
      setLastDrawnCardId(newCardIds[0] ?? null);
    }

    previousActiveCardIdsRef.current = currentCardIds;
  }, [currentRound?.roundState?.turnPhase, isMyTurn, visibleCards]);

  useEffect(() => {
    if (selectedNaturalCards.length > 0) {
      setTargetMeldRank(null);
      return;
    }

    if (!targetMeldRank) {
      return;
    }

    const stillAvailable = availableMeldTargets.some((meld) => meld.rank === targetMeldRank);

    if (!stillAvailable) {
      setTargetMeldRank(null);
    }
  }, [availableMeldTargets, selectedNaturalCards.length, targetMeldRank]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const savedRoomCode = window.sessionStorage.getItem(SESSION_ROOM_CODE_KEY);
    const savedPlayerId = window.sessionStorage.getItem(SESSION_PLAYER_ID_KEY);

    if (!savedRoomCode || !savedPlayerId) {
      return;
    }

    const normalizedSavedRoomCode = savedRoomCode.toUpperCase();
    const savedSeatPlayerId = savedPlayerId;
    let cancelled = false;

    async function restoreSession() {
      try {
        const response = await fetch(`/api/rooms/${normalizedSavedRoomCode}`, {
          method: "GET",
        });
        const json = (await response.json()) as ApiRoomResponse | { error: string };

        if (!response.ok || "error" in json) {
          throw new Error("error" in json ? json.error : "Unable to restore room.");
        }

        const hasSeat = json.room.seats.some((seat) => seat.playerId === savedSeatPlayerId);

        if (!hasSeat) {
          window.sessionStorage.removeItem(SESSION_ROOM_CODE_KEY);
          window.sessionStorage.removeItem(SESSION_PLAYER_ID_KEY);
          return;
        }

        if (cancelled) {
          return;
        }

        setRoomResponse(json);
        setLocalPlayerId(savedSeatPlayerId);
        setJoinCode(json.room.code);
        setError(null);
      } catch {
        window.sessionStorage.removeItem(SESSION_ROOM_CODE_KEY);
        window.sessionStorage.removeItem(SESSION_PLAYER_ID_KEY);
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (roomResponse?.room.code && localPlayerId) {
      window.sessionStorage.setItem(SESSION_ROOM_CODE_KEY, roomResponse.room.code);
      window.sessionStorage.setItem(SESSION_PLAYER_ID_KEY, localPlayerId);
      return;
    }

    window.sessionStorage.removeItem(SESSION_ROOM_CODE_KEY);
    window.sessionStorage.removeItem(SESSION_PLAYER_ID_KEY);
  }, [localPlayerId, roomResponse?.room.code]);

  useEffect(() => {
    const socket = getSocketClient();

    if (!socket) {
      return undefined;
    }

    setLiveStatus(socket.connected ? "live" : "connecting");

    function handleConnect() {
      setLiveStatus("live");
    }

    function handleDisconnect() {
      setLiveStatus("offline");
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
    };
  }, []);

  useEffect(() => {
    const roomCode = roomResponse?.room.code;
    const socket = getSocketClient();

    if (!roomCode || !socket) {
      return undefined;
    }

    const normalizedRoomCode = roomCode.toUpperCase();

    const refreshRoom = async () => {
      try {
        const response = await fetch(`/api/rooms/${normalizedRoomCode}`, {
          method: "GET",
        });
        const json = (await response.json()) as ApiRoomResponse | { error: string };

        if (!response.ok || "error" in json) {
          throw new Error("error" in json ? json.error : "Unable to load room.");
        }

        setRoomResponse(json);
        setError(null);
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unexpected error.");
      }
    };

    const handleRoomUpdated = (payload: { roomCode: string }) => {
      if (payload.roomCode !== normalizedRoomCode) {
        return;
      }

      void refreshRoom();
    };

    socket.emit("room:subscribe", normalizedRoomCode);
    socket.on("room:updated", handleRoomUpdated);

    return () => {
      socket.emit("room:unsubscribe", normalizedRoomCode);
      socket.off("room:updated", handleRoomUpdated);
    };
  }, [roomResponse?.room.code]);

  useEffect(() => {
    const roomCode = roomResponse?.room.code;

    if (!roomCode || typeof document === "undefined" || typeof window === "undefined") {
      return undefined;
    }

    const normalizedRoomCode = roomCode.toUpperCase();

    const handleForegroundSync = () => {
      const socket = getSocketClient();
      socket?.connect();
      void refreshRoomByCode(normalizedRoomCode);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleForegroundSync();
      }
    };

    window.addEventListener("focus", handleForegroundSync);
    window.addEventListener("pageshow", handleForegroundSync);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", handleForegroundSync);
      window.removeEventListener("pageshow", handleForegroundSync);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [roomResponse?.room.code]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (requestLockRef.current) {
      return;
    }

    await submitJson("/api/rooms", { displayName: createDisplayName }, "create");
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (requestLockRef.current) {
      return;
    }

    await submitJson(
      "/api/rooms/join",
      { displayName: joinDisplayName, code: joinCode.toUpperCase() },
      "join",
    );
  }

  async function handleRefresh() {
    if (!roomResponse?.room.code) {
      return;
    }

    await refreshRoomByCode(roomResponse.room.code);
  }

  async function refreshRoomByCode(roomCode: string) {
    const normalizedRoomCode = roomCode.toUpperCase();

    if (requestLockRef.current) {
      return;
    }

    requestLockRef.current = true;
    setLoadingAction("refresh");
    setError(null);

    try {
      const response = await fetch(`/api/rooms/${normalizedRoomCode}`, {
        method: "GET",
      });
      const json = (await response.json()) as ApiRoomResponse | { error: string };

      if (!response.ok || "error" in json) {
        throw new Error("error" in json ? json.error : "Unable to load room.");
      }

      setRoomResponse(json);
      setSelectedCardIds([]);
      setTargetMeldRank(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unexpected error.");
    } finally {
      setLoadingAction(null);
      requestLockRef.current = false;
    }
  }

  function handleLeaveTable() {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_ROOM_CODE_KEY);
      window.sessionStorage.removeItem(SESSION_PLAYER_ID_KEY);
    }

    setRoomResponse(null);
    setLocalPlayerId(null);
    setJoinCode("");
    setSelectedCardIds([]);
    setTargetMeldRank(null);
    setLastDrawnCardId(null);
    setError(null);
    requestLockRef.current = false;
    setLoadingAction(null);
  }

  async function submitJson(
    path: string,
    body: Record<string, string>,
    action: "create" | "join",
  ) {
    if (requestLockRef.current) {
      return;
    }

    requestLockRef.current = true;
    setLoadingAction(action);
    setError(null);

    try {
      const response = await fetch(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const json = (await response.json()) as ApiRoomResponse | { error: string };

      if (!response.ok || "error" in json) {
        throw new Error("error" in json ? json.error : "Request failed.");
      }

      setRoomResponse(json);
      setJoinCode(json.room.code);
      setLocalPlayerId(json.playerId ?? null);
      setSelectedCardIds([]);
      setTargetMeldRank(null);
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : "Unexpected error.";

      if (
        action === "join" &&
        message === "Room is no longer available to join." &&
        body.code
      ) {
        const recovered = await recoverJoinState(body.code);

        if (recovered) {
          return;
        }
      }

      setError(message);
    } finally {
      setLoadingAction(null);
      requestLockRef.current = false;
    }
  }

  async function submitAction(
    path: string,
    body: Record<string, unknown>,
    action: Exclude<LoadingAction, "create" | "join" | "refresh" | null>,
  ) {
    if (requestLockRef.current) {
      return;
    }

    requestLockRef.current = true;
    setLoadingAction(action);
    setError(null);

    try {
      const response = await fetch(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const json = (await response.json()) as ApiRoomResponse | { error: string };

      if (!response.ok || "error" in json) {
        throw new Error("error" in json ? json.error : "Action failed.");
      }

      setRoomResponse(json);
      setLastDrawnCardId(action === "draw" ? json.draw?.card?.id ?? null : null);
      setSelectedCardIds([]);
      setTargetMeldRank(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unexpected error.");
    } finally {
      setLoadingAction(null);
      requestLockRef.current = false;
    }
  }

  async function handleDraw() {
    if (!roomResponse?.room.code || !perspectiveSeat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/draw`,
      { playerId: perspectiveSeat.playerId, source: "deck" },
      "draw",
    );
  }

  async function handlePickupDiscard() {
    if (!roomResponse?.room.code || !perspectiveSeat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/draw`,
      { playerId: perspectiveSeat.playerId, source: "discard" },
      "pickup",
    );
  }

  async function handleMeld() {
    if (!roomResponse?.room.code || !perspectiveSeat || selectedCardIds.length === 0) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/meld`,
      {
        playerId: perspectiveSeat.playerId,
        cardIds: selectedCardIds,
        ...(resolvedTargetMeldRank ? { targetRank: resolvedTargetMeldRank } : {}),
      },
      "meld",
    );
  }

  async function handleDiscard() {
    if (!roomResponse?.room.code || !perspectiveSeat || selectedCardIds.length !== 1) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/discard`,
      { playerId: perspectiveSeat.playerId, cardId: selectedCardIds[0] },
      "discard",
    );
  }

  async function handleUndoMeld() {
    if (!roomResponse?.room.code || !perspectiveSeat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/meld/undo`,
      { playerId: perspectiveSeat.playerId },
      "undo",
    );
  }

  async function handleSeedPickupScenario() {
    if (!roomResponse?.room.code) {
      return;
    }

    await submitAction(`/api/rooms/${roomResponse.room.code}/dev/pickup-scenario`, {}, "seed");
  }

  function toggleCard(cardId: string) {
    setSelectedCardIds((current) =>
      current.includes(cardId)
        ? current.filter((existingId) => existingId !== cardId)
        : [...current, cardId],
    );
  }

  async function recoverJoinState(roomCode: string) {
    try {
      const response = await fetch(`/api/rooms/${roomCode.toUpperCase()}`, {
        method: "GET",
      });
      const json = (await response.json()) as ApiRoomResponse | { error: string };

      if (!response.ok || "error" in json) {
        return false;
      }

      if (json.room.status === "IN_PROGRESS" && json.room.seats.length >= 2) {
        setRoomResponse(json);
        setError(null);
        return true;
      }
    } catch {
      return false;
    }

    return false;
  }

  return (
    <section className="mx-auto grid max-w-7xl gap-6 xl:grid-cols-[320px_1fr]">
      <aside
        className={`wood-panel rounded-[2rem] p-6 backdrop-blur ${
          roomResponse ? "order-2 xl:order-1" : "order-1"
        }`}
      >
        <div className="table-panel rounded-[1.5rem] bg-[linear-gradient(180deg,rgba(26,62,46,0.55),rgba(9,21,16,0.3))] p-5">
          <p className="text-xs uppercase tracking-[0.3em] text-brass">Hand and Foot</p>
          <h1 className="mt-3 text-4xl font-semibold text-cream">Digital Table</h1>
          <p className="mt-3 text-sm leading-6 text-cream/75">
            Each browser tab acts like one seat. Create or join a room, then play from a
            real board instead of raw API commands.
          </p>
        </div>

        <div className="mt-5 grid gap-4">
          <label className="grid gap-2 text-sm text-cream/85">
            Create as
            <input
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base text-cream outline-none placeholder:text-cream/35"
              placeholder="Player 1"
              value={createDisplayName}
              onChange={(event) => setCreateDisplayName(event.target.value)}
            />
          </label>

          <form className="grid gap-3" onSubmit={handleCreate}>
            <ActionButton disabled={!createDisplayName.trim() || loadingAction !== null} tone="primary" type="submit">
              {loadingAction === "create" ? "Creating..." : "Create Room"}
            </ActionButton>
          </form>

          <form className="grid gap-3" onSubmit={handleJoin}>
            <label className="grid gap-2 text-sm text-cream/85">
              Join as
              <input
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base text-cream outline-none placeholder:text-cream/35"
                placeholder="Player 2"
                value={joinDisplayName}
                onChange={(event) => setJoinDisplayName(event.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm text-cream/85">
              Room code
              <input
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 uppercase text-base text-cream outline-none placeholder:text-cream/35"
                placeholder="VZPLZL"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              />
            </label>
            <ActionButton
              disabled={!joinDisplayName.trim() || !joinCode.trim() || loadingAction !== null}
              tone="secondary"
              type="submit"
            >
              {loadingAction === "join" ? "Joining..." : "Join Room"}
            </ActionButton>
          </form>

          <ActionButton
            disabled={!roomResponse?.room.code || loadingAction !== null}
            tone="ghost"
            onClick={handleRefresh}
            type="button"
          >
            {loadingAction === "refresh" ? "Refreshing..." : "Refresh Table"}
          </ActionButton>
        </div>

        <div className="mt-5 grid gap-3">
          <SidebarMetric label="Room" value={roomResponse?.room.code ?? "Not connected"} />
          <SidebarMetric
            label="Seat"
            value={perspectiveSeat ? `${perspectiveSeat.displayName} (${perspectiveSeat.seatIndex})` : "Spectator"}
          />
          <SidebarMetric label="Live Sync" value={toTitleWords(liveStatus)} />
          <SidebarMetric
            label="Last Result"
            value={latestStatus ? toTitleWords(latestStatus) : "No actions yet"}
          />
        </div>

        <div className="mt-5 rounded-[1.4rem] border border-white/10 bg-white/[0.035] p-4">
          <div className="flex items-center justify-between">
            <div className="text-[11px] uppercase tracking-[0.2em] text-brass/85">Tools</div>
            <button
              type="button"
              onClick={handleSeedPickupScenario}
              disabled={!roomResponse?.room.code || loadingAction !== null}
              className="text-xs uppercase tracking-[0.2em] text-cream/60 transition hover:text-cream disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loadingAction === "seed" ? "Seeding..." : "Seed Pickup Test"}
            </button>
          </div>
          <p className="mt-3 text-sm leading-6 text-cream/64">
            Developer helpers live here so the gameplay area can stay focused on play.
          </p>
        </div>

        {error ? (
          <p className="mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {error}
          </p>
        ) : null}
      </aside>

      <div className={`grid gap-6 ${roomResponse ? "order-1 xl:order-2" : "order-2 xl:order-2"}`}>
        {!roomResponse ? (
          <section className="table-panel rounded-[2rem] border-dashed px-8 py-14 text-center">
            <p className="text-sm uppercase tracking-[0.3em] text-brass">Table Ready</p>
            <h2 className="mt-4 text-3xl font-semibold text-cream">Open a room to deal the cards.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-cream/70">
              Once you create or join a room, this area becomes the live game table with your
              hand, your foot, the shared melds, the piles, and the turn controls.
            </p>
          </section>
        ) : !currentRound ? (
          <section className="table-panel rounded-[2rem] border-dashed px-8 py-14 text-center">
            <p className="text-sm uppercase tracking-[0.3em] text-brass">Waiting For Player 2</p>
            <h2 className="mt-4 text-3xl font-semibold text-cream">Room {roomResponse.room.code} is open.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-cream/70">
              The table will populate as soon as a second player joins and the first round is dealt.
            </p>
            <p className="mt-5 text-sm text-cream/60">
              Current seats: {roomResponse.room.seats.length} of 2
            </p>
          </section>
        ) : !perspectiveSeat || !localPlayerState || !localPlayerZone ? (
          <section className="table-panel rounded-[2rem] border-dashed px-8 py-14 text-center">
            <p className="text-sm uppercase tracking-[0.3em] text-brass">Loading Seat</p>
            <h2 className="mt-4 text-3xl font-semibold text-cream">The room exists, but this view has not attached to a player seat yet.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-cream/70">
              Try refreshing the table. If this is a second-player tab, make sure you joined with your own player name.
            </p>
          </section>
        ) : (
          <>
            <section className="table-panel rounded-[2rem] p-5 backdrop-blur">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-[11px] uppercase tracking-[0.3em] text-brass/85">Room {roomResponse.room.code}</p>
                    <button
                      className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-cream/72 transition hover:border-brass/35 hover:text-cream"
                      onClick={handleLeaveTable}
                      type="button"
                    >
                      Leave Table
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span
                      className={`rounded-full px-4 py-2 text-sm font-semibold uppercase tracking-[0.22em] ${
                        isMyTurn
                          ? "bg-brass text-ink shadow-[0_0_22px_rgba(200,169,107,0.3)]"
                          : "bg-white/8 text-cream/72"
                      }`}
                    >
                      {isMyTurn ? "Your Turn" : `${activeSeat?.displayName ?? "Opponent"} Playing`}
                    </span>
                    <span className="text-xs uppercase tracking-[0.22em] text-cream/45">
                      {toTitleWords(currentRound.roundState?.turnPhase ?? "unknown")}
                    </span>
                  </div>
                  <h2 className="mt-4 text-4xl font-semibold text-cream md:text-5xl">
                    {isMyTurn ? "Play your turn." : "Table is live."}
                  </h2>
                  <p className="mt-3 max-w-3xl text-sm leading-6 text-cream/72">{actionNotice}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <TableStat label="Round" value={String(currentRound.roundNumber)} />
                  <TableStat label="Threshold" value={String(currentRound.openingThreshold)} />
                  <TableStat label="Score This Round" value={String(localPlayerState.roundScoreDelta)} />
                  <TableStat label="Live Sync" value={toTitleWords(liveStatus)} />
                </div>
              </div>

              <div className="mt-5 rounded-[1.45rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.015))] px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[11px] uppercase tracking-[0.24em] text-brass/84">Scoreboard</div>
                  <div className="text-xs uppercase tracking-[0.18em] text-cream/42">Match Total</div>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {scoreCards.map((score) => {
                    const isLeader = score.totalScore === leadingScore && scoreCards.length > 0;

                    return (
                      <div
                        key={score.playerId}
                        className={`rounded-[1.15rem] border px-4 py-3 transition ${
                          isLeader
                            ? "border-brass/45 bg-[linear-gradient(180deg,rgba(200,169,107,0.14),rgba(255,255,255,0.03))] shadow-[0_0_18px_rgba(200,169,107,0.1)]"
                            : "border-white/8 bg-white/[0.03]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[10px] uppercase tracking-[0.22em] text-brass/78">
                              {score.name}
                            </div>
                            <div className="mt-1 text-xs uppercase tracking-[0.18em] text-cream/48">
                              {score.status}
                            </div>
                            <div className="mt-2 text-2xl font-semibold leading-none text-cream">
                              {score.totalScore}
                            </div>
                          </div>
                          {isLeader ? (
                            <div className="rounded-full bg-brass/18 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-brass">
                              Leading
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="grid gap-6">
                <section className="felt-table rounded-[2.25rem] border border-white/10 p-5">
                  <div className="grid gap-5">
                      <div className="grid gap-4 lg:grid-cols-2">
                        <MeldArea
                          title={perspectiveSeat.displayName}
                          subtitle={localPlayerStatus(localPlayerState)}
                          melds={localPlayerZone.melds}
                          redBooks={localPlayerZone.redBooks}
                          highlight={activeSeatIndex === perspectiveSeat.seatIndex}
                        />
                        <MeldArea
                          title={opponentSeat?.displayName ?? "Opponent"}
                          subtitle={localPlayerStatus(opponentPlayerState)}
                          melds={opponentPlayerZone?.melds ?? []}
                          redBooks={opponentPlayerZone?.redBooks ?? []}
                          highlight={activeSeatIndex === opponentSeat?.seatIndex}
                        />
                      </div>

                      <div className="grid gap-4 sm:grid-cols-[0.9fr_1.35fr]">
                        <DrawPileStack
                          count={currentRound.roundState?.drawPileCount ?? 0}
                          disabled={!canDraw || loadingAction !== null}
                          isDrawing={loadingAction === "draw"}
                          onClick={handleDraw}
                        />
                        <DiscardPileStack
                          count={currentRound.roundState?.discardPileCount ?? 0}
                          cards={currentRound.roundState?.discardPreview ?? []}
                          disabled={!canPickupDiscard || loadingAction !== null}
                          isPickingUp={loadingAction === "pickup"}
                          isPickupLegal={canPickupDiscard}
                          onClick={handlePickupDiscard}
                        />
                      </div>
                  </div>
                </section>

                <section className="table-panel rounded-[2rem] p-5 backdrop-blur shadow-[0_18px_42px_rgba(0,0,0,0.35)]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-3xl font-semibold text-cream">{perspectiveSeat.displayName}</h3>
                      {isMyTurn ? <StatusPill active>Your Turn</StatusPill> : null}
                      <div className="flex flex-wrap gap-2">
                        <ActionButton compact disabled={!canMeld || loadingAction !== null} tone="secondary" onClick={handleMeld} type="button">
                          {loadingAction === "meld" ? "Playing..." : "Play Selected Meld"}
                        </ActionButton>
                        <ActionButton compact disabled={!canUndoMeld || loadingAction !== null} tone="ghost" onClick={handleUndoMeld} type="button">
                          {loadingAction === "undo" ? "Undoing..." : "Undo Last Meld"}
                        </ActionButton>
                        <ActionButton compact disabled={!canDiscard || loadingAction !== null} tone="ghost" onClick={handleDiscard} type="button">
                          {loadingAction === "discard" ? "Discarding..." : "Discard Selected Card"}
                        </ActionButton>
                      </div>
                      {localPlayerIsFloating ? (
                        <div className="text-sm text-cream/62">Floating</div>
                      ) : localPlayerState.activeStack === "FOOT" ? (
                        <div className="text-sm text-cream/62">Foot active</div>
                      ) : null}
                    </div>

                    {localPlayerState.footCount > 0 ? (
                      <div className="rounded-[1.2rem] border border-white/10 bg-white/5 px-3 py-2">
                        <div className="flex items-center gap-3">
                          <FaceDownCard compact label="Foot" count={localPlayerState.footCount} />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {availableMeldTargets.length > 0 ? (
                    <div className="mt-4 flex flex-col gap-2 rounded-[1.2rem] border border-white/10 bg-white/[0.04] px-4 py-3">
                      <div className="text-[11px] uppercase tracking-[0.2em] text-brass/80">
                        Add To Meld
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {availableMeldTargets.map((meld) => {
                          const isSelectedTarget = resolvedTargetMeldRank === meld.rank;
                          const isLockedByNaturals =
                            inferredTargetMeldRank === meld.rank && selectedNaturalCards.length > 0;

                          return (
                            <button
                              key={meld.rank}
                              className={`rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                                isSelectedTarget
                                  ? "border-brass/70 bg-brass text-ink"
                                  : "border-white/12 bg-black/10 text-cream/72 hover:border-brass/35 hover:text-cream"
                              } ${isLockedByNaturals ? "cursor-default" : ""}`}
                              disabled={isLockedByNaturals}
                              onClick={() => setTargetMeldRank((current) => (current === meld.rank ? null : meld.rank))}
                              type="button"
                            >
                              {meld.rank}
                              {meld.wildCount > 0 ? ` (${meld.wildCount} wild)` : ""}
                            </button>
                          );
                        })}
                      </div>
                      <div className="text-xs text-cream/50">
                        {wildOnlySelection
                          ? resolvedTargetMeldRank
                            ? `Wild cards will be added to the ${resolvedTargetMeldRank} meld.`
                            : "Select a meld before adding only wild cards."
                          : inferredTargetMeldRank
                            ? `Selected naturals will play to the ${inferredTargetMeldRank} meld if it exists, or start that rank if it does not.`
                            : "Choose a target meld only when you want to add wild cards without naturals."}
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-5 rounded-[1.75rem] border border-brass/18 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] px-4 py-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div className="text-[11px] uppercase tracking-[0.24em] text-brass/85">Active Hand</div>
                      <div className="text-xs text-cream/45">{sortedVisibleCards.length} cards visible</div>
                    </div>
                    <div className="overflow-x-auto overflow-y-visible pb-2">
                    {sortedVisibleCards.length > 0 ? (
                      <div className="flex min-w-max items-end px-1 py-2">
                        {sortedVisibleCards.map((card, index) => {
                          const isSelected = selectedCardIds.includes(card.id);

                          return (
                            <div
                              key={card.id}
                              className={index === 0 ? "" : "-ml-10 sm:-ml-12"}
                              style={{ zIndex: index + 1 }}
                            >
                              <HandCard
                                card={card}
                                isNewlyDrawn={card.id === lastDrawnCardId}
                                isSelected={isSelected}
                                onClick={() => toggleCard(card.id)}
                              />
                            </div>
                          );
                        })}
                      </div>
                      ) : (
                        <div className="w-full rounded-[1.5rem] border border-dashed border-white/15 px-5 py-8 text-center text-sm text-cream/60">
                          {localPlayerIsFloating
                            ? "Floating with no cards in hand. When your turn returns, draw and try to complete a red book."
                            : "No visible cards in the active stack right now."}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
            </section>
          </>
        )}
      </div>
    </section>
  );
}

function MeldArea({
  title,
  subtitle,
  melds,
  redBooks,
  highlight,
}: {
  title: string;
  subtitle: string;
  melds: MeldSnapshot[];
  redBooks: string[];
  highlight: boolean;
}) {
  return (
    <section
      className={`rounded-[1.75rem] border p-4 ${
        highlight
          ? "border-brass/60 bg-[linear-gradient(180deg,rgba(200,169,107,0.12),rgba(0,0,0,0.16))] shadow-[0_0_26px_rgba(200,169,107,0.14)]"
          : "border-white/10 bg-black/20"
      }`}
    >
      <div className="flex items-center gap-3 text-sm">
        <div className="text-[11px] uppercase tracking-[0.2em] text-brass/88">{title}</div>
        <div className="text-cream/62">Melds</div>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {melds.length > 0 ? (
          melds.map((meld) => (
            <div
              key={`${title}-${meld.rank}-${meld.cardIds.join("-")}`}
              className="rounded-[1.25rem] border border-white/10 bg-white/5 px-4 py-3"
            >
              <div className="flex items-center justify-end">
                {meld.isRedBook ? (
                  <div className="rounded-full bg-brass/20 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-brass">
                    Red Book
                  </div>
                ) : null}
              </div>
              <div className={meld.isRedBook ? "mt-3" : ""}>
                <MeldCardStack cards={meld.cards ?? []} rank={meld.rank} />
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-[1.25rem] border border-dashed border-white/10 px-4 py-6 text-sm text-cream/60">
            No melds on the table yet.
          </div>
        )}
      </div>
    </section>
  );
}

function ActionButton({
  children,
  compact = false,
  disabled,
  onClick,
  tone,
  type,
}: {
  children: ReactNode;
  compact?: boolean;
  disabled: boolean;
  onClick?: () => void;
  tone: "primary" | "secondary" | "ghost";
  type: "button" | "submit";
}) {
  const className =
    tone === "primary"
      ? "bg-brass text-ink"
      : tone === "secondary"
        ? "border border-brass/40 bg-felt/55 text-cream"
        : "border border-white/15 bg-white/5 text-cream";

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
        compact ? "px-3 py-2 text-sm" : "px-4 py-3"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function TableStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.2rem] border border-white/8 bg-white/[0.035] px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.22em] text-brass/78">{label}</div>
      <div className="mt-2 text-base font-semibold text-cream/88">{value}</div>
    </div>
  );
}

function SidebarMetric({
  label,
  value,
  compact = false,
}: {
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.035] px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.22em] text-brass/78">{label}</div>
      <div className={`mt-2 ${compact ? "text-sm leading-6" : "text-base"} font-medium text-cream/86`}>
        {value}
      </div>
    </div>
  );
}

function StatusPill({ children, active }: { children: ReactNode; active: boolean }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
        active ? "bg-brass text-ink" : "bg-white/10 text-cream/70"
      }`}
    >
      {children}
    </span>
  );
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

function localPlayerStatus(
  playerState: PlayerStateSnapshot | null,
) {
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

function toTitleWords(value: string) {
  return value
    .split(/[_\s]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function suitGlyph(suit: GameCardSnapshot["suit"]) {
  const glyphs: Record<GameCardSnapshot["suit"], string> = {
    CLUBS: "♣",
    DIAMONDS: "♦",
    HEARTS: "♥",
    SPADES: "♠",
    JOKER: "★",
  };

  return glyphs[suit];
}
