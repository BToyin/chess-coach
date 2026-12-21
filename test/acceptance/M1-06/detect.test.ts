/**
 * M1-06 AC1 to AC4: `detectBlunder` applies spec 6.2 rules 1 to 3 on pass-2 numbers only.
 *
 * Scores are as the engine reports them: `before` from the owner's view (owner to move), `after`
 * from the opponent's view. Win % (spec 6.1, k = 0.00368208), worked out by hand for the scores
 * used here, from the mover's view:
 *   cp 0 → 50;  cp −100 → 40.90;  cp −120 → 39.13;  cp −160 → 35.68;  cp −180 → 34.01;
 *   cp −200 → 32.38;  cp 300 → 75.11;  cp 100 → 59.10;  cp 900 → 96.49;  cp −1500 → 0.40;
 *   cp −2500 → 0.01;  mate for the mover → 100;  mated → 0.
 */

import { describe, expect, it } from "vitest";
import { detectBlunder } from "../../../src/analysis/detect.ts";
import { DEFAULT_OPTIONS, evidence } from "./helpers.ts";

const detect = (e: Parameters<typeof detectBlunder>[0], options = DEFAULT_OPTIONS) =>
  detectBlunder(e, options);

describe("M1-06 AC1: rule 1, drop >= BLUNDER_DROP", () => {
  it("a drop of 15.99 (50 → 34.01) is a blunder by the drop rule", () => {
    expect(detect(evidence(0, 180))).toBe("drop");
  });

  it("a drop of 17.62 (50 → 32.38) is a blunder by the drop rule", () => {
    expect(detect(evidence(0, 200))).toBe("drop");
  });

  it("measures the drop in win %, not centipawns: 300 → 100 cp (75.11 → 59.10, drop 16.01) is a blunder", () => {
    expect(detect(evidence(300, -100))).toBe("drop");
  });

  it("a 1000 cp loss in a lost position (0.40 → 0.01) is not a blunder", () => {
    expect(detect(evidence(-1500, 2500))).toBeNull();
  });

  it("mistakes (MISTAKE_DROP <= drop < BLUNDER_DROP) are not blunders: drops of 14.32 and 10.87", () => {
    expect(detect(evidence(0, 160))).toBeNull();
    expect(detect(evidence(0, 120))).toBeNull();
  });

  it("a drop below MISTAKE_DROP (9.10) is not a blunder", () => {
    expect(detect(evidence(0, 100))).toBeNull();
  });

  it("uses options.blunderDrop: with 20, a drop of 17.62 is not a blunder", () => {
    expect(detect(evidence(0, 200), { ...DEFAULT_OPTIONS, blunderDrop: 20 })).toBeNull();
  });
});

describe("M1-06 AC2: rule 2, allowed mate (spec D20)", () => {
  it("allowing mate in 1, 2 or 3 from a lost position (drop 0.40) is a blunder by the allowed-mate rule", () => {
    for (const n of [1, 2, 3]) {
      expect(detect(evidence(-1500, { mate: n })), `mate in ${n}`).toBe("allowed_mate");
    }
  });

  it("allowing mate in 4 from a lost position is not a blunder (more than ALLOWED_MATE_MAX)", () => {
    expect(detect(evidence(-1500, { mate: 4 }))).toBeNull();
  });

  it("is not a blunder when the opponent already had a forced mate of any length before the move", () => {
    expect(detect(evidence({ mate: -1 }, { mate: 1 }))).toBeNull();
    expect(detect(evidence({ mate: -3 }, { mate: 2 }))).toBeNull();
    expect(detect(evidence({ mate: -5 }, { mate: 3 }))).toBeNull();
    expect(detect(evidence({ mate: -12 }, { mate: 1 }))).toBeNull();
  });

  it("when the drop rule also holds, the drop rule is reported first (50 → mated, drop 50)", () => {
    expect(detect(evidence(0, { mate: 2 }))).toBe("drop");
  });

  it("uses options.allowedMateMax: with 1, allowing mate in 2 from a lost position is not a blunder", () => {
    expect(
      detect(evidence(-1500, { mate: 2 }), { ...DEFAULT_OPTIONS, allowedMateMax: 1 }),
    ).toBeNull();
    expect(detect(evidence(-1500, { mate: 1 }), { ...DEFAULT_OPTIONS, allowedMateMax: 1 })).toBe(
      "allowed_mate",
    );
  });
});

describe("M1-06 AC3: rule 3, missed mate", () => {
  it("having mate in 1 or 2 and playing a move that keeps no forced mate (100 → 96.49, drop 3.51) is a blunder when COUNT_MISSED_MATE is on", () => {
    expect(detect(evidence({ mate: 1 }, -900))).toBe("missed_mate");
    expect(detect(evidence({ mate: 2 }, -900))).toBe("missed_mate");
  });

  it("is not a blunder when countMissedMate is off", () => {
    const off = { ...DEFAULT_OPTIONS, countMissedMate: false };
    expect(detect(evidence({ mate: 1 }, -900), off)).toBeNull();
    expect(detect(evidence({ mate: 2 }, -900), off)).toBeNull();
  });

  it("a missed mate in 3 is not a blunder by rule 3 (more than MISSED_MATE_MAX)", () => {
    expect(detect(evidence({ mate: 3 }, -900))).toBeNull();
  });

  it("a move that keeps a forced mate is not a blunder, even a slower one", () => {
    expect(detect(evidence({ mate: 2 }, { mate: -1 }))).toBeNull(); // on track
    expect(detect(evidence({ mate: 1 }, { mate: 0 }))).toBeNull(); // the move mates
    expect(detect(evidence({ mate: 1 }, { mate: -3 }))).toBeNull(); // slower, still forced
  });

  it("when the drop rule also holds, the drop rule is reported first, whether rule 3 is on or off", () => {
    expect(detect(evidence({ mate: 2 }, 0))).toBe("drop");
    expect(detect(evidence({ mate: 2 }, 0), { ...DEFAULT_OPTIONS, countMissedMate: false })).toBe(
      "drop",
    );
  });

  it("uses options.missedMateMax: with 1, a missed mate in 2 is not a blunder", () => {
    expect(
      detect(evidence({ mate: 2 }, -900), { ...DEFAULT_OPTIONS, missedMateMax: 1 }),
    ).toBeNull();
  });
});

describe("M1-06 AC4: pass 2 only", () => {
  it("evidence from pass 1 is never a blunder, whichever rule its numbers meet", () => {
    expect(detect(evidence(0, 200, 1))).toBeNull(); // drop 17.62
    expect(detect(evidence(0, { mate: 1 }, 1))).toBeNull(); // drop 50, allows mate
    expect(detect(evidence(-1500, { mate: 2 }, 1))).toBeNull(); // allows mate
    expect(detect(evidence({ mate: 1 }, -900, 1))).toBeNull(); // misses mate
  });

  it("the same numbers from pass 2 are blunders", () => {
    expect(detect(evidence(0, 200, 2))).toBe("drop");
    expect(detect(evidence(-1500, { mate: 2 }, 2))).toBe("allowed_mate");
    expect(detect(evidence({ mate: 1 }, -900, 2))).toBe("missed_mate");
  });
});
