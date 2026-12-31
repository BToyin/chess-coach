# M2-12: Milestone 2 follow-ups

| Field | Value |
|---|---|
| Milestone | M2 (after the M2 audit) |
| Role | Planner (documents), Implementer (help texts, effort low) |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **high**: the spec and task files (spec 8.7) |
| Depends on | M2-AUDIT (PR 50) |
| Owned paths | `docs/SPEC.md`, `docs/agent-log.md`, `docs/tasks/`, `README.md`, `src/cli/commands/sync.ts`, `src/cli/commands/analyze.ts` (help text only), and the help transcripts in `docs/evidence/` |

## Goal

Close the loose ends of Milestone 2: help texts that M2-08 made untrue, the choices made in M2-07 and M2-08 on record, and the work log.

## Acceptance criteria

- **AC1 `coach sync --help`.** Then it says that a "too many requests" answer is retried after a pause, and that a wait longer than 10 minutes stops the command.
- **AC2 `coach analyze`.** Then its help and the README no longer say that chess.com must "keep answering" before analyze carries on with the saved games: one request for a wait longer than 10 minutes is enough.
- **AC3 Defaults on record.** Then spec 15 has M2-08's seven defaults (question 34) and the two Italian ones missing from question 33.
- **AC4 Agent log.** Then `docs/agent-log.md` has one row per merged pull request from #34 to #50, with "pass (M2 audit)" for #40, #41, #42 and #49, and a short retrospective (spec 10.6).
- **AC5 Audit gap.** Then spec 8.9 says that a milestone's audit also covers `risk:medium` pull requests merged after the previous audit, and the log says that #35 and #38 fell in that gap.

## Evidence expected

- AC1, AC2: the regenerated help transcripts and the README diff.
- AC3 to AC5: the diffs.

## Out of scope

- Any change in behaviour. The sentences of the reports (audit rows 1 to 15).
- `src/core/errors.ts`: the fix for a config file that isn't valid JSON is recorded in question 34.

## Rollback

Revert the squash commit. Only documents and help texts change.
