# M2-10: Say what the better move was for

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Planner (spec, contracts), Tester (tests), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **high**: `docs/SPEC.md` and `src/core/` (spec 8.7) |
| Depends on | M2-09 |
| Owned paths | `docs/SPEC.md`, `docs/tasks/`, `README.md`, `src/core/`, `src/patterns/`, `test/unit/core/`, `test/acceptance/M2-02/`, `test/acceptance/M2-03/` |

## Goal

The owner judged 27 examples and asked for the idea behind the better move, so they can repeat the thinking. The coach learns to name that idea from the board. Two habits whose advice felt unfair are dropped or narrowed (D26).

## Interface

```ts
type Idea = "mate" | "stop_mate" | "win_piece" | "move_away" | "protect" | "stop_check" | "trade" | "attack" | "develop";

interface MissedIdea { idea: Idea; piece: PieceRole | null }  // piece: null for mate, stop_mate, stop_check, trade and castling

// src/patterns/index.ts
missedIdea(fenBefore: Fen, played: Uci, best: Uci, reply?: Uci | null): MissedIdea | null;
// reply: the opponent's best reply to the move played. Without it, `stop_mate` and `stop_check` are never said.
slipIdea(db, gameId, ply): MissedIdea | null;                 // from the stored move
topIdea(db, habit, options?): { idea: Idea; count: number } | null;   // options as habitSummaries
```

## Acceptance criteria

- **AC1 Contracts.** Then `src/core/habits.ts` has `IDEAS` (in the order of spec 6.5), `Idea` and `MissedIdea`; `HABITS` has four habits; the constants have `AHEAD_MIN` 2 and `IDEA_MIN_COUNT` 2.
- **AC2 Each idea.** Given a position where an idea of spec 6.5 is true for the best move and the move played didn't do it, then `missedIdea` returns it with the right piece, for both colours.
- **AC3 Only when true.** Given a position where no idea fits, or the move played did the same thing, then it returns null, or the next idea in the list that fits.
- **AC4 Order.** Given a position where two ideas fit, then the first in the list is returned.
- **AC5 The idea missed most.** Given the last 20 analysed games, then `topIdea` returns the idea found most often among that habit's slips, if at least 2 times; ties go to list order; `keep_time` has none.
- **AC6 Ahead in pieces.** Given a win chance of 80 or more but less than 2 pawns' worth more pieces, then `careful_when_winning` neither applies nor slips on that move; with both, it does, and a blunder there is a slip only when `slipIdea` finds an idea.
- **AC7 No `slow_down`.** Then no result, summary or focus has it. The other habits' results on the fixture games don't change.
- **AC8 Spec in step.** Then the spec, the README and the M2 task files match, with D26 and question 31.

## Evidence expected

- The Tester's tests: `test/acceptance/M2-10/`, and the updated M2-02 and M2-03 tests, committed before the code.
- Every idea found on the fixture games' slips, checked by hand against the board.
- Medium-risk evidence: the determinism test and the confirmed-blunders match (spec 8.7).

## Out of scope

- Printing ideas (M2-05, M2-06). Judging them (M2-04).

## Rollback

Revert the squash commit. No stored data changes.
