# M2-05: `coach report` shows the focus

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Implementer (effort medium) |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **medium**: changes an existing command |
| Depends on | M2-03, M2-04 |
| Owned paths | `src/report/`, `src/cli/commands/report.ts`, `README.md`, `test/acceptance/M1-07/`, `test/acceptance/M1-13/` (help text only) |

## Goal

`coach report` answers "what should I work on in my next games?" in a few plain lines.

## Example (invented numbers)

```
YOUR FOCUS FOR 10 GAMES (3 played, kept in 2)
Keep time for the end.

In your next game: have 5 minutes left at move 20.
Why: you ran very low on time in 6 of your last 20 games.

Also watch: before you move, look at every check and capture they would have.
Going well: you rarely blunder by moving too fast.
```

## Acceptance criteria

- **AC1 Focus first.** Given a focus, when `coach report` runs, then it prints the habit's name, its rule, why (counts of games only), and how many of the 10 games are done and kept, in that order, using the sentences of spec 6.5.
- **AC2 The clock goal.** Given `keep_time`, then the goal is half the base time of the owner's most recent game with a clock, written as minutes ("5 minutes").
- **AC3 Also watch, going well.** Then at most one line each, by the rules of spec 6.5, and no line when nothing qualifies.
- **AC4 Beginner words.** Then the output has no move codes, engine lines, percentages, scores or habit ids, and fits in 20 lines.
- **AC5 Details.** Given `--details`, then it adds per habit the games with a slip and the games it applies to, and the clock measures of spec 6.4 (blunders per 100 moves by time bucket and for fast moves, time-trouble games, median clock left at move 15).
- **AC6 Nothing yet.** Given no games, no analysed game, or no focus, then it says what to run next.
- **AC7 One place for words.** Then the sentences live in one file in `src/report/`, which M2-06 reuses.

## Evidence expected

- Transcripts of `coach report` and `coach report --details` on the fixture games, with the counts worked out by hand in the PR.
- Named tests for each AC, including a test that scans the output for move codes and percentages (AC4).
- `pnpm eval:habits` output.

## Out of scope

- `--last` (M2-06) and opening notes (M2-07).

## Rollback

Revert the squash commit.
