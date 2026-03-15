# Architecture Decisions

Use this file to record important choices and why we made them.

## Decision Log

### ADR-001: Keep planning in the repository

- Status: Accepted
- Decision: Store the main project plan in version-controlled markdown files under `docs/`.
- Why: This keeps planning close to the codebase, easy to review, and easy to evolve.

### ADR-002: Start with a turn-based multiplayer game

- Status: Accepted
- Decision: Build Hand and Foot as a turn-based multiplayer game.
- Why: This matches the actual game flow and reduces complexity in networking, fairness, reconnect handling, and hosting.

### ADR-003: Start with one specific Hand and Foot variation

- Status: Accepted
- Decision: Implement one explicit rules variant first instead of trying to support many house rules at launch.
- Why: Hand and Foot varies widely, so a single well-documented baseline is the safest way to ship a correct MVP.

### ADR-004: Use a server-authoritative rules engine

- Status: Proposed
- Decision: Validate moves and compute game state on the server.
- Why: This improves security, consistency, and long-term maintainability.

### ADR-005: Host first release on DigitalOcean

- Status: Accepted
- Decision: Target DigitalOcean as the first production host.
- Why: It is a reasonable fit for a small multiplayer web app and leaves room to scale later.

### ADR-006: Use the current scoring and deck rules as the baseline variant

- Status: Accepted
- Decision: Use 5 decks, 11-card hand and foot, twos and jokers wild, red threes worth -300, and the current card-value table as the starting ruleset.
- Why: These choices are now specific enough to drive data modeling, turn logic, and scoring logic.

### ADR-007: Use a four-round progression with increasing opening thresholds

- Status: Accepted
- Decision: Require opening meld totals of 60, 90, 120, and 150 points across rounds 1 through 4.
- Why: Round progression is now part of the selected ruleset and affects scoring validation and match flow.

### ADR-008: Treat wild-card discards as illegal and allow draw-pile exchange instead

- Status: Superseded
- Decision: Wild cards cannot be discarded.
- Why: The MVP no longer includes the draw-pile exchange mechanic, but illegal wild-card discards still need to be enforced by the server.

### ADR-009: Allow mid-turn hand-to-foot continuation

- Status: Accepted
- Decision: If a player empties their hand before discarding, they pick up the foot and continue the same turn. If they empty the hand by discarding, the turn ends and the foot is picked up afterward.
- Why: This timing rule affects turn sequencing and valid action transitions.

### ADR-010: Limit melds to two wild cards

- Status: Accepted
- Decision: A meld may contain no more than 2 wild cards.
- Why: This is a core meld-validation rule and needs to be enforced consistently by the server.

### ADR-011: Use one-card turns with optional top-5 discard pickup

- Status: Accepted
- Decision: A player draws 1 card per turn, either from the face-down pile or by taking the top 5 discard cards under the pickup rule.
- Why: This defines the turn economy and affects both UI flow and action validation.

### ADR-012: Use cumulative four-round scoring with negative unplayed cards

- Status: Accepted
- Decision: After each round, all unplayed cards in hand and foot count negatively using their normal values, red threes count -300, and the highest total score after 4 rounds wins.
- Why: This completes the round-end scoring model and gives the match a clear win condition.

### ADR-013: MVP is a two-player game with no bonus scoring

- Status: Accepted
- Decision: The MVP supports exactly 2 players and uses only the defined card-value and round-end scoring rules, with no extra book or going-out bonuses.
- Why: This keeps the first implementation small, clear, and consistent with the current rules definition.
