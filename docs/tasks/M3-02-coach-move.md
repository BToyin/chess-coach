# M3-02: Pick the move a coach would show

| Field | Value |
|---|---|
| Milestone | M3 |
| Role | Planner (spec), Tester (tests), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **high**: `docs/SPEC.md`, because the new themes' conditions are settled here (spec 8.7) |
| Depends on | M3-01 |
| Owned paths | `docs/SPEC.md`, `docs/tasks/`, `src/patterns/`, `test/unit/patterns/` |

## Goal

Among the sound moves, the coach picks the one with the simplest theme (spec 6.9), or says that none fits.

## Interface

```ts
// src/patterns/index.ts
replyAt(db, gameId, ply): Uci | null;           // the reply of spec 6.9, for any owner move
coachMove(db, gameId, ply): CoachMove | null;   // null: no stored sound moves at this move
pickCoachMove(fenBefore, played, sound: SoundMove[], reply: Uci | null, engineBest: Uci): CoachMove | null;  // the same, from values
```

## Acceptance criteria

- **AC1 Each theme.** Given a position where a theme's condition in spec 6.9 is true of a sound move, then `pickCoachMove` returns that move, theme and piece, for both colours. All 13 themes are covered.
- **AC2 Only when true.** Given each part of a new theme's condition fails on its own, then that theme isn't given. Every part has its own near miss, also "the move played did the same".
- **AC3 Order and ties.** Given two themes fit, then the first in `COACH_THEMES` wins, even when the engine ranks its move lower. Given one theme fits several moves, then the tie rule of spec 6.9 decides.
- **AC4 Never a bad move.** Given a move that fits a theme but isn't sound, then it is never returned.
- **AC5 No theme.** Given no theme fits, then `theme` is null and the move is the best sound one; `onlyMove` says whether it was the only sound one.
- **AC6 Ideas unchanged.** Given the engine's best move is the only sound one, then the nine old themes give the same result as `missedIdea` today.
- **AC7 The reply.** Given a costly move with no row in `blunders`, then `replyAt` still gives the reply, from the stored lines.
- **AC8 By hand.** Then every coach's move on the fixture games is listed in the PR with its theme, each checked against the board by the Tester.
- **AC9 Nothing visible yet.** Then no report, habit, focus or transcript changes.

## Evidence expected

- The Tester's tests in `test/acceptance/M3-02/`, committed before the code.
- The list of AC8, and the coverage number of spec 10.7.

## Out of scope

- Sentences for the reports (M3-04). Asking the owner (M3-03).

## Rollback

Revert the squash commit. No stored data changes.
