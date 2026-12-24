/**
 * Set-up for the M2-02 acceptance tests: puts a constructed game, already analysed, into an
 * in-memory database.
 *
 * Games are written once, as if the owner had White. For an owner with Black the same game is
 * mirrored (e2e4 becomes e7e5) and White first plays a2a3, a move no case depends on. So both are
 * real games from the starting position, and every rule can be tested for both colours (AC7).
 */

import type { Database } from "better-sqlite3";
import {
  type Color,
  type Facts,
  type GameResult,
  PIECE_VALUES,
  type TimeBucket,
} from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { fenAfter, fenKeyOf, firstOwnerPieceLost, pieceOn, sanLine } from "../M1-06/helpers.ts";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const TEN_MINUTES = 600_000;

/** A blunders row for a move. The tags are given, not worked out, so each case shows them. */
export interface BlunderNote {
  /** The refutation in UCI, separated by spaces; "" for none. The first move is the reply. */
  reply: string;
  /** Default "comfortable". */
  bucket?: TimeBucket;
  /** Default false. */
  fast?: boolean | null;
}

/** What is stored for one owner move, where it differs from a sound move at an even score. */
export interface Note {
  /** Win chance before the move; default 50. */
  win?: number;
  /** Default 0, or 20 for a blunder. */
  drop?: number;
  /** The engine's best move; default the move played. */
  best?: string;
  /** Default 10 s less than after the move before, from the base time (or 10 minutes). */
  clock?: number | null;
  /** Default 10 s. */
  spent?: number | null;
  approx?: boolean;
  blunder?: BlunderNote;
  /** True: the engine never looked at this move. */
  notAnalysed?: boolean;
}

export interface GameSpec {
  /** UCI moves from the starting position, the owner's first, separated by spaces. */
  moves: string;
  /** By the owner's move number. */
  notes?: Record<number, Note>;
  /** Null: the time control can't be read. Default 10 minutes. */
  base?: number | null;
  /** False: no clock comments in the game. */
  clocks?: boolean;
  /** Default "lost". */
  outcome?: "won" | "lost" | "drawn";
}

/** `n` owner moves, each with a reply: both sides move a knight out and back. */
export function shuffle(n: number): string {
  const pairs = ["g1f3 g8f6", "f3g1 f6g8"];
  return Array.from({ length: n }, (_, i) => pairs[i % 2]).join(" ");
}

/** The ply of the owner's move number `n`. */
export const plyOf = (color: Color, n: number) => (color === "white" ? 2 * n - 1 : 2 * n);

export function emptyDb(): Database {
  const db = openDatabase(":memory:");
  migrate(db);
  return db;
}

const split = (line: string) => line.split(" ").filter((m) => m !== "");
const flip = (uci: string) => uci.replace(/[1-8]/g, (rank) => String(9 - Number(rank)));

function resultOf(color: Color, outcome: "won" | "lost" | "drawn"): GameResult {
  if (outcome === "drawn") return "1/2-1/2";
  return (color === "white") === (outcome === "won") ? "1-0" : "0-1";
}

/** Inserts `row` into `table`, column by column. */
function insert(db: Database, table: string, row: Record<string, unknown>): void {
  const columns = Object.keys(row);
  db.prepare(
    `INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(", ")})
     VALUES (${columns.map((c) => `@${c}`).join(", ")})`,
  ).run(row);
}

/** Stores one game and returns its id. Illegal moves, best moves or replies throw. */
export function addGame(db: Database, color: Color, spec: GameSpec, id = "test:game"): string {
  const own = (uci: string) => (color === "white" ? uci : flip(uci));
  const base = spec.base === undefined ? TEN_MINUTES : spec.base;
  const clocks = spec.clocks ?? true;
  const moves = split(spec.moves).map(own);
  if (color === "black") moves.unshift("a2a3");

  insert(db, "games", {
    id,
    url: id,
    end_time: 1_767_225_600_000,
    time_class: "rapid",
    time_control: base === null ? "-" : String(base / 1000),
    base_ms: base,
    increment_ms: base === null ? null : 0,
    rules: "chess",
    my_color: color,
    my_rating: null,
    opp_rating: null,
    result: resultOf(color, spec.outcome ?? "lost"),
    termination: "",
    pgn: "",
    fetched_at: 0,
  });

  let fen = START;
  moves.forEach((uci, index) => {
    const ply = index + 1;
    const side: Color = ply % 2 === 1 ? "white" : "black";
    const mine = side === color;
    const number = Math.ceil(ply / 2);
    const note = (mine && spec.notes?.[number]) || {};
    // The opponent is always fast and nearly out of time: reading their clock gives wrong answers.
    const clock = mine ? (base ?? TEN_MINUTES) - 10_000 * number : 5_000;
    const spent = mine ? 10_000 : 1_000;
    const after = fenAfter(fen, uci);
    const san = sanLine(fen, [uci])[0] ?? "";
    const plyRow = {
      game_id: id,
      ply,
      fen_before: fen,
      fen_after: after,
      fen_key_before: fenKeyOf(fen),
      san,
      uci,
      side,
      clock_ms_after: !clocks ? null : note.clock === undefined ? clock : note.clock,
      clock_known: clocks ? 1 : 0,
      time_spent_ms: !clocks ? null : note.spent === undefined ? spent : note.spent,
      time_spent_approx: clocks && (note.approx || base === null) ? 1 : 0,
      is_mine: mine ? 1 : 0,
    };
    insert(db, "plies", plyRow);

    if (mine && !note.notAnalysed) {
      const winBefore = note.win ?? 50;
      const drop = note.drop ?? (note.blunder ? 20 : 0);
      const best = note.best === undefined ? uci : own(note.best);
      const bestSan = sanLine(fen, [best])[0] ?? "";
      insert(db, "move_evals", {
        game_id: id,
        ply,
        win_before: winBefore,
        win_after: winBefore - drop,
        drop,
        best_uci: best,
        best_san: bestSan,
        pass: note.blunder ? 2 : 1,
      });

      if (note.blunder) {
        const reply = split(note.blunder.reply).map(own);
        const lost = firstOwnerPieceLost(after, reply);
        const piece = pieceOn(fen, uci.slice(0, 2)) ?? "pawn";
        const fast = note.blunder.fast === undefined ? false : note.blunder.fast;
        const facts: Facts = {
          pattern: "unclassified",
          subPattern: null,
          phase: ply <= 20 ? "opening" : "middlegame",
          move: { san, from: uci.slice(0, 2), to: uci.slice(2, 4), piece },
          bestSan,
          refutationSan: sanLine(after, reply),
          materialLost: lost === null ? 0 : PIECE_VALUES[lost],
          attacked: null,
          attacker: null,
          winBefore,
          winAfter: winBefore - drop,
          clockMs: plyRow.clock_ms_after,
          timeBucket: note.blunder.bucket ?? "comfortable",
          timeSpentMs: plyRow.time_spent_ms,
          fastMove: fast,
          themeReminder: "",
        };
        insert(db, "blunders", {
          game_id: id,
          ply,
          drop,
          pattern: facts.pattern,
          sub_pattern: null,
          secondary_patterns: "[]",
          phase: facts.phase,
          piece_moved: piece,
          piece_lost: lost,
          material_lost: facts.materialLost,
          clock_ms: facts.clockMs,
          time_spent_ms: facts.timeSpentMs,
          time_bucket: facts.timeBucket,
          fast_move: fast === null ? null : Number(fast),
          facts: JSON.stringify(facts),
          classifier_version: 1,
        });
      }
    }
    fen = after;
  });
  return id;
}
