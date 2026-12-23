# M2-02: Check one game against the five habits

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Tester (acceptance tests first), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **medium**: `src/patterns/` (spec 8.7) |
| Depends on | M2-01 |
| Owned paths | `src/patterns/` |

## Goal

`gameHabits(db, gameId): GameHabits | null`, exported from `src/patterns/index.ts`: the five habits of spec 6.5 for one analysed game, from stored data only.

## Acceptance criteria

- **AC1 Keep time.** Given a 10-minute game, then the goal is met with 5:00 or more after the owner's move 20, missed below it, and null when the game ended sooner; there is one slip when the clock reached `time_trouble`, at the first such move. Without clocks it doesn't apply.
- **AC2 Look at the reply.** Given a blunder whose first refutation move is a check or a capture, then it is a slip; given a quiet reply, it isn't. `freePiece` names the piece when that capture wins at least `WINS_MATERIAL_SEE`.
- **AC3 Careful when winning.** Given a game where the owner never had a win chance of 80 or more, then it doesn't apply; a blunder from 80 or more is a slip, one from 79 isn't.
- **AC4 Bring pieces out.** Given an early move that costs 5 points or more with a knight or bishop still at home, then it is a slip when (a) the engine's best move developed a piece and the move played didn't, or (b) it moved an already-moved piece without capturing.
- **AC5 No nagging.** Given an early pawn move or repeated piece move that costs less than 5 points, or a move after move 15, then it is never a slip.
- **AC6 Slow down.** Given a blunder on a fast move, then it is a slip unless it was made in `time_trouble`; unknown time spent is never a slip.
- **AC7 Both colours.** Given the same game mirrored for Black, then the results are the same.
- **AC8 Not analysed.** Given a game with an owner move that has no engine numbers, then the function returns null.
- **AC9 Read only.** It never runs the engine and never writes; two runs give equal results.

## Evidence expected

- The Tester's tests in `test/acceptance/M2-02/`, on constructed rows and on the fixture games. Expected values for the fixture games are worked out by hand from the recorded numbers, not from the code.
- The fixture loader leaves time spent null, so AC6 uses constructed rows.

## Out of scope

- Summing over games and choosing a focus (M2-03). Any sentence a person reads (M2-05).

## Rollback

Revert the squash commit.
