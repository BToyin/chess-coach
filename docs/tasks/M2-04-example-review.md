# M2-04: Is this fair advice? Example review and habit eval

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Tester + owner |
| Lane | – (one lane) |
| Tester | – (this is the Tester's own task) |
| Proposed risk | **high**: `evals/golden/`, and it must wait for the owner's answers |
| Depends on | M2-10 |
| Owned paths | `evals/`, `package.json` (one script), `docs/evidence/M2-04/` |

## Goal

Make sure the coach gives good advice before it is shown. The owner judges real flagged examples, and a command re-checks them whenever the rules change.

## Owner input needed

About one session: open the page, answer each example, send the answers back. The owner judged 27 of a first 40 examples on 2026-12-24; those answers led to M2-10. The second set is short: at most 15 examples, only of what M2-10 changed (ideas, and `careful_when_winning`).

## Acceptance criteria

- **AC1 Examples.** Given the fixture games, then the review page has every slip found, at most 8 per habit, and 8 look-alikes that aren't counted, each with the board, the move played and the sentence the coach would say (spec 10.1). A habit with fewer than 5 slips in the fixture games gets constructed examples, marked as such, up to 5.
- **AC2 One question.** Given the page, then each example asks only "Is this fair advice?" (yes, no, not sure). It opens in a browser, offline, and the answers can be copied back as text.
- **AC3 Answers stored.** Given the owner's answers, then `evals/golden/habits.jsonl` holds positions, moves and answers only (spec 4), from both sets. An answer from the first set counts only while its slip and its sentence are unchanged.
- **AC4 Eval.** Given `pnpm eval:habits`, then it prints per habit the slips found, the share called fair ("not sure" counts as not fair), and any slip that appeared or disappeared since the review. It needs no engine or network and gives the same output every time.
- **AC5 Below target.** Given a habit with 5 or more examples and under 80% fair, then the PR says so and names the fix or the habit to leave out; M2-05 doesn't start until that is settled.

## Evidence expected

- The eval output in `docs/evidence/M2-04/`.
- The privacy test covers the new file.

## Out of scope

- Changing the habit rules (a new task, if AC5 calls for it).

## Rollback

Revert the squash commit.
