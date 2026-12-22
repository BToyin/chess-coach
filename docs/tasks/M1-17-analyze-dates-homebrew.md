# M1-17: Game names in `coach analyze`; find a Homebrew Stockfish

| Field | Value |
|---|---|
| Milestone | M1 (follow-up to the owner's first real run, before the week of use at stop point A) |
| Role | Tester (one updated test and the AC1–AC3 tests, committed first), then Implementer (effort medium) |
| Lane | – (after M1-16) |
| Tester | **yes**, for AC1 to AC3 only. It changes a Tester-written test of M1-06, which only a Tester may do (spec 8.3) |
| Proposed risk | **medium**: it changes existing files under `src/` (spec 8.7). No change to `src/core/`, `src/analysis/` or `src/engine/` |
| Depends on | M1-16 |
| Owned paths | `src/cli/commands/analyze.ts`, `src/cli/commands/init.ts`, `src/cli/commands/report.ts` and `src/report/words.ts` (only to share the game wording, below), `src/report/last.ts` (one exported query), `src/cli/install-hint.ts` (new), `src/config/file.ts`, `README.md`, `test/acceptance/M1-06/pipeline.test.ts` (Tester's commit only), `test/acceptance/M1-17/`, `test/acceptance/M1-01/init.test.ts` (only to inject the new dependencies, below), `test/unit/cli/analyze.test.ts`, `test/unit/config/config.test.ts`, `docs/evidence/M1-01/`, `docs/evidence/M1-05/`, `docs/evidence/M1-06/`, `docs/evidence/M1-07/`, `docs/evidence/M1-13/`, `docs/evidence/M1-14/`, `docs/evidence/M1-17/` |

## Goal

Two things the owner hit on their first real run.

1. `coach analyze` lists the blunders found in each game under the game's internal id (a chess.com UUID), which tells the owner nothing. Each game should be named the way `coach report --last` names it: when it ended, the time control, the owner's colour and the result.
2. On a Mac, Stockfish comes from Homebrew (`brew install stockfish`). `coach init` should find it there, and the engine-not-found message should say how to install it on macOS.

The game wording already exists: `gameLine` and `gameTime` in `src/cli/commands/report.ts` (M1-07, M1-13), built on `ReportGame` from `src/report/last.ts`. Reuse it; don't write a second version. Either import it from `report.ts`, or move it to `src/report/words.ts` and keep `report.ts` exporting the same names.

**The engine-not-found text is a contract.** The fix "Install Stockfish and set engine.path in ~/.chess-coach/config.json." is part of `EngineNotFoundError` in `src/core/errors.ts`, which only the Planner changes, between milestones. This task leaves it alone. It adds the macOS line where the CLI prints the error, in a small CLI helper that later engine commands can reuse. Moving the hint into the error itself is spec 15, question 25.

## Acceptance criteria

- **AC1 Games named like the report.** Given analysed games, when `coach analyze` prints the blunders found in each game, then each game's line starts with the same text `coach report --last` uses for that game (for example `2026-01-31 12:00, rapid 10 min, you played White, you lost on time`), in the system's time zone, then the number of blunders and the moves, as now. Games stay in the order analysed (newest first), and games with no blunders are still listed.
- **AC2 Never the internal id.** Given any run of `coach analyze`, then no line of its output contains a game's id (a chess.com UUID, or `fixture:<name>` on fixture data), and none contains a username, opponent, rating or game link (spec 4).
- **AC3 One wording.** Given a game, then its name in `coach analyze` and in `coach report --last` come from the same function, so they can't drift apart.
- **AC4 Deterministic transcripts.** Given that the game names now include a time, when `pnpm evidence` runs for M1-05, M1-06, M1-07, M1-13 and M1-14, then their `coach analyze` commands run with `TZ=UTC`, and the regenerated transcripts differ from the old ones only in the game names (and the file names, which include `tz-utc`).
- **AC5 Stockfish on PATH first.** Given an executable `stockfish` in a folder on PATH, when `coach init` chooses the engine path to offer, then it offers that one, as now.
- **AC6 Homebrew on macOS.** Given macOS and no `stockfish` on PATH, when `coach init` chooses the engine path, then it offers `/opt/homebrew/bin/stockfish` (Homebrew on Apple Silicon) if that is an executable file, else `/usr/local/bin/stockfish` (Homebrew on Intel) if that is one, else `FALLBACK_ENGINE_PATH` as now. On other systems the Homebrew folders aren't checked.
- **AC7 Re-running init finds a newly installed engine.** Given a config whose `engine.path` is not an executable file, and Stockfish found by AC5 or AC6, when `coach init --force` runs, then the path it offers (and writes, when not asked) is the one found. Given a config whose `engine.path` is an executable file, then that path is kept, as now.
- **AC8 Install hint on macOS.** Given macOS, when `coach analyze` stops because Stockfish isn't found, then after the `Error:` and `Fix:` lines it prints one more line: `On macOS: run "brew install stockfish", then "coach init --force".` On other systems the output is unchanged. `src/core/errors.ts` is unchanged.
- **AC9 Tests don't depend on the machine.** Given the tests for AC5 to AC8, then the operating system and the file checks are passed in, so the tests give the same result on Linux CI and on a Mac with Stockfish installed by Homebrew. M1-01's acceptance tests may be changed only to pass these in; what they check doesn't change.
- **AC10 Docs.** Given the change, then the README and `coach init --help` say where `coach init` looks for Stockfish, and the README's `coach analyze` line says games are named by date.

## Evidence expected

- **AC1 to AC3:** the Tester's named tests in `test/acceptance/M1-17/`, and the updated M1-06 test "coach analyze reports the number of blunders found in each game", which finds each game's line by its name instead of its id. The Tester works from the fixture games' metadata and `coach report --last`'s output, not from the implementation.
- **AC4:** the regenerated transcripts in `docs/evidence/M1-05/`, `M1-06/`, `M1-07/`, `M1-13/` and `M1-14/`, with each changed line explained in the PR.
- **AC5 to AC9:** named unit or acceptance tests with the operating system and file checks injected.
- **AC1, AC10:** transcripts in `docs/evidence/M1-17/` from `TZ=UTC coach analyze` on the fixture database and `coach init --help`; the README diff. `docs/evidence/M1-01/` is regenerated if the init help changes.
- **External fact:** check the Homebrew folders and the formula name (`stockfish`) against Homebrew's own documentation (`docs.brew.sh`, `formulae.brew.sh`) and say where you checked (CLAUDE.md). The Planner couldn't reach those sites from its session.

## Out of scope

- Changing `src/core/errors.ts` (spec 15, question 25).
- Repairing `engine.path` outside `coach init`, for example from `coach analyze`.
- Windows paths, and installing Stockfish for the owner.
- Any change to what `coach report --last` or the board page show.

## Rollback

Revert the squash commit: `coach analyze` names games by id again, and `coach init` looks only on PATH. Configs written in between keep working.
