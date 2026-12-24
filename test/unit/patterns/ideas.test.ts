/** M2-10: rare moves the acceptance tests don't cover. The owner is White, and to move. */

import { describe, expect, it } from "vitest";
import { missedIdea } from "../../../src/patterns/index.ts";

/** The bishop on b7 attacks the rook on h1, and White can castle. */
const ROOK_HIT = "4k3/1b3ppp/8/8/8/8/5P1P/4K2R w K - 0 1";
/** The pawn on b4 attacks the knight on c3; Rd8 is a check. */
const KNIGHT_HIT = "6k1/5pp1/7p/8/1p6/2N5/5PPP/3R2K1 w - - 0 1";

describe("castling", () => {
  it("doesn't count as protecting the rook that moved", () => {
    expect(missedIdea(ROOK_HIT, "h2h3", "f2f3")).toEqual({ idea: "protect", piece: "rook" });
    expect(missedIdea(ROOK_HIT, "h2h3", "e1g1")).toEqual({ idea: "develop", piece: null });
  });

  it("as the move played takes the rook out of danger too", () => {
    expect(missedIdea(ROOK_HIT, "e1g1", "f2f3")).toBeNull();
  });

  it.each(["e8g8", "e8h8"])("can be the check that is stopped (%s)", (reply) => {
    const fen = "4k2r/p6p/8/8/8/8/P6P/5K2 w k - 0 1";
    expect(missedIdea(fen, "a2a3", "f1g2", reply)).toEqual({ idea: "stop_check", piece: null });
  });
});

it("a pawn that could take and promote attacks the piece", () => {
  const fen = "6k1/5ppp/8/8/8/8/1p3PPP/R5K1 w - - 0 1";
  expect(missedIdea(fen, "h2h3", "a1e1")).toEqual({ idea: "move_away", piece: "rook" });
});

it("move_away isn't said when the move played gave check", () => {
  expect(missedIdea(KNIGHT_HIT, "h2h3", "c3e4")).toEqual({ idea: "move_away", piece: "knight" });
  expect(missedIdea(KNIGHT_HIT, "d1d8", "c3e4")).toBeNull();
});

it.each(["2b1n3", "2n1b3"])("names the bishop when a knight is attacked as well (%s)", (rank) => {
  const fen = `6k1/5ppp/${rank}/8/3P4/8/5PPP/6K1 w - - 0 1`;
  expect(missedIdea(fen, "h2h3", "d4d5")).toEqual({ idea: "attack", piece: "bishop" });
});

it("attack isn't said when the owner was in check", () => {
  // The rook on d1 already attacked the knight on d5, but the check had to be answered first.
  const fen = "4r1k1/5ppp/8/3n4/8/8/5PPP/3RK3 w - - 0 1";
  expect(missedIdea(fen, "e1d2", "e1f1")).toBeNull();
});

it("throws for an unreadable position or an illegal move", () => {
  expect(() => missedIdea("not a position", "h2h3", "f2f3")).toThrow();
  expect(() => missedIdea(ROOK_HIT, "h2h5", "f2f3")).toThrow("Illegal move h2h5");
  expect(() => missedIdea(ROOK_HIT, "h2h3", "a2a3")).toThrow("Illegal move a2a3");
});
