# M1-16: Milestone 1 follow-ups

| Field | Value |
|---|---|
| Milestone | M1 (Planner follow-ups after the M1 audit, before the week of use at stop point A) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: the spec and task files (spec 8.7) |
| Depends on | M1-AUDIT (PR 33) |
| Owned paths | `docs/SPEC.md`, `docs/agent-log.md`, `docs/tasks/M1-plan.md`, `docs/tasks/M1-13-visual-report.md`, `docs/tasks/M1-16-m1-followups.md`, `docs/tasks/M1-17-analyze-dates-homebrew.md`, `docs/output-standard.md` and `CLAUDE.md` (one rule each, AC8) |

## Goal

Close the loose ends of M1 in one Planner PR: record the owner's choice to show the game's date on the board page, replace the engine timing estimates with Stockfish 19 measurements, add the M1 rows to the agent log and the M1 plan, record the open questions and decisions from the M1 PRs, and plan M1-17 (game names in `coach analyze` and finding a Homebrew Stockfish).

## Acceptance criteria

- **AC1 Date on the board page.** Given the owner's choice on 2026-12-21 ("Yes, add the game's date", recorded in PR 32), then S15, the M1-13 row in section 9 and the changelog say the page names the game by when it ended and is byte-identical for the same database and time zone, and M1-13's AC8 says the same: the only date on the page is the game's own end time.
- **AC2 Stockfish 19 timings.** Given the Stockfish 19 binary and the fixture games, when `coach analyze` runs with the real engine and the default config, then spec 11.1 gives the measured time per search and per game for pass 1, pass 2 and end to end, the method, the machine (CPU count) and the engine version. It also records the owner's first real run (20 games in about 10 to 15 minutes on their Mac).
- **AC3 Agent log.** Given the merged M1 PRs (15 to 33), then `docs/agent-log.md` has one row per task in the spec 10.6 format, with "pass (M1 audit)" for the seven audited PRs (#18, #20, #22, #23, #27, #28, #31).
- **AC4 M1 plan.** Given `docs/tasks/M1-plan.md`, then it has a row for every M1 task file, including M1-09 to M1-12 and M1-14 to M1-17.
- **AC5 Open questions and decisions.** Given the M1 PRs, then spec 15 records, as open where the owner hasn't decided: the 20-game window and `coach today` (from M1-14); M1-05's questions A to D (PR 27); M1-06's six implementation choices (PR 28); the gap between the measured and the owner's timings; and the engine-not-found fix text in the frozen `src/core/errors.ts`.
- **AC6 Audit sampling.** Given the M1 audit's third follow-up, then spec 8.9 says an audit task file picks its sample by each PR's final label ("every PR whose final label is `risk:medium`"), never by naming tasks.
- **AC7 M1-17 planned.** Given the owner's requests after the first real run, then `docs/tasks/M1-17-analyze-dates-homebrew.md` exists with goal, owned paths, lane, Tester, proposed risk, dependencies, Given/When/Then criteria, evidence expected, out of scope and rollback, and says how the macOS install hint is shown without editing `src/core/`.
- **AC8 Defaults shown to the owner.** Given the owner's request on 2026-12-22 ("From now on, I want any defaults assumed to be mentioned to me"), then `docs/output-standard.md` has a rule that every assumed default is shown where the owner reads it (with what happens if they don't answer and when it is needed), and `CLAUDE.md` points to it.

## Evidence expected

- AC1, AC3 to AC8: the diffs of the files above.
- AC2: the spec 11.1 diff, and the measurement (machine, command, per-search log summary) in the PR's Details.
- `pnpm check` passes; the PR body passes `node scripts/check-evidence.ts`.

## Out of scope

- The M1 retrospective (spec 10.6) and the re-estimate of owner time in 9.0: a separate Planner step once the owner has used stop point A for a week.
- Implementing M1-17, and any change to `src/`.
- Answering the open questions: the owner decides them.

## Rollback

Revert the squash commit. Only documents change.
