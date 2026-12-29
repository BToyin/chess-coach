/** M2-11: overlooked replies that the acceptance tests don't cover, on made-up positions. */

import { describe, expect, it } from "vitest";
import type { Ply } from "../../../src/core/index.ts";
import { overlookedReply } from "../../../src/patterns/reply.ts";
import { fenAfter, sanLine } from "../../acceptance/M1-06/helpers.ts";

/** The overlooked reply after `uci`; both moves in UCI. */
function overlooked(fenBefore: string, uci: string, reply: string) {
  const fen = fenAfter(fenBefore, uci);
  const slip = { uci, san: sanLine(fenBefore, [uci])[0], fenBefore, fenAfter: fen } as Ply;
  return overlookedReply(slip, sanLine(fen, [reply])[0] ?? "", []);
}

describe("overlookedReply", () => {
  it("names a pawn that takes back and promotes: it does more than take back", () => {
    // Rxh1 gxh1=Q
    expect(overlooked("4k3/8/8/8/8/3K4/6p1/R6r w - - 0 1", "a1h1", "g2h1q")).toEqual({
      freePiece: "rook",
      reply: { kind: "capture", piece: "pawn", takes: "rook", gives: "nothing", costs: null },
    });
  });

  it("names an even take-back that also gives check as a check", () => {
    // Nxd4 exd4+
    expect(overlooked("4k3/8/8/4p3/3n4/2K2N2/8/8 w - - 0 1", "f3d4", "e5d4")).toEqual({
      freePiece: null,
      reply: { kind: "check", piece: "pawn", takes: null, gives: null, costs: null },
    });
  });

  it("names a king that takes", () => {
    // Nd7 Kxd7
    expect(overlooked("4k3/8/8/4N3/8/8/8/4K3 w - - 0 1", "e5d7", "e8d7")).toEqual({
      freePiece: "knight",
      reply: { kind: "capture", piece: "king", takes: "knight", gives: "nothing", costs: null },
    });
  });

  it("a pawn that promotes and is taken back costs them that pawn", () => {
    // Kd3 gxh1=Q Rxh1
    expect(overlooked("4k3/8/8/8/8/8/3K2p1/R6R w - - 0 1", "d2d3", "g2h1q")).toEqual({
      freePiece: "rook",
      reply: { kind: "capture", piece: "pawn", takes: "rook", gives: "pawn", costs: null },
    });
  });
});
