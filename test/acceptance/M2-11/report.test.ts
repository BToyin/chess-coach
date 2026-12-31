/**
 * M2-11 AC3 and AC4: what `coach report --last` and `--board` print about the overlooked reply, and
 * the clock goal after move 20. Line breaks are not checked.
 */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Color } from "../../../src/core/index.ts";
import { emptyDb, type GameSpec, type Note, shuffle } from "../M2-02/helpers.ts";
import {
  COSTS,
  gameOf,
  moveOf,
  playLast,
  printedBoard,
  printedLast,
  REPLIES,
  RULE_CLOCK,
  RULE_REPLY,
  TAKE_BACKS,
  THREATS,
  takeaway,
  WON,
} from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

const CASES = [...REPLIES, ...TAKE_BACKS, ...COSTS, ...WON, ...THREATS];

describe.each<Color>(["white", "black"])("M2-11 AC3: the owner plays %s", (color) => {
  it.each(CASES)("--last, one slip: $name", (c) => {
    playLast(db, color, "look_at_reply", gameOf(c));
    expect(printedLast(db)).toContain("Not this time: you overlooked their check or capture once.");
    // The whole paragraph, so nothing is said twice.
    const where = `It went wrong at move ${moveOf(c)}.`;
    expect(takeaway(db)).toBe(`${RULE_REPLY} ${c.says ?? where}`);
  });

  it.each(CASES)("--board: $name", (c) => {
    playLast(db, color, "look_at_reply", gameOf(c));
    const example = `the one that cost you most: move ${moveOf(c)}. ${c.says ? `${c.says} ` : ""}The game: `;
    expect(printedBoard(db)).toContain(example);
  });

  it.each(CASES)("--last, when the focus is another habit: $name", (c) => {
    const spec = gameOf(c);
    playLast(db, color, "careful_when_winning", spec);
    const at = `At move ${moveOf(c)} you overlooked their check or capture.`;
    expect(takeaway(db)).toBe(`${RULE_REPLY} ${c.says ?? at}`);
  });
});

describe("M2-11 AC3: several slips", () => {
  const last = (spec: GameSpec) => {
    playLast(db, "white", "look_at_reply", spec);
    return takeaway(db);
  };
  /** 1.e4 Nf6 2.h3 b6 3.a3 c6: ...Nxe4 was there twice. Better was 2.d3 or 3.e5. */
  const twice = (second: number, third: number): GameSpec => ({
    moves: "e2e4 g8f6 h2h3 b7b6 a2a3 c7c6",
    notes: {
      2: { drop: second, best: "d2d3", blunder: { reply: "f6e4" } },
      3: { drop: third, best: "e4e5", blunder: { reply: "f6e4" } },
    },
  });

  it("all the moves, then the reply and the idea of the costliest: the first one", () => {
    expect(last(twice(30, 20))).toBe(
      `${RULE_REPLY} It went wrong at moves 2 and 3. At move 2 you missed that their knight could take your pawn. Your pawn was attacked. The better move protected it.`,
    );
  });

  it("the same when the second one cost more", () => {
    expect(last(twice(20, 30))).toBe(
      `${RULE_REPLY} It went wrong at moves 2 and 3. At move 3 you missed that their knight could take your pawn. Your pawn was attacked. The better move took it out of danger.`,
    );
  });

  it("two pieces they could win: both in one sentence, each once", () => {
    // 1.e4 e5 2.Qh5 Nc6 3.Qxe5+ Nxe5 4.Ba6 bxa6
    const blunders: Record<number, Note> = {
      3: { blunder: { reply: "c6e5" } },
      4: { blunder: { reply: "b7a6" } },
    };
    expect(last({ moves: "e2e4 e7e5 d1h5 b8c6 h5e5 c6e5 f1a6 b7a6", notes: blunders })).toBe(
      `${RULE_REPLY} It went wrong at moves 3 and 4. You left pieces they could win: a queen at move 3 and a bishop at move 4.`,
    );
  });

  /**
   * 1.e4 e5 2.Qh5 Nc6 3.Qxe5+ Nxe5 4.Ba6 bxa6 5.f4 Qh4+. 5.f4 cost most. Better was Nc3 at moves 3
   * and 5, where `ideas` says so.
   */
  const queenBishopCheck = (slips: number[], ideas: number[]): GameSpec => {
    const replies: Record<number, string> = { 3: "c6e5", 4: "b7a6", 5: "d8h4 g2g3" };
    return {
      moves: "e2e4 e7e5 d1h5 b8c6 h5e5 c6e5 f1a6 b7a6 f2f4",
      notes: Object.fromEntries(
        slips.map((n) => [
          n,
          {
            drop: n === 5 ? 40 : 30 - n,
            blunder: { reply: replies[n] ?? "" },
            ...(ideas.includes(n) ? { best: "b1c3" } : {}),
          },
        ]),
      ),
    };
  };
  const BOTH = "You left pieces they could win: a queen at move 3 and a bishop at move 4.";

  it("the named reply, then two pieces they could win, then the idea with its move", () => {
    expect(last(queenBishopCheck([3, 4, 5], [5]))).toBe(
      `${RULE_REPLY} It went wrong at moves 3, 4 and 5. At move 5 you missed their queen check. ${BOTH} At move 5 the better move brought out a knight.`,
    );
  });

  it("the named move is one of the two pieces: not named twice, and the idea has its move", () => {
    expect(last(queenBishopCheck([3, 4], [3]))).toBe(
      `${RULE_REPLY} It went wrong at moves 3 and 4. ${BOTH} At move 3 the better move brought out a knight.`,
    );
  });

  const ONE = "At move 3 you left a queen that could be taken for free.";
  it("the named reply, then the one piece they could win and the idea of that move", () => {
    expect(last(queenBishopCheck([3, 5], [3]))).toBe(
      `${RULE_REPLY} It went wrong at moves 3 and 5. At move 5 you missed their queen check. ${ONE} The better move brought out a knight.`,
    );
  });

  it("the named move's own idea goes first, with its move after another sentence", () => {
    expect(last(queenBishopCheck([3, 5], [3, 5]))).toBe(
      `${RULE_REPLY} It went wrong at moves 3 and 5. At move 5 you missed their queen check. ${ONE} At move 5 the better move brought out a knight.`,
    );
  });

  it("when the focus is another habit: all the moves, then the reply and the idea", () => {
    playLast(db, "white", "careful_when_winning", twice(30, 20));
    expect(takeaway(db)).toBe(
      `${RULE_REPLY} At moves 2 and 3 you overlooked their check or capture. At move 2 you missed that their knight could take your pawn. Your pawn was attacked. The better move protected it.`,
    );
  });

  it("one that is won for a bishop and one for free: the sentence doesn't say for free", () => {
    // 1.b3 g6 2.Nc3 Bg7 3.Ba3 d6 4.Nd5 (Bxa1) Nf6 5.Nf4 (Bh6) e5 6.h3 exf4: the knight is free.
    const spec: GameSpec = {
      moves: "b2b3 g7g6 b1c3 f8g7 c1a3 d7d6 c3d5 h7h6 d5f4 e7e5 h2h3 e5f4",
      notes: { 4: { blunder: { reply: "g7a1" } }, 6: { blunder: { reply: "e5f4" } } },
    };
    expect(last(spec)).toBe(
      `${RULE_REPLY} It went wrong at moves 4 and 6. You left pieces they could win: a rook at move 4 and a knight at move 6.`,
    );
  });
});

describe("M2-11 AC3: a reply that only took back, and an idea", () => {
  // 1.Nf3 Nc6 2.h3 e5 3.b3 Nd4 4.Nxd4 exd4. Better was 4.Nc3.
  const spec: GameSpec = {
    moves: "g1f3 b8c6 h2h3 e7e5 b2b3 c6d4 f3d4",
    notes: { 4: { best: "b1c3", blunder: { reply: "e5d4" } } },
  };

  it.each([
    ["look_at_reply", "It went wrong at move 4."],
    ["careful_when_winning", "At move 4 you overlooked their check or capture."],
  ] as const)("the focus is %s: the move, then the idea without it", (habit, where) => {
    playLast(db, "white", habit, spec);
    expect(takeaway(db)).toBe(`${RULE_REPLY} ${where} The better move brought out a knight.`);
  });
});

describe("M2-11 AC4: after move 20", () => {
  /** This many moves, with these clocks. Every other clock is far above the limit. */
  const clocks = (base: number, at: Record<number, number | null>, moves = 30): GameSpec => ({
    moves: shuffle(moves),
    base,
    notes: Object.fromEntries(
      Array.from({ length: moves }, (_, i) => {
        const clock = at[i + 1];
        return [i + 1, { clock: clock === undefined ? base * 0.6 : clock }];
      }),
    ),
  });
  const LATE = /Good until move|left at move 30|after move 30/;

  it.each([
    // base, clock at move 20, at move 28, at move 29, the lowest, 20% of the base
    [600_000, 302_900, 50_000, 41_900, "0:41", "2 minutes"],
    [900_000, 460_000, 85_000, 80_000, "1:20", "3 minutes"],
    [300_000, 160_000, 27_000, 25_000, "0:25", "1 minute"],
  ])(
    "a %d ms game, goal met, then very low: the late goal",
    (base, at20, at28, at29, low, goal) => {
      const spec = clocks(base, { 20: at20, 28: at28, 29: at29, 30: at28 });
      const want = `Good until move 20, but then you ran down to ${low}. In your next game: have ${goal} left at move 30.`;
      playLast(db, "white", "keep_time", spec);
      expect(takeaway(db).startsWith(want)).toBe(true);
      expect(printedLast(db)).toContain("You kept to your focus: ");
      expect(printedLast(db)).not.toMatch(
        /keep some time too|left at move 20\. .*left at move 20\./,
      );
      db.close();
      db = emptyDb();
      playLast(db, "black", "look_at_reply", spec); // the clock as the other habit
      expect(takeaway(db).startsWith(want)).toBe(true);
    },
  );

  it("first very low at move 21: after move 20", () => {
    playLast(db, "white", "keep_time", clocks(600_000, { 20: 300_000, 21: 59_999 }, 21));
    expect(takeaway(db)).toContain("you ran down to 0:59. In your next game: have 2 minutes left");
  });

  /** The low clock comes at move 35, so both sentences end with the same fact. */
  const AT_35 = "At move 35 you ran very low on time.";
  const have = (low: string, goal: string) =>
    `Good until move 20, but then you ran down to ${low}. In your next game: have ${goal} left at move 30. ${AT_35}`;
  const spendLess = (low: string) =>
    `Good until move 30, but then you ran down to ${low}. In your next game: after move 30, spend less time on each move. ${AT_35}`;

  it.each<[string, number, number | null, number, string]>([
    ["10 minutes, just under 2:00 at move 30", 600_000, 119_999, 41_900, have("0:41", "2 minutes")],
    ["10 minutes, exactly 2:00", 600_000, 120_000, 41_900, spendLess("0:41")],
    ["10 minutes, well above", 600_000, 250_000, 41_900, spendLess("0:41")],
    ["10 minutes, not known", 600_000, null, 41_900, have("0:41", "2 minutes")],
    ["15 minutes, just under 3:00", 900_000, 179_999, 80_000, have("1:20", "3 minutes")],
    ["15 minutes, exactly 3:00", 900_000, 180_000, 80_000, spendLess("1:20")],
    ["15 minutes, not known", 900_000, null, 80_000, have("1:20", "3 minutes")],
  ])("the clock at move 30: %s", (_, base, at30, low, want) => {
    const spec = clocks(base, { 20: base / 2, 30: at30, 35: low }, 35);
    playLast(db, "white", "keep_time", spec);
    expect(takeaway(db)).toBe(want);
    db.close();
    db = emptyDb();
    playLast(db, "black", "look_at_reply", spec); // the clock as the other habit
    expect(takeaway(db)).toBe(want);
  });

  it("very low at move 29, and the game ended there: the late goal", () => {
    playLast(db, "white", "keep_time", clocks(600_000, { 20: 300_000, 29: 41_900 }, 29));
    expect(takeaway(db)).toBe(
      "Good until move 20, but then you ran down to 0:41. In your next game: have 2 minutes left at move 30. At move 29 you ran very low on time.",
    );
  });

  it.each([
    ["very low before move 20 only", { 10: 20_000, 20: 330_000 }],
    ["very low before move 20 and again after it", { 10: 20_000, 20: 330_000, 28: 15_000 }],
    ["the goal missed, then very low", { 20: 299_999, 28: 50_000 }],
    [
      "the goal missed, 2:00 left at move 30, then very low",
      { 20: 299_999, 30: 120_000, 35: 50_000 },
    ],
  ])("%s: the usual rule", (_, at) => {
    playLast(db, "white", "keep_time", clocks(600_000, at, 35));
    expect(takeaway(db)).toContain(RULE_CLOCK);
    expect(takeaway(db)).not.toMatch(LATE);
  });

  it("the goal met and never very low: keep doing this", () => {
    playLast(db, "white", "keep_time", clocks(600_000, { 20: 330_000, 28: 60_000 }));
    expect(takeaway(db)).toBe(
      "In your next game, keep doing this: have 5 minutes left at move 20.",
    );
  });
});
