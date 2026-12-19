# M1-00: Lane prep

| Field | Value |
|---|---|
| Milestone | M1 (order 0, before both lanes) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: `src/core/`, `scripts/`, a new dependency (spec 8.7) |
| Depends on | This plan |
| Owned paths | `src/cli/program.ts`, `src/cli/program.test.ts`, `src/cli/index.ts`, `src/core/`, `src/chess/notation.ts`, `docs/SPEC.md` (the 3.3 layout line for src/chess only), `docs/tasks/M1-00-lane-prep.md`, `scripts/evidence.ts`, `test/evidence/`, `test/helpers/`, `test/tools/plies.ts`, `test/tools/build-fixtures.ts`, `test/fixtures/games/`, `docs/evidence/M0-06/`, `package.json`, `pnpm-lock.yaml`, `README.md` |

## Goal

Everything both lanes share, done before they start, so that each lane task only adds files inside its own owned paths and contracts stay frozen for the rest of M1 (spec 8.4).

## Acceptance criteria

- **AC1 One file per command.** Given a module `src/cli/commands/<name>.ts` that exports the command, when the CLI starts, then that module is used in place of the command's stub; given no such module, the stub behaves as today. A test shows both with a temporary command module. `coach --help` lists the same commands as before. `src/cli/program.test.ts` checks stub behaviour only for commands that have no module yet, so it keeps passing as lane tasks add theirs.
- **AC2 Dependency.** `@inquirer/prompts` is in `dependencies`, at the current release checked on the npm registry (the PR says where and when it was checked), and `pnpm install --frozen-lockfile` passes.
- **AC3 Errors.** `src/core/errors.ts` has typed errors, each with a fix the owner can act on, for: config file missing (fix: run `coach init`), chess.com unavailable (network error or 5xx), and engine crashed (unexpected exit). Unit tests check each code and fix text.
- **AC4 Constants.** `src/core/constants.ts` has named, documented defaults for: chess.com 429 back-off (first wait, maximum retries), the delay between chess.com requests, and the engine request timeout. No lane needs an inline number for these.
- **AC5 Evidence home.** Given `pnpm evidence <task>`, when the fixture home is built, then it holds a valid `config.json` (fixture username `Me`, time classes `["rapid"]`, the fixture database, and `engine.path` pointing at a `bin/stockfish` shim that runs `test/tools/replay-engine.ts` with `test/fixtures/engine/`). The existing M0-06 evidence snapshots still pass.
- **AC6 Docs.** The README status line says M1 is in progress.
- **AC7 Shared chess helpers.** `src/chess/notation.ts` exports `fenKey(fen: Fen): FenKey` (spec 5, the same as the M0-05 helper) and `standardUci(uci: string, fenBefore: Fen): Uci`, which turns chessops' king-takes-rook castling (`e1h1`) into standard UCI (`e1g1`, ADR 001) and leaves every other move unchanged. The M0-05 fixtures were generated with chessops' `makeUci`, so 10 of the 12 fixture games store castling as `e1h1`/`e8h8`, against the `Uci` contract: M1-00 switches `test/tools/plies.ts` to these helpers, regenerates `test/fixtures/games/`, and a test checks that no fixture ply has king-takes-rook castling. They live outside `src/core/`, which holds no functions (M0-03 AC5). Both lanes use the helpers, so the `fen_key` and `uci` that ingest (lane A) writes and the fixture loader (lane B) loads are the same.
- **AC8 Detector contract.** `src/core/analysis.ts` defines what M1-06's functions take and return, so its Tester writes tests without reading `src/analysis/`: `MoveEvidence` (the owner move's UCI, the `pass` its evals come from, and the before and after `Eval`s from the side to move); `DetectOptions` (`blunderDrop`, `allowedMateMax`, `missedMateMax`, `countMissedMate`, defaulted from constants and overridable in config); `BlunderRule` (`"drop"`, `"allowed_mate"` or `"missed_mate"`); `ContextInput` (the owner ply, the game's base and increment, and the refutation PV) and the `ContextTags` record of spec 6.4. `COUNT_MISSED_MATE` becomes overridable in config like the thresholds.
- **AC9 Fixture order.** The fixture loader gives every fixture game a distinct `end_time` in a fixed order, with `missed-rook-skewer` the most recent, so "the last game" is well defined in tests and evidence.
- **AC10 Stable M0-06 evidence.** The M0-06 transcripts (`coach --help` and the `coach report` stub) change as soon as M1 tasks add options or replace stubs, and a lane task can't regenerate another task's evidence without leaving its owned paths. M1-00 replaces M0-06's commands with ones whose output M1 doesn't change (`coach doctor`, which no M1 task builds, and `coach --version` if AC1 adds it), regenerates them, and says so in the PR.

## Evidence expected

- Named tests for AC1, AC3, AC5, AC7, AC8 (type tests) and AC9; the regenerated M0-06 transcripts for AC10; `pnpm check` output; the npm registry check for AC2.

## Out of scope

- Any command's behaviour (lane tasks). The replay engine itself (M1-04) and the recordings (M1-08): the shim may point at files that don't exist yet.
- Schema changes: none are needed for M1. If a lane finds one, it stops and asks the Planner (spec 8.3).

## Rollback

Revert the squash commit. Lane tasks depend on it, so revert it only before any lane PR merges.
