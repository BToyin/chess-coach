import { describe, expect, it } from "vitest";
import { moveNumbers, needsPass2, winPercent } from "../../../src/analysis/index.ts";

const cp = (value: number) => ({ cp: value, mate: null });
const mate = (value: number) => ({ cp: null, mate: value });

describe("winPercent (spec 6.1, M1-05 AC3)", () => {
  it.each([
    [-500, 13.692834],
    [-100, 40.89741],
    [0, 50],
    [100, 59.10259],
    [500, 86.307166],
  ])("cp %i gives %f for the side to move", (value, expected) => {
    expect(winPercent(cp(value))).toBeCloseTo(expected, 5);
  });

  it("mate for the side to move is 100", () => {
    expect(winPercent(mate(1))).toBe(100);
    expect(winPercent(mate(12))).toBe(100);
  });

  it("being mated is 0, including mate 0 (already checkmated)", () => {
    expect(winPercent(mate(-1))).toBe(0);
    expect(winPercent(mate(-7))).toBe(0);
    expect(winPercent(mate(0))).toBe(0);
  });

  it("is symmetric: cp and -cp add up to 100", () => {
    expect(winPercent(cp(237)) + winPercent(cp(-237))).toBeCloseTo(100, 10);
  });

  it("rejects a score with neither cp nor mate", () => {
    expect(() => winPercent({ cp: null, mate: null })).toThrow();
  });
});

describe("moveNumbers (mover's view)", () => {
  it("takes win after from the opponent's score in the after position", () => {
    const n = moveNumbers(cp(100), cp(100));
    expect(n.winBefore).toBeCloseTo(59.10259, 5);
    expect(n.winAfter).toBeCloseTo(40.89741, 5);
    expect(n.drop).toBeCloseTo(18.20518, 5);
  });

  it("clamps the drop at 0 when the move improves on the engine's line", () => {
    expect(moveNumbers(cp(0), cp(-50)).drop).toBe(0);
  });

  it("mate for the mover is 100 after the move, mated is 0", () => {
    // After the move the opponent is to move: opponent mated (mate -2 or mate 0) = mover mates.
    expect(moveNumbers(mate(3), mate(-2))).toEqual({ winBefore: 100, winAfter: 100, drop: 0 });
    expect(moveNumbers(mate(1), mate(0))).toEqual({ winBefore: 100, winAfter: 100, drop: 0 });
    // The opponent mates after the move.
    expect(moveNumbers(cp(0), mate(1))).toEqual({ winBefore: 50, winAfter: 0, drop: 50 });
    // Already being mated before and after.
    expect(moveNumbers(mate(-3), mate(2))).toEqual({ winBefore: 0, winAfter: 0, drop: 0 });
  });
});

describe("needsPass2 (spec 6.1, M1-05 AC2)", () => {
  const t = { blunderDrop: 15, pass2Margin: 5 };
  const numbers = (drop: number) => ({ winBefore: 60, winAfter: 60 - drop, drop });

  it("selects a drop of exactly BLUNDER_DROP - PASS2_MARGIN, not one just below", () => {
    expect(needsPass2(cp(0), cp(0), numbers(10), t)).toBe(true);
    expect(needsPass2(cp(0), cp(0), numbers(9.999), t)).toBe(false);
  });

  it("selects any mate score before or after, whatever the drop", () => {
    expect(needsPass2(mate(5), cp(0), numbers(0), t)).toBe(true);
    expect(needsPass2(cp(0), mate(-9), numbers(0), t)).toBe(true);
    expect(needsPass2(cp(0), mate(0), numbers(0), t)).toBe(true);
  });

  it("follows threshold overrides", () => {
    expect(needsPass2(cp(0), cp(0), numbers(10), { blunderDrop: 20, pass2Margin: 5 })).toBe(false);
  });
});
