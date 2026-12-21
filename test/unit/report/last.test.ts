import { describe, expect, it } from "vitest";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { endingOf, lastGameReport, outcomeOf } from "../../../src/report/index.ts";

describe("outcomeOf", () => {
  it("reads the result from the owner's side", () => {
    expect(outcomeOf("1-0", "white")).toBe("won");
    expect(outcomeOf("1-0", "black")).toBe("lost");
    expect(outcomeOf("0-1", "white")).toBe("lost");
    expect(outcomeOf("0-1", "black")).toBe("won");
    expect(outcomeOf("1/2-1/2", "white")).toBe("drawn");
  });
});

describe("endingOf", () => {
  it.each([
    ["Opponent won on time", "on time"],
    ["Me won by resignation", "by resignation"],
    ["someone_123 won by checkmate", "by checkmate"],
    ["Game drawn by agreement", "by agreement"],
    ["Game drawn by timeout vs insufficient material", "by timeout vs insufficient material"],
    ["Game drawn by 50-move rule", "by 50-move rule"],
    ["Me won - game abandoned", "game abandoned"],
  ])("%s → %s", (termination, ending) => {
    expect(endingOf(termination)).toBe(ending);
  });

  it("never returns a player's name", () => {
    for (const name of ["Hikaru", "magnus_c", "won-by-x", "drawn"]) {
      const ending = endingOf(`${name} won by resignation`);
      expect(ending).toBe("by resignation");
    }
    expect(endingOf("RealName")).toBeNull();
    expect(endingOf("")).toBeNull();
    expect(endingOf("X won by Resignation")).toBeNull();
  });
});

describe("lastGameReport", () => {
  function db() {
    const d = openDatabase(":memory:");
    migrate(d);
    return d;
  }

  function addGame(d: ReturnType<typeof db>, id: string, endTime: number, plies: number) {
    d.prepare(
      `INSERT INTO games (id, url, end_time, time_class, time_control, base_ms, increment_ms,
         rules, my_color, my_rating, opp_rating, result, termination, pgn, fetched_at)
       VALUES (?, ?, ?, 'rapid', '600+5', 600000, 5000, 'chess', 'white', NULL, NULL, '1-0',
         'Me won by checkmate', '', 0)`,
    ).run(id, id, endTime);
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    for (let ply = 1; ply <= plies; ply++) {
      d.prepare(
        `INSERT INTO plies (game_id, ply, fen_before, fen_after, fen_key_before, san, uci, side,
           clock_ms_after, clock_known, time_spent_ms, time_spent_approx, is_mine)
         VALUES (?, ?, ?, ?, ?, 'e4', 'e2e4', ?, 300000, 1, NULL, 0, ?)`,
      ).run(id, ply, fen, fen, fen, ply % 2 ? "white" : "black", ply % 2);
    }
  }

  function addEval(d: ReturnType<typeof db>, id: string, ply: number) {
    d.prepare(
      `INSERT INTO move_evals (game_id, ply, win_before, win_after, "drop", best_uci, best_san, pass)
       VALUES (?, ?, 60, 20, 40, 'd2d4', 'd4', 2)`,
    ).run(id, ply);
  }

  function addBlunder(d: ReturnType<typeof db>, id: string, ply: number, drop: number) {
    const facts = { bestSan: "d4", winBefore: 60, winAfter: 60 - drop, refutationSan: ["e5"] };
    d.prepare(
      `INSERT INTO blunders (game_id, ply, "drop", pattern, sub_pattern, secondary_patterns, phase,
         piece_moved, piece_lost, material_lost, clock_ms, time_spent_ms, time_bucket, fast_move,
         facts, classifier_version)
       VALUES (?, ?, ?, 'unclassified', NULL, '[]', 'opening', 'pawn', NULL, 0, 300000, NULL,
         'comfortable', NULL, ?, 1)`,
    ).run(id, ply, drop, JSON.stringify(facts));
  }

  it("skips a newer game with no owner moves stored", () => {
    const d = db();
    addGame(d, "old", 1000, 2);
    addGame(d, "empty", 2000, 0);
    expect(lastGameReport(d)).toMatchObject({ kind: "not_analysed", game: { id: "old" } });
  });

  it("breaks equal end times by id, as coach analyze does", () => {
    const d = db();
    addGame(d, "a", 1000, 1);
    addGame(d, "b", 1000, 1);
    expect(lastGameReport(d)).toMatchObject({ game: { id: "b" } });
  });

  it("counts a game as analysed only when every owner move has its numbers", () => {
    const d = db();
    addGame(d, "g", 1000, 4);
    addEval(d, "g", 1);
    expect(lastGameReport(d).kind).toBe("not_analysed");
    addEval(d, "g", 3);
    expect(lastGameReport(d).kind).toBe("analysed");
  });

  it("orders by drop, breaks ties by the earlier move, and keeps the total", () => {
    const d = db();
    addGame(d, "g", 1000, 9);
    for (const ply of [1, 3, 5, 7, 9]) addEval(d, "g", ply);
    addBlunder(d, "g", 1, 20);
    addBlunder(d, "g", 3, 40);
    addBlunder(d, "g", 5, 30);
    addBlunder(d, "g", 7, 40);
    const report = lastGameReport(d);
    expect(report).toMatchObject({ kind: "analysed", totalBlunders: 4 });
    if (report.kind !== "analysed") return;
    expect(report.blunders.map((b) => b.ply)).toEqual([3, 7, 5]);
    expect(report.blunders[0]).toEqual({
      ply: 3,
      san: "e4",
      fenBefore: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      bestSan: "d4",
      winBefore: 60,
      winAfter: 20,
      drop: 40,
      refutationSan: ["e5"],
      clockMs: 300000,
      timeBucket: "comfortable",
    });
    expect(report.game).toEqual({
      id: "g",
      endTime: 1000,
      timeClass: "rapid",
      timeControl: "600+5",
      baseMs: 600000,
      incrementMs: 5000,
      myColor: "white",
      outcome: "won",
      ending: "by checkmate",
    });
    expect(lastGameReport(d, 1)).toMatchObject({ blunders: [{ ply: 3 }], totalBlunders: 4 });
  });
});
