# M2-05: `coach report` shows the focus

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Implementer (effort medium) |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **medium**: changes an existing command |
| Depends on | M2-03, M2-04 |
| Owned paths | `src/report/`, `src/patterns/focus.ts` (AC9), `evals/words.ts` (AC7), `src/cli/commands/report.ts`, `README.md`, `test/acceptance/M1-07/`, `test/acceptance/M1-13/` (help text only) |

## Goal

`coach report` answers "what should I work on in my next games?" in a few plain lines.

## Example (invented numbers)

```
YOUR FOCUS FOR 10 GAMES (3 played, kept in 2)
Keep time for the end.

In your next game: have 5 minutes left at move 20.
Why: you ran very low on time in 6 of your last 20 games, and you didn't win 5 of them.
The 20 games before: 8. About the same.

Also watch: before you move, look at every check and capture they would have,
even from across the board.
Going well: you bring your pieces out early.
```

## Acceptance criteria

- **AC1 Focus first.** Given a focus, when `coach report` runs, then it prints the habit's name, its rule, why (the sentence of spec 6.5 for the focus's reason, including a first focus with no slips), the idea missed most when there is one, and how many of the 10 games are done and kept, in that order, using the sentences of spec 6.5.
- **AC2 The clock goal.** Given `keep_time`, then the goal is half the base time of the owner's most recent game with a clock, written as minutes ("5 minutes").
- **AC3 Also watch, going well.** Then at most one item each (a long rule may wrap onto a second line), by the rules of spec 6.5, and no line when nothing qualifies.
- **AC4 Beginner words.** Then the output has no move codes, engine lines, percentages, scores or habit ids, and fits in 20 lines.
- **AC5 Details.** Given `--details`, then it adds per habit the games with a slip, how many of those weren't won, and the games it applies to, and the clock measures of spec 6.4 (blunders per 100 moves by time bucket and for fast moves, time-trouble games, median clock left at move 15).
- **AC6 Nothing yet.** Given no games, no analysed game, or no focus, then it says what to run next.
- **AC7 One place for words.** Then the sentences live in one file in `src/report/`, which M2-06 and `evals/words.ts` reuse, so `pnpm eval:habits` notices a changed sentence.
- **AC8 Better or worse.** Given 40 analysed games, then one line gives the focus's slip games in the 20 games before and says better, worse or about the same: a difference of 5 is better or worse, 4 is about the same. With 39 there is no line, and `--details` says how many more games it needs. Given the habit applied to no game in one of the two groups, then there is no line either, and `--details` says so.
- **AC9 A dropped habit.** Given a stored focus that is no longer a habit (`slow_down`, dropped in M2-10), then `coach report` and `coach analyze` don't fail: a new focus is picked at once.

## Evidence expected

- Transcripts of `coach report` and `coach report --details` on the fixture games, with the counts worked out by hand in the PR.
- Named tests for each AC, including a test that scans the output for move codes and percentages (AC4).
- `pnpm eval:habits` output.

## Out of scope

- `--last` (M2-06) and opening notes (M2-07).

## Rollback

Revert the squash commit.
