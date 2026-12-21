import type { Database } from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { fenKey } from "../../../src/chess/notation.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { type BoardBlunder, boardPageData, lastGameReport } from "../../../src/report/index.ts";

/** A database with one game whose only owner move (ply 1 or 2) is a blunder. */
function oneBlunder(options: {
  fen: string;
  uci: string;
  san: string;
  bestUci: string;
  bestSan: string;
  refutationSan: string[];
  pvs?: string[][];
  myColor?: "white" | "black";
}): Database {
  const db = openDatabase(":memory:");
  migrate(db);
  const color = options.myColor ?? (options.fen.split(" ")[1] === "w" ? "white" : "black");
  const ply = color === "white" ? 1 : 2;
  db.prepare(
    `INSERT INTO games (id, url, end_time, time_class, time_control, base_ms, increment_ms,
       rules, my_color, my_rating, opp_rating, result, termination, pgn, fetched_at)
     VALUES ('g', 'g', 1, 'rapid', '600', 600000, 0, 'chess', ?, NULL, NULL, '1-0',
       'Me won by checkmate', '', 0)`,
  ).run(color);
  db.prepare(
    `INSERT INTO plies (game_id, ply, fen_before, fen_after, fen_key_before, san, uci, side,
       clock_ms_after, clock_known, time_spent_ms, time_spent_approx, is_mine)
     VALUES ('g', ?, ?, ?, ?, ?, ?, ?, 60000, 1, NULL, 0, 1)`,
  ).run(ply, options.fen, options.fen, fenKey(options.fen), options.san, options.uci, color);
  db.prepare(
    `INSERT INTO move_evals (game_id, ply, win_before, win_after, "drop", best_uci, best_san, pass)
     VALUES ('g', ?, 70, 20, 50, ?, ?, 2)`,
  ).run(ply, options.bestUci, options.bestSan);
  const facts = {
    bestSan: options.bestSan,
    winBefore: 70,
    winAfter: 20,
    refutationSan: options.refutationSan,
  };
  db.prepare(
    `INSERT INTO blunders (game_id, ply, "drop", pattern, sub_pattern, secondary_patterns, phase,
       piece_moved, piece_lost, material_lost, clock_ms, time_spent_ms, time_bucket, fast_move,
       facts, classifier_version)
     VALUES ('g', ?, 50, 'unclassified', NULL, '[]', 'opening', 'pawn', NULL, 0, 60000, NULL,
       'low', NULL, ?, 1)`,
  ).run(ply, JSON.stringify(facts));
  (options.pvs ?? []).forEach((pv, i) => {
    db.prepare(
      `INSERT INTO engine_configs (id, binary_version, nodes, threads, hash_mb, pass)
       VALUES (?, ?, 3000000, 1, 64, 2)`,
    ).run(i + 1, `engine ${i + 1}`);
    db.prepare(
      `INSERT INTO eval_cache (fen_key, engine_config_id, cp, mate, best_uci, pv_uci, depth, nodes)
       VALUES (?, ?, 0, NULL, ?, ?, 20, 1)`,
    ).run(fenKey(options.fen), i + 1, pv[0] ?? null, JSON.stringify(pv));
  });
  return db;
}

function only(db: Database): BoardBlunder {
  const data = boardPageData(db, lastGameReport(db));
  const blunder = data?.blunders[0];
  if (!blunder) throw new Error("no blunder");
  return blunder;
}

const sq = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;

describe("boardPageData", () => {
  it("returns null when there is nothing to draw", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    expect(boardPageData(db, lastGameReport(db))).toBeNull();
  });

  it("draws castling from the king's square to its destination", () => {
    const fen = "r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1";
    const b = only(
      oneBlunder({
        fen,
        uci: "e1g1",
        san: "O-O",
        bestUci: "e1c1",
        bestSan: "O-O-O",
        refutationSan: ["O-O-O"],
        pvs: [["e1c1", "e8g8"]],
      }),
    );
    expect(b.allowed.steps[0]?.arrow).toMatchObject({ from: sq("e1"), to: sq("g1") });
    expect(b.allowed.steps[1]?.lastMove).toEqual([sq("e1"), sq("g1")]);
    expect(b.allowed.steps[1]?.board.slice(0, 8)).toBe("R....RK.");
    expect(b.allowed.steps[2]?.caption).toBe(
      "They castle: that is the end of the line, and your winning chances fell from 70% to 20%.",
    );
    expect(b.betterLine.steps[0]?.arrow).toMatchObject({ from: sq("e1"), to: sq("c1") });
    expect(b.betterLine.moves).toEqual(["1. O-O-O", "O-O"]);
  });

  it("says when the engine stored no line after the move", () => {
    const b = only(
      oneBlunder({
        fen: "7k/1P6/8/8/8/8/8/K7 w - - 0 1",
        uci: "a1a2",
        san: "Ka2",
        bestUci: "b7b8q",
        bestSan: "b8=Q+",
        refutationSan: [],
        pvs: [["b7b8q"]],
      }),
    );
    expect(b.allowed.steps).toHaveLength(2);
    expect(b.allowed.steps[1]?.caption).toBe(
      "After Ka2 your winning chances fell from 70% to 20%; the engine stored no line to show how.",
    );
    expect(b.betterLine.steps[1]?.caption).toBe(
      "After b8=Q+ your winning chances stay at about 70%.",
    );
  });

  it("names an en passant capture of the owner's pawn", () => {
    const b = only(
      oneBlunder({
        fen: "7k/3p4/8/4P3/8/8/8/K7 b - - 0 1",
        uci: "d7d5",
        san: "d5",
        bestUci: "h8g8",
        bestSan: "Kg8",
        refutationSan: ["exd6"],
      }),
    );
    expect(b.allowed.steps[2]?.caption).toBe(
      "Their pawn takes your pawn on d6: that is the end of the line, and your winning chances fell from 70% to 20%.",
    );
    expect(b.allowed.steps[2]?.board[sq("d5")]).toBe(".");
  });

  it("describes a capture by the opponent and a promotion with check", () => {
    const b = only(
      oneBlunder({
        fen: "6k1/1P6/8/8/8/8/5n2/K6R w - - 0 1",
        uci: "h1h2",
        san: "Rh2",
        bestUci: "b7b8q",
        bestSan: "b8=Q+",
        refutationSan: ["Nd3", "b8=Q+", "Kf7"],
        pvs: [["b7b8q", "g8g7", "h1h7"]],
      }),
    );
    expect(b.allowed.steps[2]?.caption).toBe(
      "Their knight goes to d3; the blue arrow, b8=Q+, is your best answer.",
    );
    expect(b.allowed.steps[3]?.caption).toBe(
      "Your pawn goes to b8 and becomes a queen, with check; the orange arrow, Kf7, is their best reply.",
    );
    expect(b.betterLine.steps[3]?.caption).toBe(
      "Your rook goes to h7, with check: that is the end of the engine's line, and your winning chances stay at about 70%.",
    );
  });

  it("names a capture of the owner's piece and checkmate", () => {
    const b = only(
      oneBlunder({
        fen: "6k1/p4ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
        uci: "d1d2",
        san: "Rd2",
        bestUci: "d1d8",
        bestSan: "Rd8#",
        refutationSan: ["a6", "Rd8#"],
        pvs: [["d1d8"]],
      }),
    );
    expect(b.allowed.steps[3]?.caption).toBe(
      "Your rook goes to d8, checkmate: that is the end of the line, and your winning chances fell from 70% to 20%.",
    );
    expect(b.allowed.steps[3]?.check).toBe(sq("g8"));
  });

  it("uses the newest pass-2 line that starts with the best move, else the best move alone", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const base = {
      fen,
      uci: "f2f3",
      san: "f3",
      bestUci: "e2e4",
      bestSan: "e4",
      refutationSan: ["e5"],
    };
    const newest = only(
      oneBlunder({
        ...base,
        pvs: [
          ["e2e4", "e7e5", "g1f3"],
          ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4"],
          ["d2d4", "d7d5"],
        ],
      }),
    );
    expect(newest.betterLine.moves).toEqual(["1. e4", "c5", "2. Nf3", "d6"]);
    const none = only(oneBlunder({ ...base, pvs: [["d2d4", "d7d5"]] }));
    expect(none.betterLine.moves).toEqual(["1. e4"]);
  });

  it("numbers a line that starts with Black's move", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const b = only(
      oneBlunder({
        fen,
        uci: "f7f6",
        san: "f6",
        bestUci: "e7e5",
        bestSan: "e5",
        refutationSan: ["Qh5+", "g6"],
      }),
    );
    expect(b.played).toBe("1... f6");
    expect(b.allowed.moves).toEqual(["1... f6", "2. Qh5+", "g6"]);
    expect(b.allowed.steps[2]?.check).toBe(sq("e8"));
  });
});
