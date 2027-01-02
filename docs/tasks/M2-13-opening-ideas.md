# M2-13: Typical ideas of your openings

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Planner (spec), Tester (tests, examples page), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **high**: `docs/SPEC.md` and `evals/golden/` (spec 8.7), and the owner reads the wording |
| Depends on | M2-11 |
| Owned paths | `docs/SPEC.md`, `docs/tasks/`, `README.md`, `src/patterns/`, `src/report/`, `src/cli/commands/report.ts`, `evals/`, the M2 tests in `test/acceptance/`, `docs/evidence/` |

## Goal

The owner's request of 2026-12-29: "some of the advice actually needs to be very specific towards the opening i am playing. Otherwise some thematic ideas, text book moves and ideas would be missed […] I want to be told about thematic ideas that I'm missing".

The coach learns a short list of typical ideas for the owner's two openings. It names one only when the engine's best move was that idea, so it never recommends a book move that is wrong in the position.

## Rules

They are in spec 6.5, "Opening ideas". In short: over the owner's first 15 moves in a recognised Italian or Pirc, an idea is **missed** when the engine's best move is that idea, the move played isn't the same idea, and it cost at least `HABIT_COST_MIN`. It is **played** when the move played is the idea and cost less than that.

## Interface

```ts
// src/patterns/openings.ts
type OpeningIdeaId = "d4" | "c3" | "nd5" | "e5" | "f7" | "break" | "ng4" | "nfd7" | "b5" | "pin";
interface OpeningIdea { ply: number; id: OpeningIdeaId; san: San; target: PieceRole | null }
// GameOpening gains:
missedIdeas: OpeningIdea[];   // in the order played; san is the best move
playedIdeas: OpeningIdea[];   // san is the move played
```

## Acceptance criteria

- **AC1 Each idea.** Given a position in one of the two openings where spec 6.5's condition for an idea is true of the engine's best move, and the owner played something else at a cost of 5 or more, then `missedIdeas` has it, with the move, and the target piece for `nd5` and `b5`.
- **AC2 Only when true.** Given the condition is not met, the cost is 4.99, move 16, another opening, or the owner played the same idea another way (for example Qb3 instead of Ng5), then nothing is missed.
- **AC3 Played ideas.** Given the owner played an idea at a cost below 5, then `playedIdeas` has it.
- **AC4 `coach report --last`.** Given the last game is an Italian or a Pirc, then after the takeaway it says which opening it was and the costliest missed idea, or, if none was missed, the last idea played. With neither, it says nothing about the opening. This is separate from the focus and never changes it.
- **AC5 `coach report --details`.** Then under the opening table, each opening lists the ideas missed and played, with the number of games.
- **AC6 `coach report`.** Given an idea missed in at least `OPENING_TIP_MIN_GAMES` games of the last 20, then one line names the one missed in most games (ties: table order, Italian first). Else no line.
- **AC7 Nothing else changes.** Then no habit result, focus or number changes, and earlier sentences stay word for word.
- **AC8 The owner judges.** Given the new sentences, then a page shows about 10 examples to the owner, from the sample games and made-up positions checked with Stockfish, before the PR is opened.
- **AC9 Read as the owner.** Then the Reviewer reads every new sentence on the sample games as the owner would, and finds none untrue or unclear.

## Evidence expected

- The Tester's tests in `test/acceptance/M2-13/`, committed before the code.
- Every idea missed or played in the 12 sample games, checked by hand against the board. Expected at least: rapid-06 move 9 Nd5, rapid-03 move 5 ...Ng4, rapid-09 move 10 ...b5.
- Regenerated report transcripts.

## Out of scope

- Other openings, and the owner's Italian set-up against anything but 1...e5. Lines to memorise, an opening book, or any engine run.
- Making an opening idea the focus.

## Rollback

Revert the squash commit. No stored data changes.
