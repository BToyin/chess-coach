# M1-14: Analyse the most recent games first, 20 by default

| Field | Value |
|---|---|
| Milestone | M1 (fix found at the owner's integration check, before M1-07) |
| Role | Planner |
| Lane | B |
| Tester | no |
| Proposed risk | **high**: the spec, a task file and `src/core/constants.ts` (spec 8.7) |
| Depends on | M1-06 |
| Owned paths | `README.md` (one line), `src/core/constants.ts` (one new constant), `src/db/repos/move-evals.ts`, `src/analysis/pipeline.ts`, `src/cli/commands/analyze.ts`, `docs/evidence/M1-05/`, `docs/evidence/M1-06/`, `docs/evidence/M1-14/`, `docs/SPEC.md`, `docs/tasks/M1-14-analyze-recent.md` |

## Goal

At the integration check, the owner's first `coach sync` stored 926 games, and `coach analyze` set out to analyse all of them oldest first: about 4 to 5 hours before the newest games, the ones the report shows, were done. The owner asked for newest first and a sensible default limit of 20 games, with an option to analyse more.

`src/core/constants.ts` is frozen within the milestone (CLAUDE.md); this task adds one constant, `ANALYZE_RECENT_GAMES`, as a Planner change with the owner's approval.

## Acceptance criteria

- **AC1 Newest first.** Games are queued and analysed newest first (by `end_time`, then id).
- **AC2 Recent window.** By default `coach analyze` looks only at the owner's `ANALYZE_RECENT_GAMES` (20) most recent games and analyses those not analysed yet. The window counts games already analysed, so re-running never reaches further back on its own. `--recent <n>` sets the window to n; `--all` looks at every game. When nothing in the window is left, the message names the window and the options.
- **AC3 CLI.** `--recent` accepts a whole number of 1 or more; the help documents both options.

## Evidence expected

- Named tests in `test/acceptance/M1-14/`; transcripts in `docs/evidence/M1-14/`; M1-05's and M1-06's transcripts regenerated (help text, newest-first order, the new message).

## Out of scope

- The Homebrew Stockfish path and the engine-not-found fix text (a separate follow-up).

## Rollback

Revert the squash commit; analysis goes back to every game, oldest first.
