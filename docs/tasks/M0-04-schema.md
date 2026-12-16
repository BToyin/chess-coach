# M0-04: Schema

| Field | Value |
|---|---|
| Milestone | M0 (order 4a, may run alongside M0-05) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: `src/db/migrations/**` is a high-risk path (spec 8.7) |
| Depends on | M0-03 |
| Owned paths | `src/db/` (connection, migration runner, migrations), `test/helpers/` |

## Goal

The SQLite schema from spec section 5, a safe migration runner, and the fixture loader that lets M1 lane B work without lane A's code (spec 8.4).

## Acceptance criteria

- **AC1 Tables.** Given an empty database, when migrations run, then every table in spec section 5 exists with every listed column. A test compares the database's tables and columns with a list copied from the spec.
- **AC2 Idempotent.** Given a migrated database, when migrations run again, then nothing changes and no error is raised.
- **AC3 Versioned.** Migrations are numbered SQL files, and the runner records which have run. A migration that fails is rolled back and raises the typed error from M0-03.
- **AC4 Location.** The database path comes from config, defaulting to `~/.chess-coach/coach.db`. Tests use an in-memory or temporary database.
- **AC5 Fixture loader.** Given fixture games in the `FixtureGame` format (M0-03), when `loadFixtures(db, paths)` runs, then the `games` and `plies` tables hold exactly those games and plies. Tested with one small game written for this test.
- **AC6 No destructive SQL.** No migration contains `DROP`, `DELETE` or `TRUNCATE`.

## Evidence expected

- `pnpm check` output, including the schema and loader tests.
- The list of tables and columns created (from the test output) in the PR body.

## Out of scope

- Repository code for each table (written by the M1 tasks that own those tables).
- Real fixtures (M0-05).

## Rollback

Revert the squash commit. No real databases exist yet.
