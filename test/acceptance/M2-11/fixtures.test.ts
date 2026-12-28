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
});
const check = (piece: PieceRole): MissedReply => ({
  kind: "check",
  piece,
  takes: null,
  gives: null,
});

interface Slip {
  game: string;
  ply: number;
  reply: MissedReply | null;
  /** The reply, then the idea of the same move; null when there is nothing to say. */
  says: string | null;
}

const SLIPS: Slip[] = [
  {
    // 4.Bc4 Nxe4: the knight on f6 takes the pawn on e4.
    game: "missed-rook-skewer",
    ply: 7,
    reply: capture("knight", "pawn"),
    says: "At move 4 you missed that their knight could take your pawn. The better move attacked their knight.",
  },
  {
    // 5.Ne5 Nxe5: the knight on c6 takes the knight; dxe5 takes back, so it wasn't won.
    game: "missed-rook-skewer",
    ply: 9,
    reply: capture("knight", "knight"),
    says: "At move 5 you missed that their knight could take your knight. The better move attacked their knight.",
  },
  {
    // 28.Red1 Ba4+: check to the king on c2, along b3. It was there before; a4 stopped it.
    game: "missed-rook-skewer",
    ply: 55,
    reply: check("bishop"),
    says: "At move 28 you missed their bishop check. They were already threatening it. The better move stopped it.",
  },
  {
    // 11.Bf4 Nf3#: nothing can take on f3, and the knight covers d2, the king's only free square.
    game: "rapid-04",
    ply: 21,
    reply: { kind: "checkmate", piece: "knight", takes: null, gives: null },
    says: "At move 11 you allowed checkmate by their knight.",
  },
  {
    // 22.fxe5 Qxg2#: it takes a pawn, but it is checkmate first.
    game: "rapid-05",
    ply: 43,
    reply: { kind: "checkmate", piece: "queen", takes: null, gives: null },
    says: "At move 22 you allowed checkmate by their queen. They were already threatening it. The better move stopped it.",
  },
  {
    // 9.a3 Bxc3 10.bxc3
    game: "rapid-06",
    ply: 17,
    reply: capture("bishop", "knight"),
    says: "At move 9 you missed that their bishop could take your knight. The better move attacked their queen.",
  },
  {
    // 56...f4 57.Re8+
    game: "rapid-07",
    ply: 112,
    reply: check("rook"),
    says: "At move 56 you missed their rook check.",
  },
  {
    // 17.Bc4 Nf3+: the pawn on g2 can take it, but the square was empty.
    game: "rapid-08",
    ply: 33,
    reply: check("knight"),
    says: "At move 17 you missed their knight check.",
  },
  {
    // 18.Bd2 Nf3+
    game: "rapid-08",
    ply: 35,
    reply: check("knight"),
    says: "At move 18 you missed their knight check. The better move attacked their bishop.",
  },
  {
    // 19.f3 exf3: f3 took nothing, so this is no take-back.
    game: "rapid-08",
    ply: 37,
    reply: capture("pawn", "pawn"),
    says: "At move 19 you missed that their pawn could take your pawn.",
  },
  // 17...Bxa1 18.Qxa1: the bishop had just taken a rook.
  { game: "rapid-09", ply: 34, reply: null, says: null },
  {
    // 18...bxc4 19.Nf6+
    game: "rapid-09",
    ply: 36,
    reply: check("knight"),
    says: "At move 18 you missed their knight check. The better move brought out a knight.",
  },
  {
    // 19...Kg7 20.Ne8+: a double check, by the knight that moved and by the queen behind it.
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

  /** Named moves without an idea of their own: the idea is that of the costliest other slip. */
  const FROM_MOVE_18: Record<string, string> = {
    "rapid-08:33": "At move 18 the better move attacked their bishop.",
    "rapid-08:37": "At move 18 the better move attacked their bishop.",
    "rapid-09:38": "At move 18 the better move brought out a knight.",
  };

  it.each(SLIPS)("$game, ply $ply: --last", (slip) => {
    const { game, ply } = slip;
    const own = SLIPS.filter((s) => s.game === game);
    const moves = own.map((s) => Math.ceil(s.ply / 2));
    // Move 17 of rapid-09 only took back: the next costliest is named, move 18 (24 against 10).
    const says = slip.says ?? own.find((s) => s.ply === 36)?.says;
    const other = FROM_MOVE_18[`${game}:${ply}`];
    const printed = trying(() => {
      costliest(slip);
      return takeaway(db);
    });
    const all = `It went wrong at moves ${moves.slice(0, -1).join(", ")} and ${moves.at(-1)}.`;
    expect(printed).toBe(
      [RULE_REPLY, ...(moves.length > 1 ? [all] : []), says, ...(other ? [other] : [])].join(" "),
    );
  });

  it("the page of --board has the sentence of the costliest one, move 17 of rapid-08", async () => {
    pick(db, "look_at_reply", "evidence");
    const out: string[] = [];
    const deps = { home, out: (l: string) => out.push(l), err: () => {}, timeZone: "UTC" };
    expect(await reportCommand(deps, { board: true, open: false })).toBe(0);
    const sentence = "At move 17 you missed their knight check.";
    expect(text(out)).toContain(sentence);
    const html = readFileSync(join(home, ".chess-coach", "reports", "focus-example.html"), "utf8");
    const header = html.slice(html.indexOf("<header>"), html.indexOf("</header>"));
    expect(header).toContain(sentence);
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
      expect(gameOpening(db, gameId(name))).toEqual({ opening: "italian", mistake: false });
    const report = trying(() => {
      pick(db, "look_at_reply", "evidence");
      const clock = clockMeasures(db, () => "comfortable");
      return text(focusLines(focusReport(db), clock, openingNotes(db)));
    });
    expect(report).toContain("Italian, as White");
    expect(report).not.toContain("Tip for the Italian");
  });
});
