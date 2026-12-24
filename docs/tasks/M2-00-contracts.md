# M2-00: Contracts for habits and the focus

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Planner |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **high**: `src/core/` and a migration (spec 8.7) |
| Depends on | M1-19 |
| Owned paths | `src/core/`, `src/db/migrations/002-focuses.sql`, `test/unit/core/`, `test/unit/db/`, `test/acceptance/M1-01/init.test.ts` (the list of migrations), `docs/SPEC.md`, `docs/tasks/M2-00-contracts.md`, `docs/tasks/M2-03-focus.md`, `docs/tasks/M2-05-report-focus.md`, `docs/tasks/M2-plan.md` |

## Goal

The types, constants and table every other M2 task builds on, so they can be frozen for the milestone. Also the M1 leftovers the owner accepted for "when contracts next open" (spec 15, questions 10, 12 and 25).

## Interface

```ts
type Habit = "keep_time" | "look_at_reply" | "careful_when_winning" | "develop_first" | "slow_down";

interface HabitSlip { ply: number; freePiece: PieceRole | null }  // freePiece: look_at_reply only

interface HabitResult {
  habit: Habit;
  applies: boolean;
  slips: HabitSlip[];          // empty when it doesn't apply
  goalMet: boolean | null;     // null: doesn't apply, or can't be judged
}

interface GameHabits {
  gameId: string;
  endTime: EpochMs;
  won: boolean;                 // a draw is not a win
  goalClockMs: number | null;   // the owner's clock after move CLOCK_GOAL_MOVE
  lowestClockMs: number | null;
  results: Record<Habit, HabitResult>;
}

interface HabitSummary { habit: Habit; games: number; slipGames: number; slipNotWon: number; eligible: boolean }

type FocusReason = "first" | "evidence" | "too_few_games" | "nothing_stands_out";

interface Focus {
  id: number; habit: Habit; reason: FocusReason;
  afterGameId: string; afterEndTime: EpochMs;
  slipGames: number; slipNotWon: number; windowGames: number; createdAt: EpochMs;
}
```

## Acceptance criteria

- **AC1 Types.** Given `src/core/habits.ts`, then it exports `Habit` (the five of spec 6.5, in list order as `HABITS`), `HabitSlip`, `HabitResult`, `GameHabits`, `HabitSummary`, `FocusReason` and `Focus` as in the interface above, exported from `src/core/index.ts`.
- **AC2 Constants.** Given `src/core/constants.ts`, then it has `CLOCK_GOAL_MOVE` 20, `CLOCK_GOAL_SHARE` 0.5, `WINNING_MIN` 80, `DEVELOP_MAX_MOVE` 15, `HABIT_COST_MIN` 5, `FOCUS_GAMES` 10, `HABIT_MIN_SLIP_GAMES` 3, `OPENING_TIP_MIN_GAMES` 2, `GOING_WELL_MIN_GAMES` 5, `GOING_WELL_MAX_SHARE` 0.1 and `TREND_MIN_CHANGE` 5, each with its spec reference. `WINDOW_GAMES` and `MIN_ANALYSED_GAMES` are reused.
- **AC3 Table.** Given a database at migration 001 with data, when migrations run, then `focuses` exists as in spec 5, every other table and row is unchanged, and running them again changes nothing.
- **AC4 Question 10.** `MONTH_END_MARGIN_MS` is in `src/core/constants.ts` with its present value.
- **AC5 Question 12.** `CHESSCOM_RETRY_AFTER_MAX_MS` (10 minutes) is in the constants, and the two error texts in question 12 are in `src/core/errors.ts`, used only when the caller asks for them, so nothing changes before M2-08.
- **AC6 Question 25.** On macOS, the fix of `EngineNotFoundError` can carry the `brew install stockfish` hint; the platform is passed in, never read inside `src/core/`.
- **AC7 Nothing else moves.** No behaviour of any command changes: existing transcripts are byte-identical.
- **AC8 Owner's answers.** Then spec 6.5, D23 and questions 20, 22 and 29 say the owner accepted the defaults on 2026-12-23, and the Reviewer's wording notes on PR 37 are fixed, except "even from across the board", which the owner judges at M2-06.

## Evidence expected

- AC1, AC2, AC4 to AC6: the typecheck and named unit tests.
- AC3: a migration test on a database with rows.
- AC7: evidence snapshots in `pnpm check`.
- AC8: the diff.

## Out of scope

- Using the new constants and texts in `src/data/`, `src/config/` and `src/cli/` (M2-08).
- Removing the paused pattern and drill types.

## Rollback

Revert the squash commit. The `focuses` table may stay in a database that already has it; nothing else reads it.
