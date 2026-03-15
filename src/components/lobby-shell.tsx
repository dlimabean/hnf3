"use client";

import type { ReactNode } from "react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { getSocketClient } from "@/lib/socket-client";

type GameCardSnapshot = {
  id: string;
  rank: string;
  suit: string;
  isWild: boolean;
  deckIndex: number;
  pointValue: number;
};

type MeldSnapshot = {
  rank: string;
  cardIds: string[];
  isRedBook: boolean;
  wildCount: number;
  naturalCount: number;
};

type PlayerZoneSnapshot = {
  melds: MeldSnapshot[];
  redBooks: string[];
  footCards: GameCardSnapshot[];
  handCards: GameCardSnapshot[];
  hasOpened: boolean;
  openingPointsThisTurn: number;
  hasPickedUpDiscardThisTurn: boolean;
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
};

type LoadingAction =
  | "create"
  | "join"
  | "refresh"
  | "seed"
  | "draw"
  | "pickup"
  | "meld"
  | "discard"
  | null;

type SeatSnapshot = ApiRoomResponse["room"]["seats"][number];
type MatchSnapshot = NonNullable<ApiRoomResponse["room"]["match"]>;
type RoundSnapshot = MatchSnapshot["rounds"][number];
type PlayerStateSnapshot = RoundSnapshot["playerStates"][number];

export function LobbyShell() {
  const [createDisplayName, setCreateDisplayName] = useState("");
  const [joinDisplayName, setJoinDisplayName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [roomResponse, setRoomResponse] = useState<ApiRoomResponse | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [liveStatus, setLiveStatus] = useState<"offline" | "connecting" | "live">("offline");
  const requestLockRef = useRef(false);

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
  const selectedCards = visibleCards.filter((card) => selectedCardIds.includes(card.id));
  const selectedPoints = selectedCards.reduce((sum, card) => sum + card.pointValue, 0);
  const openingThreshold = currentRound?.openingThreshold ?? 0;
  const openingPointsSoFar = localPlayerZone?.openingPointsThisTurn ?? 0;
  const openingPointsAfterSelection =
    localPlayerState?.hasOpened ? openingPointsSoFar : openingPointsSoFar + selectedPoints;
  const canDraw = isMyTurn && currentRound?.roundState?.turnPhase === "WAITING_FOR_DRAW";
  const canPickupDiscard =
    canDraw &&
    (currentRound?.roundState?.discardPileCount ?? 0) >= 5 &&
    localPlayerState?.activeStack === "HAND";
  const canMeld =
    isMyTurn &&
    currentRound?.roundState?.turnPhase !== "WAITING_FOR_DRAW" &&
    selectedCardIds.length > 0;
  const canDiscard =
    isMyTurn &&
    currentRound?.roundState?.turnPhase !== "WAITING_FOR_DRAW" &&
    selectedCardIds.length === 1;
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
    canPickupDiscard,
    localPlayerIsFloating,
  });
  const scoreCards = useMemo(
    () =>
      (roomResponse?.room.match?.scores ?? []).map((score) => {
        const seat = roomSeats.find((candidate) => candidate.playerId === score.playerId);
        return {
          playerId: score.playerId,
          name: seat?.displayName ?? score.playerId,
          totalScore: score.totalScore,
        };
      }),
    [roomResponse?.room.match?.scores, roomSeats],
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

    if (requestLockRef.current) {
      return;
    }

    requestLockRef.current = true;
    setLoadingAction("refresh");
    setError(null);

    try {
      const response = await fetch(`/api/rooms/${roomResponse.room.code}`, {
        method: "GET",
      });
      const json = (await response.json()) as ApiRoomResponse | { error: string };

      if (!response.ok || "error" in json) {
        throw new Error("error" in json ? json.error : "Unable to load room.");
      }

      setRoomResponse(json);
      setSelectedCardIds([]);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unexpected error.");
    } finally {
      setLoadingAction(null);
      requestLockRef.current = false;
    }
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
      setSelectedCardIds([]);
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
      { playerId: perspectiveSeat.playerId, cardIds: selectedCardIds },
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
      <aside className="rounded-[2rem] border border-white/10 bg-black/25 p-6 shadow-card backdrop-blur">
        <div className="rounded-[1.5rem] border border-brass/25 bg-felt/30 p-5">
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

        {error ? (
          <p className="mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {error}
          </p>
        ) : null}
      </aside>

      <div className="grid gap-6">
        {!roomResponse || !currentRound || !perspectiveSeat || !localPlayerState || !localPlayerZone ? (
          <section className="rounded-[2rem] border border-dashed border-white/15 bg-black/20 px-8 py-14 text-center shadow-card">
            <p className="text-sm uppercase tracking-[0.3em] text-brass">Table Ready</p>
            <h2 className="mt-4 text-3xl font-semibold text-cream">Open a room to deal the cards.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-cream/70">
              Once you create or join a room, this area becomes the live game table with your
              hand, your foot, the shared melds, the piles, and the turn controls.
            </p>
          </section>
        ) : (
          <>
            <section className="rounded-[2rem] border border-white/10 bg-black/25 p-5 shadow-card backdrop-blur">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-brass">Room {roomResponse.room.code}</p>
                  <h2 className="mt-2 text-3xl font-semibold text-cream">
                    {isMyTurn ? "Your turn" : `${activeSeat?.displayName ?? "Opponent"} is up`}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-cream/75">{actionNotice}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <TableStat label="Round" value={String(currentRound.roundNumber)} />
                  <TableStat label="Threshold" value={String(currentRound.openingThreshold)} />
                  <TableStat label="Phase" value={toTitleWords(currentRound.roundState?.turnPhase ?? "unknown")} />
                  <TableStat label="Score This Round" value={String(localPlayerState.roundScoreDelta)} />
                </div>
              </div>
            </section>

            <section className="grid gap-6 2xl:grid-cols-[1fr_320px]">
              <div className="grid gap-6">
                <OpponentPanel
                  seat={opponentSeat}
                  playerState={opponentPlayerState}
                  playerZone={opponentPlayerZone}
                  isActive={activeSeatIndex === opponentSeat?.seatIndex}
                />

                <section className="rounded-[2.25rem] border border-white/10 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.06),transparent_22%),linear-gradient(180deg,rgba(15,81,50,0.98),rgba(11,42,29,0.98))] p-5 shadow-card">
                  <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
                    <div className="grid gap-5">
                      <div className="grid gap-4 sm:grid-cols-3">
                        <PileCard
                          label="Draw Pile"
                          value={`${currentRound.roundState?.drawPileCount ?? 0} cards`}
                          accent="brass"
                        />
                        <PileCard
                          label="Discard Pile"
                          value={`${currentRound.roundState?.discardPileCount ?? 0} cards`}
                          accent="cream"
                        >
                          <DiscardPreview cards={currentRound.roundState?.discardPreview ?? []} />
                        </PileCard>
                        <PileCard
                          label="Your Foot"
                          value={`${localPlayerState.footCount} cards`}
                          accent={localPlayerState.activeStack === "FOOT" ? "brass" : "muted"}
                          detail={
                            localPlayerState.activeStack === "FOOT"
                              ? "Foot is active"
                              : localPlayerState.footCount > 0
                                ? "Face-down reserve"
                                : "Empty"
                          }
                        />
                      </div>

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
                    </div>

                    <aside className="grid gap-4">
                      <section className="rounded-[1.5rem] border border-white/10 bg-black/25 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-xs uppercase tracking-[0.2em] text-brass">Controls</div>
                            <div className="mt-1 text-sm text-cream/70">
                              {isMyTurn ? "Playable actions enabled" : "Waiting for your turn"}
                            </div>
                          </div>
                          <StatusPill active={isMyTurn}>{isMyTurn ? "Live" : "Standby"}</StatusPill>
                        </div>

                        <div className="mt-4 grid gap-3">
                          <ActionButton disabled={!canDraw || loadingAction !== null} tone="primary" onClick={handleDraw} type="button">
                            {loadingAction === "draw" ? "Drawing..." : "Draw From Deck"}
                          </ActionButton>
                          <ActionButton disabled={!canPickupDiscard || loadingAction !== null} tone="secondary" onClick={handlePickupDiscard} type="button">
                            {loadingAction === "pickup" ? "Picking Up..." : "Pick Up Discard"}
                          </ActionButton>
                          <ActionButton disabled={!canMeld || loadingAction !== null} tone="secondary" onClick={handleMeld} type="button">
                            {loadingAction === "meld" ? "Playing..." : "Play Selected Meld"}
                          </ActionButton>
                          <ActionButton disabled={!canDiscard || loadingAction !== null} tone="ghost" onClick={handleDiscard} type="button">
                            {loadingAction === "discard" ? "Discarding..." : "Discard Selected Card"}
                          </ActionButton>
                        </div>
                      </section>

                      <section className="rounded-[1.5rem] border border-white/10 bg-black/25 p-4">
                        <div className="text-xs uppercase tracking-[0.2em] text-brass">Turn Readout</div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
                          <SidebarMetric
                            label="Selected"
                            value={
                              selectedCardIds.length > 0
                                ? `${selectedCardIds.length} cards / ${selectedPoints} pts`
                                : "No cards"
                            }
                          />
                          <SidebarMetric label="Open This Turn" value={`${openingPointsSoFar} / ${openingThreshold}`} />
                          <SidebarMetric label="Discard Rule" value={discardPickupStatus} compact />
                        </div>
                        <p className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-cream/75">
                          {actionNotice}
                        </p>
                      </section>

                      <section className="rounded-[1.5rem] border border-white/10 bg-black/25 p-4">
                        <div className="flex items-center justify-between">
                          <div className="text-xs uppercase tracking-[0.2em] text-brass">Scores</div>
                          <button
                            type="button"
                            onClick={handleSeedPickupScenario}
                            disabled={loadingAction !== null}
                            className="text-xs uppercase tracking-[0.2em] text-cream/60 transition hover:text-cream disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {loadingAction === "seed" ? "Seeding..." : "Seed Pickup Test"}
                          </button>
                        </div>
                        <div className="mt-3 grid gap-2">
                          {scoreCards.map((score) => (
                            <div
                              key={score.playerId}
                              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-cream/80"
                            >
                              <span>{score.name}</span>
                              <span className="font-semibold text-cream">{score.totalScore}</span>
                            </div>
                          ))}
                        </div>
                      </section>
                    </aside>
                  </div>
                </section>

                <section className="rounded-[2rem] border border-white/10 bg-black/25 p-5 shadow-card backdrop-blur">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-brass">Your Cards</div>
                      <h3 className="mt-2 text-2xl font-semibold text-cream">{perspectiveSeat.displayName}</h3>
                      <p className="mt-1 text-sm text-cream/70">
                        {localPlayerIsFloating
                          ? "Floating. You have no cards in hand or foot and will draw on a later turn."
                          : localPlayerState.activeStack === "FOOT"
                            ? "Your foot is now active."
                            : "Select cards to meld or a single card to discard."}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusPill active={isMyTurn}>{isMyTurn ? "Your Turn" : "Waiting"}</StatusPill>
                      <StatusPill active={localPlayerState.hasOpened}>
                        {localPlayerState.hasOpened ? "Opened" : "Not Opened"}
                      </StatusPill>
                      <StatusPill active={localPlayerState.hasRedBook}>
                        {localPlayerState.hasRedBook ? "Red Book Ready" : "No Red Book"}
                      </StatusPill>
                    </div>
                  </div>

                  {localPlayerState.activeStack !== "FOOT" && localPlayerState.footCount > 0 ? (
                    <div className="mt-5 flex items-center gap-4 rounded-[1.5rem] border border-white/10 bg-white/5 px-5 py-4">
                      <FaceDownCard label="Foot" count={localPlayerState.footCount} />
                      <p className="text-sm text-cream/70">
                        Your foot stays face-down until your hand is empty.
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-5 flex flex-wrap gap-3">
                    {visibleCards.length > 0 ? (
                      visibleCards.map((card) => (
                        <HandCard
                          key={card.id}
                          card={card}
                          isSelected={selectedCardIds.includes(card.id)}
                          onClick={() => toggleCard(card.id)}
                        />
                      ))
                    ) : (
                      <div className="w-full rounded-[1.5rem] border border-dashed border-white/15 px-5 py-8 text-center text-sm text-cream/60">
                        {localPlayerIsFloating
                          ? "Floating with no cards in hand. When your turn returns, draw and try to complete a red book."
                          : "No visible cards in the active stack right now."}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </section>
          </>
        )}
      </div>
    </section>
  );
}

function OpponentPanel({
  seat,
  playerState,
  playerZone,
  isActive,
}: {
  seat: SeatSnapshot | null;
  playerState: PlayerStateSnapshot | null;
  playerZone: PlayerZoneSnapshot | null;
  isActive: boolean;
}) {
  if (!seat || !playerState) {
    return (
      <section className="rounded-[2rem] border border-white/10 bg-black/20 p-5 shadow-card">
        <div className="text-sm text-cream/70">Waiting for opponent...</div>
      </section>
    );
  }

  const isFloating = !playerState.hasRedBook && playerState.handCount === 0 && playerState.footCount === 0;

  return (
    <section className="rounded-[2rem] border border-white/10 bg-black/20 p-5 shadow-card">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-brass">Opponent</div>
          <h3 className="mt-2 text-2xl font-semibold text-cream">{seat.displayName}</h3>
          <p className="mt-2 text-sm text-cream/70">
            {isFloating
              ? "Floating and waiting to draw into a red book."
              : playerState.activeStack === "FOOT"
                ? "Playing from foot."
                : "Still working from hand."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <StatusPill active={isActive}>{isActive ? "Active Turn" : "Waiting"}</StatusPill>
          <StatusPill active={playerState.hasOpened}>{playerState.hasOpened ? "Opened" : "Closed"}</StatusPill>
          <StatusPill active={playerState.hasRedBook}>{playerState.hasRedBook ? "Red Book" : "No Red Book"}</StatusPill>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <TableStat label="Hand" value={String(playerState.handCount)} />
        <TableStat label="Foot" value={String(playerState.footCount)} />
        <TableStat label="Round Score" value={String(playerState.roundScoreDelta)} />
        <TableStat label="Melds" value={String(playerZone?.melds.length ?? 0)} />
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
        highlight ? "border-brass/50 bg-black/25" : "border-white/10 bg-black/20"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-brass">{title}</div>
          <div className="mt-1 text-sm text-cream/70">{subtitle}</div>
        </div>
        <div className="text-xs text-cream/60">{redBooks.length} red books</div>
      </div>

      <div className="mt-4 grid gap-3">
        {melds.length > 0 ? (
          melds.map((meld) => (
            <div
              key={`${title}-${meld.rank}-${meld.cardIds.join("-")}`}
              className="rounded-[1.25rem] border border-white/10 bg-white/5 px-4 py-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-lg font-semibold text-cream">
                  {meld.rank}s {meld.isRedBook ? "Book" : "Meld"}
                </div>
                <div className="text-xs uppercase tracking-[0.2em] text-brass">
                  {meld.cardIds.length} cards
                </div>
              </div>
              <div className="mt-2 text-sm text-cream/70">
                Naturals {meld.naturalCount} | Wilds {meld.wildCount}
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

function PileCard({
  label,
  value,
  detail,
  children,
  accent,
}: {
  label: string;
  value: string;
  detail?: string;
  children?: ReactNode;
  accent: "brass" | "cream" | "muted";
}) {
  const accentClass =
    accent === "brass"
      ? "border-brass/40 bg-black/25"
      : accent === "cream"
        ? "border-white/20 bg-black/20"
        : "border-white/10 bg-black/15";

  return (
    <div className={`rounded-[1.5rem] border px-4 py-5 ${accentClass}`}>
      <div className="text-xs uppercase tracking-[0.2em] text-brass">{label}</div>
      <div className="mt-3 text-2xl font-semibold text-cream">{value}</div>
      {detail ? <div className="mt-2 text-sm text-cream/65">{detail}</div> : null}
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}

function DiscardPreview({ cards }: { cards: GameCardSnapshot[] }) {
  if (cards.length === 0) {
    return <div className="text-sm text-cream/60">Empty</div>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {cards.map((card, index) => {
        const isTopCard = index === cards.length - 1;

        return (
          <div
            key={card.id}
            className={`min-w-[72px] rounded-xl border px-2 py-2 text-left ${
              isTopCard ? "border-brass/60 bg-brass/10" : "border-white/10 bg-black/20"
            }`}
          >
            <div className={`text-base font-semibold ${cardColor(card)}`}>{card.rank}</div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-cream/70">
              {toTitleCase(card.suit)}
            </div>
            <div className="mt-1 text-[10px] text-cream/55">
              {isTopCard ? "Top card" : `${cards.length - index - 1} below top`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FaceDownCard({ label, count }: { label: string; count: number }) {
  return (
    <div className="relative flex h-24 w-20 items-center justify-center rounded-[1.2rem] border border-brass/30 bg-[linear-gradient(145deg,rgba(200,169,107,0.2),rgba(255,255,255,0.04))] shadow-card">
      <div className="absolute inset-2 rounded-[0.9rem] border border-white/10 bg-black/25" />
      <div className="relative text-center">
        <div className="text-xs uppercase tracking-[0.2em] text-brass">{label}</div>
        <div className="mt-1 text-lg font-semibold text-cream">{count}</div>
      </div>
    </div>
  );
}

function HandCard({
  card,
  isSelected,
  onClick,
}: {
  card: GameCardSnapshot;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-[94px] rounded-[1.35rem] border px-3 py-4 text-left shadow-card transition hover:-translate-y-1 ${
        isSelected
          ? "border-brass bg-brass/15"
          : "border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))]"
      }`}
    >
      <div className={`text-2xl font-semibold ${cardColor(card)}`}>{card.rank}</div>
      <div className="mt-1 text-xs uppercase tracking-[0.2em] text-cream/70">
        {toTitleCase(card.suit)}
      </div>
      <div className="mt-6 text-xs text-cream/55">{card.pointValue} pts</div>
    </button>
  );
}

function ActionButton({
  children,
  disabled,
  onClick,
  tone,
  type,
}: {
  children: ReactNode;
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
      className={`rounded-xl px-4 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}

function TableStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.2rem] border border-white/10 bg-white/5 px-4 py-3">
      <div className="text-xs uppercase tracking-[0.2em] text-brass">{label}</div>
      <div className="mt-2 text-lg font-semibold text-cream">{value}</div>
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
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <div className="text-xs uppercase tracking-[0.2em] text-brass">{label}</div>
      <div className={`mt-2 ${compact ? "text-sm leading-6" : "text-base"} font-medium text-cream`}>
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

function formatCardLabel(card: GameCardSnapshot) {
  return `${card.rank} of ${toTitleCase(card.suit)}`;
}

function toTitleCase(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

function toTitleWords(value: string) {
  return value
    .split(/[_\s]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function cardColor(card: GameCardSnapshot) {
  if (card.suit === "HEARTS" || card.suit === "DIAMONDS") {
    return "text-red-200";
  }

  if (card.suit === "JOKER") {
    return "text-brass";
  }

  return "text-cream";
}
