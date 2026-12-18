# M1-03: PGN ingest

| Field | Value |
|---|---|
| Milestone | M1 (lane A, 3 of 3) |
| Role | Implementer (effort medium) |
| Lane | A |
| Tester | no |
| Proposed risk | **medium**: it changes `src/cli/commands/sync.ts`, an existing file (spec 8.7) |
| Depends on | M1-02 |
| Owned paths | `src/data/ingest/`, `src/db/repos/plies.ts`, `src/cli/commands/sync.ts`, `docs/evidence/M1-02/` |

## Goal

Every stored game becomes `plies` rows with positions, moves and clocks, which the engine lane analyses (spec 5, 6.4).

## Acceptance criteria

- **AC1 Matches the fixtures.** Given each fixture game's PGN, when it is ingested, then `fen_before`, `fen_after`, `fen_key_before`, `san`, `uci`, `side`, `clock_ms_after` and `clock_known` equal the plies in its M0-05 fixture file (M0-05 AC3).
- **AC2 Standard UCI.** Castling is written `e1g1` / `e1c1` / `e8g8` / `e8c8`, not king-takes-rook (ADR 001), using M1-00's `standardUci`; promotions carry the piece letter; `fen_key_before` uses M1-00's `fenKey`.
- **AC3 Both colours.** `is_mine` is true on exactly the owner's moves, for games as White and as Black.
- **AC4 Time spent.** For the owner's moves: previous own clock − clock after this move + increment; the first move uses the base time.
- **AC5 Clock edge cases (spec 6.4).** Given a game with no clock comments, then every ply has `clock_known = 0` and null clock and time spent. Given one missing comment, then that ply's clock and time spent, and the owner's next time spent, are null. Given an unknown increment, time spent uses 0 and `time_spent_approx = 1`. Given a negative time spent, it is clamped to 0 and marked approximate.
- **AC6 Wired into sync.** Given new games, when `coach sync` runs, then their plies are stored in the same run, and so are those of any stored game that has none yet (games synced before this task merged); re-ingesting a game is a no-op; a game whose PGN won't parse is reported by id and skipped, and the rest are stored.

## Evidence expected

- Named tests for AC1 to AC6 (AC1 loops over every fixture game).
- Generated transcript of `coach sync --help` showing the ingest is documented. If this changes M1-02's transcripts, regenerate them with `pnpm evidence M1-02` and explain the change (M1 plan).

## Out of scope

- Engine analysis (lane B). Context tags (M1-06).

## Rollback

Revert the squash commit; sync stores games without plies.
