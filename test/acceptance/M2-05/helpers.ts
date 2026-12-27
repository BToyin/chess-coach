/** Set-up for the M2-05 acceptance tests: a stored focus, and the report as printed. */

import type { Database } from "better-sqlite3";
import { contextSettings, timeBucketOf } from "../../../src/analysis/context.ts";
import { focusLines } from "../../../src/cli/commands/report.ts";
import type { FocusReason, Habit } from "../../../src/core/index.ts";
import { insertFocus } from "../../../src/db/repos/focuses.ts";
import {
  type ClockMeasures,
  clockMeasures,
  type FocusView,
  focusReport,
} from "../../../src/report/index.ts";
import { addGame, type GameSpec } from "../M2-02/helpers.ts";
import { newest } from "../M2-03/helpers.ts";

/** Stores a focus picked just after the newest game, with these counts behind it. */
export function pick(
  db: Database,
  habit: Habit | "slow_down",
  reason: FocusReason,
  [slipGames, slipNotWon, windowGames]: [number, number, number] = [0, 0, 20],
): void {
  insertFocus(db, {
    habit: habit as Habit,
    reason,
    ...newest(db),
    slipGames,
    slipNotWon,
    windowGames,
    createdAt: 0,
  });
}

export function view(db: Database): FocusView {
  const report = focusReport(db);
  if (report.kind !== "focus") throw new Error(`No focus: ${report.kind}`);
  return report;
}

export const lines = (db: Database): string[] => focusLines(focusReport(db));

export const clock = (db: Database): ClockMeasures =>
  clockMeasures(db, (ms, base) => timeBucketOf(ms, base, contextSettings()));

export const detailLines = (db: Database): string[] => focusLines(focusReport(db), clock(db));

/** The report with wrapped lines joined again, to look for a whole sentence. */
export const text = (output: readonly string[]): string => output.join(" ");

/** Stores a game an hour after the newest one. */
export function playGame(db: Database, spec: GameSpec): void {
  const { count, last } = db
    .prepare<[], { count: number; last: number | null }>(
      "SELECT COUNT(*) AS count, MAX(end_time) AS last FROM games",
    )
    .get() ?? { count: 0, last: null };
  const id = addGame(db, count % 2 === 0 ? "white" : "black", spec, `test:long-${count}`);
  if (last !== null)
    db.prepare("UPDATE games SET end_time = ? WHERE id = ?").run(last + 3_600_000, id);
}
