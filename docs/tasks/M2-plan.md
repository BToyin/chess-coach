# Milestone 2 plan: one habit at a time

> **Status:** approved by the owner on 2026-12-23 (Gate 1, spec 8.3; PR 37). The owner chose on 2026-12-22 to replace the pattern plan with habits, and on 2026-12-23 to add five changes from their own outline (spec D25).
> **Spec:** `docs/SPEC.md` v1.3, sections 5, 6.5, 9 (M2) and 10.1.

## Goal

Stop point B (spec 2.3): `coach report` names one habit to work on and gives one plain rule for the next game. `coach report --last` says whether the last game kept to it. The owner uses both for about 10 games, then takes one test: name the focus and its rule without looking back. If they can't, the report is made simpler first. If they can, they decide whether to build a drill.

## Acceptance criteria for this plan

- **AC1 Task files.** Every M2 task has a task file with owned paths, Tester yes/no, proposed risk, dependencies, Given/When/Then criteria, evidence, out of scope and rollback.
- **AC2 Spec in step.** The spec's goal, scope, section 6.5, M2 table, evals and decision log match this plan; what is on hold is marked; the changelog has a v1.3 entry; the README matches.
- **AC3 Habits chosen from evidence.** The plan says where each habit comes from, and which common advice was left out and why.
- **AC4 Defaults shown.** Every default is in spec 15, question 29, and in the PR.

## Tasks and order

One lane: each task waits for the one before it.

| Order | Task | Role | Tester | Risk | Owner input |
|---|---|---|---|---|---|
| 0 | [M2-00 Contracts](M2-00-contracts.md) | Planner | no | high | Approve |
| 1 | [M2-01 SEE](M2-01-see.md) | Tester, Implementer | yes | medium | – |
| 2 | [M2-02 Habit checks](M2-02-habit-checks.md) | Tester, Implementer | yes | medium | – |
| 3 | [M2-03 Focus](M2-03-focus.md) | Tester, Implementer | yes | medium | – |
| 3a | [M2-09 Fairer habit rules](M2-09-fairer-rules.md) (added 2026-12-24) | Planner, Tester, Implementer | yes | high | Approve |
| 3b | [M2-10 The idea behind the better move](M2-10-ideas.md) (added 2026-12-24, D26) | Planner, Tester, Implementer | yes | high | Approve |
| 3c | [M2-04 Example review](M2-04-example-review.md) | Tester + owner | – | high | Judge the examples (about 1 session) |
| 4 | [M2-05 `coach report`](M2-05-report-focus.md) | Implementer | no | medium | – |
| 5 | [M2-06 `coach report --last`](M2-06-last-game-focus.md) | Tester (updated tests), Implementer | yes (updated tests) | high | Try it on real games, then approve |
| 6 | [M2-07 Opening notes](M2-07-opening-notes.md) | Implementer | no | medium | – |
| 7 | [M2-08 M1 leftovers](M2-08-m1-leftovers.md) | Implementer | no | medium | – |
| 8 | [M2-AUDIT](M2-AUDIT.md) | Reviewer | – | low | Read the audit |
| 8a | [M2-11 Say what was missed](M2-11-say-what-was-missed.md) (added 2026-12-28) | Planner, Tester, Implementer, owner | yes | high | Judge about 10 examples, then approve |
| 8b | [M2-13 Opening ideas](M2-13-opening-ideas.md) (added 2026-12-29, D27) | Planner, Tester, Implementer, owner | yes | high | Judge about 10 examples, then approve |
| 9 | [M2-12 Follow-ups](M2-12-m2-followups.md) (added 2026-12-28) | Planner, Implementer | no | high | Approve |

M2-04 is a Tester task and starts once M2-10 has merged. The owner judged a first set of examples on 2026-12-24, before M2-10. The report is usable after M2-06.

## Where the habits come from

Published advice and data for players below 1000, then a check against the owner's own games. Figures from the owner's account are in the project's private report, not here (spec 4).

| Habit | Published | In the owner's games |
|---|---|---|
| `look_at_reply` | Missed threats and hung pieces are the two largest groups of mistakes at 600 to 1000 ([Chess Triage](https://chesstriage.com/chess-mistakes-by-rating/)); a hanging piece is the most common blunder at 1000 ([ChessStats](https://chessstats.gg/stats/rating-1000)) | Yes, the most frequent slip |
| `careful_when_winning` | About a third of mistakes at 800 to 1000 are made while winning (Chess Triage) | Yes, about the same share |
| `develop_first` | Too many pawn moves, and attacking before developing ([H. Soyama](https://www.chess.com/blog/IM-HAKUJI/7-mistakes-800-1200-rated-players-make-every-game-and-how-to-fix-them), [CM Olaffo](https://lichess.org/@/Olaffo/blog/the-3-most-common-blunders-under-1000-and-how-to-avoid-them/xYhSsB5c)) | Yes. Moving the same piece twice is more common than the pawn moves |
| `slow_down` (dropped, D26) | "Playing too fast" is on both coaches' lists | Rare; the owner called 0 of 4 examples fair |
| `keep_time` | Rare at this level: 7% of 10-minute games at 1000 reach under a tenth of the clock (ChessStats) | Far more often than that, so it is the first focus |

**Left out, because the owner's games don't show a cost:** castling early, bringing the queen out early, and missing free pieces.

**Openings.** For the Italian, guides say to develop fast, castle, and prepare the centre with c3 and d4 ([Exeter Chess Club](https://exeterchessclub.org.uk/node/737)). For the Pirc, they say to play ...g6, ...Bg7 and castle first, then hit the centre with ...e5 or ...c5 ([beginner's guide](https://www.chess.com/blog/NoteCode14/beginners-guide-to-the-pirc-defense), [Wikipedia](https://en.wikipedia.org/wiki/Pirc_Defence)). The two mistakes in M2-07 are the ones that repeat in the owner's games.

These are blog posts and two statistics sites, not controlled studies, and the sites count blunders differently. They were read on 2026-12-22 and used to choose what to check, not as proof.

## What changed from the old M2

Dropped: motif detectors, the classifier, `coach report --patterns`, golden sets A and B (about four owner sessions). Kept: SEE, the 20-game window, the clock report. New: habits, the focus, better or worse than before, one example of the focus on a board, the example review, opening notes.

## Owner time

About 4 to 5 sessions: this plan; M2-00; M2-09; M2-10; judging the examples; trying M2-06; the audit.

## Definition of done for M2

- All M2 tasks merged and the audit written.
- `coach report` and `coach report --last` work on the owner's account (stop point B).
