# M1-06: Blunder detection + context tags

| Field | Value |
|---|---|
| Milestone | M1 (lane B, 3 of 3) |
| Role | Tester (acceptance tests first), then Implementer (effort high) |
| Lane | B |
| Tester | **yes** |
| Proposed risk | **medium**: `src/analysis/` (spec 8.7) |
| Depends on | M1-05, M1-08 |
| Owned paths | `src/analysis/`, `src/db/repos/blunders.ts`, `src/cli/commands/analyze.ts` |

## Goal

`coach analyze` finds the owner's blunders by the rules of spec 6.2 and stores each with the context tags of spec 6.4, so the M1 report can show them (pattern classification follows in M2-03).

## Acceptance criteria

- **AC1 Rule 1.** Given pass-2 numbers with `drop ≥ BLUNDER_DROP`, then the move is a blunder; with `MISTAKE_DROP ≤ drop < BLUNDER_DROP`, it is a mistake: no `blunders` row.
- **AC2 Rule 2, allowed mate.** Given that after the move the opponent mates in at most 3 and before it they didn't, then it is a blunder, whatever the drop.
- **AC3 Rule 3, missed mate.** Given that before the move the owner mates in at most 2 and the move doesn't keep a forced mate, then it is a blunder when `COUNT_MISSED_MATE` is on, and not when it is off.
- **AC4 Pass 2 only.** A move with only pass-1 numbers is never a blunder.
- **AC5 Fixture games.** Given the fixture games analysed with the replay engine, then the blunders found equal `test/fixtures/engine/confirmed-blunders.json` (M1-08), including the missed rook skewer.
- **AC6 Context tags (spec 6.4).** Each blunder has: `phase` (opening, middlegame, endgame by the 6.4 rule); `piece_moved`; `piece_lost` and `material_lost` from the first capture of an owner piece in the refutation PV (null and 0 if none); `clock_ms` and `time_spent_ms` from the ply; `time_bucket` by the 6.4 rules, including the absolute-only rule when the base time is unknown and `unknown` when the clock is unknown; `fast_move` null when time spent is unknown or approximate.
- **AC7 Stored row.** `pattern = "unclassified"`, `sub_pattern` null, `secondary_patterns` `[]`, `classifier_version = CLASSIFIER_VERSION`, and `facts` filled per the `Facts` contract (pattern fields as unclassified, `refutationSan` up to `REFUTATION_MAX_PLIES`, `themeReminder` empty).
- **AC8 Determinism.** Analysing the same games twice gives byte-identical `move_evals` and `blunders` (spec 10.1).
- **AC9 Output.** `coach analyze` reports the blunders found per game.

## Evidence expected

- The Tester's acceptance tests in `test/acceptance/M1-06/`, committed before the implementation (spec 8.3), named per AC.
- Generated transcript: `coach analyze` on the fixture database.
- Medium-risk evidence (spec 8.7, M1): AC5 and AC8 tests.

## Out of scope

- Pattern classification, SEE and motifs (M2-01 to M2-03).

## Rollback

Revert the squash commit; analysis stores `move_evals` only.
