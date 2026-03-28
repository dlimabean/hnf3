# Lobby Shell Refactor Plan

## Purpose

Turn the current `src/components/lobby-shell.tsx` screen into a layout that supports:

- a table-first 2-player experience now
- a clean path to 4-player, 2-team support later
- responsive behavior that stays coherent on mobile

This plan is intentionally about structure first, not visual polish first.

## Current Problems In `lobby-shell.tsx`

The file is doing too much at once:

- room/session bootstrapping
- websocket lifecycle
- API action submission
- game-state derivation
- 2-player seat mapping
- scoreboard shaping
- layout composition
- low-level UI rendering

That makes it hard to:

- change the layout without touching gameplay logic
- introduce additional seats
- add team-level UI
- reason about mobile adaptations

## Refactor Goal

Keep the existing game behavior and API contracts, but reorganize the screen around:

- table shell
- seat components
- center table components
- team-zone components
- local control rail
- derived view-model selectors

## Target Structure

### 1. Container Layer

Keep one smart container responsible for:

- loading room data
- session restore
- socket subscription
- action handlers
- request locking
- local transient UI state such as selected cards and target meld rank

Recommended component:

- `LobbyShellContainer`

This can remain in `src/components/lobby-shell.tsx` at first, or move later.

### 2. View-Model Layer

Extract the large block of derived values into a dedicated selector-style helper or hook.

Recommended name:

- `useLobbyTableViewModel`

Inputs:

- `roomResponse`
- `localPlayerId`
- `selectedCardIds`
- `targetMeldRank`
- `liveStatus`

Outputs:

- seat map
- local seat data
- remote seat data
- center table data
- team-zone data
- action availability
- copy strings such as action notice
- scoreboard cards

This is the most important structural extraction because it separates game-state shaping from JSX.

### 3. Presentational Layout Layer

Split the current render tree into these components:

- `LobbySidebar`
- `TableHeader`
- `TableCenter`
- `SeatZone`
- `TeamZone`
- `LocalHandArea`
- `ScoreRail`

These should be mostly presentational and take already-shaped props.

## Recommended Component Map

### `LobbySidebar`

Current responsibilities to move:

- create room form
- join room form
- refresh button
- room/seat/live metrics
- developer tools
- error message

Why separate it:

- this is not part of the game table model
- it keeps the table canvas cleaner
- it will likely become a drawer or collapsible rail on smaller screens later

### `TableHeader`

Current responsibilities to move:

- room code
- leave table action
- turn banner
- turn phase label
- top-level action notice
- compact round stats

Why separate it:

- this is the center-layer status system
- it should survive layout changes independently of seat composition

### `ScoreRail`

Current responsibilities to move:

- scoreboard title
- per-player score cards
- leader badge

Why separate it:

- score display has different responsive behavior from table interaction
- in 4-player mode this should evolve toward seat/team-aware summaries

### `TableCenter`

Current responsibilities to move:

- draw pile
- discard pile
- pickup affordance
- center table framing

Later responsibilities:

- round prompt emphasis
- central event feedback
- discard legality hints

### `TeamZone`

Current responsibilities to move:

- current `MeldArea`

Changes needed:

- rename concept from player-meld area to team zone
- keep it player-owned for now in 2-player mode
- shape props so the same component can later render shared team melds in 4-player mode

Recommended prop shape:

- `label`
- `teamId`
- `melds`
- `books`
- `isActive`
- `members`

### `SeatZone`

New component for seat-level identity.

Responsibilities:

- player name
- seat label
- connection or turn badge
- hand count
- foot count
- seat-local status

2-player version:

- `north` seat summary
- `south` seat header summary

4-player later:

- `north`, `east`, `west`, and `south`

### `LocalHandArea`

Current responsibilities to move:

- local hand title
- local action buttons
- foot display
- add-to-meld controls
- visible card row
- empty/floating state copy

Why separate it:

- the local hand is the most interaction-heavy part of the screen
- it needs its own responsive behavior and likely the most visual iteration

## Seat Mapping Plan

Even before 4-player support exists, introduce a logical seat map in the view-model:

- `south`: local player
- `north`: opponent
- `east`: null
- `west`: null

Do not keep using implicit names like `opponentSeat` as the long-term layout model.

Instead:

- derive a `seatsByPosition` object
- let presentational components render whichever seats exist

This is the key move that keeps the 2-player screen from hardcoding the final architecture.

## Data-Shaping Plan

The current derived-state section should be grouped into explicit domains.

### Domain A: Session And Perspective

- `roomSeats`
- `localSeat`
- `perspectiveSeat`
- `activeSeat`
- `isMyTurn`

### Domain B: Local Interaction

- visible cards
- selected cards
- selected points
- wild-only selection
- meld-target resolution
- can-meld / can-discard / can-undo

### Domain C: Center Table

- draw pile count
- discard preview
- top discard
- pickup legality
- round number
- opening threshold
- turn phase
- action notice

### Domain D: Seat Summaries

- display name
- status
- counts
- active state

### Domain E: Team Zones

- melds
- books
- team score delta

### Domain F: Scoreboard

- total score cards
- leading seat or team

This grouping can live inside one hook initially, but the grouping itself matters because it will make future extractions simpler.

## File Split Recommendation

Keep the first refactor modest. Do not explode into many files at once.

Recommended first split:

- `src/components/lobby-shell.tsx`
  - smart container only
- `src/components/table/table-header.tsx`
- `src/components/table/table-center.tsx`
- `src/components/table/seat-zone.tsx`
- `src/components/table/team-zone.tsx`
- `src/components/table/local-hand-area.tsx`
- `src/components/table/score-rail.tsx`
- `src/components/table/lobby-sidebar.tsx`
- `src/components/table/use-lobby-table-view-model.ts`

If that feels too aggressive for one pass, keep the hook and 2 to 3 presentational extracts first.

## Phased Refactor

### Phase 1: Extract View Model

Goal:

- reduce the main component's cognitive load without changing layout

Tasks:

- move derived selectors into `use-lobby-table-view-model`
- keep current markup mostly intact
- preserve existing action handlers in the container

Success criteria:

- `LobbyShell` becomes easier to read
- no visible behavior change

### Phase 2: Extract Presentational Sections

Goal:

- break layout into stable, named regions

Tasks:

- extract `LobbySidebar`
- extract `TableHeader`
- extract `ScoreRail`
- extract `TableCenter`
- extract `LocalHandArea`
- wrap current `MeldArea` in a `TeamZone` concept

Success criteria:

- JSX in `LobbyShell` mostly reads like page composition
- layout sections can be moved without touching game logic

### Phase 3: Introduce Seat Model

Goal:

- replace hardcoded `local/opponent` rendering with a seat-position model

Tasks:

- derive `north/south/east/west`
- replace direct opponent assumptions with seat summaries
- render `north` and `south` now, leave `east/west` supported but empty

Success criteria:

- 2-player layout still looks correct
- 4-player layout has a defined insertion path

### Phase 4: Convert Meld Areas To Team Zones

Goal:

- separate player identity from shared meld ownership

Tasks:

- rename current meld props around team ownership
- ensure zone labels can show one or multiple seat members
- keep visual output similar for 2-player mode

Success criteria:

- 2-player still behaves like now
- 4-player shared team melds no longer require a rewrite

### Phase 5: Responsive Cleanup

Goal:

- prepare for smaller-screen play

Tasks:

- make sidebar collapsible
- make score rail collapsible or sticky
- keep local hand fixed-priority on mobile
- compact non-local seat summaries

Success criteria:

- 2-player mobile remains playable
- 4-player mobile has a plausible summary-first path

## Proposed Initial Extraction Order

If we start implementation soon, this is the lowest-risk order:

1. `useLobbyTableViewModel`
2. `TableHeader`
3. `ScoreRail`
4. `TableCenter`
5. `LocalHandArea`
6. `SeatZone`
7. `TeamZone`
8. `LobbySidebar`

This order front-loads the highest leverage pieces without forcing a full visual redesign on day one.

## Things Not To Change During The First Refactor

- API route contracts
- socket event names
- action submission flow
- turn legality logic
- card components
- Prisma or server-driven data shape

This should stay a UI-structure refactor first.

## Definition Of Done For The First Refactor

The first meaningful refactor is done when:

- `LobbyShell` mostly reads like page composition instead of one giant mixed-responsibility file
- local, remote, center, and score concerns are separated
- the code no longer assumes the only possible model is `local vs opponent`
- the extracted structure makes a 4-player seat layout feasible without rewriting everything
