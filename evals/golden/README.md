# The owner's answers (M2-04)

**`habits.jsonl`** has one line per answered example: its `id` on the review page, the `habit`, the `kind` (`slip`, `look_alike` or `made_up`), the position (`fen`), the move played (`move`), the better move (`best`, or null) and the `answer` to "Is this fair advice?" (`yes`, `no` or `not sure`). E01 to E27 are from the first page, N01 to N13 from the second. P01 to P11 are from the third page (`evals/review-3.html`), Q01 to Q04 from questions in chat.

**`slips.json`** has every slip the checks found when it was last saved, each habit's rule, and what the coach said about each slip: the check or capture that was overlooked, or the piece they could win, then the idea behind the better move (null: only the rule).

**`pnpm eval:habits`** checks today's rules and sentences against both files. It fails when a habit with 5 or more answers is under 80% fair, or when a slip, a rule or a sentence changed. An answer counts only while the habit still finds the slip and the coach still says exactly what the owner read.

**The third set (M2-11), answered on 2026-12-29.** At 09:41 the owner answered the page: P02 "not sure", P03 and P08 "no", the other eight "yes". P03 and P08 changed two rules: an even trade isn't named any more, and a check says which piece it could cost. That gave P01, P08 and P10 new words.

**The fourth set was asked in chat, without a page.** The message gave the three new sentences by their P numbers and asked "are these fair?". It showed no board and no general rule; the owner had seen both on the third page. The same message also described a plan for opening ideas. The one reply, at 09:47, was "Yes thats fair". It is stored as a "yes" for each of these three sentences, and for nothing else:

- Q01 (P01): "At move 17 you missed their knight check. It could cost you your queen."
- Q02 (P08): "At move 56 you missed their rook check. It could cost you your rook."
- Q03 (P10): "At move 28 you missed their bishop check. It could cost you your rook. They were already threatening it. The better move stopped it."

P03 wasn't asked again: it now reads as N01 did, which the owner called fair.

**Q04 (P10 again), answered on 2026-12-31.** The review of PR 52 found "They were already threatening it" untrue: the check was possible before, but the rook wasn't in danger yet. So the sentence lost those words. The owner was asked in chat, without a board, at 16:45 with that reason, and again at 17:10 without it: "Is this sentence for P10 fair, yes or no?"

- Q04 (P10): "At move 28 you missed their bishop check. It could cost you your rook. The better move stopped that check."

The reply, at 17:15, began "yes approve the PR." and went on with the answers to ten opening examples, the second question in that message. The sentence was the first question, so the "yes" is stored as the answer to Q04. Q03 stays as it was given, for the old words, and no longer counts.

## Opening ideas (M2-13)

**`openings.jsonl`** has the owner's answers to the page of ten opening ideas (`evals/review-openings.html`), one line for each: its `id` (O01 to O10), the `opening`, the `idea` (its id in the M2-13 task file), the `result` (`missed` or `played`), the position (`fen`), the move played (`move`), the best move (`best`) and the `answer` to "Is this useful and right for your opening?". For a `played` idea, `move` and `best` are the same.

The owner answered on 2026-12-31 at 17:15, in the same reply as Q04: "O01 yes, O02 yes, O03 yes, O04 yes, O05 yes, O06 yes, O07 yes, O08 yes, O09 yes, O10 yes".

`pnpm eval:habits` doesn't read this file. `test/acceptance/M2-13/review.test.ts` checks it, and fails when the coach would say anything else about one of the ten. Then ask the owner about the new sentence and store that answer as a new line with a new id.

## When a habit changed

When something changed on purpose:

1. Show the owner the slips that are new or say something else, and add the answers to `habits.jsonl`. Never edit an old answer.
2. Then run `node evals/habits.ts --save` to write `slips.json` again.

When the check starts to cover a sentence it couldn't see before, save it in the same PR and show the owner the sentences there. The old answers stop counting by themselves, so nothing the owner hasn't judged counts as fair. M2-06 did this for the free piece: N04 and N10 were judged again with that sentence as P04 and P09.

`evals/examples.json`, `examples-2.json`, `examples-3.json`, `examples-4.json` and `examples-openings.json` hold what the owner read. Don't build them again after the answers: an old answer would then count for a sentence the owner never saw.
