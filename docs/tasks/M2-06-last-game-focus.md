# M2-06: Did I keep to my focus? `coach report --last` and `coach analyze`

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Tester (the updated tests, committed first), then Implementer (effort medium) |
| Lane | – (one lane) |
| Tester | **yes**, for the updated M1-06 and M1-17 tests only (spec 8.3) |
| Proposed risk | **high**: the owner reads the wording and the changed behaviour before approving |
| Depends on | M2-05 |
| Owned paths | `docs/SPEC.md`, `evals/`, `docs/evidence/M2-04/`, `test/acceptance/M2-04/eval.test.ts` (Tester), `docs/evidence/M2-05/`, `src/report/`, `src/cli/commands/report.ts`, `src/cli/commands/analyze.ts`, `README.md`, `test/acceptance/M1-05/`, `test/acceptance/M1-06/`, `test/acceptance/M1-07/`, `test/acceptance/M1-13/`, `test/acceptance/M1-17/`, `test/acceptance/M1-19/`, `test/acceptance/M2-03/analyze.test.ts`, `docs/evidence/M1-05/`, `docs/evidence/M1-06/`, `docs/evidence/M1-07/`, `docs/evidence/M1-13/`, `docs/evidence/M1-14/`, `docs/evidence/M1-17/`, `docs/evidence/M1-19/` |

## Goal

After a game, the coach first says whether the owner kept to the focus, then gives one thing to take into the next game. Boards are there for anyone who wants to see an example.

## Acceptance criteria

- **AC1 Focus first.** Given an analysed last game and a focus, when `coach report --last` runs, then after the game's name the first line says whether the goal was met, with the one number behind it (for example, "Not this time: 3:10 left at move 20. The goal is 5:00."), or that the game was too short to tell.
- **AC2 One thing to take away.** Then exactly one rule follows, chosen as in spec 6.5, with the move numbers where it happened and no move codes.
- **AC2b Low on time later.** Given a game with a `keep_time` slip whose goal was met and that came after move 20, when `keep_time` gives the rule, then it says to keep time after move 20 too, with the lowest clock of the game, and never "keep doing this". When the goal couldn't be judged, the usual clock rule is given.
- **AC3 Free piece.** Given that rule is `look_at_reply` and a slip has `freePiece`, then the line says which piece could be taken for free. `pnpm eval:habits` checks that sentence too.
- **AC4 Boards on request.** Given `--last` without `--board`, then no page is written and no browser opens; the last line names `coach report --last --board`. Given `--last --board`, then the output and page are what `--last` gave in M1, and `--no-open` still writes the page without opening it.
- **AC5 Analyze ends with the focus.** Given `coach analyze` finishes, then it prints how many games it analysed, then the focus and its rule, and no list of moves. `--verbose` prints exactly the M1 output instead, without the focus. When there is nothing to analyse, the output is the same line as before, alone.
- **AC6 No focus or not analysed.** Then both commands say what to run next.
- **AC7 One example of the focus.** Given a focus with slips in the last 20 analysed games, when `coach report --board` runs, then the board page shows only the slip that cost most, under the habit's name and rule, with no engine run; `--no-open` works as with `--last`. Given `keep_time`, or no slip, then it says there is no example and writes no page.
- **AC8 Earlier tests.** Given a Tester-written test of M1-06 or M1-17 that this changes, then a Tester updates it in its own commit (spec 8.3); the numbers it checks don't change.
- **AC9 The idea.** Then the idea behind the better move follows that rule, for the costliest of the habit's slips in the game that has an idea (spec 6.5), and nothing when none has one. `coach report --board` shows it too.

## Evidence expected

- Transcripts of `coach report --board --no-open`, `coach report --last`, `coach report --last --board --no-open` and `coach analyze` on the fixture games.
- Regenerated M1 transcripts, each changed line explained.
- Named tests per AC.

## Out of scope

- Changing the board page, beyond showing one example with the habit's name and rule above it.

## Rollback

Revert the squash commit; `--last` shows the boards again.
