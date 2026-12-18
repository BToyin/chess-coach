# M1-00: Lane prep

| Field | Value |
|---|---|
| Milestone | M1 (order 0, before both lanes) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: `src/core/`, `scripts/`, a new dependency (spec 8.7) |
| Depends on | This plan |
| Owned paths | `src/cli/program.ts`, `src/cli/program.test.ts`, `src/cli/index.ts`, `src/core/`, `scripts/evidence.ts`, `test/evidence/`, `test/helpers/`, `docs/evidence/M0-06/`, `package.json`, `pnpm-lock.yaml`, `README.md` |

## Goal

Everything both lanes share, done before they start, so that each lane task only adds files inside its own owned paths and contracts stay frozen for the rest of M1 (spec 8.4).

## Acceptance criteria

- **AC1 One file per command.** Given a module `src/cli/commands/<name>.ts` that exports the command, when the CLI starts, then that module is used in place of the command's stub; given no such module, the stub behaves as today. A test shows both with a temporary command module. `coach --help` lists the same commands as before. `src/cli/program.test.ts` checks stub behaviour only for commands that have no module yet, so it keeps passing as lane tasks add theirs.
- **AC2 Dependency.** `@inquirer/prompts` is in `dependencies`, at the current release checked on the npm registry (the PR says where and when it was checked), and `pnpm install --frozen-lockfile` passes.
- **AC3 Errors.** `src/core/errors.ts` has typed errors, each with a fix the owner can act on, for: config file missing (fix: run `coach init`), chess.com unavailable (network error or 5xx), and engine crashed (unexpected exit). Unit tests check each code and fix text.
- **AC4 Constants.** `src/core/constants.ts` has named, documented defaults for: chess.com 429 back-off (first wait, maximum retries), the delay between chess.com requests, and the engine request timeout. No lane needs an inline number for these.
- **AC5 Evidence home.** Given `pnpm evidence <task>`, when the fixture home is built, then it holds a valid `config.json` (fixture username `Me`, time classes `["rapid"]`, the fixture database, and `engine.path` pointing at a `bin/stockfish` shim that runs `test/tools/replay-engine.ts` with `test/fixtures/engine/`). The existing M0-06 evidence snapshots still pass.
- **AC6 Docs.** The README status line says M1 is in progress.
- **AC7 Shared chess helpers.** `src/core/` exports `fenKey(fen)` (spec 5) and `standardUci(move)` (castling as `e1g1`, ADR 001), behaving exactly like the M0-05 helpers in `test/tools/plies.ts`, with unit tests over every fixture ply. Both lanes use these, so `fen_key` written by ingest (lane A) and looked up by the eval cache (lane B) can't differ.
- **AC8 Detector contract.** `src/core/analysis.ts` defines the input M1-06's detector takes and what it returns: `MoveEvidence` (the owner move's pass-2 evals before and after, as `Eval`s from the side to move, with the move's UCI) and `BlunderRule` (`"drop"`, `"allowed_mate"` or `"missed_mate"`), and the `ContextTags` record of spec 6.4. M1-06's Tester writes tests against these without reading `src/analysis/`.
- **AC9 Fixture order.** The fixture loader gives every fixture game a distinct `end_time` in a fixed order, with `missed-rook-skewer` the most recent, so "the last game" is well defined in tests and evidence.
- **AC10 Stable M0-06 evidence.** The M0-06 transcripts (`coach --help` and the `coach report` stub) change as soon as M1 tasks add options or replace stubs, and a lane task can't regenerate another task's evidence without leaving its owned paths. M1-00 replaces M0-06's commands with ones whose output M1 doesn't change (`coach doctor`, which no M1 task builds, and `coach --version` if AC1 adds it), regenerates them, and says so in the PR.

## Evidence expected

- Named tests for AC1, AC3 and AC5; `pnpm check` output; the npm registry check for AC2.

## Out of scope

- Any command's behaviour (lane tasks). The replay engine itself (M1-04) and the recordings (M1-08): the shim may point at files that don't exist yet.
- Schema changes: none are needed for M1. If a lane finds one, it stops and asks the Planner (spec 8.3).

## Rollback

Revert the squash commit. Lane tasks depend on it, so revert it only before any lane PR merges.
