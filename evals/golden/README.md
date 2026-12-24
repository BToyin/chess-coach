# The owner's answers (M2-04)

`habits.jsonl` has one line per answered example: its `id` on the review page, the `habit`, the `kind` (`slip`, `look_alike` or `made_up`), the position (`fen`), the move played (`move`), the better move (`best`, or null) and the `answer` to "Is this fair advice?". `counts` is true when the rules still find the slip and the coach still says exactly the same about it. A look-alike never counts, because the coach gives no advice on it.
