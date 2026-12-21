# M1-12: Keep the full PV when the engine's last line is a bound

| Field | Value |
|---|---|
| Milestone | M1 (fix to M1-04, before M1-05 stores PVs and M1-06 reads them) |
| Role | Planner |
| Lane | B |
| Tester | no |
| Proposed risk | **high**: a task file (spec 8.7); the code alone is `src/engine/`, medium |
| Depends on | M1-04 |
| Owned paths | `src/engine/uci.ts`, `test/acceptance/M1-04/parsing.test.ts`, `docs/tasks/M1-12-bound-pv.md` |

## Goal

M1-04's `parseSearch` takes each MultiPV line from the engine's final scored `info` line, bound or not. A `lowerbound`/`upperbound` line's PV is often only two plies long. In the M1-08 recording of the position after 28. Rd1 in the `missed-rook-skewer` fixture, the final line is `score cp 133 lowerbound ... pv d7a4 c2c3`, so the stored refutation stops before Bxd1. M1-06's `piece_lost` and `material_lost` and the report's refutation line would miss the rook. Found by the visual-board thread (spec open question 18, PR 25). 211 of the 826 recorded searches end on a bound line.

## Acceptance criteria

- **AC1 Score unchanged.** Score, depth and nodes still come from the final scored line for each MultiPV index, bound or not.
- **AC2 PV from the last exact line.** When the final line is a bound, the PV is the PV of the last line without a bound for that index, provided it starts with the same move and is longer. Otherwise (no exact line, or the engine changed its first move: 6 of the 211 recorded cases) the bound line's PV is kept.
- **AC3 Real recording.** On the M1-08 recording after 28. Rd1 the PV starts `d7a4 c2c3 a4d1`.

## Evidence expected

- Named tests in `test/unit/engine/uci.test.ts` and the updated `test/acceptance/M1-04/parsing.test.ts`.

## Rollback

Revert the squash commit.
