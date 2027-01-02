# M3-00: Contracts for the coach's move

| Field | Value |
|---|---|
| Milestone | M3 |
| Role | Planner |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **high**: `src/core/` and a migration (spec 8.7) |
| Depends on | The M3 plan |
| Owned paths | `src/core/`, `src/db/migrations/003-sound-moves.sql`, `test/unit/core/`, `test/unit/db/`, `test/acceptance/M1-01/init.test.ts` (the list of migrations), `docs/SPEC.md`, `docs/tasks/`, `.claude/agents/tester.md` |

## Goal

The types, constants and table that the other M3 tasks build on, so they can be frozen for the milestone.

## Interface

```ts
type CoachTheme = Idea | "fork" | "keep_guard" | "king_active" | "improve";   // COACH_THEMES: in the order of spec 6.9
// Not `Theme`: src/core/patterns.ts already exports one.

interface SoundMove { uci: Uci; win: number }       // win chance after the move, for the owner

interface CoachMove {
  uci: Uci; san: San;
  theme: CoachTheme | null;       // null: no theme fits
  piece: PieceRole | null;        // as in MissedIdea
  isEngineBest: boolean;          // the same move as move_evals.best_uci
  onlyMove: boolean;              // no other move was sound
}
```

## Acceptance criteria

- **AC1 Types.** Given `src/core/coach.ts`, then it exports `COACH_THEMES`, `CoachTheme`, `SoundMove` and `CoachMove` as above, also from `src/core/index.ts`.
- **AC2 Constants.** Given `src/core/constants.ts`, then it has `COACH_MULTIPV` 12, `COACH_NODES` 1,000,000, `COACH_MARGIN` 5 and `REVIEW_MAX_LINES` 16, each with its spec reference.
- **AC3 Table.** Given a database at migration 002 with data, when migrations run, then `sound_moves` exists as in spec 5, every other table and row is unchanged, and running them again changes nothing. `engine_configs` isn't rebuilt: the coach's search is stored there as pass 2 at `COACH_NODES`, which no other search uses, and it writes nothing to `eval_cache`.
- **AC4 Nothing else moves.** Then no command's behaviour changes: existing transcripts are byte-identical.
- **AC5 Agent rules.** Then `.claude/agents/tester.md` lists the new task numbers of the renumbered milestones and the M3 tasks with a Tester.

## Evidence expected

- AC1, AC2: the typecheck and named unit tests. AC3: a migration test on a database with rows. AC4: the evidence snapshots in `pnpm check`. AC5: the diff.

## Out of scope

- Running the search (M3-01) and picking a move (M3-02).

## Rollback

Revert the squash commit. The empty `sound_moves` table may stay in a database that already has it; nothing else reads it.
