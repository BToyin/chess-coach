# M3-04: The game review in `coach report --last`

| Field | Value |
|---|---|
| Milestone | M3 |
| Role | Tester (tests), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **high**: the owner reads the wording on real games before approving |
| Depends on | M3-03 |
| Owned paths | `src/report/` (not `src/report/board-page/`), `src/patterns/`, `src/cli/commands/report.ts`, `src/cli/commands/analyze.ts`, `README.md`, `docs/SPEC.md`, `docs/tasks/`, `evals/`, the M1 and M2 tests in `test/acceptance/` (Tester), `docs/evidence/` |

## Goal

After a game, the owner reads a short review as a coach would give it: principle first, then a move they could find (spec 6.10).

## Acceptance criteria

- **AC1 The five parts.** Given an analysed last game, when `coach report --last` runs, then it shows the parts of spec 6.10 in order, leaves out a part with nothing true to say, and has at most `REVIEW_MAX_LINES` lines of text.
- **AC2 The turning point.** Given a move that cost at least `MISTAKE_DROP`, then it gives how the owner stood, the principle, the coach's move in words, and what the move played allowed if spec 6.10 has words for it. This also works when the move is no habit's slip, such as rapid-03 move 26. Given none, then "No big mistakes in this game."
- **AC3 Hard moves.** Given no theme fits, then it says what spec 6.9 says for that: one sentence when only one move worked, another when several did.
- **AC4 A good moment.** Given a move that fits spec 6.10 part 4, then one sentence praises it with its move number; else nothing.
- **AC5 The focus.** Then the focus result and the rule to take along are chosen exactly as in M2. If the owner failed the test of stop point B, these lines are made simpler here first.
- **AC6 The other reports.** Then `coach report` and `--details` use the coach's themes for "what you miss most".
- **AC7 Before M3.** Given a game with a costly move that has no `sound_moves` rows, then the report works as in M2 and says to run `coach analyze`.
- **AC8 Earlier tests.** Given an earlier test this changes, then a Tester updates it in its own commit, before the code.
- **AC9 Read as the owner.** Then the Reviewer reads the review of every sample game as the owner would, and finds no sentence untrue or unclear.

## Evidence expected

- Transcripts of `coach report --last` for at least 4 sample games: a win, a loss, one with no big mistake, and one with no theme at the turning point.
- Named tests per AC, and `pnpm eval:habits` and `pnpm eval:coach`.

## Out of scope

- The board page (M3-05). AI-written text.

## Rollback

Revert the squash commit; `--last` goes back to the M2 text.
