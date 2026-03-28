# MVP UI Plan

Related follow-up:

- `docs/table-ui-architecture.md` for the broader seat/team/center layout model that should guide future 4-player and mobile-friendly design work

## Design Direction

The MVP should look like a clean digital tabletop, not a realistic 3D card table.

Design goals:

- Preserve the feel of a real card game by using recognizable card visuals
- Keep the layout simple enough that players always know what they can do next
- Make turn state, score, and legal actions obvious
- Favor clarity over animation or realism

## Core Screen: In-Game Table

The main game screen should be a single table view with four clear zones:

- Opponent area at the top
- Shared table area in the center
- Player area at the bottom
- Status and score panel on the right

## What The Player Sees

### Opponent Area

- Opponent name
- Connection indicator
- Current status such as `Waiting`, `Your Opponent's Turn`, `In Foot`, or `Ready to Go Out`
- Count of cards remaining in opponent hand
- Count of cards remaining in opponent foot
- Opponent melds laid out face-up on the table

The opponent's hand and foot are not visible as face-up cards. They should be shown as facedown stacks with counts.

### Shared Table Area

- Draw pile shown as a facedown stack
- Discard pile shown with the top card face-up
- A visible label for discard pile size
- Round label such as `Round 2 of 4`
- Opening meld requirement for the current round such as `Opening Requirement: 90`
- Shared message bar for prompts and rule feedback

This area should also show whether discard pickup is currently legal.

Example prompts:

- `Draw 1 card to begin your turn`
- `You can pick up the discard pile`
- `You need 90 points to open this round`
- `Wild cards cannot be discarded`

### Player Area

- Player name
- Current status such as `Your Turn`, `Waiting`, `In Foot`, or `Must Discard`
- Active hand shown face-up as clickable cards
- Foot shown as a separate facedown stack labeled `Foot`
- Player melds shown face-up in grouped rows
- Selected-card state so players can tell which cards will be played or discarded

If the player has not reached their foot yet, the foot stays facedown with a count. Once the foot becomes active, it replaces the hand as the active card row.

## Physical Card Feel

Yes, the MVP should show cards as cards.

Recommended presentation:

- Standard rectangular playing-card visuals
- Clear rank and suit markings
- Red and black suit colors
- Slight overlap in the hand for space efficiency
- Larger spacing in meld areas so books are easy to count

Not recommended for MVP:

- 3D table rendering
- Physics-based card movement
- Fancy shuffling animations
- Decorative effects that reduce readability

## Turn Visibility

The player must always know whose turn it is.

Use multiple cues at once:

- A large banner at the top of the screen such as `Your Turn`
- Bright highlight around the active player's area
- Disabled actions when it is not the player's turn
- Instruction text explaining the next legal action

Good turn prompts:

- `Your turn: draw 1 card`
- `Play cards or discard to end your turn`
- `You emptied your hand. Picked up foot and continue playing`

## Scoreboard

The scoreboard should always be visible.

The right-side panel should show:

- Player score
- Opponent score
- Current round number
- Current opening requirement
- Whether each player has opened this round
- Whether each player has a red book
- Cards remaining in each player's hand and foot

This panel can also include a compact event log.

Example event log entries:

- `You drew from the deck`
- `Opponent picked up 5 cards from discard`
- `You completed a red book`
- `Round 3 ended`

## Piles And Melds

### Draw Pile

- Shown as a facedown stack
- Clickable on the player's turn
- Disabled when discard pickup is chosen instead

### Discard Pile

- Top card always visible
- Pile count visible
- Highlighted when legal to pick up
- Tooltip or inline note explaining pickup rules

### Meld Areas

Each player should have a dedicated meld area with:

- Separate grouped stacks by rank
- Visible card counts per meld
- Visible wild-card count in each meld
- Clear red-book marker when 7+ natural cards are present

## Action Controls

The game should use a small action bar near the player's cards.

Recommended buttons:

- `Draw From Deck`
- `Pick Up Discard`
- `Play Selected`
- `Discard Selected`
- `End Turn`

Button behavior should be rule-aware:

- Only legal actions are enabled
- Illegal actions are blocked with a short reason
- `End Turn` stays disabled until the player has completed required actions

## Key MVP States To Support

- Waiting for second player
- Game starting
- Your turn before draw
- Your turn after draw
- Choosing cards to meld
- Choosing a discard
- Illegal discard attempt with a wild card
- Foot picked up mid-turn
- Turn ended by discarding last hand card
- Red book completed
- Round ended
- Opponent disconnected and reconnected

## Suggested Layout

### Desktop

- Opponent panel across the top
- Shared table and piles in center
- Player cards and melds across the bottom
- Fixed score and status sidebar on the right

### Mobile

For MVP, mobile support should be functional but simpler:

- Score panel collapses into a drawer
- Hand becomes horizontally scrollable
- Meld areas stack vertically
- Large tap targets for card selection and action buttons

Desktop should be the primary target for the first implementation.

## Screen Flow

### 1. Lobby Screen

- Create room button
- Join room by code
- Player name entry
- Simple waiting-room state once connected

### 2. Game Table Screen

- Full game layout described above
- Persistent room code
- Reconnect-safe status display

### 3. Round End Screen

- Round winner
- Round scores for both players
- Negative points from unplayed cards
- Updated cumulative scores
- Continue to next round button

### 4. Match End Screen

- Final winner
- Score summary across all 4 rounds
- Option to start a new match

## UX Principles

- Never make the player guess what action is legal
- Always explain why a blocked action is blocked
- Keep score and round information visible at all times
- Make hand, foot, draw pile, discard pile, and melds visually distinct
- Prefer obvious labels over clever visuals

## Recommended Next UI Deliverables

- A wireframe for the game table screen
- A component list for cards, piles, meld rows, score panel, and action bar
- A state map showing which controls are enabled during each turn phase
