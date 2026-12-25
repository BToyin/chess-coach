# M2-09: Two fairer habit rules

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Planner (spec and task files), Tester (tests), then Implementer (effort medium) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **high**: `docs/SPEC.md` (spec 8.7) |
| Depends on | M2-03 |
| Owned paths | `docs/SPEC.md`, `docs/tasks/`, `src/patterns/`, `test/acceptance/M2-02/`, `test/acceptance/M2-03/` |

## Goal

Two rules of spec 6.5 gave unfair advice in the fixture games. They are fixed before the owner judges examples (M2-04), so that session isn't spent on advice already known to be wrong.

## Acceptance criteria

- **AC1 Same piece.** Given an early move that costs 5 points or more and moves an already-moved piece without capturing, when the engine's best move was with that same piece, then it isn't a slip under (b); with a different piece, it is. Part (a) doesn't change.
- **AC2 Free after a trade.** Given a blunder that captured something and is answered by taking that piece back, then `freePiece` is set only if the reply wins at least `WINS_MATERIAL_SEE` after taking off the value of what the blunder captured. Any other reply is judged as before.
- **AC3 Fixture games.** Given the 12 fixture games, then the only results that change are these: rapid-01 (and its copy without clocks) ply 21, rapid-03 ply 10, rapid-08 ply 11 and rapid-09 ply 24 are no longer `develop_first` slips, and rapid-09 ply 34 keeps its slip but has no `freePiece`.
- **AC4 Spec in step.** Then spec 6.5 has both rules, the wording for "nothing stands out" and for a first focus with no slips, and question 30 lists the choices made in M2-01 to M2-03.

## Evidence expected

- The Tester's updated tests in `test/acceptance/M2-02/`, committed before the code.
- Medium-risk evidence: the determinism test and the confirmed-blunders match (spec 8.7).

## Out of scope

- Any other habit rule; the owner's answers in M2-04 decide those.

## Rollback

Revert the squash commit. Nothing stored depends on these rules except the counts in `focuses`, which are only shown.
