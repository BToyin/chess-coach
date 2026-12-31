# M2-11: Say what was missed

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Planner (spec, contracts), Tester (tests, eval, examples page), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **high**: `docs/SPEC.md`, `src/core/` and `evals/golden/` (spec 8.7) |
| Depends on | M2-AUDIT (PR 50) |
| Owned paths | `docs/SPEC.md`, `docs/tasks/`, `README.md`, `src/core/`, `src/patterns/`, `src/report/`, `src/cli/commands/report.ts`, `evals/`, the M2 tests in `test/acceptance/`, `docs/evidence/` |

## Goal

The M2 audit (`docs/audits/M2.md`) found sentences in the reports that are too vague or untrue. This fixes rows 1 to 8. The main one: when the owner overlooks a check or a capture, the coach says which one. The owner chose this on 2026-12-28.

The rules and sentences are in spec 6.5. The contracts are `MissedReply`, `HabitSlip.reply`, `CLOCK_LATE_MOVE`, `CLOCK_LATE_SHARE` and `TREND_MIN_CHECKED`.

## Sentences (`src/report/habit-words.ts`)

| When | Sentence |
|---|---|
| Overlooked checkmate | "At move 11 you allowed checkmate by their knight." |
| Overlooked capture, no `freePiece` | "At move 9 you missed that their bishop could take your knight." |
| Overlooked check | "At move 17 you missed their knight check." |
| Overlooked check that wins a piece (`costs`) | "At move 17 you missed their knight check. It could cost you your queen." |
| `freePiece`, gives nothing | "At move 6 you left a bishop that could be taken for free." (unchanged) |
| `freePiece`, gives one piece | "At move 9 you left a rook they could win for a bishop." |
| `freePiece`, otherwise | "At move 9 you left a rook they could win." |
| Several `freePiece` slips in one game | "You left pieces they could win: a bishop at move 6 and a rook at move 9." |
| The idea, right after a sentence about the same move | Without "At move N": "The better move attacked their queen." |
| `stop_check` after a named check that wins a piece (`costs`), of the same move | "The better move stopped that check." |
| `stop_check` after another named check, or `stop_mate` after a named checkmate, of the same move | "They were already threatening it. The better move stopped it." |

**Details for `look_at_reply` in `coach report --last`** (the Tester's questions, settled 2026-12-28):

- The parts come in this order: the line with the move numbers (only with several slips), the named reply, the pieces they could win, the idea.
- The named reply is that of the costliest slip that has a `reply`. If no slip has one, only the move numbers and the idea are said.
- With several `freePiece` slips, their one sentence names them all. The named reply comes before it only if its move isn't in that sentence. With one `freePiece` slip that isn't the named one, its own sentence follows.
- The idea is that of the named move, if it has one, else of the costliest other slip with an idea, then with "At move N". "At move N" is dropped only when the sentence just before is about that one move.
- With one slip that is named, the line with its move number is left out, also when `look_at_reply` isn't the focus. With several, "At moves 2 and 3 you overlooked their check or capture." comes first.
- After a named checkmate, `stop_check` says nothing: they had threatened only a check. The named move then counts as having no idea, so another slip's idea may follow.
- `coach report --board` without a named reply keeps the idea's "At move N", as today.
- Goal kept: "no overlooked check or capture found."
- Other habits keep their sentences as they are, with the move number, so that the owner's answers still count.

Audit rows 3 to 6 are in the spec's tables: "you overlooked their check or capture", the late clock goal, the `develop_first` rule and the Italian tip.

## Acceptance criteria

- **AC1 The reply.** Given a `look_at_reply` slip, then its `reply` has the kind, piece and captured piece of spec 6.5, for both colours, also for a discovered check (the piece that gives it), a castling check (the rook), en passant and a promotion. Given a capture without check that wins less than 1 pawn by SEE (what a piece taken back had just captured is taken off), then `reply` is null; with check, it is named as a check. Given a check after which the opponent's next move in the stored line wins at least `WINS_MATERIAL_SEE`, less what the owner took in between, then `costs` is the piece taken; else null.
- **AC2 For free or not.** Given a slip with a `freePiece`, then `reply.gives` is "nothing" when the capture wins the whole piece, the capturing piece when that is exactly what they lose, else null. Which slips have a `freePiece` doesn't change.
- **AC3 In the reports.** Given such a slip, then `coach report --last` names the costliest slip's reply with the sentences above and `coach report --board` names its example's. With one slip that has a sentence, "It went wrong at move N." is left out; with more, the line with all the move numbers stays. No fact is said twice, and the idea of the same move follows it.
- **AC4 After move 20.** Given a met goal and a clock that first ran very low after move 20, then `--last` says the sentence of spec 6.5 with the late goal of the rule's base time. Given the clock at move 30 still met that late goal, then it says the "Good until move 30" sentence instead (review of PR 52; rapid-07).
- **AC5 `develop_first`.** Given a repeated piece move, then it is a slip only when the engine's best move develops. The rule ends with "If so, bring it out or castle."
- **AC6 Italian.** Given the bishop on c4 was attacked before it moved, then the mistake isn't counted. The tip is the new one.
- **AC7 Better or worse.** Given fewer than `TREND_MIN_CHECKED` games in either group where the habit applies, then nothing is said about better or worse, and `--details` says why with the number of games.
- **AC8 Nothing else changes.** Then no other result, focus or number on the fixture games changes, and the PR lists every change. The Italian tip may disappear from the fixture transcripts.
- **AC9 The owner's answers.** Given the changed sentences, then a page shows about 10 new examples to the owner, `pnpm eval:habits` counts their answers, and `slips.json` is saved again only after they answered. Answers about `careful_when_winning` still count, because its sentences don't change.
- **AC10 Read as the owner.** Then the Reviewer reads every sentence the changed reports print for the 12 sample games, as the owner would, and finds none untrue or unclear.

## The owner's answers (2026-12-29)

P01 yes, P02 not sure, P03 no, P04 yes, P05 yes, P06 yes, P07 yes, P08 no, P09 yes, P10 yes, P11 yes. P03 and P08 led to the two rules above: an even trade isn't named, and a check says what it costs. P03 then reads as N01 did, which the owner called fair. P01, P08 and P10 have new words, so the owner is asked about them again.

## Evidence expected

- The Tester's tests: `test/acceptance/M2-11/`, and the updated M2-02, M2-05, M2-06 and M2-07 tests, committed before the code.
- The sentences for every `look_at_reply` slip of the fixture games, checked by hand against the board.
- The regenerated report transcripts, and `pnpm eval:habits` before and after the owner's answers.

## Out of scope

- Audit rows 9 to 15. New ideas. Any engine run.

## Rollback

Revert the squash commit. No stored data changes.
