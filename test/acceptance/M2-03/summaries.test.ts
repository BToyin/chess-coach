/** M2-03 AC1: how often each habit slipped over a window of analysed games (spec 6.5). */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HABITS } from "../../../src/core/index.ts";
import { habitSummaries } from "../../../src/patterns/index.ts";
import { emptyDb } from "../M2-02/helpers.ts";
import { addCoded, play, summaries, times } from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

/** Every habit applies to `games` games (not careful_when_winning) and none has a slip. */
const clean = (games: number) => ({
  keep_time: [games, 0, 0, false] as [number, number, number, boolean],
  look_at_reply: [games, 0, 0, false] as [number, number, number, boolean],
  careful_when_winning: [0, 0, 0, false] as [number, number, number, boolean],
  develop_first: [games, 0, 0, false] as [number, number, number, boolean],
  slow_down: [games, 0, 0, false] as [number, number, number, boolean],
});

describe("M2-03 AC1: habitSummaries", () => {
  it("counts games that apply, games with a slip and those not won, and says what is eligible", () => {
    play(db, ["TRWDS-", "T+", "T=", "R+", "R+", "RD-", "Wn=", "w+", "Dn+", "q-", "S+"]);
    expect(habitSummaries(db)).toEqual(
      summaries({
        keep_time: [9, 3, 2, true], // not the two games without clocks; one win, one draw
        look_at_reply: [11, 4, 2, true],
        careful_when_winning: [3, 2, 2, false], // two slip games are too few
        develop_first: [11, 3, 2, true],
        slow_down: [8, 2, 1, false], // not without clocks, nor without time spent
      }),
    );
  });

  it("gives five entries of zeros when there are no games, or none is analysed", () => {
    const zeros = summaries(clean(0));
    expect(habitSummaries(db)).toEqual(zeros);
    play(db, times(3, "u-"));
    expect(habitSummaries(db)).toEqual(zeros);
    expect(habitSummaries(db, { previous: true })).toEqual(zeros);
  });

  it("covers the last 20 analysed games by end time, and on request the 20 before those", () => {
    play(db, [
      ...times(5, "R-"), // older than both windows
      ...times(3, "D-"),
      ...times(13, "+"),
      ...times(4, "D-"),
      ...times(2, "S+"), // the last 20 start here
      ...times(16, "-"),
      ...times(2, "S+"),
    ]);
    expect(habitSummaries(db)).toEqual(summaries({ ...clean(20), slow_down: [20, 4, 0, true] }));
    expect(habitSummaries(db, { previous: false })).toEqual(habitSummaries(db));
    expect(habitSummaries(db, { previous: true })).toEqual(
      summaries({ ...clean(20), develop_first: [20, 7, 7, true] }),
    );
  });

  it("the 20 before are fewer, or none, when there aren't 40 analysed games", () => {
    play(db, times(20, "R-"));
    expect(habitSummaries(db, { previous: true })).toEqual(summaries(clean(0)));
    play(db, times(3, "D="), "before");
    expect(habitSummaries(db, { previous: true })).toEqual(
      summaries({ ...clean(3), develop_first: [3, 3, 3, true] }),
    );
  });

  it("a game not analysed, or only partly, doesn't count and takes no place in the window", () => {
    play(db, ["R-", ...times(10, "+"), "Rp-", "u-", ...times(9, "+"), "Dp-"]);
    expect(habitSummaries(db)).toEqual(
      summaries({ ...clean(20), look_at_reply: [20, 1, 1, false] }),
    );
  });

  it("orders games that ended at the same time by id, the highest first", () => {
    addCoded(db, "D-", 3_600_000, "test:b");
    addCoded(db, "R-", 3_600_000, "test:a");
    const slipped = (previous: boolean) =>
      habitSummaries(db, { previous, overrides: { WINDOW_GAMES: 1 } })
        .filter((s) => s.slipGames > 0)
        .map((s) => s.habit);
    expect(slipped(false)).toEqual(["develop_first"]);
    expect(slipped(true)).toEqual(["look_at_reply"]);
  });

  it("uses the threshold overrides, for the window and for the slips", () => {
    play(db, ["D-", "R-", "T-", "+"]);
    expect(habitSummaries(db, { overrides: { WINDOW_GAMES: 2 } })).toEqual(
      summaries({ ...clean(2), keep_time: [2, 1, 1, false] }),
    );
    // 50 s of 10 minutes is no time trouble when that starts at 5%, or 30 s.
    expect(
      habitSummaries(db, { overrides: { WINDOW_GAMES: 2, TIME_TROUBLE_BASE_SHARE: 0.05 } }),
    ).toEqual(summaries(clean(2)));
  });

  it("keeps the list order of the habits", () => {
    expect(habitSummaries(db).map((s) => s.habit)).toEqual([...HABITS]);
  });
});
