/**
 * M2-11 on the 12 fixture games (AC1, AC3, AC5, AC6 and AC8). Every overlooked reply was checked by
 * hand on the board; the first move of the stored refutation is in the comment. M2-02's table holds
 * every other habit result.
 */

import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { runAnalyze } from "../../../src/cli/commands/analyze.ts";
import { focusLines, reportCommand } from "../../../src/cli/commands/report.ts";
import type { MissedReply, PieceRole } from "../../../src/core/index.ts";
import { gameHabits, gameOpening, habitSummaries } from "../../../src/patterns/index.ts";
import { clockMeasures, focusReport, openingNotes } from "../../../src/report/index.ts";
import { gameId, openHomeDb } from "../M1-06/helpers.ts";
import { pick, text } from "../M2-05/helpers.ts";
import { printedBoard, RULE_REPLY, takeaway } from "./helpers.ts";

const capture = (piece: PieceRole, takes: PieceRole): MissedReply => ({
  kind: "capture",
  piece,
  takes,
  gives: null,
  costs: null,
});
const check = (piece: PieceRole, costs: MissedReply["costs"] = null): MissedReply => ({
  kind: "check",
  piece,
  takes: null,
  gives: null,
  costs,
});
const mate = (piece: PieceRole): MissedReply => ({
  kind: "checkmate",
  piece,
  takes: null,
  gives: null,
  costs: null,
});

interface Slip {
  game: string;
  ply: number;
  reply: MissedReply | null;
  /** What `--board` says: the reply, then the idea of the same move; null when there is neither. */
  says: string | null;
}

const SLIPS: Slip[] = [
  {
    // 4.Bc4 Nxe4: the knight on f6 takes the pawn on e4, which nothing protects: 1.
    game: "missed-rook-skewer",
    ply: 7,
    reply: capture("knight", "pawn"),
    says: "At move 4 you missed that their knight could take your pawn. The better move attacked their knight.",
  },
  {
    // 5.Ne5 Nxe5 6.dxe5: knight for knight, 3 - 3 = 0, and no check.
    game: "missed-rook-skewer",
    ply: 9,
    reply: null,
    says: "At move 5 the better move attacked their knight.",
  },
  {
    // 28.Red1 Ba4+: check to the king on c2, along b3. It was there before; a4 stopped it.
    // 29.Kc3 Bxd1: the rook, 5. The rook on d8 guards d1, so taking back would lose the other one.
    game: "missed-rook-skewer",
    ply: 55,
    reply: check("bishop", "rook"),
    says: "At move 28 you missed their bishop check. It could cost you your rook. The better move stopped that check.",
  },
  {
    // 11.Bf4 Nf3#: nothing can take on f3, and the knight covers d2, the king's only free square.
    game: "rapid-04",
    ply: 21,
    reply: mate("knight"),
    says: "At move 11 you allowed checkmate by their knight.",
  },
  {
    // 22.fxe5 Qxg2#: it takes a pawn, but it is checkmate first.
    game: "rapid-05",
    ply: 43,
    reply: mate("queen"),
    says: "At move 22 you allowed checkmate by their queen. They were already threatening it. The better move stopped it.",
  },
  {
    // 9.a3 Bxc3 10.bxc3: knight for bishop, 3 - 3 = 0, and the king on g1 isn't in check.
    game: "rapid-06",
    ply: 17,
    reply: null,
    says: "At move 9 the better move attacked their queen.",
  },
  {
    // 56...f4 57.Re8+ Kd5 58.Rxe4: the king on f3 protects e4, so the rook is won for nothing: 5.
    game: "rapid-07",
    ply: 112,
    reply: check("rook", "rook"),
    says: "At move 56 you missed their rook check. It could cost you your rook.",
  },
  {
    // 17.Bc4 Nf3+: the pawn on g2 can take it, but the square was empty.
    // 18.Qxf3 exf3 19.gxf3: the queen took a knight, and they lose a pawn for her: 9 - 1 - 3 = 5.
    game: "rapid-08",
    ply: 33,
    reply: check("knight", "queen"),
    says: "At move 17 you missed their knight check. It could cost you your queen.",
  },
  {
    // 18.Bd2 Nf3+ 19.Qxf3 exf3 20.gxf3: 5 again.
    game: "rapid-08",
    ply: 35,
    reply: check("knight", "queen"),
    says: "At move 18 you missed their knight check. It could cost you your queen. The better move attacked their bishop.",
  },
  // 19.f3 exf3 20.gxf3: pawn for pawn, 0. 20...Nxf3+ would lose a knight for a pawn to Qxf3.
  { game: "rapid-08", ply: 37, reply: null, says: null },
  // 17...Bxa1 18.Qxa1: the bishop had just taken a rook.
  { game: "rapid-09", ply: 34, reply: null, says: null },
  {
    // 18...bxc4 19.Nf6+ Kh8 20.Nd5+: their next move takes nothing.
    game: "rapid-09",
    ply: 36,
    reply: check("knight"),
    says: "At move 18 you missed their knight check. The better move brought out a knight.",
  },
  {
    // 19...Kg7 20.Ne8+: a double check, by the knight that moved and by the queen behind it.
    // 20...Kh6 21.Qg7+ takes nothing.
    game: "rapid-09",
    ply: 38,
    reply: check("knight"),
    says: "At move 19 you missed their knight check.",
  },
];

let home: string;
let db: Database;
beforeAll(async () => {
  home = makeFixtureHome();
  await runAnalyze({ home, out: () => {}, err: () => {} });
  db = openHomeDb(home);
}, 60_000);
afterAll(() => {
  db?.close();
  if (home) rmSync(home, { recursive: true, force: true });
});

/** Tries something on the database and takes it back. */
function trying<T>(use: () => T): T {
  db.exec("BEGIN");
  try {
    return use();
  } finally {
    db.exec("ROLLBACK");
  }
}

/** Makes this the last game, this slip the costliest and `look_at_reply` the focus. */
function costliest({ game, ply }: Slip) {
  const id = gameId(game);
  db.prepare(
    "UPDATE games SET end_time = -1 WHERE end_time > (SELECT end_time FROM games WHERE id = ?)",
  ).run(id);
  for (const table of ["move_evals", "blunders"])
    db.prepare(`UPDATE ${table} SET "drop" = 99 WHERE game_id = ? AND ply = ?`).run(id, ply);
  pick(db, "look_at_reply", "evidence");
}

describe("M2-11 AC1: the 13 overlooked replies", () => {
  it("each has the kind and pieces found by hand, and none is a piece they win", () => {
    const found = db
      .prepare<[], string>("SELECT id FROM games ORDER BY id")
      .pluck()
      .all()
      .flatMap((id) =>
        (gameHabits(db, id)?.results.look_at_reply.slips ?? []).map((slip) => ({
          game: id.replace("fixture:", ""),
          ...slip,
        })),
      );
    expect(found).toEqual(
      SLIPS.map(({ game, ply, reply }) => ({ game, ply, freePiece: null, reply })),
    );
    expect(found).toHaveLength(13);
  });
});

describe("M2-11 AC3: what the reports say about each, when it cost most", () => {
  it.each(SLIPS)("$game, ply $ply: --board", (slip) => {
    const said = slip.says === null ? "" : `${slip.says} `;
    const printed = trying(() => {
      costliest(slip);
      return printedBoard(db);
    });
    expect(printed).toContain(`cost you most: move ${Math.ceil(slip.ply / 2)}. ${said}The game: `);
  });

  /**
   * When the costliest slip has no named reply, the next costliest with one is named: move 28 of
   * missed-rook-skewer (55 against 21), move 17 of rapid-08 (81 against 79), and move 18 of rapid-09
   * (24 against 10).
   */
  const NAMED: Record<string, number> = {
    "missed-rook-skewer:9": 55,
    "rapid-08:37": 33,
    "rapid-09:34": 36,
  };
  /** Named moves without an idea of their own: the idea is that of the costliest other slip. */
  const FROM_MOVE_18: Record<string, string> = {
    "rapid-08:33": "At move 18 the better move attacked their bishop.",
    "rapid-09:38": "At move 18 the better move brought out a knight.",
  };

  /** Added by M2-13: the opening of the game comes last. The other games have none. */
  const OPENING: Record<string, string> = {
    // The idea before it has just named their queen.
    "rapid-06": "You played the Italian. At move 9 the typical idea was Nd5: jump into the centre.",
    "rapid-07": "You played the Pirc, with a typical idea at move 10: ...Bg4.",
    "rapid-08": "You played the Italian, with a typical idea at move 4: d4.",
    "rapid-09":
      "You played the Pirc. At move 10 the typical idea was ...b5: chase their bishop and gain space.",
  };

  it.each(SLIPS)("$game, ply $ply: --last", (slip) => {
    const { game, ply } = slip;
    const own = SLIPS.filter((s) => s.game === game);
    const moves = own.map((s) => Math.ceil(s.ply / 2));
    const named = NAMED[`${game}:${ply}`] ?? ply;
    // rapid-06 has one slip and no reply to name: the move, then its idea without "At move 9".
    const says =
      game === "rapid-06"
        ? "It went wrong at move 9. The better move attacked their queen."
        : own.find((s) => s.ply === named)?.says;
    const other = FROM_MOVE_18[`${game}:${named}`];
    const printed = trying(() => {
      costliest(slip);
      return takeaway(db);
    });
    const all = `It went wrong at moves ${moves.slice(0, -1).join(", ")} and ${moves.at(-1)}.`;
    const parts = [RULE_REPLY, moves.length > 1 ? all : null, says, other, OPENING[game]];
    expect(printed).toBe(parts.filter((part) => part).join(" "));
  });

  it("the page of --board has the sentence of the costliest one, move 17 of rapid-08", async () => {
    pick(db, "look_at_reply", "evidence");
    const out: string[] = [];
    const deps = { home, out: (l: string) => out.push(l), err: () => {}, timeZone: "UTC" };
    expect(await reportCommand(deps, { board: true, open: false })).toBe(0);
    const sentence = "At move 17 you missed their knight check. It could cost you your queen.";
    expect(text(out)).toContain(sentence);
    const html = readFileSync(join(home, ".chess-coach", "reports", "focus-example.html"), "utf8");
    const header = html.slice(html.indexOf("<header>"), html.indexOf("</header>"));
    expect(header).toContain(sentence);
  });
});

describe("M2-11 AC4: rapid-07, 6:52 left at move 20", () => {
  it("3:29 left at move 30, first very low at move 50, 0:21 at the end: good until move 30", () => {
    const printed = trying(() => {
      db.prepare(
        "UPDATE games SET end_time = -1 WHERE end_time > (SELECT end_time FROM games WHERE id = ?)",
      ).run(gameId("rapid-07"));
      pick(db, "keep_time", "evidence");
      return takeaway(db);
    });
    // The opening after it was added by M2-13.
    expect(printed).toBe(
      "Good until move 30, but then you ran down to 0:21. In your next game: after move 30, spend less time on each move. At move 50 you ran very low on time. You played the Pirc, with a typical idea at move 10: ...Bg4.",
    );
  });
});

describe("M2-11 AC5, AC6 and AC8: what changes in the counts, and what doesn't", () => {
  it("only develop_first has other counts: 3 games with a slip, 1 of them not won", () => {
    const counts = habitSummaries(db).map((s) => [s.habit, s.games, s.slipGames, s.slipNotWon]);
    expect(counts).toEqual([
      ["keep_time", 11, 5, 4],
      ["look_at_reply", 12, 7, 5],
      ["careful_when_winning", 8, 2, 2],
      ["develop_first", 12, 3, 1], // rapid-01 twice, and rapid-07
    ]);
  });

  it("9.Bb5+ of rapid-01 isn't the Italian mistake: the knight on e5 attacked the bishop", () => {
    for (const name of ["rapid-01", "rapid-01-no-clocks"])
      expect(gameOpening(db, gameId(name))).toEqual({
        opening: "italian",
        mistake: false,
        // Added by M2-13.
        missedIdeas: [],
        playedIdeas: [
          { ply: 7, id: "c3", san: "c3", target: null },
          { ply: 9, id: "d4", san: "d4", target: null },
        ],
      });
    const report = trying(() => {
      pick(db, "look_at_reply", "evidence");
      const clock = clockMeasures(db, () => "comfortable");
      return text(focusLines(focusReport(db), clock, openingNotes(db)));
    });
    expect(report).toContain("Italian, as White");
    expect(report).not.toContain("Tip for the Italian");
  });
});
