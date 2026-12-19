# M1-07: `coach report --last`

| Field | Value |
|---|---|
| Milestone | M1 (after both lanes and the owner's integration check) |
| Role | Implementer (effort medium) |
| Lane | – (join) |
| Tester | no |
| Proposed risk | **low** |
| Depends on | M1-03, M1-06, the integration check |
| Owned paths | `src/report/`, `src/cli/commands/report.ts`, `src/cli/board.ts`, `README.md` |

## Goal

The first useful command (stop point A): after a game, `coach report --last` shows the owner the three worst blunders they made (spec S7).

## Acceptance criteria

- **AC1 Three worst.** Given analysed games, when `coach report --last` runs, then it shows the three blunders with the largest drop in the game with the latest `end_time`, worst first.
- **AC2 Each blunder.** Each shows: a Unicode board of the position before the move, from the owner's side; the move number and move played; the better move; win% before → after; the refutation line in SAN (up to `REFUTATION_MAX_PLIES` plies); and the owner's clock after the move with its time bucket, or "clock unknown".
- **AC3 Fewer blunders.** Given one or two blunders, those are shown and the report says the rest of the game had no blunders; given none, it says the game had no blunders.
- **AC4 No games.** Given an empty database, it says there are no games yet (README, "What it will do") and points to `coach sync`; given games not yet analysed, it points to `coach analyze`.
- **AC5 Data and printing apart.** `src/report/` returns the report as data and reads the database with its own queries; only `src/cli/` prints (spec 4, 14).
- **AC6 Docs.** The README's usage section and `coach report --help` describe `--last`.

## Evidence expected

- Named tests for AC1 to AC5.
- Named tests for AC3 and AC4 (fewer than three blunders, none, an empty or unanalysed database), because the evidence home always holds the same fixture games.
- Generated transcripts on the fixture database, whose last game is the missed-rook-skewer game (M1-00 AC9): `coach analyze`, then `coach report --last`.

## Out of scope

- `--patterns` (M2-05). Explanations (M3-06, M4).

## Rollback

Revert the squash commit; `report` goes back to its stub.
