/**
 * M2-13 on the 12 fixture games. The first 15 moves of the 7 games that are an Italian or a Pirc
 * were checked by hand on the board, with the stored best moves and costs.
 */

import { rmSync } from "node:fs";
import type { Database } from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { runAnalyze } from "../../../src/cli/commands/analyze.ts";
import { reportCommand } from "../../../src/cli/commands/report.ts";
import type { PieceRole } from "../../../src/core/index.ts";
import { gameOpening } from "../../../src/patterns/index.ts";
import { nameOf, openHomeDb } from "../M1-06/helpers.ts";
import { type IdeaId, oneLine, tipsIn, underTable } from "./helpers.ts";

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

type Found = [ply: number, id: IdeaId, san: string, target: PieceRole | null];
interface Ideas {
  missed: Found[];
  played: Found[];
}
const C3: Found = [7, "c3", "c3", null];
/** 8.d5 (best O-O), 9.Bb5+ (Qa4+) and 11.Ba4 (Be2): no idea. 15.Bg5 instead of Nd5 cost 1.6. */
const RAPID_01: Ideas = { missed: [], played: [C3, [9, "d4", "d4", null]] };

const GAMES: Record<string, Ideas> = {
  "rapid-01": RAPID_01,
  "rapid-01-no-clocks": RAPID_01,
  // 5...Nfd7 cost 11.7, so it isn't played; Ng4 was better. 14...c5, before their knight on d4.
  "rapid-03": { missed: [[10, "ng4", "Ng4", null]], played: [[28, "break", "c5", null]] },
  // 9.a3 instead of Nd5, which attacks the queen on f6 and the bishop on b4. 6.cxd4 takes.
  "rapid-06": { missed: [[17, "nd5", "Nd5", "queen"]], played: [C3, [9, "d4", "d4", null]] },
  // 8...b5 against the bishop on c4. 10...Bg4: the knight on f3 stands before the queen on d1.
  // Black castled at move 5, and the bishop went to g7 at move 4 (and to f6 at move 7).
  // 12...c5 cost 43.
  "rapid-07": {
    missed: [],
    played: [
      [16, "b5", "b5", "bishop"],
      [20, "pin", "Bg4", null],
    ],
  },
  // 5.d5 goes on from d4 (best dxe5, from d4).
  "rapid-08": { missed: [], played: [[7, "d4", "d4", null]] },
  // 10...Ng4 instead of b5 against the bishop on c4; there is no pawn on e5 to attack. 13...b5.
  "rapid-09": { missed: [[20, "b5", "b5", "bishop"]], played: [[26, "b5", "b5", "bishop"]] },
};

const printed = async (options: Parameters<typeof reportCommand>[1]) => {
  const out: string[] = [];
  const deps = { home, out: (l: string) => out.push(l), err: () => {}, timeZone: "UTC" };
  expect(await reportCommand(deps, options)).toBe(0);
  return out;
};

describe("M2-13: the 12 fixture games", () => {
  it("every idea missed and played, and no other game has an opening", () => {
    const short = (ideas: { ply: number; id: string; san: string; target: PieceRole | null }[]) =>
      ideas.map((i) => [i.ply, i.id, i.san, i.target]);
    const found = db
      .prepare<[], string>("SELECT id FROM games ORDER BY id")
      .pluck()
      .all()
      .flatMap((id) => {
        const game = gameOpening(db, id);
        if (!game) return [];
        return [[nameOf(id), { missed: short(game.missedIdeas), played: short(game.playedIdeas) }]];
      });
    expect(Object.fromEntries(found)).toEqual(GAMES);
  });

  it("--details names each of them under the table, the Italian's first", async () => {
    const under = underTable(await printed({ details: true })) ?? "";
    expect(under).toMatch(/Italian.*Pirc/);
    const at = under.indexOf("Pirc");
    const [italian, pirc] = [under.slice(0, at), under.slice(at)];
    // d4 in 4 games, c3 in 3, Nd5 missed in 1.
    for (const want of [/\bd4\b/, /\b4\b/, /\bc3\b/, /\b3\b/, /\bNd5\b/, /\b1\b/, /missed/i])
      expect(italian).toMatch(want);
    // ...b5 played in 2 games and missed in 1; the others once.
    for (const want of ["...Ng4", "...b5", "...Bg4"]) expect(pirc).toContain(want);
    for (const want of [/\bc5\b/, /\b2\b/, /\b1\b/, /missed/i, /played/i])
      expect(pirc).toMatch(want);
  });

  it("no idea was missed in 2 games, so coach report has no line about openings", async () => {
    expect(tipsIn(oneLine(await printed({})))).toEqual([]);
  });

  it("the last game is no Italian or Pirc: --last says nothing about it", async () => {
    expect(oneLine(await printed({ last: true }))).not.toMatch(/italian|pirc|typical/i);
  });
});
