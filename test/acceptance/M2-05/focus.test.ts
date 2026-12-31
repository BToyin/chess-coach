/**
 * M2-05 AC1 to AC4, AC6 and AC8: what `coach report` prints, on histories of small constructed
 * games (the codes of `../M2-03/helpers.ts`: "R-" is a lost game with a `look_at_reply` slip).
 */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { focusLines, LINE_WIDTH } from "../../../src/cli/commands/report.ts";
import { type FocusReason, HABITS, type Habit } from "../../../src/core/index.ts";
import { focusReport } from "../../../src/report/index.ts";
import { emptyDb, shuffle } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { clock, detailLines, lines, pick, playGame, text, view } from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

const RULE_2 =
  "before you move, look at every check and capture they would have, even from across the board.";

describe("M2-05 AC1: focus first", () => {
  it("name, rule, why, the idea missed most, games done and kept, in that order", () => {
    play(db, [...times(12, "+"), ...times(3, "D-"), "D+"]);
    pick(db, "develop_first", "evidence", [4, 3, 16]);
    play(db, ["+", "D-", "+"]);
    expect(lines(db)).toEqual([
      "YOUR FOCUS FOR 10 GAMES",
      "Bring your pieces out first.",
      "",
      "In your next game: before you push a pawn or move the same piece again, ask if a",
      "knight or bishop is still at home. If so, bring it out or castle.",
      "Why: an early move cost you while a knight or bishop was still at home in 5 of",
      "your last 19 games, and you didn't win 4 of them.",
      "What you miss most: bring out a knight or bishop, or castle (5 times).",
      "So far: 3 of 10 games played. You kept to it in 2 of them.",
      "",
      "Going well: you keep some time for the end.",
    ]);
  });

  it("names the idea missed most, with its count, in the words for a pattern", () => {
    // In every "W" slip cxb7 was better: the pawn it takes is protected, but it attacks the rook.
    play(db, [...times(3, "W-"), ...times(2, "+")]);
    pick(db, "careful_when_winning", "evidence", [3, 3, 5]);
    expect(view(db).idea?.count).toBe(3);
    const output = lines(db);
    const at = output.findIndex((l) => l.startsWith("What you miss most: "));
    expect(output[at]).toBe(
      "What you miss most: look for a move that attacks one of their pieces (3 times).",
    );
    expect(output[at - 1]).toMatch(/you didn't win 3 of them\.$/);
    expect(output[at + 1]).toBe("So far: 0 of 10 games played.");
  });

  it("leaves the idea out when none was found twice", () => {
    play(db, [...times(4, "+"), "W-"]);
    pick(db, "careful_when_winning", "evidence", [3, 3, 5]);
    expect(text(lines(db))).not.toContain("What you miss most");
  });

  it.each<[string, FocusReason, Habit, string[], string]>([
    [
      "first, with slips",
      "first",
      "keep_time",
      ["T-", "T+", "T=", "+", "-"],
      "Why: you ran very low on time in 3 of your last 5 games, and you didn't win 2 of them.",
    ],
    [
      "first, slips only in won games",
      "first",
      "keep_time",
      ["T+", "T+", "-", "-", "-"],
      "Why: you ran very low on time in 2 of your last 5 games.",
    ],
    [
      "first, one slip",
      "first",
      "keep_time",
      ["T-", "+", "+", "+", "+"],
      "Why: you ran very low on time in 1 of your last 5 games, and you didn't win it.",
    ],
    [
      "first, without a slip",
      "first",
      "keep_time",
      times(5, "-"),
      "Why: you haven't run very low on time lately, but good moves at the end of a game need time.",
    ],
    [
      "first, no clocks in the last 20 games",
      "first",
      "keep_time",
      ["T-", ...times(20, "n-")],
      "Why: running out of time is a common way to lose.",
    ],
    [
      "evidence",
      "evidence",
      "look_at_reply",
      [...times(3, "R-"), ...times(2, "+")],
      "Why: you overlooked their check or capture in 3 of your last 5 games, and you didn't win 3 of them.",
    ],
    [
      "evidence, ahead in pieces",
      "evidence",
      "careful_when_winning",
      [...times(3, "W-"), ...times(2, "+")],
      "Why: you blundered when you were ahead in pieces in 3 of your last 5 games, and you didn't win 3 of them.",
    ],
    [
      "nothing stands out",
      "nothing_stands_out",
      "look_at_reply",
      times(6, "+"),
      "Why: nothing stands out in your last 6 games, and this habit helps in every game.",
    ],
    [
      "too few games",
      "too_few_games",
      "look_at_reply",
      times(2, "R-"),
      "Why: there are too few games to tell yet, and this is the best place to start.",
    ],
  ])("why: %s", (_, reason, habit, codes, sentence) => {
    play(db, codes);
    pick(db, habit, reason);
    expect(text(lines(db))).toContain(sentence);
  });

  it("evidence that has left the last 20 games: the counts of the day it was picked", () => {
    play(db, [...times(3, "D-"), ...times(17, "+")]);
    pick(db, "develop_first", "evidence", [3, 3, 20]);
    play(db, times(3, "+"));
    expect(text(lines(db))).toContain(
      "Why: when this focus was picked, an early move cost you while a knight or bishop was still at home in 3 of your last 20 games, and you didn't win 3 of them.",
    );
  });

  describe("nothing stood out when it was picked", () => {
    const today = (n: number) =>
      `Why: nothing stands out in your last ${n} games, and this habit helps in every game.`;
    const thatDay = (n: number) =>
      `Why: when this focus was picked, nothing stood out in your last ${n} games, and this habit helps in every game.`;
    const start = (codes: string[]) => {
      play(db, codes);
      pick(db, "look_at_reply", "nothing_stands_out", [0, 0, Math.min(codes.length, 20)]);
      expect(text(lines(db))).toContain(today(Math.min(codes.length, 20)));
    };

    it.each([
      ["mistakes in lost games", [...times(4, "T-"), ...times(4, "R-")]],
      ["mistakes in won games", times(8, "R+")],
      ["one clean game", ["+"]],
    ])("then %s: why is about the day of the pick", (_, codes) => {
      start(times(15, "+"));
      play(db, codes);
      const output = text(lines(db));
      expect(output).toContain(thatDay(15));
      expect(output).not.toContain("nothing stands out");
    });

    it('then 8 lost games with the mistake: no contradiction with "That\'s worse."', () => {
      start(times(32, "+"));
      play(db, times(8, "R-"));
      expect(text(lines(db))).toContain(
        `${thatDay(20)} Before and now: you overlooked their check or capture in 0 of the 20 games before, and in 8 of your last 20. That's worse.`,
      );
    });

    it("then older games are analysed: today's sentence only while it is true", () => {
      start(times(5, "+"));
      play(db, times(5, "+"), "before");
      expect(text(lines(db))).toContain(today(10));
      play(db, times(5, "R-"), "before");
      expect(view(db).progress.played).toBe(0);
      expect(text(lines(db))).toContain(thatDay(5));
    });
  });

  it("says so when the same habit was picked again", () => {
    play(db, times(5, "T-"));
    pick(db, "keep_time", "first");
    expect(lines(db)[1]).toBe("Keep time for the end.");
    pick(db, "keep_time", "evidence");
    expect(lines(db)[1]).toBe("Keep time for the end. (The same as last time.)");
    pick(db, "look_at_reply", "evidence");
    expect(lines(db)[1]).toBe("Look at their checks and captures.");
  });

  it("counts only games since the pick, and those it couldn't check", () => {
    play(db, times(5, "+"));
    pick(db, "keep_time", "first");
    // Clock at move 20: exactly 5:00 is kept, a tenth less isn't. The third game is too short.
    for (const clock of [300_000, 299_900])
      playGame(db, { moves: shuffle(20), notes: { 20: { clock } } });
    playGame(db, { moves: shuffle(19) });
    expect(view(db).progress).toEqual({ played: 3, kept: 1, unchecked: 1, over: false });
    expect(text(lines(db))).toContain(
      "So far: 3 of 10 games played. You kept to it in 1 of them. 1 couldn't be checked.",
    );
    // Older games analysed later don't count.
    play(db, times(3, "+"), "before");
    expect(view(db).progress.played).toBe(3);
  });

  it("after 10 games it says how to get the next focus, and an 11th doesn't count", () => {
    play(db, times(5, "+"));
    pick(db, "look_at_reply", "nothing_stands_out");
    play(db, times(9, "R-"));
    expect(text(lines(db))).toContain("9 of 10 games played. You kept to it in none of them.");
    expect(text(lines(db))).not.toContain("next focus");
    play(db, ["+", "+"]);
    expect(text(lines(db))).toContain(
      'So far: 10 of 10 games played. You kept to it in 1 of them. Run "coach analyze" to get your next focus.',
    );
  });

  it("with too few games it says how many the coach needs, not 10 games", () => {
    play(db, ["R-", "+", "+"]);
    pick(db, "look_at_reply", "too_few_games");
    const output = lines(db);
    expect(output[0]).toBe("YOUR FOCUS FOR NOW");
    expect(output).toContain("So far: 3 of the 5 games the coach needs to choose a focus for you.");
  });

  it("enough games, but coach analyze stopped before it picked: 5 of the 5, not 7", () => {
    play(db, ["R-", "+", "+"]);
    pick(db, "look_at_reply", "too_few_games");
    play(db, times(4, "+"));
    const output = text(lines(db));
    expect(output).toContain(
      'So far: 5 of the 5 games the coach needs to choose a focus for you. Run "coach analyze" to get your next focus.',
    );
    expect(output).toContain(
      "Why: when this focus was picked, there were too few games to tell, and this was the best place to start.",
    );
  });
});

describe("M2-05 AC2: the clock goal", () => {
  beforeEach(() => {
    play(db, times(5, "+"));
    pick(db, "keep_time", "first");
  });
  const goal = () => /have (.*) left at move 20\./.exec(text(lines(db)))?.[1];

  it.each([
    [600_000, "5 minutes"],
    [900_000, "7.5 minutes"],
    [120_000, "1 minute"],
    [60_000, "30 seconds"],
  ])("a base time of %d ms gives %s", (base, words) => {
    playGame(db, { moves: shuffle(3), base });
    expect(goal()).toBe(words);
  });

  it("uses the newest game that has a clock and a base time, analysed or not", () => {
    playGame(db, { moves: shuffle(3), base: 1_800_000, notes: { 2: { notAnalysed: true } } });
    playGame(db, { moves: shuffle(3), base: 600_000, clocks: false });
    playGame(db, { moves: shuffle(3), base: null });
    expect(goal()).toBe("15 minutes");
  });

  it("no such game: half your time", () => {
    db.prepare("UPDATE games SET base_ms = NULL").run();
    expect(goal()).toBe("half your time");
  });
});

describe("M2-05 AC3: also watch, going well", () => {
  /** The two lines, each unwrapped. */
  const extras = () =>
    text(lines(db))
      .split(/(?=Also watch: |Going well: )/)
      .slice(1)
      .map((line) => line.trim());

  it("the next highest habit by games not won, then the one with the fewest slip games", () => {
    // look_at_reply 4 slip games, 3 not won; develop_first 5 and 2; keep_time 0 of 20.
    play(db, [...times(3, "R-"), "R+", ...times(2, "D-"), ...times(3, "D+"), ...times(11, "+")]);
    pick(db, "look_at_reply", "evidence");
    expect(extras()).toEqual([
      "Also watch: before you push a pawn or move the same piece again, ask if a knight or bishop is still at home. If so, bring it out or castle.",
      "Going well: you keep some time for the end.",
    ]);
    pick(db, "keep_time", "first");
    expect(extras()[0]).toBe(`Also watch: ${RULE_2}`);
  });

  it("no line when nothing qualifies", () => {
    // Slips in 2 games are too few to watch, and 4 games too few to go well.
    play(db, [...times(2, "TRD-"), ...times(2, "+")]);
    pick(db, "look_at_reply", "too_few_games");
    expect(extras()).toEqual([]);
    expect(lines(db).at(-1)).toMatch(/^So far: /);
  });

  it("the focus itself is never also watched", () => {
    play(db, [...times(5, "R-"), ...times(5, "+")]);
    pick(db, "look_at_reply", "evidence");
    expect(view(db).alsoWatch).toBeNull();
  });

  it("the focus itself never goes well: the next best habit does, or none", () => {
    play(db, times(5, "+"));
    pick(db, "keep_time", "first");
    expect(view(db).goingWell).toBe("look_at_reply");
    pick(db, "look_at_reply", "nothing_stands_out");
    expect(view(db).goingWell).toBe("keep_time");
    // Only the clock goes well here, and it is the focus.
    play(db, times(5, "RD-"));
    pick(db, "keep_time", "first");
    expect(view(db).goingWell).toBeNull();
    expect(text(lines(db))).not.toContain("Going well");
  });

  it("going well: at most 1 in 10, in at least 5 games", () => {
    const well = (codes: string[]) => {
      db.close();
      db = emptyDb();
      play(db, codes);
      pick(db, "look_at_reply", "evidence");
      return view(db).goingWell;
    };
    // R and D slip in every game, so only the clock can go well.
    expect(well([...times(2, "TRD-"), ...times(18, "RD-")])).toBe("keep_time"); // 2 of 20
    expect(well([...times(2, "TRD-"), ...times(17, "RD-")])).toBeNull(); // 2 of 19
    expect(well([...times(5, "RD-"), ...times(3, "nRD-")])).toBe("keep_time"); // 0 of 5
    expect(well([...times(4, "RD-"), ...times(4, "nRD-")])).toBeNull(); // 0 of 4
  });
});

describe("M2-05 AC4: beginner words", () => {
  /** A square or a move in chess notation, castling, or a line of moves. */
  const MOVE_CODES = /\b[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]\b|O-O|\d+\.\.\.|\d\. ?[KQRBNa-h]/;
  const NOT_PLAIN = /%|_|engine|refutation|centipawn|win chance|score|[+-]\d/i;

  const REASONS: FocusReason[] = ["first", "evidence", "too_few_games", "nothing_stands_out"];
  const HISTORIES = {
    "every line": [...times(20, "W-"), ...times(12, "+"), ...times(5, "TW-"), ...times(3, "D-")],
    "a losing run": [...times(20, "TRD-"), ...times(20, "TRD-")],
    "all good": times(40, "+"),
    "no clocks": times(9, "nRW-"),
  };

  it.each(Object.entries(HISTORIES))("%s: no codes, percentages or ids, 20 lines", (_, codes) => {
    play(db, codes);
    const measures = clock(db);
    for (const habit of HABITS) {
      for (const reason of REASONS) {
        for (const again of [false, true]) {
          pick(db, habit, reason, [3, 3, 20]);
          const report = focusReport(db);
          const output = focusLines(report);
          expect(output.length).toBeLessThanOrEqual(20);
          for (const line of focusLines(report, measures)) {
            expect(line).not.toMatch(MOVE_CODES);
            expect(line).not.toMatch(NOT_PLAIN);
            expect(line.length).toBeLessThanOrEqual(LINE_WIDTH);
          }
          if (again) expect(output[1]).toContain("(The same as last time.)");
        }
      }
    }
  });

  it("the scan would catch them", () => {
    for (const bad of ["28. Red1", "Nf6", "e4", "O-O", "exd5", "on c4"])
      expect(bad).toMatch(MOVE_CODES);
    for (const bad of ["93%", "keep_time", "+1.5"]) expect(bad).toMatch(NOT_PLAIN);
  });
});

describe("M2-05 AC6: nothing yet", () => {
  it("no games: coach sync, then coach analyze", () => {
    expect(focusReport(db)).toEqual({ kind: "no_games" });
    expect(lines(db)).toEqual([
      'No games yet. Run "coach sync" to download your games from chess.com, then "coach analyze".',
    ]);
  });

  it("no game analysed in full: coach analyze", () => {
    play(db, ["u-", "p-"]);
    expect(lines(db)).toEqual([
      'Your games are not analysed yet. Run "coach analyze", then this report again.',
    ]);
  });

  it("analysed games but no focus: coach analyze, with --details too", () => {
    play(db, times(5, "+"));
    const message = ['You have no focus right now. Run "coach analyze" to get one.'];
    expect(lines(db)).toEqual(message);
    expect(detailLines(db)).toEqual(message);
  });
});

describe("M2-05 AC8: better or worse", () => {
  /** 20 games with `before` slip games, then 20 with `now`. */
  function twenties(before: number, now: number, slip = "R-", clean = "+") {
    const group = (n: number) => [...times(n, slip), ...times(20 - n, clean)];
    play(db, [...group(before), ...group(now)]);
  }

  it.each([
    [8, 3, "The 20 games before: 8. That's better."],
    [8, 4, "The 20 games before: 8. About the same."],
    [8, 8, "The 20 games before: 8. About the same."],
    [4, 8, "The 20 games before: 4. About the same."],
    [3, 8, "The 20 games before: 3. That's worse."],
  ])("%d slip games before, %d now", (before, now, line) => {
    twenties(before, now);
    pick(db, "look_at_reply", "evidence");
    const output = lines(db);
    expect(output).toContain(line);
    expect(text(output)).toContain(`in ${now} of your last 20 games`);
    expect(text(detailLines(db))).not.toContain("Better or worse");
  });

  it("gives both counts when the why sentence has none", () => {
    twenties(8, 2);
    pick(db, "look_at_reply", "nothing_stands_out");
    expect(text(lines(db))).toContain(
      "Before and now: you overlooked their check or capture in 8 of the 20 games before, and in 2 of your last 20. That's better.",
    );
  });

  it("39 games: no line, and --details says 1 more game is needed", () => {
    play(db, [...times(19, "R-"), ...times(20, "+")]);
    pick(db, "look_at_reply", "nothing_stands_out");
    expect(view(db).trend).toEqual({ kind: "too_few_games", missing: 1 });
    expect(text(lines(db))).not.toMatch(/before:|Before and now|Better or worse/);
    expect(detailLines(db)).toContain(
      "Better or worse: the coach can tell after 1 more analysed game.",
    );
  });

  it.each([
    ["the last 20", "+", "n+", "any of your last 20 games."],
    ["the 20 before", "n+", "+", "any of the 20 games before your last 20."],
  ])("no clocks in %s: no line, and --details says so", (_, before, now, ending) => {
    play(db, [...times(20, before), ...times(20, now)]);
    pick(db, "keep_time", "first");
    expect(text(lines(db))).not.toMatch(/before:|Before and now|Better or worse/);
    expect(text(detailLines(db))).toContain(
      `Better or worse: the coach can't tell, because this habit couldn't be checked in ${ending}`,
    );
  });
});
