# Rules Specification

## Purpose

This document translates the selected Hand and Foot MVP rules into a format that is precise enough to drive backend implementation, validation, and tests.

## Match Configuration

- Game type: Hand and Foot
- MVP player count: 2
- Rounds per match: 4
- Winning condition: highest cumulative score after round 4
- Bonus scoring: none

## Deck Configuration

- Number of decks: 5
- Jokers per deck: 2
- Total jokers: 10
- Standard suits and ranks: yes

## Card Values

| Card group | Value |
| --- | ---: |
| Red 3 | -300 |
| Black 3 through 7 | 5 |
| 8 through King | 10 |
| Ace | 20 |
| 2 | 20 |
| Joker | 50 |

## Wild Cards

- Wild cards: `2`, `Joker`
- Wild cards may be used in melds
- Maximum wild cards in a meld: 2
- Wild cards cannot be discarded to the discard pile

## Books

- Red book definition: 7 or more matching natural cards with no wild cards
- Red books may contain more than 7 cards
- Round close requirement: at least 1 red book owned by the player

## Player Setup

At the start of each round, each player receives:

- Hand: 11 cards
- Foot: 11 cards

Initial foot state:

- Facedown
- Inactive until hand is exhausted

## Round Opening Requirements

Each round has a minimum opening meld threshold:

| Round | Minimum opening points |
| --- | ---: |
| 1 | 60 |
| 2 | 90 |
| 3 | 120 |
| 4 | 150 |

Rule:

- A player must meet the current round's opening threshold before they are considered open for that round.

## Turn Structure

Each turn follows this high-level sequence:

1. Draw
2. Play melds if desired and legal
3. Discard to end turn

## Draw Rules

- A player draws exactly 1 card per turn
- Draw source options:
  - top card from face-down draw pile
  - top 5 cards from discard pile if discard pickup is legal

## Discard Pickup Rules

A player may pick up the top 5 discard cards only if all of the following are true:

- It is that player's turn
- The top discard card can form a meld with 2 matching cards from that player's hand
- Those 2 matching hand cards are played on that same turn

Implementation note:

- The server must validate both pickup eligibility and the required follow-up meld.

## Meld Rules

Current MVP rules:

- Melds are built from matching ranks
- Black 3s can be melded
- Wild cards are allowed in melds
- A meld can contain at most 2 wild cards
- A red book contains no wild cards

## Hand-To-Foot Transition

When the hand becomes empty:

- If the hand becomes empty before discard:
  - the player immediately picks up the foot
  - the player may continue the same turn

- If the hand becomes empty by discarding:
  - the player's turn ends
  - the player still picks up the foot afterward

## Discard Rules

- A turn normally ends with 1 discarded card
- Wild cards cannot be discarded
- If the selected discard is illegal, the turn cannot end

## Round Close Rules

To close the round, the player must satisfy all of the following:

- Own at least 1 red book
- Have no cards remaining in hand
- Have no cards remaining in foot
- Make a legal final discard if required by turn state

## Round End Scoring

At the end of each round:

- All played cards contribute their normal positive values
- Any unplayed cards in hand count as negative values
- Any unplayed cards in foot count as negative values
- Unplayed red 3s count as -300 each
- All other unplayed cards count as their normal values, but negative

## Match Scoring

- Scores are cumulative across all 4 rounds
- There is no score cap
- Highest total score after round 4 wins

## Server Validation Checklist

The backend rules engine must validate:

- correct round number and opening threshold
- legal draw source
- discard pickup legality
- required discard-pickup follow-up meld
- meld rank consistency
- max 2 wild cards per meld
- no wild-card discard
- legal hand-to-foot transition timing
- red book qualification
- round-close eligibility
- end-of-round scoring

## Test Cases To Cover Early

- opening below threshold is rejected
- opening exactly at threshold is accepted
- discard pickup fails without 2 matching hand cards
- discard pickup succeeds and forces immediate meld eligibility
- meld with 3 wild cards is rejected
- wild card discard is rejected
- hand emptied before discard continues into foot
- hand emptied by discard ends turn and activates foot
- round cannot close without a red book
- round-end scoring subtracts all unplayed cards correctly
