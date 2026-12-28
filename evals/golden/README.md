# The owner's answers (M2-04)

**`habits.jsonl`** has one line per answered example: its `id` on the review page, the `habit`, the `kind` (`slip`, `look_alike` or `made_up`), the position (`fen`), the move played (`move`), the better move (`best`, or null) and the `answer` to "Is this fair advice?" (`yes`, `no` or `not sure`). E01 to E27 are from the first page, N01 to N13 from the second. P01 to P11 are on the third page (`evals/review-3.html`).

**`slips.json`** has every slip the checks found when it was last saved, each habit's rule, and what the coach said about each slip: the check or capture that was overlooked, or the piece they could win, then the idea behind the better move (null: only the rule).

**`pnpm eval:habits`** checks today's rules and sentences against both files. It fails when a habit with 5 or more answers is under 80% fair, or when a slip, a rule or a sentence changed. An answer counts only while the habit still finds the slip and the coach still says exactly what the owner read.

When something changed on purpose:

1. Show the owner the slips that are new or say something else, and add the answers to `habits.jsonl`. Never edit an old answer.
2. Then run `node evals/habits.ts --save` to write `slips.json` again.

When the check starts to cover a sentence it couldn't see before, save it in the same PR and show the owner the sentences there. The old answers stop counting by themselves, so nothing the owner hasn't judged counts as fair. M2-06 did this for the free piece: N04 and N10 count again only after the owner judges them with that sentence.

`evals/examples.json`, `evals/examples-2.json` and `evals/examples-3.json` hold what the owner read. Don't build them again after the answers: an old answer would then count for a sentence the owner never saw.
