/** M2-03 AC2 to AC8 on synthetic histories: every scenario of spec 10.2, by the rules of 6.5. */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Focus, FocusReason, Habit } from "../../../src/core/index.ts";
import { currentFocus, insertFocus } from "../../../src/db/repos/focuses.ts";
import { updateFocus } from "../../../src/patterns/index.ts";
import { emptyDb } from "../M2-02/helpers.ts";
import { addCoded, newest, play, storedFocuses, times } from "./helpers.ts";

let db: Database;
let now = 0;
beforeEach(() => {
  db = emptyDb();
  now = 1_800_000_000_000;
});
afterEach(() => {
  db.close();
});

/** Runs `updateFocus` a minute later than last time; what it returns must be the newest row. */
function update(overrides = {}): Focus | null {
  now += 60_000;
  const focus = updateFocus(db, { now, overrides });
  expect(focus).toEqual(storedFocuses(db).at(-1) ?? null);
  expect(currentFocus(db)).toEqual(focus);
  return focus;
}

/** A focus picked just now, after the newest game: [slipGames, slipNotWon, windowGames]. */
function picked(habit: Habit, reason: FocusReason, counts: [number, number, number]) {
  const [slipGames, slipNotWon, windowGames] = counts;
  return {
    id: expect.any(Number),
    habit,
    reason,
    ...newest(db),
    slipGames,
    slipNotWon,
    windowGames,
    createdAt: now,
  };
}

const rows = () => storedFocuses(db).length;

describe("M2-03 AC5: too few games", () => {
  it("no games, or none analysed in full: no focus is stored", () => {
    expect(update()).toBeNull();
    play(db, ["u-", "Rp-"]);
    expect(update()).toBeNull();
    expect(rows()).toBe(0);
  });

  it.each([
    { codes: ["R-"], counts: [1, 1, 1] as [number, number, number] },
    { codes: ["R-", "R+", "TD-", "+"], counts: [2, 1, 4] as [number, number, number] },
  ])("$codes: look_at_reply, too_few_games", ({ codes, counts }) => {
    play(db, codes);
    expect(update()).toEqual(picked("look_at_reply", "too_few_games", counts));
  });

  it("stays while there are fewer than 5 analysed games, and ends at 5 with keep_time", () => {
    play(db, ["-"]);
    const tooFew = update();
    play(db, ["T-", "-", "T+"]);
    expect(update()).toEqual(tooFew);
    play(db, ["Tp-"]); // partly analysed: still 4
    expect(update()).toEqual(tooFew);
    expect(rows()).toBe(1);
    play(db, ["-"]);
    expect(update()).toEqual(picked("keep_time", "first", [2, 1, 5]));
    expect(rows()).toBe(2);
  });

  it("ends at 5 also when the fifth game is an older one, analysed later", () => {
    play(db, times(4, "+"));
    update();
    play(db, ["+"], "before");
    expect(update()).toEqual(picked("keep_time", "first", [0, 0, 5]));
  });

  it("ends at 5 with the evidence rule when no game has clocks", () => {
    play(db, [...times(3, "Dn-"), "n+"]);
    expect(update()).toMatchObject({ habit: "look_at_reply", reason: "too_few_games" });
    play(db, ["n+"]);
    expect(update()).toEqual(picked("develop_first", "evidence", [3, 3, 5]));
  });
});

describe("M2-03 AC2: the first focus", () => {
  it("with clocks it is keep_time, whatever the evidence says", () => {
    play(db, [...times(4, "R-"), "T="]);
    expect(update()).toEqual(picked("keep_time", "first", [1, 1, 5]));
  });

  it("one analysed game with clocks is enough", () => {
    play(db, ["+", ...times(4, "Rn-")]);
    expect(update()).toEqual(picked("keep_time", "first", [0, 0, 5]));
  });

  it("that game may be older than the last 20", () => {
    play(db, ["T-", ...times(20, "Rn-")]);
    expect(update()).toEqual(picked("keep_time", "first", [0, 0, 20]));
  });

  it("without clocks the evidence rule picks; a partly analysed game's clocks don't count", () => {
    play(db, ["Tp-", ...times(3, "Rn-"), ...times(2, "n+")]);
    expect(update()).toEqual(picked("look_at_reply", "evidence", [3, 3, 5]));
  });

  it("without clocks and with nothing eligible, nothing stands out (AC6)", () => {
    play(db, [...times(2, "Rn-"), ...times(3, "n+")]);
    expect(update()).toEqual(picked("look_at_reply", "nothing_stands_out", [2, 2, 5]));
  });
});

describe("M2-03 AC3 and AC6: a focus is kept for 10 analysed games", () => {
  it.each<{ reason: FocusReason; five: string; next: FocusReason; counts: number }>([
    { reason: "first", five: "+", next: "nothing_stands_out", counts: 0 },
    { reason: "evidence", five: "Rn-", next: "evidence", counts: 5 },
    // Clocks are known by then, but `first` is for the first focus only.
    { reason: "nothing_stands_out", five: "n+", next: "nothing_stands_out", counts: 0 },
  ])("$reason: stays at 9 games, a new pick at 10", ({ reason, five, next, counts }) => {
    play(db, times(5, five));
    const focus = update();
    expect(focus?.reason).toBe(reason);
    play(db, times(9, "+"));
    expect(update()).toEqual(focus);
    play(db, ["p+", "u+"]); // not analysed in full: still 9
    expect(update()).toEqual(focus);
    expect(rows()).toBe(1);

    play(db, ["+"]);
    expect(update()).toEqual(picked("look_at_reply", next, [counts, counts, 15]));
    expect(storedFocuses(db)[0]).toEqual(focus); // the old focus is kept as it was
    expect(rows()).toBe(2);
  });

  it("the next focus gets 10 games of its own", () => {
    play(db, times(5, "+"));
    update();
    play(db, times(10, "D-"));
    const second = update();
    expect(second).toEqual(picked("develop_first", "evidence", [10, 10, 15]));
    play(db, times(9, "R-"));
    expect(update()).toEqual(second);
    play(db, ["R-"]);
    // The last 20: 10 D-, 10 R-. A tie in both counts goes to list order.
    expect(update()).toEqual(picked("look_at_reply", "evidence", [10, 10, 20]));
  });
});

describe("M2-03 AC7: only games that ended after the pick count", () => {
  it("older games analysed later don't end the focus", () => {
    play(db, times(5, "+"));
    const focus = update();
    play(db, times(12, "R-"), "before");
    expect(update()).toEqual(focus);
    play(db, times(9, "+"));
    expect(update()).toEqual(focus);
    play(db, ["+"]);
    // The last 20 games: 5 of the older R-, then 15 wins.
    expect(update()).toEqual(picked("look_at_reply", "evidence", [5, 5, 20]));
  });

  it("a game that ended at the same moment as the newest one isn't after it", () => {
    play(db, times(5, "+"));
    const focus = update();
    addCoded(db, "+", newest(db).afterEndTime, "test:0");
    play(db, times(9, "+"));
    expect(update()).toEqual(focus);
  });
});

describe("M2-03 AC4 and AC6: the evidence rule", () => {
  /** The first focus on 5 clean wins (or `first`), then these games, filled up to 10 with wins. */
  function pickAfter(codes: string[], first = times(5, "+")): Focus | null {
    play(db, first);
    expect(update()?.reason).toBe("first");
    play(db, [...codes, ...times(Math.max(0, 10 - codes.length), "+")]);
    const focus = update();
    expect(rows()).toBe(2);
    return focus;
  }

  it("a clear winner: the most slip games that weren't won", () => {
    expect(pickAfter([...times(3, "R-"), ...times(4, "D-"), ...times(3, "W-")])).toEqual(
      picked("develop_first", "evidence", [4, 4, 15]),
    );
  });

  it("games not won rank above slip games", () => {
    // look_at_reply 7 slip games, 2 not won; careful_when_winning 3 and 3.
    expect(pickAfter([...times(5, "R+"), ...times(2, "R-"), ...times(3, "W-")])).toEqual(
      picked("careful_when_winning", "evidence", [3, 3, 15]),
    );
  });

  it("a draw counts as not won", () => {
    expect(pickAfter([...times(4, "R+"), "R-", ...times(3, "D=")])).toEqual(
      picked("develop_first", "evidence", [3, 3, 15]),
    );
  });

  it("a tie in games not won goes to the habit with more slip games", () => {
    expect(pickAfter([...times(3, "R-"), ...times(3, "D-"), "D+"])).toEqual(
      picked("develop_first", "evidence", [4, 3, 15]),
    );
  });

  it.each<[string, string, Habit]>([
    ["T", "R", "keep_time"],
    ["R", "W", "look_at_reply"],
    ["W", "D", "careful_when_winning"],
  ])("a tie in both counts goes to list order: %s before %s", (a, b, habit) => {
    expect(pickAfter([...times(3, `${a}-`), ...times(3, `${b}-`)])).toEqual(
      picked(habit, "evidence", [3, 3, 15]),
    );
  });

  it("the same habit can be picked again", () => {
    expect(pickAfter([...times(4, "T-"), ...times(3, "R-")])).toEqual(
      picked("keep_time", "evidence", [4, 4, 15]),
    );
    expect(storedFocuses(db).map((f) => f.habit)).toEqual(["keep_time", "keep_time"]);
  });

  it("a habit with slips in 2 games isn't eligible, even if both were lost", () => {
    // look_at_reply 2 and 2; careful_when_winning 3 and 1.
    expect(pickAfter([...times(2, "R-"), "W-", ...times(2, "W+")])).toEqual(
      picked("careful_when_winning", "evidence", [3, 1, 15]),
    );
  });

  it("nothing eligible: look_at_reply, nothing_stands_out", () => {
    expect(pickAfter(["R-", ...times(2, "TD-"), ...times(2, "W-")])).toEqual(
      picked("look_at_reply", "nothing_stands_out", [1, 1, 15]),
    );
  });

  it("slips only in won games: nothing stands out", () => {
    expect(pickAfter([...times(5, "D+"), ...times(3, "R+")])).toEqual(
      picked("look_at_reply", "nothing_stands_out", [3, 0, 15]),
    );
  });

  it("only the last 20 analysed games are evidence", () => {
    // 5 lost games with a slip, then 20 others: 2 more such slips are too few.
    const games = [...times(2, "R-"), ...times(3, "D="), ...times(15, "+")];
    expect(pickAfter(games, times(5, "R-"))).toEqual(
      picked("develop_first", "evidence", [3, 3, 20]),
    );
  });
});

describe("M2-03 AC8: safe to repeat", () => {
  it.each<{ reason: FocusReason; codes: string[] }>([
    { reason: "too_few_games", codes: times(4, "+") },
    { reason: "first", codes: times(12, "+") },
    { reason: "evidence", codes: times(12, "Rn-") },
    { reason: "nothing_stands_out", codes: times(12, "n+") },
  ])("$reason: with no new games nothing is stored", ({ reason, codes }) => {
    play(db, codes);
    const focus = update();
    expect(focus?.reason).toBe(reason);
    expect(update()).toEqual(focus);
    expect(update()).toEqual(focus);
    expect(rows()).toBe(1);
  });
});

describe("M2-03: options and storage", () => {
  it("the threshold overrides change the window and the fewest games", () => {
    play(db, ["R-", "+", "T-"]);
    expect(update({ MIN_ANALYSED_GAMES: 3, WINDOW_GAMES: 2 })).toEqual(
      picked("keep_time", "first", [1, 1, 2]),
    );
  });

  it("a small window changes neither the fewest games nor the 10 games", () => {
    const overrides = { WINDOW_GAMES: 3 };
    play(db, times(5, "+"));
    expect(update(overrides)).toEqual(picked("keep_time", "first", [0, 0, 3]));
    play(db, times(10, "D-"));
    expect(update(overrides)).toEqual(picked("develop_first", "evidence", [3, 3, 3]));
  });

  it("createdAt is the current time when no time is given", () => {
    play(db, ["+"]);
    const before = Date.now();
    const createdAt = updateFocus(db)?.createdAt ?? 0;
    expect(createdAt).toBeGreaterThanOrEqual(before);
    expect(createdAt).toBeLessThanOrEqual(Date.now());
  });

  it("insertFocus returns the stored row, and currentFocus the newest one", () => {
    expect(currentFocus(db)).toBeNull();
    play(db, ["+"]);
    const focus: Omit<Focus, "id"> = {
      habit: "careful_when_winning",
      reason: "evidence",
      ...newest(db),
      slipGames: 7,
      slipNotWon: 6,
      windowGames: 20,
      createdAt: 1,
    };
    const first = insertFocus(db, focus);
    expect(first).toEqual({ ...focus, id: first.id });
    const second = insertFocus(db, { ...focus, habit: "keep_time", createdAt: 2 });
    expect(second.id).toBeGreaterThan(first.id);
    expect(currentFocus(db)).toEqual(second);
    expect(storedFocuses(db)).toEqual([first, second]);
  });
});
