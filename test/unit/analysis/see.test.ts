/** Unit tests for `see`: the rulings the M2-01 acceptance tests leave open, and its internals. */

import { describe, expect, it } from "vitest";
import { see } from "../../../src/analysis/index.ts";

describe("see: promotion without a capture", () => {
  it("costs only the pawn when the new queen is taken for free", () => {
    // a8=Q (+8) Rxa8 (-9).
    expect(see("1r4k1/P7/8/8/8/8/8/6K1 w - - 0 1", "a7a8q")).toBe(-1);
  });

  it("costs only the pawn when promoting to a knight that is taken", () => {
    // a8=N (+2) Rxa8 (-3).
    expect(see("1r4k1/P7/8/8/8/8/8/6K1 w - - 0 1", "a7a8n")).toBe(-1);
  });

  it("is capped at 0 when the exchange that follows would come out ahead", () => {
    // a8=Q (+8) Rxa8 (-9) Rxa8 (+5) is +4, but the move itself captured nothing.
    expect(see("1r4k1/P7/8/8/8/8/8/R5K1 w - - 0 1", "a7a8q")).toBe(0);
  });
});

describe("see: double pawn push", () => {
  it("doesn't count en passant, which lands on another square", () => {
    expect(see("6k1/8/8/8/3p4/8/4P3/6K1 w - - 0 1", "e2e4")).toBe(0);
  });

  it("counts the same pawn's capture after a single push", () => {
    expect(see("6k1/8/8/8/3p4/8/4P3/6K1 w - - 0 1", "e2e3")).toBe(-1);
  });

  it("counts a capture on the square the pawn lands on", () => {
    expect(see("6k1/8/8/3p4/8/8/4P3/6K1 w - - 0 1", "e2e4")).toBe(-1);
  });
});

describe("see: equally valuable pieces", () => {
  // Qxd5 (+1), then Black has a knight and a bishop to take with. Nxd5 (-9) Rxd5 (+3) Bxd5 (-5)
  // Bxd5 (+3) is -7. Bxd5 first would open f7-d5 for White's bishop and give only -5.
  it("uses the one that nets most", () => {
    expect(see("7k/5B2/4bn2/3p4/8/8/3Q4/3R2K1 w - - 0 1", "d2d5")).toBe(-7);
  });

  it("does so whichever square comes first (the same position with the colours swapped)", () => {
    expect(see("3r2k1/3q4/8/8/3P4/4BN2/5b2/7K b - - 0 1", "d7d4")).toBe(-7);
  });
});

describe("see: bad input is a RangeError", () => {
  const FEN = "6k1/8/8/8/8/8/8/3R2K1 w - - 0 1";

  it.each([
    ["an illegal move", FEN, "d1e2"],
    ["text that isn't a move", FEN, "Rd2"],
    ["a piece drop", FEN, "R@d5"],
    ["a promotion without its piece", "8/P5k1/8/8/8/8/8/6K1 w - - 0 1", "a7a8"],
    ["an unreadable FEN", "not a position", "d1d2"],
    ["a position without kings", "8/8/8/8/8/8/8/3R4 w - - 0 1", "d1d2"],
  ])("%s", (_name, fen, uci) => {
    expect(() => see(fen, uci)).toThrow(RangeError);
  });
});
