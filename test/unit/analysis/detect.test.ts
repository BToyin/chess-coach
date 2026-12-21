import { describe, expect, it } from "vitest";
import { blunderRecord } from "../../../src/analysis/blunder.ts";
import { detectBlunder, detectOptions } from "../../../src/analysis/detect.ts";
import type { ContextTags, Eval, MoveEval, Ply } from "../../../src/core/index.ts";
import {
  ALLOWED_MATE_MAX,
  BLUNDER_DROP,
  CLASSIFIER_VERSION,
  COUNT_MISSED_MATE,
  MISSED_MATE_MAX,
} from "../../../src/core/index.ts";

describe("detectOptions", () => {
  it("uses the spec 6.2 constants by default", () => {
    expect(detectOptions()).toEqual({
      blunderDrop: BLUNDER_DROP,
      allowedMateMax: ALLOWED_MATE_MAX,
      missedMateMax: MISSED_MATE_MAX,
      countMissedMate: COUNT_MISSED_MATE,
    });
  });

  it("applies config threshold overrides and countMissedMate", () => {
    expect(
      detectOptions({ BLUNDER_DROP: 20, ALLOWED_MATE_MAX: 2, MISSED_MATE_MAX: 1 }, false),
    ).toEqual({ blunderDrop: 20, allowedMateMax: 2, missedMateMax: 1, countMissedMate: false });
  });
});

describe("detectBlunder edge cases", () => {
  const score = (cp: number | null, mate: number | null): Eval => ({
    fenKey: "k",
    engineConfigId: 2,
    cp,
    mate,
    bestUci: null,
    pvUci: [],
    depth: 1,
    nodes: 1,
  });
  const evidence = (before: Eval, after: Eval) => ({
    uci: "e2e4",
    pass: 2 as const,
    before,
    after,
  });

  it("allowed mate and missed mate together report allowed mate (rule 2 before rule 3)", () => {
    // Owner had mate in 1 (win 100), now gets mated in 1 (win 0): drop 100, so rule 1 wins;
    // with the drop rule out of reach the order of 2 and 3 shows.
    const both = evidence(score(null, 1), score(null, 1));
    expect(detectBlunder(both, detectOptions())).toBe("drop");
    expect(detectBlunder(both, { ...detectOptions(), blunderDrop: 101 })).toBe("allowed_mate");
  });

  it("mate 0 after the move (the owner mated) is never a blunder", () => {
    expect(detectBlunder(evidence(score(null, 2), score(null, 0)), detectOptions())).toBeNull();
  });
});

describe("blunderRecord", () => {
  const ply = {
    gameId: "g1",
    ply: 31,
    san: "e8=Q+",
    uci: "e7e8q",
  } as Ply;
  const numbers: MoveEval = {
    gameId: "g1",
    ply: 31,
    winBefore: 80,
    winAfter: 40,
    drop: 40,
    bestUci: "a2a3",
    bestSan: "a3",
    pass: 2,
  };
  const tags: ContextTags = {
    phase: "endgame",
    pieceMoved: "pawn",
    pieceLost: "queen",
    materialLost: 9,
    clockMs: 1_000,
    timeSpentMs: 500,
    timeBucket: "time_trouble",
    fastMove: true,
    refutationSan: ["Rxe8"],
  };

  it("stores an unclassified blunder with the tags, the numbers and the move's squares", () => {
    const record = blunderRecord(ply, numbers, tags);
    expect(record).toMatchObject({
      gameId: "g1",
      ply: 31,
      drop: 40,
      pattern: "unclassified",
      subPattern: null,
      secondaryPatterns: [],
      pieceLost: "queen",
      classifierVersion: CLASSIFIER_VERSION,
    });
    expect(record.facts).toMatchObject({
      move: { san: "e8=Q+", from: "e7", to: "e8", piece: "pawn" },
      bestSan: "a3",
      refutationSan: ["Rxe8"],
      attacked: null,
      attacker: null,
      winBefore: 80,
      winAfter: 40,
      themeReminder: "",
    });
  });
});
