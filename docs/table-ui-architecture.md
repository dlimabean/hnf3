# Table UI Architecture

## Purpose

Define a table-first UI model that works for:

- current 2-player MVP
- future 4-player, 2-team games
- desktop and mobile without creating two unrelated products

The main goal is to avoid over-optimizing the current screen for a top-versus-bottom duel layout that will become awkward once four seats and team state are added.

## Core Design Principle

Preserve the game model across screen sizes, but not necessarily the exact composition.

That means:

- desktop should feel like a full table
- mobile should stay clear and playable even if it becomes less spatial
- 2-player should be a simplified version of the 4-player table, not a separate layout philosophy

## Table Model

Split all game information into 3 layers:

### 1. Seat Layer

Information owned by a specific player seat:

- player name
- connection state
- turn state
- hand count
- foot count
- seat-local status such as `In Hand`, `In Foot`, `Floating`, or `Finished`

The seat layer should feel anchored to an edge of the table rather than wrapped in a dashboard-style box.

### 2. Team Layer

Information owned by a team rather than one player:

- team melds
- books
- team round score delta
- team total match score
- go-out eligibility

For 2-player play, each player is effectively their own team. For 4-player play, each pair of partners shares one team layer.

### 3. Center Layer

Information shared by the whole table:

- draw pile
- discard pile
- round number
- opening threshold
- action prompt / rule feedback
- turn banner
- pickup legality

The center layer is the shared play surface and should remain recognizable in every mode.

## Seat System

Use a fixed logical seat model independent of screen size:

- `south`: local player
- `north`: opposite seat
- `west`: left seat
- `east`: right seat

This gives the product one consistent spatial vocabulary even before all player counts are implemented.

### Two-Player Mapping

- local player: `south`
- opponent: `north`
- `east` and `west` remain unused

### Four-Player Mapping

Recommended default:

- `south`: local player
- `north`: opponent across the table
- `west`: one side seat
- `east`: the other side seat

Partner/opponent identity should be shown explicitly with labels or team color, not left to spatial inference alone.

## Team Layout Strategy

The safest long-term model is:

- individual seats stay near the table edges
- team meld zones live closer to the center
- the center remains reserved for piles and turn messaging

This avoids duplicating too much state per player in the 4-player version.

### Two-Player Team Mapping

- south team zone belongs to local player
- north team zone belongs to opponent

### Four-Player Team Mapping

- one team zone sits between `south` and `west`
- one team zone sits between `north` and `east`

Exact geometry can change later, but the ownership model should stay stable:

- seats show who a player is
- team zones show what their side has built

## Responsive Strategy

### Desktop And Large Laptop

Primary goal:

- show the whole table spatially

Recommended structure:

- top row: north seat
- left and right edges: west and east seats
- center: draw pile, discard pile, prompts, round info
- lower center band: team meld areas
- bottom: south seat with full interactive hand
- side rail or floating panel: score/history if needed

### Small Laptop

Primary risk:

- screen density becomes tight quickly

Strategy:

- keep the seat positions
- reduce decorative spacing
- collapse secondary metrics into pills or compact counts
- cap the visible event/history area
- keep the local hand dominant

### Mobile

Primary goal:

- preserve playability, not the exact table silhouette

Recommended mobile behavior:

- local hand and action controls stay fixed at the bottom
- center zone stays visible for draw/discard and current prompt
- other seats become compact summary chips or trays near the top
- team details and score expand on demand
- only one detail-heavy area should be open at a time

This is a deliberate trade:

- less prettiness
- more clarity and tapability

That is acceptable for 4-player mobile.

## Visual Direction

Move away from boxed app panels and toward layered table zones.

### Good Direction

- felt or tabletop background
- edge-anchored seat groups
- cards and piles providing the main visual structure
- minimal hard borders
- separation through spacing, depth, glow, and contrast

### Avoid

- every area becoming a rounded dashboard card
- duplicating the same status information in multiple places
- making team state look like four separate player-owned sections

## Information Hierarchy

At any moment, the UI should answer these questions in this order:

1. Whose turn is it?
2. What is the next legal action?
3. What is on the shared table?
4. What belongs to my seat?
5. What belongs to my team?
6. What has each other player contributed or still holds?

If a layout makes score, connection state, and per-seat labels louder than the current action and piles, the hierarchy is upside down.

## Interaction Model

### Local Seat

The local seat is the only fully tactile seat.

It should own:

- active hand
- selected card state
- action buttons
- foot visibility
- contextual meld targeting

### Remote Seats

Remote seats should be summary-first:

- name
- team
- connection
- current status
- counts

Remote detail can expand when useful, but should not compete with the local player's hand.

## Migration Path From Current UI

The current UI already contains the right raw ingredients:

- top opponent area
- center piles
- bottom local hand
- score/stat blocks

The next refactor should be structural rather than purely decorative.

### Phase 1

- convert local and opponent sections into seat components
- convert meld areas into team-zone components
- keep current game logic and action flow unchanged

### Phase 2

- move status/score into a clearer hierarchy
- reduce heavy framing and panel borders
- strengthen the center table identity

### Phase 3

- add four-seat support in the layout system
- adapt team zones for shared meld ownership
- introduce mobile trays/drawers for non-local seat detail

## Decisions To Lock Before Major UI Polish

- whether team melds are rendered as shared team zones or repeated under each player
- whether the score panel stays persistent on desktop or becomes a drawer/panel
- whether 4-player seating order maps partners opposite or adjacent in the UI
- how much seat detail stays always visible on mobile

## Recommendation

Build the next visual pass around:

- one center table
- a seat system
- a team-zone system
- responsive detail collapse

Do not treat the current 2-player screen as the final structural model.

## Related Implementation Plan

- `docs/lobby-shell-refactor-plan.md` turns this architecture into a concrete extraction plan for the current `src/components/lobby-shell.tsx` implementation
