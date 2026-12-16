# M0-03: Contracts

| Field | Value |
|---|---|
| Milestone | M0 (order 3) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: `src/core/**` is a high-risk path (spec 8.7) |
| Depends on | M0-01 |
| Owned paths | `src/core/` |

## Goal

The shared types, constants and errors every later task codes against, frozen for each milestone (spec 8.3).

## Acceptance criteria

- **AC1 Types.** `src/core/` exports types for `Game`, `Ply`, `Eval`, `MoveEval`, `Blunder`, `Pattern` and sub-patterns (spec 6.3), `TimeBucket`, `TimeTheme` (spec 6.5), `Facts` (spec 6.4), `DrillItem`, `DrillSession`, `DrillAttempt`, `SrsState`, `KpiSnapshot` and `Config`. Field names match the spec section 5 columns, in camelCase.
- **AC2 Fixture format.** A `FixtureGame` type defines the fixture format shared by M0-04 and M0-05: the anonymised PGN plus a list of plies with `fenBefore`, `fenAfter`, `fenKeyBefore`, `san`, `uci`, `side`, `clockMsAfter` and `clockKnown`.
- **AC3 Constants.** Every threshold in spec section 6 is a named constant with its default and a comment naming the spec section: blunder and mistake drops, node budgets, pool size rule, time-bucket and fast-move limits, time-theme eligibility and the 40% share, Leitner intervals, drill size, candidate cap. Piece values P1 N3 B3 R5 Q9.
- **AC4 Errors.** Typed errors for: config invalid, engine not found, engine timeout, chess.com not found, chess.com rate-limited, database migration failed.
- **AC5 No logic.** `src/core/` contains types, constants and error classes only: no I/O and no functions beyond error constructors.
- **AC6 Typecheck.** `pnpm check` passes. A unit test asserts a few constants match the spec values (for example, the blunder drop is 15).

## Evidence expected

- `pnpm check` output.
- A short table in the PR body mapping each spec section 5 table to its type.

## Out of scope

- The database schema (M0-04).
- Any behaviour.
