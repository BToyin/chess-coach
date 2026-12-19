# M1-05: Eval pipeline + `coach analyze`

| Field | Value |
|---|---|
| Milestone | M1 (lane B, 2 of 3) |
| Role | Implementer (effort high) |
| Lane | B |
| Tester | no |
| Proposed risk | **medium**: `src/analysis/` (spec 8.7) |
| Depends on | M1-04, M1-08, M1-01 (the config loader in `src/config/`) |
| Owned paths | `src/analysis/`, `src/db/repos/engine-configs.ts`, `src/db/repos/eval-cache.ts`, `src/db/repos/move-evals.ts`, `src/cli/commands/analyze.ts` |

## Goal

`coach analyze` evaluates every unanalysed game in two passes, caches by position, and stores `move_evals` for the owner's moves (spec S3, 6.1).

## Acceptance criteria

- **AC1 Pass 1.** Given an unanalysed game of N plies, then all N+1 positions are evaluated at the pass-1 settings.
- **AC2 Pass 2.** Given an owner move with pass-1 drop ≥ `BLUNDER_DROP − PASS2_MARGIN`, or a mate score in its pass-1 before or after position, then its before position (MultiPV 3) and after position are re-evaluated at the pass-2 settings, and its `move_evals` row has `pass = 2`. No other move goes to pass 2.
- **AC3 Win% and drop.** Win% uses the spec 6.1 formula from the mover's view (mate for = 100, mated = 0); `drop = max(0, win_before − win_after)`, with `win_before` from the best line. Unit tests check the formula at cp −500, −100, 0, 100, 500 and both mate cases.
- **AC4 Owner's moves only.** `move_evals` has exactly one row per owner move of each analysed game, with `best_uci` and `best_san`.
- **AC5 Cache.** Results are cached by `fen_key` (M1-00's `fenKey`) and engine config (`engine_configs` row per binary version, nodes, threads, hash, pass). Given the same games, a second `coach analyze` makes **0 engine calls** and changes no rows.
- **AC6 Resume.** Given a run interrupted after some games, a re-run analyses only the remaining work.
- **AC7 Any number of games.** 0 new games prints "nothing to analyse"; 1 and many work; positions are queued across games.
- **AC8 Progress.** `src/analysis/` reports progress as events; `src/cli/` draws the bar and the summary (games, positions, cache hits, engine calls).
- **AC9 Timings.** With real Stockfish, the PR reports measured pass-1 and pass-2 times per game on the session's machine. The Planner copies them into spec 11.1 in its own PR after this merges.

## Evidence expected

- Named tests for AC1 to AC8 using the replay engine and M1-08's recordings.
- Generated transcripts on the fixture database: `coach analyze` run twice (the second shows 0 engine calls).
- Medium-risk evidence (spec 8.7, M1): a determinism test (analysing twice gives byte-identical `move_evals`).
- AC9 measurements in the PR body.

## Out of scope

- Deciding what is a blunder (M1-06).

## Rollback

Revert the squash commit; `analyze` goes back to its stub. Cached rows in a local database are harmless.
