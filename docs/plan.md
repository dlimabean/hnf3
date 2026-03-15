# Hand and Foot Plan

## Project Goal

Build an online version of Hand and Foot that players can access in a browser, with the first version hosted on DigitalOcean.

## Vision

Create a reliable, easy-to-play Hand and Foot experience with clear scoring, trustworthy rules enforcement, smooth turn flow, and a foundation that can support more rule variations later.

## Current Rules Variant

These are the rules currently chosen for this project:

- Each player has a hand of 11 cards and a foot of 11 cards.
- Five standard decks are used.
- Each deck includes 2 jokers.
- The game has 4 rounds.
- The initial meld requirement is 60 points in round 1, 90 in round 2, 120 in round 3, and 150 in round 4.
- Twos and jokers are wild cards.
- Melds may contain at most 2 wild cards.
- Wild cards cannot be discarded to the discard pile.
- Black threes can be used in melds.
- Red threes are worth -300 points.
- Ranks 3 through 7 are worth 5 points each.
- Ranks 8 through King are worth 10 points each.
- Aces and twos are worth 20 points each.
- Jokers are worth 50 points each.
- A player draws 1 card per turn, either from the face-down draw pile or by taking the top 5 cards from the discard pile.
- A player may pick up the top 5 cards from the discard pile only if the top discard can meld with 2 matching cards from that player's hand, and those 2 hand cards must be played on that turn.
- If a player empties their hand before discarding, they immediately pick up their foot and may continue their turn.
- If a player empties their hand by discarding, their turn ends, but they still pick up their foot.
- A red book is 7 or more matching cards with no wild cards.
- To go out and close the round, the player or team must have a red book, and a player on that team must play all cards from both the hand and the foot.
- At the end of each round, any unplayed cards still in a player's hand or foot count against that player or team as negative points.
- Unplayed red threes count as -300 each, and all other unplayed cards count as their normal card values but negative.
- Total score is cumulative across all 4 rounds, with no score cap.
- The highest total score after round 4 wins.

## Round Structure

- Round 1 opening meld requirement: 60 points
- Round 2 opening meld requirement: 90 points
- Round 3 opening meld requirement: 120 points
- Round 4 opening meld requirement: 150 points

## Open Rules Questions

- None currently. The baseline MVP ruleset is defined well enough to start a formal rules specification.

## Recommended MVP

Start with a turn-based two-player game using one well-defined Hand and Foot ruleset, private room codes, and strict server validation.

Why this is a strong first step:

- Easier to implement and test than real-time action play
- Lets us lock down one variation before adding house-rule support
- Simpler reconnect and persistence logic
- Good fit for browser-based play and DigitalOcean hosting

## MVP Features

- Browser-based game UI
- Create game and join game by code
- Turn-based two-player handling
- Server-authoritative game state
- Core Hand and Foot rules engine
- Persistent match state in a database
- Basic player identity or guest names
- Match start, turn progress, win/loss resolution
- Reconnect support for interrupted sessions
- Score calculation based on the selected rules variant
- Discard-pile pickup validation
- Hand-to-foot transition handling
- Book detection and round-close validation

## Post-MVP Features

- Full accounts and profiles
- Matchmaking
- Friends and invites
- Rankings and seasons
- Spectator mode
- Chat
- Deck building
- Tournament support
- Analytics and admin tools

## Suggested Tech Stack

### Frontend

- Next.js
- TypeScript
- Tailwind CSS or a small custom CSS system

### Backend

- Node.js
- Next.js server routes or a dedicated backend service
- WebSockets for multiplayer updates

### Database

- PostgreSQL

### Infrastructure

- DigitalOcean App Platform or Droplet
- Managed PostgreSQL when the project grows
- Optional Redis later for sessions, caching, or queues

## Architecture Direction

Use a server-authoritative model.

That means:

- The server validates all moves
- Clients render state and send player actions
- The rules engine lives on the server
- The database stores canonical game and player records

This approach is the safest and most maintainable for online multiplayer games.

## Rules Engine Notes

Important domain behaviors to model explicitly:

- Four-round progression with changing opening thresholds
- Deck generation for 5 decks with 2 jokers each
- Hand, foot, draw pile, discard pile, and meld zones
- Wild-card handling, meld validation, and 2-wild limit enforcement
- Illegal wild-card discard handling
- Red-three tracking and scoring
- Top-5 discard-pile pickup logic and forced meld usage
- Hand-to-foot transition timing
- Book completion checks
- Round-close eligibility
- Round-end penalty scoring for unplayed cards

The rules engine should be written so future variations can be added through configuration instead of rewriting core logic.

## Deployment Direction

### Good first deployment

- One web app deployment on DigitalOcean
- One PostgreSQL database
- Environment variables for secrets and configuration

### Possible upgrade path

- Separate web and game services
- Redis for transient state and queues
- Background workers for async jobs
- Object storage for assets and logs if needed

## Milestones

### Milestone 1: Game Definition

- Lock the exact Hand and Foot rules variant
- Write the round flow and turn structure
- Define meld, pickup, and book rules
- Define wild-card discard validation
- Define round-close and scoring rules

### Milestone 2: Technical Foundation

- Set up repository structure
- Choose stack
- Define data model
- Define multiplayer event flow

### Milestone 3: Core Prototype

- Build game state model
- Build Hand and Foot rules engine
- Build create/join game flow
- Build simple web UI

### Milestone 4: Persistence and Reliability

- Save game state
- Support reconnects
- Handle invalid actions
- Add logging and error handling

### Milestone 5: Deployment

- Deploy to DigitalOcean
- Configure domain and environment variables
- Test basic production gameplay

## Risks To Manage Early

- Leaving important house rules undefined
- Mixing UI logic with game rules
- Letting the client control game state
- Underestimating discard-pile and book-validation complexity
- Building matchmaking before the core game loop is stable

## Immediate Next Steps

1. Choose the initial stack.
2. Turn the round flow, draw rules, discard rules, and hand-to-foot timing into a machine-readable rules spec.
3. Define the full two-player game-state model.
4. Break the rules engine into implementation tasks.
5. Make the first commit and push to GitHub.
