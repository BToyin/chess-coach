/**
 * Shared set-up for the M1-06 acceptance tests (black-box: spec 6.2, 6.4, the contracts in
 * `src/core/` and the entry points named in the task file).
 *
 * Expected answers are worked out from chess and the spec, not from the implementation. Chessops
 * is used only to play moves and write SAN for the positions the tests build.
 */

import { rmSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { Chess, normalizeMove } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import { makeSan } from "chessops/san";
import { parseSquare, parseUci } from "chessops/util";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { type AnalyzeDeps, runAnalyze } from "../../../src/cli/commands/analyze.ts";
import type {
  Color,
  DetectOptions,
  EnginePass,
  Eval,
  MoveEvidence,
  PieceRole,
  Ply,
} from "../../../src/core/index.ts";
import {
  ALLOWED_MATE_MAX,
  BLUNDER_DROP,
  COUNT_MISSED_MATE,
  MISSED_MATE_MAX,
} from "../../../src/core/index.ts";
import { openDatabase } from "../../../src/db/index.ts";

// ── Detection (spec 6.2) ────────────────────────────────────────────────────

/** The default settings, from `src/core/constants.ts`. */
export const DEFAULT_OPTIONS: DetectOptions = {
  blunderDrop: BLUNDER_DROP,
  allowedMateMax: ALLOWED_MATE_MAX,
  missedMateMax: MISSED_MATE_MAX,
  countMissedMate: COUNT_MISSED_MATE,
};

/** A score, from the side to move: a centipawn number, or `{ mate: n }`. */
export type Score = number | { mate: number };

function evalOf(score: Score, pass: EnginePass): Eval {
  const mate = typeof score === "number" ? null : score.mate;
  return {
    fenKey: "8/8/8/8/8/8/8/8 w - -",
    engineConfigId: pass,
    cp: typeof score === "number" ? score : null,
    mate,
    bestUci: "e2e4",
    pvUci: ["e2e4"],
    depth: 20,
    nodes: 3_000_000,
  };
}

/**
 * One owner move's evidence. `before` is from the owner's view (owner to move), `after` from the
 * opponent's view (opponent to move), as the engine reports them.
 */
export function evidence(before: Score, after: Score, pass: EnginePass = 2): MoveEvidence {
  return { uci: "e2e4", pass, before: evalOf(before, pass), after: evalOf(after, pass) };
}

// ── Context tags (spec 6.4) ─────────────────────────────────────────────────

export interface PlyOverrides {
  ply?: number;
  clockMsAfter?: number | null;
  clockKnown?: boolean;
  timeSpentMs?: number | null;
  timeSpentApprox?: boolean;
}

function position(fen: string) {
  return Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
}

function move(pos: ReturnType<typeof position>, uci: string) {
  const parsed = parseUci(uci);
  if (!parsed) throw new Error(`Bad UCI ${uci}`);
  const normal = normalizeMove(pos, parsed);
  if (!pos.isLegal(normal)) throw new Error(`Illegal move ${uci} in ${makeFen(pos.toSetup())}`);
  return normal;
}

/** The SAN of a line of standard-UCI moves played from `fen`. */
export function sanLine(fen: string, ucis: readonly string[]): string[] {
  const pos = position(fen);
  return ucis.map((uci) => {
    const m = move(pos, uci);
    const san = makeSan(pos, m);
    pos.play(m);
    return san;
  });
}

/** The position after `uci` is played from `fen`. */
export function fenAfter(fen: string, uci: string): string {
  const pos = position(fen);
  pos.play(move(pos, uci));
  return makeFen(pos.toSetup());
}

/**
 * An owner ply built from a FEN and a move. Clock fields default to a known clock with plenty of
 * time; the tests override them.
 */
export function ownerPly(fenBefore: string, uci: string, overrides: PlyOverrides = {}): Ply {
  const side: Color = fenBefore.split(" ")[1] === "w" ? "white" : "black";
  return {
    gameId: "test:constructed",
    ply: overrides.ply ?? 31,
    fenBefore,
    fenAfter: fenAfter(fenBefore, uci),
    fenKeyBefore: fenKeyOf(fenBefore),
    san: sanLine(fenBefore, [uci])[0] ?? "",
    uci,
    side,
    clockMsAfter: overrides.clockMsAfter === undefined ? 400_000 : overrides.clockMsAfter,
    clockKnown: overrides.clockKnown ?? true,
    timeSpentMs: overrides.timeSpentMs === undefined ? 10_000 : overrides.timeSpentMs,
    timeSpentApprox: overrides.timeSpentApprox ?? false,
    isMine: true,
  };
}

/** `fen_key` (spec 5): the first four FEN fields, castling in KQkq order, legal en passant only. */
export function fenKeyOf(fen: string): string {
  return makeFen(position(fen).toSetup()).split(" ").slice(0, 4).join(" ");
}

/** The role of the piece on `square` in `fen`, or null. */
export function pieceOn(fen: string, square: string): PieceRole | null {
  const sq = parseSquare(square);
  if (sq === undefined) throw new Error(`Bad square ${square}`);
  return position(fen).board.get(sq)?.role ?? null;
}

/**
 * Spec 6.4, the oracle for the end-to-end checks: the first capture of an owner piece in the
 * refutation (played from the position after the owner's move).
 */
export function firstOwnerPieceLost(fenAfterMove: string, refutation: readonly string[]) {
  const pos = position(fenAfterMove);
  const owner = pos.turn === "white" ? "black" : "white";
  for (const uci of refutation) {
    const m = move(pos, uci);
    // Only the opponent's moves capture owner pieces (castling is king-takes-own-rook here).
    if ("from" in m && pos.turn !== owner) {
      const target = pos.board.get(m.to);
      if (target && target.color === owner) return target.role;
      // En passant: the captured pawn is not on the target square.
      const mover = pos.board.get(m.from);
      if (mover?.role === "pawn" && pos.epSquare === m.to) return "pawn";
    }
    pos.play(m);
  }
  return null;
}

// ── End to end: `coach analyze` on the fixture database ─────────────────────

const homes: string[] = [];

/** Removes every fixture home made by `analyzedHome`. */
export function cleanHomes(): void {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
}

export interface AnalyzeRun {
  home: string;
  out: string[];
  err: string[];
}

/**
 * `coach analyze --verbose` (its run function) in a fresh fixture home: 12 fixture games, replay
 * engine.
 */
export async function analyzedHome(): Promise<AnalyzeRun> {
  const home = makeFixtureHome();
  homes.push(home);
  return { home, ...(await analyzeAgain(home)) };
}

/**
 * `coach analyze --verbose` again in an existing home. Since M2-06 the list of games and moves is
 * printed only with `--verbose`.
 */
export async function analyzeAgain(home: string): Promise<{ out: string[]; err: string[] }> {
  const out: string[] = [];
  const err: string[] = [];
  const deps: AnalyzeDeps = {
    home,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    progress: () => {},
  };
  await runAnalyze(deps, { verbose: true });
  return { out, err };
}

export function openHomeDb(home: string): Database {
  return openDatabase(join(home, ".chess-coach", "coach.db"));
}

export interface BlunderRow {
  id: number;
  game_id: string;
  ply: number;
  drop: number;
  pattern: string;
  sub_pattern: string | null;
  secondary_patterns: string;
  phase: string;
  piece_moved: string;
  piece_lost: string | null;
  material_lost: number;
  clock_ms: number | null;
  time_spent_ms: number | null;
  time_bucket: string;
  fast_move: number | null;
  facts: string;
  classifier_version: number;
}

export function blunderRows(db: Database): BlunderRow[] {
  return db.prepare<[], BlunderRow>("SELECT * FROM blunders ORDER BY game_id, ply").all();
}

/** Every row of a table, in key order, as JSON: for byte-for-byte comparisons. */
export function dump(db: Database, table: string, orderBy: string): string {
  return JSON.stringify(db.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all());
}

export const gameId = (name: string) => `fixture:${name}`;
export const nameOf = (id: string) => id.replace(/^fixture:/, "");
