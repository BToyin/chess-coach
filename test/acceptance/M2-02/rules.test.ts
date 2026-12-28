/**
 * M2-02 AC1 to AC9, M2-09 AC2, M2-10 AC6 and AC7, and M2-11 AC1, AC2 and AC5 on constructed games
 * (spec 6.5, 6.4).
 * Every rule is tested with the owner as White and, in the mirrored game, as Black (M2-02 AC7);
 * see helpers.ts. M2-02 AC6 (slow_down) was dropped by M2-10.
 */

import { describe, expect, it } from "vitest";
import type {
  Color,
  GameHabits,
  Habit,
  HabitResult,
  MissedReply,
  PieceRole,
} from "../../../src/core/index.ts";
import { HABITS } from "../../../src/core/index.ts";
import { gameHabits } from "../../../src/patterns/index.ts";
import { addGame, emptyDb, type GameSpec, type Note, plyOf, shuffle } from "./helpers.ts";

const NOT_APPLICABLE = { applies: false, slips: [], goalMet: null };

function check(color: Color, spec: GameSpec): GameHabits {
  const db = emptyDb();
  const result = gameHabits(db, addGame(db, color, spec));
  db.close();
  if (result === null) throw new Error("gameHabits returned null for an analysed game");
  return result;
}

describe.each<Color>(["white", "black"])("M2-02 AC7: the owner plays %s", (color) => {
  /** One habit's result without its name, which is checked here. */
  function habit(name: Habit, spec: GameSpec): Omit<HabitResult, "habit"> {
    const { habit: named, ...rest } = check(color, spec).results[name];
    expect(named).toBe(name);
    return rest;
  }

  const slip = (
    move: number,
    freePiece: PieceRole | null = null,
    reply: MissedReply | null = null,
  ) => ({ ply: plyOf(color, move), freePiece, reply });
  const takes = (
    piece: PieceRole,
    taken: PieceRole,
    gives: MissedReply["gives"] = null,
  ): MissedReply => ({ kind: "capture", piece, takes: taken, gives });
  /** The habit applies, with slips at these owner moves; the goal is "no slip". */
  const slipsAt = (...moves: number[]) => ({
    applies: true,
    slips: moves.map((m) => slip(m)),
    goalMet: moves.length === 0,
  });

  describe("M2-02 AC1: keep_time", () => {
    const game = (moves: number, notes: Record<number, Note> = {}, more: Partial<GameSpec> = {}) =>
      check(color, { moves: shuffle(moves), notes, ...more });

    it.each([
      { clock: 300_000, base: 600_000, goalMet: true },
      { clock: 299_999, base: 600_000, goalMet: false },
      { clock: 450_000, base: 900_000, goalMet: true },
      { clock: 449_999, base: 900_000, goalMet: false },
    ])("$clock ms after move 20 of a $base ms game: goal met is $goalMet", (c) => {
      const r = game(21, { 20: { clock: c.clock } }, { base: c.base });
      expect(r.goalClockMs).toBe(c.clock);
      expect(r.results.keep_time).toEqual({
        habit: "keep_time",
        applies: true,
        slips: [],
        goalMet: c.goalMet,
      });
    });

    it("is judged when move 20 is the owner's last move", () => {
      const r = game(20, { 20: { clock: 299_999 } });
      expect(r.goalClockMs).toBe(299_999);
      expect(r.results.keep_time.goalMet).toBe(false);
    });

    it("is not judged when the game ended at move 19, but the habit applies", () => {
      const r = game(19, { 19: { clock: 100_000 } });
      expect(r.goalClockMs).toBeNull();
      expect(r.lowestClockMs).toBe(100_000);
      expect(r.results.keep_time).toMatchObject({ applies: true, slips: [], goalMet: null });
    });

    it("is not judged when the clock after move 20 is missing", () => {
      const r = game(21, { 20: { clock: null, spent: null } });
      expect(r.goalClockMs).toBeNull();
      expect(r.results.keep_time).toMatchObject({ applies: true, slips: [], goalMet: null });
    });

    it("with no base time the goal is not judged, and only the 30 s rule makes a slip", () => {
      const at = (clock: number) => game(21, { 21: { clock } }, { base: null });
      expect(at(30_000).goalClockMs).toBe(400_000);
      expect(at(30_000).results.keep_time).toMatchObject({
        applies: true,
        slips: [],
        goalMet: null,
      });
      expect(at(29_999).results.keep_time).toMatchObject({
        applies: true,
        slips: [slip(21)],
        goalMet: null,
      });
    });

    it.each([
      { base: 600_000, clock: 60_000, slips: 0, why: "exactly 10%" },
      { base: 600_000, clock: 59_999, slips: 1, why: "below 10%" },
      { base: 180_000, clock: 30_000, slips: 0, why: "above 10% and not below 30 s" },
      { base: 180_000, clock: 29_999, slips: 1, why: "above 10% but below 30 s" },
    ])("$clock ms left of $base ms ($why): $slips slips", ({ base, clock, slips }) => {
      const r = game(5, { 4: { clock } }, { base });
      expect(r.results.keep_time.slips).toEqual(slips === 1 ? [slip(4)] : []);
    });

    it("one slip at the first move in time trouble, even if the clock recovers and falls again", () => {
      const r = game(8, {
        4: { clock: 55_000 },
        5: { clock: 62_000 },
        6: { clock: 40_000 },
        7: { clock: 20_000 },
        8: { clock: 25_000 },
      });
      expect(r.results.keep_time.slips).toEqual([slip(4)]);
      expect(r.lowestClockMs).toBe(20_000);
    });

    it("can meet the goal at move 20 and still have a slip later", () => {
      const r = game(22, { 20: { clock: 310_000 }, 21: { clock: 200_000 }, 22: { clock: 50_000 } });
      expect(r.results.keep_time).toMatchObject({ slips: [slip(22)], goalMet: true });
    });

    it("applies when only one of the owner's clocks is known", () => {
      const missing: Note = { clock: null, spent: null };
      const r = game(3, { 1: missing, 2: { clock: 580_000 }, 3: missing });
      expect(r.lowestClockMs).toBe(580_000);
      expect(r.results.keep_time).toMatchObject({ applies: true, slips: [], goalMet: null });
    });

    it("doesn't apply without clocks, or when only the opponent's clocks are known", () => {
      const missing: Note = { clock: null, spent: null };
      for (const r of [
        game(21, {}, { clocks: false }),
        game(3, { 1: missing, 2: missing, 3: missing }),
      ]) {
        expect(r.results.keep_time).toEqual({ habit: "keep_time", ...NOT_APPLICABLE });
        expect(r.goalClockMs).toBeNull();
        expect(r.lowestClockMs).toBeNull();
      }
    });
  });

  describe("M2-02 AC2: look_at_reply", () => {
    /** A blunder on the last owner move of `moves`, answered by `reply`. */
    function blunderAnsweredBy(moves: string, reply: string) {
      const last = Math.ceil(moves.split(" ").length / 2);
      return {
        last,
        result: habit("look_at_reply", { moves, notes: { [last]: { blunder: { reply } } } }),
      };
    }

    const KNIGHT_OUT = "g1f3 e7e5"; // 1.Nf3 e5
    interface Case {
      name: string;
      moves: string;
      reply: string;
      freePiece: PieceRole | null;
      /** The overlooked reply (M2-11). */
      missed: MissedReply | null;
    }
    const by = (kind: "check" | "checkmate", piece: PieceRole): MissedReply => ({
      kind,
      piece,
      takes: null,
      gives: null,
    });
    it.each<Case>([
      // 1.f3 e5 2.g4 Qh4#
      {
        name: "checkmate",
        moves: "f2f3 e7e5 g2g4",
        reply: "d8h4",
        freePiece: null,
        missed: by("checkmate", "queen"),
      },
      // 1.e4 e5 2.f4 Qh4+
      {
        name: "a quiet check",
        moves: "e2e4 e7e5 f2f4",
        reply: "d8h4 g2g3",
        freePiece: null,
        missed: by("check", "queen"),
      },
      // 2.Ng5: d2 blocks the bishop on c1, so nothing protects the knight. SEE 3.
      {
        name: "taking a free knight",
        moves: `${KNIGHT_OUT} f3g5`,
        reply: "d8g5 d2d4",
        freePiece: "knight",
        missed: takes("queen", "knight", "nothing"),
      },
      // 2.d3 Nc6 3.Ng5: now Bc1 takes back. SEE 3 - 9 = -6.
      {
        name: "taking a protected knight with the queen",
        moves: `${KNIGHT_OUT} d2d3 b8c6 f3g5`,
        reply: "d8g5 c1g5",
        freePiece: null,
        missed: takes("queen", "knight"),
      },
      // 1.e4 Nf6 2.h3 Nxe4: a free pawn. SEE 1, below WINS_MATERIAL_SEE.
      {
        name: "taking a free pawn",
        moves: "e2e4 g8f6 h2h3",
        reply: "f6e4 d2d3",
        freePiece: null,
        missed: takes("knight", "pawn"),
      },
      // 1.b3 g6 2.Nc3 Bg7 3.Ba3 d6 4.Nd5 opens the diagonal to a1; Bxa1 Qxa1. SEE 5 - 3 = 2.
      {
        name: "winning rook for bishop (exactly 2 pawns)",
        moves: "b2b3 g7g6 b1c3 f8g7 c1a3 d7d6 c3d5",
        reply: "g7a1 d1a1",
        freePiece: "rook",
        missed: takes("bishop", "rook", "bishop"),
      },
      // 1.Nf3 d5 2.g3 d4 3.e4 dxe3 e.p.: the target square is empty, but it is a capture. SEE 0.
      {
        name: "capturing en passant",
        moves: "g1f3 d7d5 g2g3 d5d4 e2e4",
        reply: "d4e3 d2e3",
        freePiece: null,
        missed: takes("pawn", "pawn"),
      },
    ])(
      "a reply $name is a slip (free piece: $freePiece)",
      ({ moves, reply, freePiece, missed }) => {
        const { last, result } = blunderAnsweredBy(moves, reply);
        expect(result).toEqual({
          applies: true,
          slips: [slip(last, freePiece, missed)],
          goalMet: false,
        });
      },
    );

    // What the blunder itself captured is taken off, when the reply takes that same piece back.
    it.each<Case>([
      // 1.Nf3 g6 2.Ne5 Bg7 3.Nxf7 h6 4.Nxh8 Bxh8: 3 - 5 = -2.
      {
        name: "a knight that took a rook",
        moves: "g1f3 g7g6 f3e5 f8g7 e5f7 h7h6 f7h8",
        reply: "g7h8 d2d4",
        freePiece: null,
        missed: null,
      },
      // 1.Nf3 Nc6 2.h3 e5 3.b3 Nd4 4.Nxd4 exd4, an even trade: 3 - 3 = 0.
      {
        name: "a knight that took a knight",
        moves: "g1f3 b8c6 h2h3 e7e5 b2b3 c6d4 f3d4",
        reply: "e5d4 c1b2",
        freePiece: null,
        missed: null,
      },
      // 1.e4 e6 2.Nc3 h6 3.Bc4 d5 4.Nxd5 exd5 5.exd5, and Bc4 keeps the queen from taking on d5.
      // So 4...exd5 wins 3 - 1 = 2, and 2 - 1 = 1 is too little.
      {
        name: "a protected knight that took a pawn",
        moves: "e2e4 e7e6 b1c3 h7h6 f1c4 d7d5 c3d5",
        reply: "e6d5 e4d5",
        freePiece: null,
        missed: takes("pawn", "knight"),
      },
      // 1.Nf3 Nc6 2.h3 e5 3.Nxe5 Nxe5: 3 - 1 = 2, exactly WINS_MATERIAL_SEE.
      {
        name: "a knight that took a pawn (exactly 2 pawns)",
        moves: "g1f3 b8c6 h2h3 e7e5 f3e5",
        reply: "c6e5 d2d4",
        freePiece: "knight",
        missed: takes("knight", "knight", "nothing"),
      },
      // 1.e4 e5 2.Qh5 Nc6 3.Qxe5+ Nxe5: 9 - 1 = 8.
      {
        name: "a queen that took a pawn",
        moves: "e2e4 e7e5 d1h5 b8c6 h5e5",
        reply: "c6e5 d2d4",
        freePiece: "queen",
        missed: takes("knight", "queen", "nothing"),
      },
      // 1.h4 g5 2.hxg5 b6 3.g6 c6 4.gxh7 d6 5.hxg8=Q Rxg8: 9 - 3 = 6. Only the captured knight
      // counts; taking off the promotion's 8 as well would leave nothing.
      {
        name: "a new queen that took a knight as she promoted",
        moves: "h2h4 g7g5 h4g5 b7b6 g5g6 c7c6 g6h7 d7d6 h7g8q",
        reply: "h8g8 d2d4",
        freePiece: "queen",
        missed: takes("rook", "queen", "nothing"),
      },
      // 1.e4 h6 2.e5 d5 3.exd6 e.p. cxd6: 1 - 1 = 0.
      {
        name: "a pawn that took en passant",
        moves: "e2e4 h7h6 e4e5 d7d5 e5d6",
        reply: "c7d6 d2d4",
        freePiece: null,
        missed: null,
      },
    ])(
      "M2-09 AC2: a reply taking $name: free piece $freePiece",
      ({ moves, reply, freePiece, missed }) => {
        const { last, result } = blunderAnsweredBy(moves, reply);
        expect(result).toEqual({
          applies: true,
          slips: [slip(last, freePiece, missed)],
          goalMet: false,
        });
      },
    );

    it("M2-09 AC2: nothing is taken off when the reply takes a different piece", () => {
      // 1.e4 Nc6 2.Bb5 h6 3.Nf3 e6 4.Ng5 f6 5.Bxc6 hxg5: the knight on g5 was free (SEE 3).
      const moves = "e2e4 b8c6 f1b5 h7h6 g1f3 e7e6 f3g5 f7f6 b5c6";
      const { last, result } = blunderAnsweredBy(moves, "h6g5 c6a4");
      expect(result.slips).toEqual([slip(last, "knight", takes("pawn", "knight", "nothing"))]);
    });

    it("a quiet reply isn't a slip, even when a capture or a check comes later in the line", () => {
      // 1.e4 e5 2.Nf3 Nc6 3.h3, then Nf6 4.Nc3 Nxe4: the capture is not the first move.
      const capture = blunderAnsweredBy("e2e4 e7e5 g1f3 b8c6 h2h3", "g8f6 b1c3 f6e4 c3e4");
      expect(capture.result).toEqual(slipsAt());
      // 1.f3 e5 2.h3 d5 (quiet) 3.g4 Qh4#
      const mate = blunderAnsweredBy("f2f3 e7e5 h2h3", "d7d5 g2g4 d8h4");
      expect(mate.result).toEqual(slipsAt());
    });

    it("a blunder with no stored refutation isn't a slip", () => {
      expect(blunderAnsweredBy("e2e4 e7e5 f2f4", "").result).toEqual(slipsAt());
    });

    it("applies to a game with no blunder, and its goal is then met", () => {
      expect(habit("look_at_reply", { moves: shuffle(3), clocks: false })).toEqual(slipsAt());
    });
  });

  describe("M2-02 AC3, M2-10 AC6: careful_when_winning", () => {
    /** 1.e4 d5 2.exd5 c6 3.dxc6 g6 4.h3 b6 5.h4 h6: a pawn ahead at move 3, exactly 2 from move 4. */
    const careful = (notes: Record<number, Note>) =>
      habit("careful_when_winning", {
        moves: "e2e4 d7d5 e4d5 c7c6 d5c6 g7g6 h2h3 b7b6 h3h4 h7h6",
        notes,
      });
    const blunder = { reply: "g8f6" };
    /** A blunder, when bringing out the knight with Nc3 was better: that has an idea. */
    const missed = (win: number): Note => ({ win, best: "b1c3", blunder });
    /** The same, when a3 was better: that does nothing. */
    const noIdea = (win: number): Note => ({ win, best: "a2a3", blunder });

    it("a blunder from exactly 80 and exactly 2 pawns ahead is a slip", () => {
      expect(careful({ 4: missed(80) })).toEqual(slipsAt(4));
    });

    it("a blunder from 79 isn't a slip, in a game that applies because of another move", () => {
      expect(careful({ 4: { win: 80 }, 5: missed(79) })).toEqual(slipsAt());
    });

    it("a blunder when only 1 pawn ahead isn't a slip, in a game that applies", () => {
      expect(careful({ 3: missed(95), 4: { win: 80 } })).toEqual(slipsAt());
    });

    it.each([79, 79.99])("doesn't apply when the best win chance was %d", (win) => {
      expect(careful({ 4: missed(win) })).toEqual(NOT_APPLICABLE);
    });

    it("doesn't apply when only 1 pawn ahead, however good the win chance", () => {
      expect(careful({ 3: missed(99) })).toEqual(NOT_APPLICABLE);
    });

    it("doesn't apply when the lead and the win chance came at different moves", () => {
      expect(careful({ 3: { win: 95 }, 4: missed(79.99) })).toEqual(NOT_APPLICABLE);
    });

    it("doesn't apply in a level game with a win chance of 95", () => {
      const spec = {
        moves: shuffle(2),
        notes: { 2: { win: 95, best: "b1c3", blunder: { reply: "e7e5" } } },
      };
      expect(habit("careful_when_winning", spec)).toEqual(NOT_APPLICABLE);
    });

    it("doesn't apply when the opponent is the one ahead", () => {
      // 1.a3 e5 2.b3 e4 3.d3 exd3 4.h3 dxc2 5.h4: two pawns down. Better was 5.Qxc2.
      const spec = {
        moves: "a2a3 e7e5 b2b3 e5e4 d2d3 e4d3 h2h3 d3c2 h3h4",
        notes: { 5: { win: 95, best: "d1c2", blunder } },
      };
      expect(habit("careful_when_winning", spec)).toEqual(NOT_APPLICABLE);
    });

    it("a costly move that isn't a blunder is no slip", () => {
      expect(careful({ 4: { win: 95, drop: 14.9, best: "b1c3" } })).toEqual(slipsAt());
    });

    it("every blunder while ahead with an idea is a slip, in the order played", () => {
      expect(careful({ 4: missed(90), 5: missed(85) })).toEqual(slipsAt(4, 5));
    });

    it("a blunder while ahead without an idea is no slip: the habit applies, the goal is met", () => {
      expect(careful({ 4: noIdea(90) })).toEqual({ applies: true, slips: [], goalMet: true });
    });

    it("of two blunders while ahead, only the one with an idea is a slip", () => {
      expect(careful({ 4: noIdea(90), 5: missed(85) })).toEqual(slipsAt(5));
      expect(careful({ 4: missed(90), 5: noIdea(85) })).toEqual(slipsAt(4));
    });
  });

  describe("M2-02 AC4: develop_first", () => {
    const develop = (moves: string, notes: Record<number, Note>) =>
      habit("develop_first", { moves, notes });

    describe("the engine's move developed a piece and the move played didn't", () => {
      it("a pawn move that costs exactly 5 points is a slip", () => {
        expect(develop("e2e4 e7e5 h2h3", { 2: { drop: 5, best: "g1f3" } })).toEqual(slipsAt(2));
      });

      it("the same with a bishop as the better move", () => {
        expect(develop("e2e4 e7e5 h2h3", { 2: { drop: 5, best: "f1c4" } })).toEqual(slipsAt(2));
      });

      // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5
      const ITALIAN = "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5";

      it("castling counts as developing: missing it is a slip", () => {
        expect(develop(`${ITALIAN} h2h3`, { 4: { drop: 6, best: "e1g1" } })).toEqual(slipsAt(4));
      });

      it("castling counts as developing: playing it is not a slip", () => {
        expect(develop(`${ITALIAN} e1g1`, { 4: { drop: 6, best: "b1c3" } })).toEqual(slipsAt());
      });

      it("no slip when the move played also developed a piece", () => {
        expect(develop("e2e4 e7e5 b1c3", { 2: { drop: 9, best: "g1f3" } })).toEqual(slipsAt());
      });

      it("no slip when the engine's move was with a piece already out, or a pawn", () => {
        // 1.e4 e5 2.Nf3 Nf6 3.h3: better was Nxe5 or d4.
        for (const best of ["f3e5", "d2d4"]) {
          expect(develop("e2e4 e7e5 g1f3 g8f6 h2h3", { 3: { drop: 9, best } })).toEqual(slipsAt());
        }
      });
    });

    describe("a piece that had already moved, moved again without capturing (M2-11)", () => {
      const AGAIN = [
        // 1.e4 e5 2.Nf3 Nc6 3.Ng5; better was Bc4, not Nxe5 or Ng1
        {
          piece: "knight",
          moves: "e2e4 e7e5 g1f3 b8c6 f3g5",
          at: 3,
          develops: "f1c4",
          same: ["f3e5", "f3g1"],
        },
        // 1.e4 e5 2.Bc4 Nc6 3.Bb3; better was Nf3, not Bb5
        {
          piece: "bishop",
          moves: "e2e4 e7e5 f1c4 b8c6 c4b3",
          at: 3,
          develops: "g1f3",
          same: ["c4b5"],
        },
        // 1.e4 e5 2.Qh5 Nc6 3.Qf3; better was Nc3, not Qe2
        {
          piece: "queen",
          moves: "e2e4 e7e5 d1h5 b8c6 h5f3",
          at: 3,
          develops: "b1c3",
          same: ["h5e2"],
        },
        // 1.h4 e5 2.Rh3 Nc6 3.Rg3; better was Nf3, not Rf3
        {
          piece: "rook",
          moves: "h2h4 e7e5 h1h3 b8c6 h3g3",
          at: 3,
          develops: "g1f3",
          same: ["h3f3"],
        },
        // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6 5.Re1; better was Nc3, not Kh1
        {
          piece: "rook that castled",
          moves: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 f1e1",
          at: 5,
          develops: "b1c3",
          same: ["g1h1"],
        },
        // 1.e4 e5 2.Qh5 Nc6 3.Qd1 Nf6 4.Qe2: back on her own square, but she has moved
        {
          piece: "queen that went home",
          moves: "e2e4 e7e5 d1h5 b8c6 h5d1 g8f6 d1e2",
          at: 4,
          develops: "g1f3",
          same: ["d1f3"],
        },
      ];

      it.each(AGAIN)("the $piece: a slip when the better move develops", (c) => {
        expect(develop(c.moves, { [c.at]: { drop: 5, best: c.develops } })).toEqual(slipsAt(c.at));
      });

      it.each(AGAIN)("the $piece: no slip when it was a pawn move or didn't develop", (c) => {
        for (const best of ["d2d3", ...c.same]) {
          expect(develop(c.moves, { [c.at]: { drop: 30, best } })).toEqual(slipsAt());
        }
      });

      it("no slip when the best move was with another piece of the same kind, already out", () => {
        // 1.Nf3 e5 2.Nc3 Nc6 3.Ng5; better was Nd5.
        expect(develop("g1f3 e7e5 b1c3 b8c6 f3g5", { 3: { drop: 5, best: "c3d5" } })).toEqual(
          slipsAt(),
        );
      });

      it("a king move instead of castling is still a slip", () => {
        // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.Ke2; both moves start from e1.
        const moves = "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1e2";
        expect(develop(moves, { 4: { drop: 9, best: "e1g1" } })).toEqual(slipsAt(4));
      });

      it("the same when it captures: only the better move decides", () => {
        // 1.e4 e5 2.Nf3 Nc6 3.Nxe5; better was d3, or Bc4.
        const moves = "e2e4 e7e5 g1f3 b8c6 f3e5";
        expect(develop(moves, { 3: { drop: 9, best: "d2d3" } })).toEqual(slipsAt());
        expect(develop(moves, { 3: { drop: 9, best: "f1c4" } })).toEqual(slipsAt(3));
      });

      it("no slip for a pawn or the king moving again, or the queen's first move", () => {
        // 1.e4 d6 2.e5; 1.e4 e5 2.Ke2 Nc6 3.Ke3; 1.e4 e5 2.Qh5
        expect(develop("e2e4 d7d6 e4e5", { 2: { drop: 9, best: "d2d4" } })).toEqual(slipsAt());
        expect(develop("e2e4 e7e5 e1e2 b8c6 e2e3", { 3: { drop: 9, best: "d2d3" } })).toEqual(
          slipsAt(),
        );
        expect(develop("e2e4 e7e5 d1h5", { 2: { drop: 9, best: "d2d4" } })).toEqual(slipsAt());
      });
    });

    // 1.e4 e5 2.Nf3 Nc6 3.Nc3 Nf6 4.Bc4 Bc5 5.d3 d6: only the bishop on c1 is still at home.
    const ONE_AT_HOME = "e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1c4 f8c5 d2d3 d7d6";

    it("one bishop still at home is enough", () => {
      expect(develop(`${ONE_AT_HOME} f3g5`, { 6: { drop: 9, best: "c1e3" } })).toEqual(slipsAt(6));
    });

    it("no slip once every knight and bishop is out, even if castling was better", () => {
      const allOut = `${ONE_AT_HOME} c1e3 h7h6`;
      expect(develop(`${allOut} c3d5`, { 7: { drop: 9, best: "h2h3" } })).toEqual(slipsAt());
      expect(develop(`${allOut} h2h3`, { 7: { drop: 9, best: "e1g1" } })).toEqual(slipsAt());
    });
  });

  describe("M2-02 AC5: no nagging", () => {
    it.each([0, 4.99])(
      "a pawn move or a repeated piece move that costs %d is never a slip",
      (drop) => {
        const result = habit("develop_first", {
          moves: "e2e4 e7e5 g1f3 b8c6 f3g5 h7h6 h2h3",
          notes: { 3: { drop, best: "f1c4" }, 4: { drop, best: "b1c3" } },
        });
        expect(result).toEqual(slipsAt());
      },
    );

    it("the owner's move 15 can be a slip, move 16 can't", () => {
      // Pawn move, then a repeated knight move, after both knights went out and back.
      const pawn = (before: number) => ({
        moves: `${shuffle(before)} h2h3`,
        notes: { [before + 1]: { drop: 9, best: "b1c3" } },
      });
      expect(habit("develop_first", pawn(14))).toEqual(slipsAt(15));
      const pawn16 = {
        moves: `${shuffle(14)} e2e4 e7e5 h2h3`,
        notes: { 16: { drop: 9, best: "b1c3" } },
      };
      expect(habit("develop_first", pawn16)).toEqual(slipsAt());
      const knight16 = { moves: shuffle(16), notes: { 16: { drop: 9, best: "b1c3" } } };
      expect(habit("develop_first", knight16)).toEqual(slipsAt());
    });
  });

  it("M2-10 AC7: a fast blunder with a quiet reply is no slip in any habit", () => {
    // 1.e4 e5 2.Nf3 Nc6 3.h3 after 1 second
    const r = check(color, {
      moves: "e2e4 e7e5 g1f3 b8c6 h2h3",
      notes: { 3: { spent: 1_000, blunder: { reply: "g8f6", fast: true } } },
    });
    expect(Object.keys(r.results).sort()).toEqual([...HABITS].sort());
    expect(Object.values(r.results).flatMap((result) => result.slips)).toEqual([]);
  });

  it("one move can be a slip in three habits at once", () => {
    // 1.Nf3 e5 2.Nxe5 c5 3.Nd3 h6 4.Nxc5 g6 5.Ne6 fxe6: two pawns ahead, the knight moves again
    // and is lost. Better was 5.Nc3.
    const r = check(color, {
      moves: "g1f3 e7e5 f3e5 c7c5 e5d3 h7h6 d3c5 g7g6 c5e6 f7e6",
      notes: { 5: { win: 85, drop: 40, best: "b1c3", blunder: { reply: "f7e6" } } },
    });
    expect(r.results).toEqual({
      keep_time: { habit: "keep_time", applies: true, slips: [], goalMet: null },
      look_at_reply: {
        habit: "look_at_reply",
        applies: true,
        slips: [slip(5, "knight", takes("pawn", "knight", "nothing"))],
        goalMet: false,
      },
      careful_when_winning: { habit: "careful_when_winning", ...slipsAt(5) },
      develop_first: { habit: "develop_first", ...slipsAt(5) },
    });
  });

  it.each([
    { outcome: "won", won: true },
    { outcome: "lost", won: false },
    { outcome: "drawn", won: false },
  ] as const)("a game the owner $outcome: won is $won", ({ outcome, won }) => {
    const r = check(color, { moves: shuffle(2), outcome });
    expect(r).toMatchObject({ gameId: "test:game", endTime: 1_767_225_600_000, won });
  });

  describe("M2-02 AC8: not analysed", () => {
    const habits = (spec: GameSpec) => {
      const db = emptyDb();
      return gameHabits(db, addGame(db, color, spec));
    };

    it.each([1, 2, 4])("null when only owner move %d of 4 has no engine numbers", (n) => {
      expect(habits({ moves: shuffle(4) })).not.toBeNull();
      expect(habits({ moves: shuffle(4), notes: { [n]: { notAnalysed: true } } })).toBeNull();
    });

    it("null for a game with no owner move", () => {
      expect(habits({ moves: "" })).toBeNull();
    });

    it("null for an unknown game, and other games don't count", () => {
      const db = emptyDb();
      addGame(db, color, { moves: shuffle(2) }, "test:analysed");
      addGame(
        db,
        color,
        { moves: shuffle(2), notes: { 2: { notAnalysed: true } } },
        "test:not-analysed",
      );
      expect(gameHabits(db, "test:unknown")).toBeNull();
      expect(gameHabits(db, "test:not-analysed")).toBeNull();
      expect(gameHabits(db, "test:analysed")).not.toBeNull();
    });
  });
});
