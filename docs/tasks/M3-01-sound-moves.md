# M3-01: Find the sound moves

| Field | Value |
|---|---|
| Milestone | M3 |
| Role | Tester (recordings, tests), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **medium**: `src/engine/` and `src/analysis/` (spec 8.7) |
| Depends on | M3-00 |
| Owned paths | `src/analysis/`, `src/engine/`, `src/db/repos/`, `src/cli/commands/analyze.ts`, `src/cli/program.ts` (the renumbered task numbers only), `src/config/schema.ts` (the same), `test/fixtures/engine/`, `test/tools/`, `test/helpers/`, `README.md`, `docs/evidence/`, the M1 and M2 tests in `test/acceptance/` (Tester) |

## Goal

For each costly move of the owner, `coach analyze` also stores the moves that were nearly as good as the best one.

## Interface

```ts
// src/db/repos/sound-moves.ts
soundMovesAt(db, gameId, ply): SoundMove[];   // spec 6.9 step 2, best first; [] if the search hasn't run
```

## Acceptance criteria

- **AC1 The search.** Given a new game, when `coach analyze` runs, then each owner move that cost at least `HABIT_COST_MIN` has up to `COACH_MULTIPV` rows in `sound_moves`, best first, and no other move has any.
- **AC2 What is sound.** Given those rows, then `soundMovesAt` returns only moves within `COACH_MARGIN` points of the best row, without the move played, and without a move that allows a mate the best one avoids.
- **AC3 Older games.** Given games analysed before M3, when `coach analyze` runs, then the last `WINDOW_GAMES` of them get their rows too, once. A second run makes no engine call. This also works with nothing new to analyse, and with `--no-sync`.
- **AC4 Nothing else changes.** Then `move_evals`, `blunders`, habit results and the focus are byte-identical to before.
- **AC5 Interrupted.** Given the run stops part-way, then the next run finishes only what is missing.
- **AC6 Same answer.** Given the same game twice on a fresh database, then the rows are byte-identical.
- **AC7 Time.** Then the PR gives the extra time per game, measured with a real Stockfish on the 12 sample games, and spec 11.1's estimate is replaced. If it adds more than 25% to a new game, stop and ask the owner.
- **AC8 Earlier tests.** Given an earlier test that counts engine calls (M1-05, M2-03), then a Tester updates the count in its own commit, before the code, and every other expected result stays.
- **AC9 Help.** Then `coach --help` shows the renumbered tasks for commands not built yet.

## Evidence expected

- Recorded engine output for the new search on every costly move of the fixture games, in the replay format.
- Named tests per AC; the timing table.

## Out of scope

- Choosing among the moves, and any new text in a report.

## Rollback

Revert the squash commit. Rows in `sound_moves` stay unused.
