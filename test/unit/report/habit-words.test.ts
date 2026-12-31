/** M2-11: sentences about slips that the acceptance tests don't cover. */

import { describe, expect, it } from "vitest";
import type { MissedReply } from "../../../src/core/index.ts";
import { freePieceSentence, slipSentence } from "../../../src/report/habit-words.ts";
import { emptyDb, shuffle } from "../../acceptance/M2-02/helpers.ts";
import { playLast, RULE_REPLY, takeaway } from "../../acceptance/M2-11/helpers.ts";

describe("slipSentence", () => {
  const taken: MissedReply = {
    kind: "capture",
    piece: "bishop",
    takes: "knight",
    gives: null,
    costs: null,
  };

  it("keeps the full sentence about a coming check after a named capture", () => {
    const idea = { idea: "stop_check", piece: null } as const;
    expect(slipSentence({ move: 9, freePiece: null, reply: taken, idea })).toBe(
      "At move 9 you missed that their bishop could take your knight. They had a dangerous check coming. The better move stopped it.",
    );
  });

  it("gives the idea with its move when the reply can't be named, and null without either", () => {
    const slip = { move: 9, freePiece: null, reply: null };
    expect(slipSentence({ ...slip, idea: { idea: "develop", piece: null } })).toBe(
      "At move 9 the better move was to castle.",
    );
    expect(slipSentence({ ...slip, idea: null })).toBeNull();
  });

  it("says for free only when it is", () => {
    expect(freePieceSentence("rook", 9)).toBe(
      "At move 9 you left a rook that could be taken for free.",
    );
    expect(freePieceSentence("rook", 9, "bishop")).toBe(
      "At move 9 you left a rook they could win for a bishop.",
    );
    expect(freePieceSentence("rook", 9, null)).toBe("At move 9 you left a rook they could win.");
  });
});

describe("coach report --last", () => {
  it("says checkmate, not the piece it also takes, next to another piece they could win", () => {
    // 1.Nf3 e6 2.Nh4 h6 3.f4 (Qxh4+) b6 4.g4 (Qxh4#)
    const db = emptyDb();
    playLast(db, "white", "look_at_reply", {
      moves: "g1f3 e7e6 f3h4 h7h6 f2f4 b7b6 g2g4",
      notes: {
        3: { drop: 20, blunder: { reply: "d8h4 g2g3" } },
        4: { drop: 40, blunder: { reply: "d8h4" } },
      },
    });
    expect(takeaway(db)).toBe(
      `${RULE_REPLY} It went wrong at moves 3 and 4. At move 4 you allowed checkmate by their queen. At move 3 you left a knight that could be taken for free.`,
    );
    db.close();
  });

  it("gives the late goal when an increment brought a very low clock back above it by move 30", () => {
    const low: Record<number, number> = { 28: 41_900, 30: 125_000, 35: 50_000 };
    const db = emptyDb();
    playLast(db, "white", "keep_time", {
      moves: shuffle(35),
      base: 600_000,
      notes: Object.fromEntries(
        Array.from({ length: 35 }, (_, i) => [i + 1, { clock: low[i + 1] ?? 360_000 }]),
      ),
    });
    db.exec(
      "UPDATE games SET increment_ms = 90000, time_control = '600+90' WHERE id = 'test:last'",
    );
    expect(takeaway(db)).toBe(
      "Good until move 20, but then you ran down to 0:41. In your next game: have 2 minutes left at move 30. At move 28 you ran very low on time.",
    );
    db.close();
  });
});
