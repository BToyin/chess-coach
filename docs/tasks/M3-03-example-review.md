# M3-03: Would you have found it? The owner judges the coach's moves

| Field | Value |
|---|---|
| Milestone | M3 |
| Role | Tester, with the owner; an Implementer if a rule changes |
| Lane | – (one lane) |
| Tester | – (this is a Tester task) |
| Proposed risk | **high**: `evals/golden/` (spec 8.7) |
| Depends on | M3-02 |
| Owned paths | `evals/`, `package.json` (the `eval:coach` script only), `test/acceptance/M3-03/`, `docs/SPEC.md`, `docs/tasks/`, `src/patterns/`, `test/acceptance/M3-02/` (Tester), `docs/evidence/M3-03/` |

## Goal

Before any report changes, the owner says whether the advice is good, and whether a player at their level could have found the move.

## Acceptance criteria

- **AC1 The page.** Given the sample games and made-up positions, then a page shows 12 examples: the board, the move played, the principle, the coach's move in words, and at least one "this one was hard". At least 8 themes are covered, each new one at least once. The order is mixed, and the computer's choice isn't shown.
- **AC2 Two questions.** Then for each: "Is this good advice?" and "Could you have found this move with that principle?", answered yes, no or not sure.
- **AC3 Stored.** Given the owner's answers, then `evals/golden/coach-moves.jsonl` has them as positions, moves and answers only, and `pnpm eval:coach` prints the shares and fails when the coach would now say something else about a judged example.
- **AC4 Targets.** Given spec 10.7, then each question has at least 80% "yes", or the themes or their order are changed and the changed examples are shown again. If the second question stays under 80%, the owner decides whether to try Maia-3.
- **AC5 Safe.** Then every coach's move on the sample games is checked at 10M nodes as in spec 10.7, and the result is in the PR.

## Evidence expected

- The page, the answers, the output of `pnpm eval:coach`, and the 10M-node check.

## Out of scope

- The wording of the whole review (M3-04).

## Rollback

Revert the squash commit.
