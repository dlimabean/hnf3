"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { GameCardSnapshot } from "@/components/cards/types";
import { LocalHandArea } from "@/components/table/local-hand-area";
import { TableCenter } from "@/components/table/table-center";
import { TableHeader } from "@/components/table/table-header";
import { TableSeatRing } from "@/components/table/table-seat-ring";
import { ActionButton } from "@/components/table/table-ui-primitives";
import {
  useLobbyTableViewModel,
  type ApiRoomResponse,
} from "@/components/table/use-lobby-table-view-model";
import { getSocketClient } from "@/lib/socket-client";

type LoadingAction =
  | "create"
  | "join"
  | "refresh"
  | "seed"
  | "draw"
  | "pickup"
  | "undoPickup"
  | "meld"
  | "undo"
  | "discard"
  | null;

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

  const {
    availableMeldTargets,
    canDiscard,
    canDraw,
    canMeld,
    canPickupDiscard,
    canUndoMeld,
    canUndoPickup,
    currentRound,
    eastSeatView,
    inferredTargetMeldRank,
    isMyTurn,
    localPlayerIsFloating,
    northEastTeamZone,
    resolvedTargetMeldRank,
    scoreCards,
    selectedNaturalCards,
    northSeatView,
    southSeatView,
    southWestTeamZone,
    sortedVisibleCards,
    visibleCards,
    westSeatView,
    wildOnlySelection,
  } = useLobbyTableViewModel({
    roomResponse,
    localPlayerId,
    selectedCardIds,
    targetMeldRank,
  });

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
    const playerId = southSeatView.seat?.playerId ?? localPlayerId;
    const socket = getSocketClient();

    if (!roomCode || !playerId || !socket) {
      return undefined;
    }

    const normalizedRoomCode = roomCode.toUpperCase();
    const subscriptionPayload = {
      roomCode: normalizedRoomCode,
      playerId,
    };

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

    const subscribeToRoom = () => {
      socket.emit("room:subscribe", subscriptionPayload);
    };

    if (socket.connected) {
      subscribeToRoom();
    }

    socket.on("connect", subscribeToRoom);
    socket.on("room:updated", handleRoomUpdated);

    return () => {
      socket.emit("room:unsubscribe", subscriptionPayload);
      socket.off("connect", subscribeToRoom);
      socket.off("room:updated", handleRoomUpdated);
    };
  }, [localPlayerId, roomResponse?.room.code, southSeatView.seat?.playerId]);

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
    if (!roomResponse?.room.code || !southSeatView.seat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/draw`,
      { playerId: southSeatView.seat.playerId, source: "deck" },
      "draw",
    );
  }

  async function handlePickupDiscard() {
    if (!roomResponse?.room.code || !southSeatView.seat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/draw`,
      { playerId: southSeatView.seat.playerId, source: "discard" },
      "pickup",
    );
  }

  async function handleUndoPickup() {
    if (!roomResponse?.room.code || !southSeatView.seat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/draw/undo`,
      { playerId: southSeatView.seat.playerId },
      "undoPickup",
    );
  }

  async function handleMeld() {
    if (!roomResponse?.room.code || !southSeatView.seat || selectedCardIds.length === 0) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/meld`,
      {
        playerId: southSeatView.seat.playerId,
        cardIds: selectedCardIds,
        ...(resolvedTargetMeldRank ? { targetRank: resolvedTargetMeldRank } : {}),
      },
      "meld",
    );
  }

  async function handleDiscard() {
    if (!roomResponse?.room.code || !southSeatView.seat || selectedCardIds.length !== 1) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/discard`,
      { playerId: southSeatView.seat.playerId, cardId: selectedCardIds[0] },
      "discard",
    );
  }

  async function handleUndoMeld() {
    if (!roomResponse?.room.code || !southSeatView.seat) {
      return;
    }

    await submitAction(
      `/api/rooms/${roomResponse.room.code}/meld/undo`,
      { playerId: southSeatView.seat.playerId },
      "undo",
    );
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
    <section
      className={`mx-auto grid max-w-7xl gap-6 ${
        roomResponse ? "-mt-[19px] md:-mt-[27px]" : "xl:grid-cols-[320px_1fr]"
      }`}
    >
      {!roomResponse ? (
        <aside className="order-1 wood-panel rounded-[2rem] p-6 backdrop-blur">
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
              <ActionButton
                disabled={!createDisplayName.trim() || loadingAction !== null}
                tone="primary"
                type="submit"
              >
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
          </div>

          {error ? (
            <p className="mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-100">
              {error}
            </p>
          ) : null}
        </aside>
      ) : null}

      <div className={`grid ${roomResponse ? "gap-4" : "gap-6 order-2 xl:order-2"}`}>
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
        ) : !southSeatView.seat || !southSeatView.playerState || !southSeatView.playerZone ? (
          <section className="table-panel rounded-[2rem] border-dashed px-8 py-14 text-center">
            <p className="text-sm uppercase tracking-[0.3em] text-brass">Loading Seat</p>
            <h2 className="mt-4 text-3xl font-semibold text-cream">The room exists, but this view has not attached to a player seat yet.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-cream/70">
              Try refreshing the table. If this is a second-player tab, make sure you joined with your own player name.
            </p>
          </section>
        ) : (
          <>
            <TableHeader
              isRefreshing={loadingAction === "refresh"}
              onLeaveTable={handleLeaveTable}
              onRefresh={handleRefresh}
              roomCode={roomResponse.room.code}
              roundNumber={currentRound.roundNumber}
              scoreCards={scoreCards}
            />

            <section className="grid gap-6">
              <TableSeatRing
                eastSeat={eastSeatView}
                northSeat={northSeatView}
                westSeat={westSeatView}
                center={
                  <TableCenter
                    canDraw={canDraw}
                    canPickupDiscard={canPickupDiscard}
                    discardPileCount={currentRound.roundState?.discardPileCount ?? 0}
                    discardPreview={currentRound.roundState?.discardPreview ?? []}
                    drawPileCount={currentRound.roundState?.drawPileCount ?? 0}
                    isDrawing={loadingAction === "draw"}
                    isPickingUp={loadingAction === "pickup"}
                    northEastTeamZone={{
                      label: northEastTeamZone.label,
                      members: northEastTeamZone.memberNames,
                      melds: northEastTeamZone.melds,
                      redBooks: northEastTeamZone.redBooks,
                      isActive: northEastTeamZone.isActive,
                    }}
                    onDraw={handleDraw}
                    onPickupDiscard={handlePickupDiscard}
                    southWestTeamZone={{
                      label: southWestTeamZone.label,
                      members: southWestTeamZone.memberNames,
                      melds: southWestTeamZone.melds,
                      redBooks: southWestTeamZone.redBooks,
                      isActive: southWestTeamZone.isActive,
                    }}
                  />
                }
              />

              <LocalHandArea
                activeStack={southSeatView.playerState.activeStack}
                availableMeldTargets={availableMeldTargets}
                canDiscard={canDiscard}
                canMeld={canMeld}
                canUndoMeld={canUndoMeld}
                canUndoPickup={canUndoPickup}
                displayName={southSeatView.seat.displayName}
                footCount={southSeatView.playerState.footCount}
                inferredTargetMeldRank={inferredTargetMeldRank}
                isDiscarding={loadingAction === "discard"}
                isMelding={loadingAction === "meld"}
                isMyTurn={isMyTurn}
                isUndoing={loadingAction === "undo"}
                isUndoingPickup={loadingAction === "undoPickup"}
                lastDrawnCardId={lastDrawnCardId}
                localPlayerIsFloating={localPlayerIsFloating}
                onDiscard={handleDiscard}
                onMeld={handleMeld}
                onToggleCard={toggleCard}
                onToggleTargetMeldRank={(rank) =>
                  setTargetMeldRank((current) => (current === rank ? null : rank))
                }
                onUndoMeld={handleUndoMeld}
                onUndoPickup={handleUndoPickup}
                resolvedTargetMeldRank={resolvedTargetMeldRank}
                selectedCardIds={selectedCardIds}
                selectedNaturalCount={selectedNaturalCards.length}
                sortedVisibleCards={sortedVisibleCards}
                wildOnlySelection={wildOnlySelection}
              />
            </section>
          </>
        )}
      </div>
    </section>
  );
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
