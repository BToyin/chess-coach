# M1-08: Engine recordings + confirmed blunders

| Field | Value |
|---|---|
| Milestone | M1 (alongside lane B; must merge before M1-05) |
| Role | Tester, with the owner |
| Lane | – |
| Tester | – (this is the Tester's own task) |
| Proposed risk | **high**: not for its paths, but so that it can't auto-merge before the owner confirms the blunder list |
| Depends on | M1-00 |
| Owned paths | `test/fixtures/engine/`, `test/tools/record-engine.ts` |

## Goal

Real Stockfish output for the fixture games, so the pipeline and detector can be tested and demonstrated without an engine, and the owner-confirmed blunder list that M1-06 must match (spec 9, M1-06).

## Owner input needed

About one session: review the candidate list (board, move played, numbers) and confirm or correct each entry.

## Acceptance criteria

- **AC1 Recording tool.** `test/tools/record-engine.ts` runs a real Stockfish over given FENs with the spec 6.1 settings and writes `test/fixtures/engine/recordings.jsonl` and `meta.json` in the format in the M1 plan. It doesn't import anything from `src/` except `src/core/`.
- **AC2 Pass 1.** Every position (N+1 per game) of every fixture game in `test/fixtures/games/` is recorded at the pass-1 settings.
- **AC3 Pass 2.** For each owner move whose pass-1 drop is at least `BLUNDER_DROP − PASS2_MARGIN`, or with a mate score in its pass-1 before or after position (the same rule as M1-05 AC2), the before position (MultiPV 3) and the after position are recorded at the pass-2 settings. The candidate list, with each drop, is in `test/fixtures/engine/candidates.json`.
- **AC4 Candidate blunders.** From the pass-2 numbers, the Tester applies spec 6.2 rules 1–3 by hand calculation (not with M1-05 or M1-06 code) and writes the list with the rule that fired, win% before and after, and the move.
- **AC5 Owner-confirmed.** `test/fixtures/engine/confirmed-blunders.json` records the final list: the AC4 list, which is spec 6.2 applied to the engine's numbers, with no hand-picked entries (owner's decision, spec changelog v1.2.5). It notes any entry the owner changed and why. The owner confirms in the PR and then approves it as a `risk:high` PR.
- **AC6 Privacy.** The recordings hold FENs and engine output only; the privacy test passes.

## Evidence expected

- The tool's unit tests; counts of recorded positions per game and setting; the confirmed list and the owner's confirmation comment linked in the PR.

## Out of scope

- The replay engine (M1-04). Golden sets and 10M-node labels (M2-06).

## Rollback

Revert the squash commit; only tests use these files.
