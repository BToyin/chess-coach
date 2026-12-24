/** M2-03: what the acceptance tests don't cover: the list of analysed games and the lock. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Habit, HabitSummary } from "../../../src/core/index.ts";
import { openMigratedDatabase } from "../../../src/db/index.ts";
import { pickByEvidence } from "../../../src/patterns/focus.ts";
import { gameHabits, updateFocus } from "../../../src/patterns/index.ts";
import { analysedGames } from "../../../src/patterns/load.ts";
import { emptyDb } from "../../acceptance/M2-02/helpers.ts";
import { play, storedFocuses, times } from "../../acceptance/M2-03/helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

describe("analysedGames", () => {
  it("lists exactly the games gameHabits can check, newest first, with whether clocks are known", () => {
    play(db, ["n-", "p-", "+", "u-", "T=", "np+"]);
    // A game whose moves couldn't be read has no plies, so it isn't analysed.
    play(db, ["+"]);
    const unread = db.prepare("SELECT id FROM games ORDER BY end_time DESC LIMIT 1").pluck().get();
    db.prepare("DELETE FROM move_evals WHERE game_id = ?").run(unread);
    db.prepare("DELETE FROM plies WHERE game_id = ?").run(unread);

    const games = analysedGames(db);
    const checkable = db
      .prepare<[], string>("SELECT id FROM games ORDER BY end_time DESC, id DESC")
      .pluck()
      .all()
      .map((id) => gameHabits(db, id))
      .filter((habits) => habits !== null);
    expect(games).toHaveLength(3);
    expect(games).toEqual(
      checkable.map((h) => ({
        id: h.gameId,
        endTime: h.endTime,
        hasClock: h.results.keep_time.applies,
      })),
    );
    expect(games.map((g) => g.hasClock)).toEqual([true, true, false]);
  });
});

describe("pickByEvidence", () => {
  const summary = (habit: Habit, slipGames: number, slipNotWon: number): HabitSummary => ({
    habit,
    games: 20,
    slipGames,
    slipNotWon,
    eligible: slipGames >= 3,
  });

  it("leaves the summaries it was given in their order", () => {
    const summaries = [summary("keep_time", 3, 1), summary("look_at_reply", 4, 4)];
    const before = structuredClone(summaries);
    expect(pickByEvidence(summaries)).toEqual({ habit: "look_at_reply", reason: "evidence" });
    expect(summaries).toEqual(before);
  });
});

describe("updateFocus", () => {
  it("raising MIN_ANALYSED_GAMES later doesn't store a focus on every run", () => {
    const overrides = { MIN_ANALYSED_GAMES: 30 };
    play(db, times(5, "+"));
    expect(updateFocus(db)?.reason).toBe("first");
    play(db, times(10, "+"));
    const tooFew = updateFocus(db, { overrides });
    expect(tooFew?.reason).toBe("too_few_games");
    expect(updateFocus(db, { overrides })).toEqual(tooFew);
    expect(storedFocuses(db)).toHaveLength(2);
  });

  it("takes the write lock before it looks, so two runs can't both pick", () => {
    const dir = mkdtempSync(join(tmpdir(), "coach-focus-"));
    const path = join(dir, "coach.db");
    const first = openMigratedDatabase({ dbPath: path });
    const second = openMigratedDatabase({ dbPath: path });
    try {
      second.pragma("busy_timeout = 0");
      play(first, times(5, "+"));
      const focus = updateFocus(first);
      first.exec("BEGIN IMMEDIATE");
      // Nothing is due, so only the lock itself can make this fail.
      expect(() => updateFocus(second)).toThrow("database is locked");
      first.exec("COMMIT");
      expect(updateFocus(second)).toEqual(focus);
    } finally {
      first.close();
      second.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
