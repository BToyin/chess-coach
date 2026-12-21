import { describe, expect, it } from "vitest";
import {
  contextSettings,
  contextTags,
  nonPawnMaterial,
  phaseOf,
  pieceMovedBy,
  refutationOf,
  timeBucketOf,
} from "../../../src/analysis/context.ts";
import type { Ply } from "../../../src/core/index.ts";
import {
  FAST_MOVE_MS,
  LOW_TIME_BASE_SHARE,
  LOW_TIME_MS_NO_BASE,
  TIME_TROUBLE_BASE_SHARE,
  TIME_TROUBLE_MS,
} from "../../../src/core/index.ts";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("contextSettings", () => {
  it("uses the spec 6.4 constants by default and applies config overrides", () => {
    expect(contextSettings()).toEqual({
      timeTroubleBaseShare: TIME_TROUBLE_BASE_SHARE,
      timeTroubleMs: TIME_TROUBLE_MS,
      lowTimeBaseShare: LOW_TIME_BASE_SHARE,
      lowTimeMsNoBase: LOW_TIME_MS_NO_BASE,
      fastMoveMs: FAST_MOVE_MS,
    });
    expect(contextSettings({ FAST_MOVE_MS: 5_000, TIME_TROUBLE_MS: 10_000 })).toMatchObject({
      fastMoveMs: 5_000,
      timeTroubleMs: 10_000,
    });
  });
});

describe("nonPawnMaterial and phaseOf", () => {
  it("counts both sides' pieces but not pawns or kings", () => {
    expect(nonPawnMaterial(START)).toBe(62);
    expect(nonPawnMaterial("4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1")).toBe(0);
  });

  it("judges a capture by the position before the move: Qxd8 from Q+R v Q+R (28) is the middlegame", () => {
    const before = "3q1rk1/5ppp/8/8/8/8/5PPP/3Q1RK1 w - - 0 21";
    const after = "3Q1rk1/5ppp/8/8/8/8/5PPP/5RK1 b - - 0 21";
    expect(nonPawnMaterial(before)).toBe(28);
    expect(nonPawnMaterial(after)).toBe(19);
    expect(phaseOf(before, 41)).toBe("middlegame");
  });

  it("is the opening up to ply 20 and the middlegame after it, with full material", () => {
    expect(phaseOf(START, 20)).toBe("opening");
    expect(phaseOf(START, 21)).toBe("middlegame");
  });
});

describe("pieceMovedBy", () => {
  it("is a pawn for a promotion", () => {
    expect(pieceMovedBy("4k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "b7b8q")).toBe("pawn");
  });

  it("throws when the from-square is empty", () => {
    expect(() => pieceMovedBy(START, "e4e5")).toThrow(/No piece/);
  });
});

describe("timeBucketOf", () => {
  it("applies overridden thresholds", () => {
    const settings = { ...contextSettings(), timeTroubleMs: 10_000, lowTimeMsNoBase: 20_000 };
    expect(timeBucketOf(15_000, null, settings)).toBe("low");
    expect(timeBucketOf(25_000, null, settings)).toBe("comfortable");
  });
});

describe("refutationOf", () => {
  it("keeps scanning past REFUTATION_MAX_PLIES for the first owner piece lost", () => {
    // White (owner) just played; Black shuffles, then takes the rook on the fifth ply.
    const fen = "r3k3/8/8/8/8/8/8/R3K3 b - - 0 1";
    const line = ["e8d8", "e1e2", "d8e8", "e2e1", "a8a1"];
    expect(refutationOf(fen, line, "white")).toEqual({
      pieceLost: "rook",
      san: ["Kd8", "Ke2", "Ke8", "Ke1"],
    });
  });

  it("throws on an illegal move in the line", () => {
    expect(() => refutationOf(START.replace(" w ", " b "), ["e2e4"], "white")).toThrow(/Illegal/);
  });
});

describe("contextTags", () => {
  const ply: Ply = {
    gameId: "g",
    ply: 1,
    fenBefore: START,
    fenAfter: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    fenKeyBefore: "x",
    san: "e4",
    uci: "e2e4",
    side: "white",
    clockMsAfter: 50_000,
    clockKnown: false,
    timeSpentMs: null,
    timeSpentApprox: false,
    isMine: true,
  };

  it("buckets as unknown when the game has no clocks, whatever the clock field holds", () => {
    const tags = contextTags({ ply, baseMs: 600_000, incrementMs: 0, refutationUci: [] });
    expect(tags.timeBucket).toBe("unknown");
  });

  it("uses the settings given for fast_move", () => {
    const timed = { ...ply, clockKnown: true, timeSpentMs: 4_000 };
    const input = { ply: timed, baseMs: 600_000, incrementMs: 0, refutationUci: [] };
    expect(contextTags(input).fastMove).toBe(false);
    expect(contextTags(input, { ...contextSettings(), fastMoveMs: 5_000 }).fastMove).toBe(true);
  });
});
