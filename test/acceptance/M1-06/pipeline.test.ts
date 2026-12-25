/**
 * M1-06 AC4, AC5, AC6, AC7 and AC9 end to end: `coach analyze` on the fixture database (the 12
 * fixture games, the replay engine over M1-08's recordings).
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Facts } from "../../../src/core/index.ts";
import { CLASSIFIER_VERSION, PIECE_VALUES, REFUTATION_MAX_PLIES } from "../../../src/core/index.ts";
import { linesNamed, nameIn } from "../M1-17/helpers.ts";
import {
  type AnalyzeRun,
  analyzedHome,
  type BlunderRow,
  blunderRows,
  cleanHomes,
  fenKeyOf,
  firstOwnerPieceLost,
  gameId,
  nameOf,
  openHomeDb,
  pieceOn,
  sanLine,
} from "./helpers.ts";

const CONFIRMED = fileURLToPath(
  new URL("../../fixtures/engine/confirmed-blunders.json", import.meta.url),
);

interface Confirmed {
  game: string;
  blunders: { ply: number; san: string; uci: string; drop: number; rules: string[] }[];
}

const confirmed = (
  JSON.parse(readFileSync(CONFIRMED, "utf8")) as { confirmedByOwner: boolean; games: Confirmed[] }
).games;

const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * The spec 6.4 tags of every confirmed blunder, worked out by hand from the fixture plies. Every
 * fixture game is "600" (base 10 minutes: time_trouble below 60 s, low below 198 s). Phase from
 * the ply number and the combined non-pawn material (before = after for all of these).
 */
const EXPECTED_TAGS: Record<string, [string, string, number | null, string][]> = {
  // [ply → phase, piece_moved, clock_ms, time_bucket]
  "missed-rook-skewer": [
    ["7", "opening|bishop", 581_700, "comfortable"], // 4. Bc4, material 62
    ["9", "opening|knight", 569_000, "comfortable"], // 5. Ne5, 62
    ["55", "middlegame|rook", 169_300, "low"], // 28. Red1, 29
    ["67", "endgame|pawn", 71_800, "low"], // 34. h4, 14
  ],
  "rapid-01-no-clocks": [["17", "opening|bishop", null, "unknown"]], // 9. Bb5+, 62, no clocks
  "rapid-01": [["17", "opening|bishop", 551_700, "comfortable"]],
  "rapid-02": [["32", "middlegame|knight", 373_300, "comfortable"]], // 16... Na5, 46
  "rapid-03": [["52", "middlegame|bishop", 234_400, "comfortable"]], // 26... Be6, 29
  "rapid-04": [["21", "middlegame|bishop", 492_900, "comfortable"]], // 11. Bf4, 56
  "rapid-05": [
    ["19", "opening|bishop", 478_500, "comfortable"], // 10. Bd2, 62
    ["29", "middlegame|bishop", 369_900, "comfortable"], // 15. Ba5, 59
    ["43", "middlegame|pawn", 247_600, "comfortable"], // 22. fxe5, 47 → 44
  ],
  "rapid-06": [
    ["5", "opening|bishop", 597_400, "comfortable"], // 3. Bc4
    ["17", "opening|pawn", 503_600, "comfortable"], // 9. a3
  ],
  "rapid-07": [
    ["24", "middlegame|pawn", 516_900, "comfortable"], // 12... c5, 50
    ["26", "middlegame|pawn", 512_900, "comfortable"], // 13... a5, 50
    ["100", "endgame|king", 58_200, "time_trouble"], // 50... Kg6, 10
    ["112", "endgame|pawn", 34_900, "time_trouble"], // 56... f4, 10
  ],
  "rapid-08": [
    ["33", "middlegame|bishop", 345_000, "comfortable"], // 17. Bc4, 59
    ["35", "middlegame|bishop", 314_300, "comfortable"], // 18. Bd2
    ["37", "middlegame|pawn", 253_900, "comfortable"], // 19. f3
  ],
  "rapid-09": [
    ["22", "middlegame|pawn", 369_900, "comfortable"], // 11... e6, 62
    ["34", "middlegame|bishop", 271_100, "comfortable"], // 17... Bxa1, 56 → 51
    ["36", "middlegame|pawn", 266_800, "comfortable"], // 18... bxc4, 48 → 45
    ["38", "middlegame|king", 225_200, "comfortable"], // 19... Kg7, 45
  ],
  "rapid-10": [
    ["13", "opening|knight", 536_300, "comfortable"], // 7. Nc3, 56
    ["37", "middlegame|bishop", 293_400, "comfortable"], // 19. Bxf6, 44
  ],
};

interface PlyRow {
  ply: number;
  fen_before: string;
  fen_after: string;
  san: string;
  uci: string;
  clock_ms_after: number | null;
  time_spent_ms: number | null;
  is_mine: number;
}

interface MoveEvalRow {
  game_id: string;
  ply: number;
  win_before: number;
  win_after: number;
  drop: number;
  best_san: string;
  pass: number;
}

let run: AnalyzeRun;
let db: Database;
let rows: BlunderRow[];

beforeAll(async () => {
  run = await analyzedHome();
  db = openHomeDb(run.home);
  rows = blunderRows(db);
}, 120_000);

afterAll(() => {
  db?.close();
  cleanHomes();
});

/** The stored blunders, after checking there are the 27 confirmed ones (no vacuous loops). */
function stored(): BlunderRow[] {
  expect(rows).toHaveLength(27);
  return rows;
}

function plyOf(row: { game_id: string; ply: number }): PlyRow {
  const p = db
    .prepare<[string, number], PlyRow>("SELECT * FROM plies WHERE game_id = ? AND ply = ?")
    .get(row.game_id, row.ply);
  if (!p) throw new Error(`No ply ${row.game_id} ${row.ply}`);
  return p;
}

function moveEvalOf(row: { game_id: string; ply: number }): MoveEvalRow | undefined {
  return db
    .prepare<[string, number], MoveEvalRow>(
      "SELECT * FROM move_evals WHERE game_id = ? AND ply = ?",
    )
    .get(row.game_id, row.ply);
}

/** The pass-2 PV of the position after the owner's move: the refutation. */
function refutationOf(row: { game_id: string; ply: number }): string[] {
  const cached = db
    .prepare<[string], { pv_uci: string }>(
      `SELECT pv_uci FROM eval_cache JOIN engine_configs c ON c.id = engine_config_id
       WHERE c.pass = 2 AND fen_key = ?`,
    )
    .get(fenKeyOf(plyOf(row).fen_after));
  if (!cached) throw new Error(`No pass-2 eval after ${row.game_id} ${row.ply}`);
  return JSON.parse(cached.pv_uci) as string[];
}

describe("M1-06 AC5: fixture games", () => {
  it("the owner-confirmed list is the one M1-08 confirmed", () => {
    expect(
      (JSON.parse(readFileSync(CONFIRMED, "utf8")) as { confirmedByOwner: boolean })
        .confirmedByOwner,
    ).toBe(true);
    expect(confirmed.flatMap((g) => g.blunders)).toHaveLength(27);
  });

  it("the blunders found equal test/fixtures/engine/confirmed-blunders.json (game, ply, move)", () => {
    const found = rows.map((r) => `${nameOf(r.game_id)} ${r.ply} ${plyOf(r).san}`).sort();
    const want = confirmed
      .flatMap((g) => g.blunders.map((b) => `${g.game} ${b.ply} ${b.san}`))
      .sort();
    expect(found).toEqual(want);
  });

  it("each stored drop is the confirmed drop (to 0.1) and the move_evals drop", () => {
    for (const g of confirmed) {
      for (const b of g.blunders) {
        const row = rows.find((r) => r.game_id === gameId(g.game) && r.ply === b.ply);
        expect(row, `${g.game} ply ${b.ply}`).toBeDefined();
        expect(round1(row?.drop ?? Number.NaN), `${g.game} ply ${b.ply}`).toBe(b.drop);
        expect(row?.drop).toBe(moveEvalOf({ game_id: gameId(g.game), ply: b.ply })?.drop);
      }
    }
  });

  it("finds the allowed-mate blunders with a small drop (rapid-05 ply 43, drop 0.4; rapid-09 ply 38, drop 9.7)", () => {
    const keys = rows.map((r) => `${nameOf(r.game_id)} ${r.ply}`);
    expect(keys).toContain("rapid-05 43");
    expect(keys).toContain("rapid-09 38");
  });

  it("M1-06 AC1 end to end: mistakes (pass 2, 10 <= drop < 15, not a confirmed blunder) have no blunders row", () => {
    const blunderKeys = new Set(rows.map((r) => `${r.game_id} ${r.ply}`));
    const confirmedKeys = new Set(
      confirmed.flatMap((g) => g.blunders.map((b) => `${gameId(g.game)} ${b.ply}`)),
    );
    const mistakes = db
      .prepare<[], MoveEvalRow>(
        `SELECT * FROM move_evals WHERE pass = 2 AND "drop" >= 10 AND "drop" < 15`,
      )
      .all()
      .filter((m) => !confirmedKeys.has(`${m.game_id} ${m.ply}`));
    expect(mistakes.length).toBeGreaterThan(0);
    for (const m of mistakes) expect(blunderKeys.has(`${m.game_id} ${m.ply}`)).toBe(false);
  });
});

describe("M1-06 AC4: pass 2 only (end to end)", () => {
  it("every blunder is an owner move whose move_evals row has pass = 2", () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const row of stored()) {
      expect(plyOf(row).is_mine, `${row.game_id} ${row.ply}`).toBe(1);
      expect(moveEvalOf(row)?.pass, `${row.game_id} ${row.ply}`).toBe(2);
    }
  });
});

describe("M1-06 AC6: context tags on the stored blunders", () => {
  it("phase, piece_moved, clock_ms and time_bucket match the hand-worked spec 6.4 tags", () => {
    const want = Object.entries(EXPECTED_TAGS)
      .flatMap(([game, list]) =>
        list.map(([ply, phasePiece, clock, bucket]) => {
          const [phase, piece] = phasePiece.split("|");
          return { game, ply: Number(ply), phase, piece, clock, bucket };
        }),
      )
      .sort((a, b) => (a.game === b.game ? a.ply - b.ply : a.game < b.game ? -1 : 1));
    const got = rows
      .map((r) => ({
        game: nameOf(r.game_id),
        ply: r.ply,
        phase: r.phase,
        piece: r.piece_moved,
        clock: r.clock_ms,
        bucket: r.time_bucket,
      }))
      .sort((a, b) => (a.game === b.game ? a.ply - b.ply : a.game < b.game ? -1 : 1));
    expect(got).toEqual(want);
  });

  it("piece_moved is the piece on the move's from-square", () => {
    for (const row of stored()) {
      const p = plyOf(row);
      expect(row.piece_moved).toBe(pieceOn(p.fen_before, p.uci.slice(0, 2)));
    }
  });

  it("clock_ms and time_spent_ms come from the ply; fast_move is null where time spent is unknown (the fixture loader leaves it null)", () => {
    for (const row of stored()) {
      const p = plyOf(row);
      expect(row.clock_ms).toBe(p.clock_ms_after);
      expect(row.time_spent_ms).toBe(p.time_spent_ms);
      expect(p.time_spent_ms).toBeNull();
      expect(row.fast_move).toBeNull();
    }
  });

  it("piece_lost and material_lost come from the first capture of an owner piece in the stored pass-2 refutation (null and 0 if none)", () => {
    for (const row of stored()) {
      const p = plyOf(row);
      const lost = firstOwnerPieceLost(p.fen_after, refutationOf(row));
      expect(row.piece_lost, `${row.game_id} ${row.ply}`).toBe(lost);
      expect(row.material_lost, `${row.game_id} ${row.ply}`).toBe(
        lost === null ? 0 : PIECE_VALUES[lost],
      );
    }
  });

  // Depends on PR 26 (M1-12): without it, the stored PV after 28. Red1 is only d7a4 c2c3, the
  // engine's last (bound) line, and the rook capture a4d1 is cut off.
  it("28. Red1 in missed-rook-skewer loses the rook to ...Ba4+ Kc3 Bxd1 (piece_lost rook, material_lost 5)", () => {
    const row = rows.find((r) => r.game_id === gameId("missed-rook-skewer") && r.ply === 55);
    expect(row).toMatchObject({ piece_moved: "rook", piece_lost: "rook", material_lost: 5 });
    const facts = JSON.parse(row?.facts ?? "{}") as Facts;
    expect(facts.refutationSan.slice(0, 3)).toEqual(["Ba4+", "Kc3", "Bxd1"]);
    expect(facts.materialLost).toBe(5);
  });
});

describe("M1-06 AC7: stored row", () => {
  const FACT_KEYS = [
    "attacked",
    "attacker",
    "bestSan",
    "clockMs",
    "fastMove",
    "materialLost",
    "move",
    "pattern",
    "phase",
    "refutationSan",
    "subPattern",
    "themeReminder",
    "timeBucket",
    "timeSpentMs",
    "winAfter",
    "winBefore",
  ];

  it('pattern "unclassified", sub_pattern null, secondary_patterns [], classifier_version CLASSIFIER_VERSION', () => {
    for (const row of stored()) {
      expect(row).toMatchObject({
        pattern: "unclassified",
        sub_pattern: null,
        classifier_version: CLASSIFIER_VERSION,
      });
      expect(JSON.parse(row.secondary_patterns)).toEqual([]);
    }
  });

  it("facts holds exactly the Facts contract's fields, matching the row, the ply and move_evals", () => {
    for (const row of stored()) {
      const at = `${row.game_id} ${row.ply}`;
      const facts = JSON.parse(row.facts) as Facts;
      const p = plyOf(row);
      const me = moveEvalOf(row);
      expect(Object.keys(facts).sort(), at).toEqual(FACT_KEYS);
      expect(facts, at).toMatchObject({
        pattern: "unclassified",
        subPattern: null,
        phase: row.phase,
        move: {
          san: p.san,
          from: p.uci.slice(0, 2),
          to: p.uci.slice(2, 4),
          piece: row.piece_moved,
        },
        bestSan: me?.best_san,
        materialLost: row.material_lost,
        winBefore: me?.win_before,
        winAfter: me?.win_after,
        clockMs: row.clock_ms,
        timeBucket: row.time_bucket,
        timeSpentMs: row.time_spent_ms,
        fastMove: row.fast_move === null ? null : row.fast_move === 1,
        themeReminder: "",
      });
      for (const placed of [facts.attacked, facts.attacker]) {
        if (placed !== null) expect(Object.keys(placed).sort(), at).toEqual(["piece", "square"]);
      }
    }
  });

  it("refutationSan is the stored pass-2 refutation in SAN, at most REFUTATION_MAX_PLIES plies", () => {
    for (const row of stored()) {
      const facts = JSON.parse(row.facts) as Facts;
      const pv = refutationOf(row).slice(0, REFUTATION_MAX_PLIES);
      expect(facts.refutationSan.length).toBeLessThanOrEqual(REFUTATION_MAX_PLIES);
      expect(facts.refutationSan, `${row.game_id} ${row.ply}`).toEqual(
        sanLine(plyOf(row).fen_after, pv),
      );
    }
  });

  it("facts carry no game id, game link or player name (spec 4)", () => {
    for (const row of stored()) {
      expect(row.facts).not.toMatch(/fixture:|chess\.com|"Me"|Opponent/);
    }
  });
});

describe("M1-06 AC9: output", () => {
  it("coach analyze --verbose reports the number of blunders found in each game", () => {
    // Each game's line is found by its name (M1-17 AC1), in this process's time zone.
    for (const g of confirmed) {
      const n = g.blunders.length;
      const lines = linesNamed(run.out, nameIn(g.game));
      expect(lines, `${g.game}: ${run.out.join("\n")}`).toHaveLength(1);
      expect(lines[0], g.game).toMatch(new RegExp(`\\b${n} blunders?\\b`));
    }
  });
});
