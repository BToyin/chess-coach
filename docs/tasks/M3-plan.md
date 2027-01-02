# Milestone 3 plan: teach the theme, not the computer's move

> **Status:** waiting for the owner's approval (Gate 1, spec 8.3).
> **Spec:** `docs/SPEC.md` v1.4, sections 6.9, 6.10, 9 (M3), 10.7 and D28.

## Goal

The owner's request of 2027-01-02: "rather than always instructing or informing me about making the next best move - I should instead make the next logical move that sticks to good chess principles and themes".

After a game, `coach report --last` reads like a short review by a coach: how the opening went, the turning point, one good moment, and one thing to take along. For a mistake it gives the principle first, then a move a player below 1000 could find.

**Stop point C:** the owner uses it for about 10 games, then decides whether to build the drill (now Milestone 4), and of what kind.

## What it will look like

A sketch for the sample game `missed-rook-skewer`. The wording is settled in M3-04, where the owner reads it before it merges.

```
Your last game: 2026-01-31 12:00, rapid 10 min, you played White, you lost on time.
Your focus: kept. You had 5:02 left at move 20. The goal is 5:00.

The turning point was move 28. You were winning.
  Ask what check they could give next, and stop it.
  Their bishop was about to check your king. King to b2 steps out of the way.
  You moved your rook instead, and the check won it.

Take this into your next game: have 2 minutes left at move 30.
To see it on a board, run "coach report --last --board".
```

The computer's own choice there was another quiet move. About 25 moves were nearly as good, so the coach is free to show the one that teaches something.

## Acceptance criteria for this plan

- **AC1 Task files.** Every M3 task has a task file with owned paths, Tester yes/no, proposed risk, dependencies, Given/When/Then criteria, evidence, out of scope and rollback.
- **AC2 Spec in step.** The spec's goal, scope, data model, sections 6.9 and 6.10, M3 table, evals, decision log and changelog match this plan; the later milestones are renumbered; the README matches.
- **AC3 Tried first.** The plan gives what the idea did on the sample games before anything is built.
- **AC4 Defaults shown.** Every default is in spec 15, question 37, and in the PR.

## Tasks and order

One lane: each task waits for the one before it.

| Order | Task | Role | Tester | Risk | Owner input |
|---|---|---|---|---|---|
| 0 | [M3-00 Contracts](M3-00-contracts.md) | Planner | no | high | Approve |
| 1 | [M3-01 Sound moves](M3-01-sound-moves.md) | Tester, Implementer | yes | medium | – |
| 2 | [M3-02 The coach's move](M3-02-coach-move.md) | Planner, Tester, Implementer | yes | high | Approve |
| 3 | [M3-03 Example review](M3-03-example-review.md) | Tester + owner | – | high | Judge 12 examples (about 1 session), then approve |
| 4 | [M3-04 The game review](M3-04-game-review.md) | Tester, Implementer | yes | high | Read it on real games, then approve |
| 5 | [M3-05 The board page](M3-05-board-page.md) | Tester, Implementer | yes (updated tests) | high | Open the page, then approve |
| 6 | [M3-AUDIT](M3-AUDIT.md) | Reviewer | – | low | Read the audit |

The owner judges the examples before any report changes, because in M2 the owner's answers changed the product most (agent log, M2).

## Tried on the sample games

On 2027-01-02, with throwaway scripts and a small build of Stockfish 19 at 1 million nodes, on 34 different moves that cost 10 points or more:

| | Moves |
|---|---|
| More than one move was nearly as good as the best | 19 of 34 |
| A theme can be named, from the engine's best move (today) | 14 of 34 |
| A theme can be named, from any sound move | 18 of 34 |
| The same, with four new themes | about 21 of 34 |

For the other 13 the coach names no theme. It says that only one move worked, or that several were fine and names one. The new themes were tried roughly, so these numbers will move. Nobody has yet checked by hand that each theme is right: that is M3-02's tests and M3-03.

## What we looked at

Read on 2027-01-02, to choose what to build, not as proof.

- **GothamChess** (Levy Rozman). His book has a part for 0 to 800 and one for 800 to 1200, and teaches one routine, "checks, captures, attacks" ([a reader's review](https://www.chess.com/blog/vitualis/book-review-levy-rozman-gothamchess-how-to-win-at-chess)). He says he first finds a student's weak spots, then makes a practical plan ([chess.com interview](https://www.chess.com/article/view/coach-of-the-month-im-levy-rozman)). The plan borrows one routine, plain talk and practical advice. It doesn't copy his words or pretend to be him.
- **Maia-3** ([code](https://github.com/CSSLab/maia3)) predicts the moves people of a given rating play, [from 600 to 2600 on Lichess](https://lichess.org/@/ashtonanderson/blog/announcing-maiachesscom/DWhVq7m0). Not used now: it needs Python and a model download, and says what players do play, not what teaches them. If the owner finds the coach's moves too hard in M3-03, it is the next thing to try.

## Left out

- Help during a game. That is against fair play, and the coach reads finished games only.
- AI-written text. The review uses fixed sentences; Milestone 5 can add it.
- More openings, and plans for a whole game.

## Owner time

About 4 to 5 sessions: this plan; M3-00; M3-02; judging the examples; trying M3-04 and M3-05; the audit.

## Definition of done for M3

- All M3 tasks merged and the audit written.
- `coach analyze`, then `coach report --last`, gives the review on the owner's account (stop point C).
