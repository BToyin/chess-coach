/** M1-05 AC1 to AC4: the two passes, win % and drop, and the rows stored. */

import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AnalysisCounts, analyzeGames } from "../../../src/analysis/index.ts";
import { fenKey, standardUci } from "../../../src/chess/notation.ts";
import { PASS1_NODES, PASS2_MULTIPV, PASS2_NODES } from "../../../src/core/index.ts";
import { getMoveEvals } from "../../../src/db/repos/move-evals.ts";
import { getPlies } from "../../../src/db/repos/plies.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import {
  ALL_GAMES,
  candidateBlunders,
  candidates,
  fixtureDb,
  gameId,
  type LoggedSearch,
  recordingEvaluator,
  replayPool,
} from "./helpers.ts";

const round1 = (x: number) => Math.round(x * 10) / 10;

let pool: EnginePool;
beforeAll(async () => {
  pool = await replayPool(3);
});
afterAll(async () => {
  await pool.close();
});

describe("M1-05 AC1: pass 1", () => {
  it("evaluates all N+1 positions of an unanalysed game at the pass-1 settings", async () => {
    const db = fixtureDb(["rapid-04"]);
    const engine = recordingEvaluator(pool);
    const counts = await analyzeGames({ db, engine });

    const plies = getPlies(db, gameId("rapid-04"));
    const positions = [...plies.map((p) => p.fenBefore), plies.at(-1)?.fenAfter ?? ""];
    expect(positions).toHaveLength(plies.length + 1);
    const expected = new Set(positions.map(fenKey));

    const pass1 = engine.searches.filter((s) => s.nodes === PASS1_NODES);
    expect(pass1.every((s) => s.multipv === 1)).toBe(true);
    expect(new Set(pass1.map((s) => s.fenKey))).toEqual(expected);
    expect(pass1).toHaveLength(expected.size); // each position searched once
    // Every position counted, pass 2 aside: N+1.
    expect(counts.positions - 2 * counts.pass2Moves).toBe(plies.length + 1);

    const cached = db
      .prepare<[], { fen_key: string }>(
        `SELECT fen_key FROM eval_cache JOIN engine_configs c ON c.id = engine_config_id
         WHERE c.pass = 1 AND c.nodes = ${PASS1_NODES}`,
      )
      .all()
      .map((r) => r.fen_key);
    expect(new Set(cached)).toEqual(expected);
  });
});

describe("on every fixture game", () => {
  let db: ReturnType<typeof fixtureDb>;
  let searches: LoggedSearch[];
  let counts: AnalysisCounts;
  beforeAll(async () => {
    db = fixtureDb();
    const engine = recordingEvaluator(pool);
    counts = await analyzeGames({ db, engine });
    searches = engine.searches;
  });

  describe("M1-05 AC2: pass 2", () => {
    it("re-evaluates exactly M1-08's candidate moves (pass-1 drop >= 10 or a mate score), and their rows have pass = 2", () => {
      const expected = candidates();
      for (const name of ALL_GAMES) {
        const pass2 = getMoveEvals(db, gameId(name))
          .filter((row) => row.pass === 2)
          .map((row) => row.ply);
        expect(pass2, name).toEqual((expected.get(name) ?? []).map((c) => c.ply));
      }
      const all = [...expected.values()].flat();
      expect(counts.pass2Moves).toBe(all.length);
      expect(getMoveEvals(db).filter((row) => row.pass === 1)).toHaveLength(
        getMoveEvals(db).length - all.length,
      );
    });

    it("searches the before position at MultiPV 3 and the after position at MultiPV 1, at the pass-2 nodes, and nothing else", () => {
      const want = new Set(
        [...candidates().values()]
          .flat()
          .flatMap((c) => [`${fenKey(c.fenBefore)}|${PASS2_MULTIPV}`, `${fenKey(c.fenAfter)}|1`]),
      );
      const pass2 = searches.filter((s) => s.nodes === PASS2_NODES);
      expect(new Set(pass2.map((s) => `${s.fenKey}|${s.multipv}`))).toEqual(want);
      expect(pass2).toHaveLength(want.size);
      expect(searches.every((s) => s.nodes === PASS1_NODES || s.nodes === PASS2_NODES)).toBe(true);
    });
  });

  describe("M1-05 AC3: win % and drop", () => {
    it("stores the pass-2 win % before (best line) and after, and drop, that M1-08 hand-calculated for every candidate blunder", () => {
      const blunders = [...candidateBlunders().entries()];
      expect(blunders.flatMap(([, b]) => b).length).toBeGreaterThan(0);
      for (const [name, list] of blunders) {
        const rows = new Map(getMoveEvals(db, gameId(name)).map((row) => [row.ply, row]));
        for (const blunder of list) {
          const row = rows.get(blunder.ply);
          expect(row, `${name} ply ${blunder.ply}`).toBeDefined();
          expect({
            pass: row?.pass,
            winBefore: round1(row?.winBefore ?? Number.NaN),
            winAfter: round1(row?.winAfter ?? Number.NaN),
            drop: round1(row?.drop ?? Number.NaN),
            bestUci: row?.bestUci,
          }).toEqual({
            pass: 2,
            winBefore: blunder.winBefore,
            winAfter: blunder.winAfter,
            drop: blunder.drop,
            bestUci: blunder.bestUci,
          });
        }
      }
    });

    it("never stores a negative drop, and drop = max(0, win_before - win_after) on every row", () => {
      for (const row of getMoveEvals(db)) {
        expect(row.drop).toBe(Math.max(0, row.winBefore - row.winAfter));
        expect(row.winBefore).toBeGreaterThanOrEqual(0);
        expect(row.winAfter).toBeLessThanOrEqual(100);
      }
    });

    it("gives the mover 100 when it mates and 0 when it is mated (rapid-02 ply 68 mates; rapid-04 ply 21 allows mate in 1)", () => {
      const mates = getMoveEvals(db, gameId("rapid-02")).find((r) => r.ply === 68);
      expect(mates).toMatchObject({ winBefore: 100, winAfter: 100, drop: 0, pass: 2 });
      const allows = getMoveEvals(db, gameId("rapid-04")).find((r) => r.ply === 21);
      expect(allows).toMatchObject({ winAfter: 0, pass: 2 });
    });
  });

  describe("M1-05 AC4: owner's moves only", () => {
    it("stores exactly one row per owner move of each game, and none for the opponent's", () => {
      for (const name of ALL_GAMES) {
        const owner = getPlies(db, gameId(name))
          .filter((p) => p.isMine)
          .map((p) => p.ply);
        expect(
          getMoveEvals(db, gameId(name)).map((row) => row.ply),
          name,
        ).toEqual(owner);
      }
    });

    it("stores best_uci in standard UCI and best_san as the same move in SAN", () => {
      for (const name of ALL_GAMES) {
        const plies = new Map(getPlies(db, gameId(name)).map((p) => [p.ply, p]));
        for (const row of getMoveEvals(db, gameId(name))) {
          const fen = plies.get(row.ply)?.fenBefore ?? "";
          const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
          const move = parseSan(pos, row.bestSan);
          expect(move, `${name} ply ${row.ply} ${row.bestSan}`).toBeDefined();
          expect(standardUci(makeUci(move ?? { from: 0, to: 0 }), fen)).toBe(row.bestUci);
        }
      }
    });
  });
});
