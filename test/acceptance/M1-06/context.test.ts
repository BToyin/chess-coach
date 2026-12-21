/**
 * M1-06 AC6: `contextTags` gives the spec 6.4 tags for one owner move, on plies built here
 * (the fixture loader leaves time spent unknown, so the clock cases need their own plies).
 */

import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contextTags } from "../../../src/analysis/context.ts";
import type { ContextInput, Ply } from "../../../src/core/index.ts";
import { REFUTATION_MAX_PLIES } from "../../../src/core/index.ts";
import { readFixture } from "../../helpers/load-fixtures.ts";
import { ownerPly, type PlyOverrides } from "./helpers.ts";

const GAMES = fileURLToPath(new URL("../../fixtures/games/", import.meta.url));

/** Non-pawn material 9+5+3 = 17 a side, 34 in all: a middlegame after ply 20. White to move. */
const MIDDLEGAME = "3q1rk1/ppp2ppp/5n2/8/2B1P3/2P5/PP1Q1PPP/5RK1 w - - 0 16";

function input(ply: Ply, refutationUci: string[] = [], baseMs: number | null = 600_000) {
  return {
    ply,
    baseMs,
    incrementMs: baseMs === null ? null : 0,
    refutationUci,
  } satisfies ContextInput;
}

/** h3 in the middlegame position, with the clock fields given. */
const quiet = (overrides: PlyOverrides) => ownerPly(MIDDLEGAME, "h2h3", overrides);

/** A fixture ply (owner's move) with its stored clock fields. */
function fixturePly(name: string, plyNumber: number): Ply {
  const fixture = readFixture(join(GAMES, `${name}.json`));
  const p = fixture.plies[plyNumber - 1];
  if (!p) throw new Error(`${name} has no ply ${plyNumber}`);
  return {
    ...p,
    gameId: `fixture:${name}`,
    ply: plyNumber,
    timeSpentMs: null,
    timeSpentApprox: false,
    isMine: p.side === fixture.myColor,
  };
}

describe("M1-06 AC6: phase", () => {
  it("ply 20 with full material is the opening (rapid-09 ply 20, ...Ng4: non-pawn material 62)", () => {
    expect(contextTags(input(fixturePly("rapid-09", 20))).phase).toBe("opening");
  });

  it("ply 21 with non-pawn material 56 is the middlegame (rapid-04 ply 21, Bf4)", () => {
    expect(contextTags(input(fixturePly("rapid-04", 21))).phase).toBe("middlegame");
  });

  it("an endgame before ply 20 is an endgame, not the opening (ply 19, non-pawn material 5)", () => {
    const ply = ownerPly("4k3/8/8/8/8/8/4P3/R3K3 w - - 0 10", "a1a7", { ply: 19 });
    expect(contextTags(input(ply)).phase).toBe("endgame");
  });

  it("combined non-pawn material of exactly 26 is an endgame (Q+R against Q+B)", () => {
    const ply = ownerPly("2bq2k1/5ppp/8/8/8/8/5PPP/3Q1RK1 w - - 0 21", "h2h3", { ply: 41 });
    expect(contextTags(input(ply)).phase).toBe("endgame");
  });

  it("combined non-pawn material of 28 after ply 20 is the middlegame (Q+R against Q+R)", () => {
    const ply = ownerPly("2rq2k1/5ppp/8/8/8/8/5PPP/3Q1RK1 w - - 0 21", "h2h3", { ply: 41 });
    expect(contextTags(input(ply)).phase).toBe("middlegame");
  });
});

describe("M1-06 AC6: piece_moved", () => {
  it("is the piece that made the move: pawn, rook, knight, king (castling)", () => {
    expect(contextTags(input(quiet({}))).pieceMoved).toBe("pawn");
    expect(contextTags(input(fixturePly("missed-rook-skewer", 55)))).toMatchObject({
      pieceMoved: "rook", // 28. Red1
    });
    expect(contextTags(input(fixturePly("rapid-02", 32))).pieceMoved).toBe("knight"); // 16... Na5
    const castles = ownerPly(
      "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
      "e1g1",
      { ply: 7 },
    );
    expect(contextTags(input(castles)).pieceMoved).toBe("king");
  });
});

describe("M1-06 AC6: piece_lost, material_lost and the refutation", () => {
  it("28. Red1 in missed-rook-skewer: ...Ba4+ Kc3 Bxd1 loses the rook (5), refutation cut to REFUTATION_MAX_PLIES", () => {
    const ply = fixturePly("missed-rook-skewer", 55);
    const tags = contextTags(input(ply, ["d7a4", "c2c3", "a4d1", "a1d1", "d8d1"]));
    expect(REFUTATION_MAX_PLIES).toBe(4);
    expect(tags).toMatchObject({
      phase: "middlegame", // ply 55, non-pawn material 16 + 13 = 29
      pieceMoved: "rook",
      pieceLost: "rook",
      materialLost: 5,
      refutationSan: ["Ba4+", "Kc3", "Bxd1", "Rxd1"],
    });
  });

  it("ignores the owner's own captures: ...Ng4 Bxf7+ Rxf7 hxg4 loses the bishop (3)", () => {
    const tags = contextTags(input(quiet({}), ["f6g4", "c4f7", "f8f7", "h3g4"]));
    expect(tags).toMatchObject({
      pieceLost: "bishop",
      materialLost: 3,
      refutationSan: ["Ng4", "Bxf7+", "Rxf7", "hxg4"],
    });
  });

  it("takes the first capture of an owner piece, not the biggest: ...Nxe4 Qd5 Qxd5 Bxd5 loses a pawn (1)", () => {
    const tags = contextTags(input(quiet({}), ["f6e4", "d2d5", "d8d5", "c4d5"]));
    expect(tags).toMatchObject({
      pieceLost: "pawn",
      materialLost: 1,
      refutationSan: ["Nxe4", "Qd5", "Qxd5", "Bxd5"],
    });
  });

  it("counts an en-passant capture of the owner's pawn (...d5 exd6 e.p.: pawn, 1)", () => {
    const ply = ownerPly("4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 30", "d7d5", { ply: 60 });
    const tags = contextTags(input(ply, ["e5d6"]));
    expect(tags).toMatchObject({ pieceLost: "pawn", materialLost: 1, refutationSan: ["exd6"] });
  });

  it("is null and 0 when the refutation captures no owner piece", () => {
    const tags = contextTags(input(quiet({}), ["f6g4", "d2e2", "d8d7"]));
    expect(tags).toMatchObject({
      pieceLost: null,
      materialLost: 0,
      refutationSan: ["Ng4", "Qe2", "Qd7"],
    });
  });

  it("does not count castling in the refutation as a capture (rapid-06 3. Bc4: ...Nc6 O-O, the owner castles)", () => {
    const tags = contextTags(input(fixturePly("rapid-06", 5), ["b8c6", "e1g1"]));
    expect(tags).toMatchObject({ pieceLost: null, materialLost: 0, refutationSan: ["Nc6", "O-O"] });
  });

  it("is null and 0, with an empty refutation, when the PV is empty", () => {
    const tags = contextTags(input(quiet({}), []));
    expect(tags).toMatchObject({ pieceLost: null, materialLost: 0, refutationSan: [] });
  });
});

describe("M1-06 AC6: clock_ms and time_spent_ms come from the ply", () => {
  it("copies the clock after the move and the time spent", () => {
    const tags = contextTags(input(quiet({ clockMsAfter: 412_300, timeSpentMs: 7_400 })));
    expect(tags).toMatchObject({ clockMs: 412_300, timeSpentMs: 7_400 });
  });

  it("keeps them null when the ply has none", () => {
    const tags = contextTags(
      input(quiet({ clockMsAfter: null, clockKnown: false, timeSpentMs: null })),
    );
    expect(tags).toMatchObject({ clockMs: null, timeSpentMs: null });
  });
});

describe("M1-06 AC6: time_bucket", () => {
  const bucket = (clockMsAfter: number | null, baseMs: number | null, clockKnown = true) =>
    contextTags(input(quiet({ clockMsAfter, clockKnown }), [], baseMs)).timeBucket;

  it("10-minute game (10% = 60 s, 33% = 198 s): time_trouble below 60 s, low below 198 s, else comfortable", () => {
    expect(bucket(0, 600_000)).toBe("time_trouble");
    expect(bucket(29_999, 600_000)).toBe("time_trouble");
    expect(bucket(59_999, 600_000)).toBe("time_trouble");
    expect(bucket(60_000, 600_000)).toBe("low");
    expect(bucket(197_999, 600_000)).toBe("low");
    expect(bucket(198_000, 600_000)).toBe("comfortable");
    expect(bucket(600_000, 600_000)).toBe("comfortable");
  });

  it("3-minute base (10% = 18 s): below 30 s is still time_trouble; low below 59.4 s", () => {
    expect(bucket(20_000, 180_000)).toBe("time_trouble");
    expect(bucket(29_999, 180_000)).toBe("time_trouble");
    expect(bucket(30_000, 180_000)).toBe("low");
    expect(bucket(59_399, 180_000)).toBe("low");
    expect(bucket(59_400, 180_000)).toBe("comfortable");
  });

  it("30-minute base (10% = 180 s, 33% = 594 s)", () => {
    expect(bucket(179_999, 1_800_000)).toBe("time_trouble");
    expect(bucket(180_000, 1_800_000)).toBe("low");
    expect(bucket(593_999, 1_800_000)).toBe("low");
    expect(bucket(594_000, 1_800_000)).toBe("comfortable");
  });

  it("base time unknown: absolute rules only (time_trouble below 30 s, low below 2 minutes)", () => {
    expect(bucket(29_999, null)).toBe("time_trouble");
    expect(bucket(30_000, null)).toBe("low");
    expect(bucket(119_999, null)).toBe("low");
    expect(bucket(120_000, null)).toBe("comfortable");
    expect(bucket(3_000_000, null)).toBe("comfortable");
  });

  it("unknown when the clock is unknown: a game without clocks, or a missing comment on this move", () => {
    expect(bucket(null, 600_000, false)).toBe("unknown");
    expect(bucket(null, 600_000, true)).toBe("unknown");
    expect(bucket(null, null, false)).toBe("unknown");
  });
});

describe("M1-06 AC6: fast_move", () => {
  const fast = (timeSpentMs: number | null, timeSpentApprox = false) =>
    contextTags(input(quiet({ timeSpentMs, timeSpentApprox }))).fastMove;

  it("is true below 3 s and false from 3 s", () => {
    expect(fast(0)).toBe(true);
    expect(fast(2_999)).toBe(true);
    expect(fast(3_000)).toBe(false);
    expect(fast(45_000)).toBe(false);
  });

  it("is null when time spent is unknown", () => {
    expect(fast(null)).toBeNull();
  });

  it("is null when time spent is approximate (unknown increment, or clamped), however small", () => {
    expect(fast(1_000, true)).toBeNull();
    expect(fast(0, true)).toBeNull();
    expect(fast(10_000, true)).toBeNull();
  });

  it("keeps the approximate time spent itself", () => {
    const tags = contextTags(input(quiet({ timeSpentMs: 1_000, timeSpentApprox: true })));
    expect(tags.timeSpentMs).toBe(1_000);
  });
});
