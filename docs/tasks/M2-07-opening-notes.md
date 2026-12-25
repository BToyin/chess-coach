# M2-07: Notes on the Italian and the Pirc

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Implementer (effort medium) |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **medium**: `src/patterns/` (spec 8.7) |
| Depends on | M2-06 |
| Owned paths | `docs/SPEC.md`, `src/patterns/`, `src/report/`, `src/cli/commands/report.ts`, `README.md` |

## Goal

The owner plays the Italian as White and the Pirc as Black. `coach report --details` shows how each is going and the one early mistake that keeps coming back.

## Acceptance criteria

- **AC1 Recognised.** Given a game, then it is Italian or Pirc by the rules of spec 6.5: Nf3 and Bc4 in either order for the Italian, and only 1.e4 d6 for the Pirc. Every other game is neither.
- **AC2 Italian.** Given the bishop on c4 moves again within 15 moves without capturing, costs 5 points or more, and the engine's best move wasn't with that bishop, then it counts; a cheaper or later one doesn't.
- **AC3 Pirc.** Given ...Bg4 before ...Bg7 and castling are both done, costing 5 points or more, then it counts.
- **AC4 Shown.** Given `coach report --details`, then each opening played in the last 20 games shows its games, wins, draws and losses. The tip appears only if its mistake happened in at least 2 games.
- **AC5 Only there.** `coach report` without `--details` and `coach report --last` don't change, and an opening note is never the focus.

## Evidence expected

- Named tests on constructed games for AC1 to AC3; a transcript for AC4 and AC5.
- `pnpm eval:habits` output, unchanged.

## Out of scope

- Other openings, named lines and move orders to memorise.

## Rollback

Revert the squash commit.
