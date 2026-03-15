# Data Model

## Goal

This document describes a first-pass backend data model for the two-player Hand and Foot MVP.

It is intentionally practical rather than perfect. The goal is to support:

- room creation and joining
- reconnect-safe multiplayer sessions
- server-authoritative rules validation
- round-by-round scoring
- enough persistence to recover match state

## Modeling Approach

For MVP, use a mix of:

- normalized relational records for core entities
- structured JSON fields for fast-changing per-round card state when that is simpler

This keeps the schema manageable while we learn the exact needs of the game engine.

## Core Entities

### Player

Represents a person using the app.

Suggested fields:

- `id`
- `displayName`
- `createdAt`
- `updatedAt`

### Room

Represents a joinable multiplayer room.

Suggested fields:

- `id`
- `code`
- `status`
- `createdAt`
- `updatedAt`
- `matchId`

Status examples:

- `WAITING`
- `IN_PROGRESS`
- `COMPLETED`
- `ABANDONED`

### RoomSeat

Represents one player's seat in a room.

Suggested fields:

- `id`
- `roomId`
- `playerId`
- `seatIndex`
- `isConnected`
- `lastSeenAt`

For MVP, `seatIndex` values are:

- `0`
- `1`

### Match

Represents the full 4-round game between the same two players.

Suggested fields:

- `id`
- `roomId`
- `status`
- `currentRoundNumber`
- `currentTurnSeat`
- `winnerPlayerId`
- `createdAt`
- `updatedAt`

Status examples:

- `WAITING_FOR_PLAYERS`
- `ROUND_ACTIVE`
- `ROUND_END`
- `COMPLETED`

### MatchScore

Tracks cumulative match score per player.

Suggested fields:

- `id`
- `matchId`
- `playerId`
- `totalScore`

### Round

Represents one of the 4 rounds in a match.

Suggested fields:

- `id`
- `matchId`
- `roundNumber`
- `status`
- `openingThreshold`
- `activeSeat`
- `startedAt`
- `endedAt`

Status examples:

- `PENDING`
- `ACTIVE`
- `COMPLETED`

### RoundPlayerState

Represents one player's state during a round.

Suggested fields:

- `id`
- `roundId`
- `playerId`
- `seatIndex`
- `hasOpened`
- `hasRedBook`
- `handCount`
- `footCount`
- `activeStack`
- `roundScoreDelta`

`activeStack` examples:

- `HAND`
- `FOOT`
- `FINISHED`

### RoundState

Represents the mutable card and turn state for the active round.

Suggested fields:

- `id`
- `roundId`
- `drawPile`
- `discardPile`
- `playerZones`
- `currentTurnSeat`
- `turnPhase`
- `lastActionAt`

Recommended storage:

- `drawPile`: JSON array of card ids
- `discardPile`: JSON array of card ids
- `playerZones`: JSON object keyed by seat

Reason:

- Card movement changes often
- JSON is simpler than many tiny card-movement rows for MVP

## Player Zone Shape

Each seat inside `playerZones` should include:

- `handCardIds`
- `footCardIds`
- `melds`
- `redBooks`
- `hasOpened`
- `hasPickedUpDiscardThisTurn`

## Meld Shape

Each meld inside a player zone should include:

- `rank`
- `cardIds`
- `wildCount`
- `naturalCount`
- `isRedBook`

## Card Representation

Recommended card object shape in game-engine code:

- `id`
- `rank`
- `suit`
- `deckIndex`
- `isWild`
- `pointValue`

For persistence, cards can either be:

- reconstructed from ids plus deterministic deck generation
- or stored as JSON objects in the round state

For MVP, storing enough card metadata in JSON is acceptable if it simplifies implementation.

## Event Logging

### GameEvent

Optional but recommended for MVP.

Suggested fields:

- `id`
- `matchId`
- `roundId`
- `playerId`
- `type`
- `payload`
- `createdAt`

This helps with:

- reconnect recovery
- debugging
- activity log UI
- auditability during rules-engine development

## Session And Reconnect Data

### ConnectionSession

Tracks browser/session connectivity.

Suggested fields:

- `id`
- `playerId`
- `roomId`
- `socketId`
- `connectedAt`
- `disconnectedAt`
- `lastHeartbeatAt`

## Recommended Prisma Models

Likely first Prisma models:

- `Player`
- `Room`
- `RoomSeat`
- `Match`
- `MatchScore`
- `Round`
- `RoundPlayerState`
- `RoundState`
- `GameEvent`
- `ConnectionSession`

## Recommended Turn Phases

Useful enum ideas:

- `WAITING_FOR_DRAW`
- `AFTER_DRAW`
- `MELDING`
- `MUST_DISCARD`
- `ROUND_COMPLETE`

These will help the server know what actions are currently legal.

## Why Not Store Every Card As A Row

We could model every card movement as its own relational record, but for MVP that likely adds more complexity than value.

Using JSON for active per-round piles and hands gives us:

- faster implementation
- easier state snapshots
- simpler reconnect restoration

Later, if needed, we can normalize more aggressively.

## Suggested Relationships

- one `Room` has many `RoomSeat`
- one `Room` has one active `Match`
- one `Match` has many `Round`
- one `Match` has many `MatchScore`
- one `Round` has many `RoundPlayerState`
- one `Round` has one `RoundState`
- one `Match` has many `GameEvent`

## MVP Queries We Need To Support

- create room
- join room by code
- load room with both seats
- start match when 2 players are present
- load active round state
- save validated action result
- compute and save round scores
- compute and save match winner
- restore state after reconnect

## Next Step After This

Turn this document into:

- a `Prisma` schema
- TypeScript game-state types
- Socket.IO event contracts
