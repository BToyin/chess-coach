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
- **AC4 No games.** Given an empty database, it prints the README's friendly message and points to `coach sync`; given games not yet analysed, it points to `coach analyze`.
- **AC5 Data and printing apart.** `src/report/` returns the report as data and reads the database with its own queries; only `src/cli/` prints (spec 4, 14).
- **AC6 Docs.** The README's usage section and `coach report --help` describe `--last`.

## Evidence expected

- Named tests for AC1 to AC5.
- Generated transcripts on the fixture database: the missed-rook-skewer game as the last game, a game with fewer than three blunders, an empty database.

## Out of scope

- `--patterns` (M2-05). Explanations (M3-06, M4).

## Rollback

Revert the squash commit; `report` goes back to its stub.
