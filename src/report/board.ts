/**
 * The data behind the board page of `coach report --last --board` (spec S15, M1-13), and of
 * `coach report --board`, which shows one move (M2-06). For each blunder it works out, with `chessops`, every board the page can show: the move played
 * and the opponent's punishing line, and the engine's better move and its line. Each step has
 * its board, the last move, the arrow for the next move and a caption in plain words. The page
 * only draws this data (AC7); nothing here prints or writes files.
 */

import type { Database } from "better-sqlite3";
import { Chess, normalizeMove } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeSan, parseSan } from "chessops/san";
import type { Color, Move, NormalMove, Role } from "chessops/types";
import { makeSquare, parseUci, roleToChar } from "chessops/util";
import { REFUTATION_MAX_PLIES } from "../core/index.ts";
import type { LastGameReport, ReportBlunder, ReportGame } from "./last.ts";
import { moveLabel, percent } from "./words.ts";

/**
 * What an arrow shows, which sets its colour: the owner's move that was a blunder (red), the
 * engine's better move and the owner's good moves after it (green), an opponent move (orange),
 * and the owner's best answers inside the punishing line (blue).
 */
export type ArrowKind = "played" | "best" | "opponent" | "reply";

/** The colour word a caption uses for each arrow kind. */
export const ARROW_WORDS: Readonly<Record<ArrowKind, string>> = {
  played: "red",
  best: "green",
  opponent: "orange",
  reply: "blue",
};

/** Squares are numbered as in `chessops`: a1 = 0, b1 = 1, …, h8 = 63. */
export interface Arrow {
  from: number;
  to: number;
  kind: ArrowKind;
  /** The move the arrow shows, in SAN. */
  san: string;
}

/** One position the page can show. */
export interface BoardStep {
  /** 64 characters, a1 to h8 rank by rank: a FEN piece letter, or "." for an empty square. */
  board: string;
  /** The squares of the move just played (castling: the king's), or null at the start. */
  lastMove: [number, number] | null;
  /** The square of a king in check, or null. */
  check: number | null;
  /** The next move of the line, or null at its end. */
  arrow: Arrow | null;
  /** One sentence in plain words about this step. */
  caption: string;
}

/** A line of moves and the positions along it: `steps.length === moves.length + 1`. */
export interface BoardLine {
  /** Each move as the move list shows it: "28. Red1", "Ba4+", "29. Kc3". */
  moves: string[];
  steps: BoardStep[];
}

/** One blunder as the page shows it. */
export interface BoardBlunder {
  ply: number;
  /** The move played and the better move, numbered: "28. Red1", "28. a4". */
  played: string;
  better: string;
  winBefore: number;
  winAfter: number;
  clockMs: ReportBlunder["clockMs"];
  timeBucket: ReportBlunder["timeBucket"];
  /** The move played, then the refutation of the text report. */
  allowed: BoardLine;
  /** The engine's best move, then its line (pass-2 principal variation, PV). */
  betterLine: BoardLine;
}

export interface BoardPageData {
  /** The owner's colour: the board is drawn from this side. */
  orientation: Color;
  /** The same blunders as the text report, in the same order. */
  blunders: BoardBlunder[];
  /** Every blunder in the game, shown or not. */
  totalBlunders: number;
}

interface MoveRow {
  uci: string;
  bestUci: string;
  fenKey: string;
}

const ROLE_WORDS: Readonly<Record<Role, string>> = {
  pawn: "pawn",
  knight: "knight",
  bishop: "bishop",
  rook: "rook",
  queen: "queen",
  king: "king",
};

function position(fen: string): Chess {
  const setup = parseFen(fen);
  if (setup.isErr) throw new Error(`Invalid FEN: ${fen}`);
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) throw new Error(`Illegal position: ${fen}`);
  return pos.value;
}

function boardText(pos: Chess): string {
  let text = "";
  for (let square = 0; square < 64; square++) {
    const piece = pos.board.get(square);
    const ch = piece ? roleToChar(piece.role) : ".";
    text += piece?.color === "white" ? ch.toUpperCase() : ch;
  }
  return text;
}

/** One move of a line, worked out before and after it is played. */
interface Played {
  san: string;
  /** From and to as a person sees it: castling goes king to its destination. */
  from: number;
  to: number;
  mine: boolean;
  /** "Their bishop goes to a4, with check". */
  words: string;
}

function describe(pos: Chess, move: NormalMove, mine: boolean, after: Chess): string {
  const mover = pos.board.get(move.from);
  const target = pos.board.get(move.to);
  const role = mover?.role ?? "pawn";
  let words: string;
  if (role === "king" && target?.role === "rook" && target.color === mover?.color) {
    words = mine ? "You castle" : "They castle";
  } else {
    const enPassant = role === "pawn" && !target && move.from % 8 !== move.to % 8;
    const victim = target?.role ?? (enPassant ? "pawn" : null);
    const whose = mine ? "Your" : "Their";
    const square = makeSquare(move.to);
    words = victim
      ? `${whose} ${ROLE_WORDS[role]} takes ${mine ? "their" : "your"} ${ROLE_WORDS[victim]} on ${square}`
      : `${whose} ${ROLE_WORDS[role]} goes to ${square}`;
    if (move.promotion) words += ` and becomes a ${ROLE_WORDS[move.promotion]}`;
  }
  if (after.isCheckmate()) return `${words}, checkmate`;
  return after.isCheck() ? `${words}, with check` : words;
}

/** Plays `moves` from `fen` (the owner to move) and returns each position and move. */
function play(fen: string, moves: readonly Move[]): { positions: Chess[]; played: Played[] } {
  let pos = position(fen);
  const owner = pos.turn;
  const positions = [pos.clone()];
  const played: Played[] = [];
  for (const raw of moves) {
    const move = normalizeMove(pos, raw);
    if (!("from" in move) || !pos.isLegal(move)) {
      throw new Error(`Illegal move in the line from ${fen}`);
    }
    const san = makeSan(pos, move);
    const mine = pos.turn === owner;
    const mover = pos.board.get(move.from);
    const target = pos.board.get(move.to);
    const castles = mover?.role === "king" && target?.role === "rook";
    const to = castles ? move.from + (move.to > move.from ? 2 : -2) : move.to;
    const after = pos.clone();
    after.play(move);
    played.push({ san, from: move.from, to, mine, words: describe(pos, move, mine, after) });
    positions.push(after);
    pos = after;
  }
  return { positions, played };
}

function checkSquare(pos: Chess): number | null {
  return pos.isCheck() ? (pos.board.kingOf(pos.turn) ?? null) : null;
}

/** Labels for the move list: a number before White's moves and before the first move. */
function moveList(firstPly: number, sans: readonly string[]): string[] {
  return sans.map((san, i) => {
    const ply = firstPly + i;
    return i === 0 || ply % 2 === 1 ? moveLabel(ply, san) : san;
  });
}

type View = "allowed" | "better";

/** The arrow kind for a move of a line: the first move sets the view's colour. */
function arrowKind(view: View, index: number, mine: boolean): ArrowKind {
  if (!mine) return "opponent";
  if (index === 0) return view === "allowed" ? "played" : "best";
  return view === "allowed" ? "reply" : "best";
}

function arrowWords(arrow: Arrow): string {
  return `the ${ARROW_WORDS[arrow.kind]} arrow, ${arrow.san},`;
}

/** The caption for step `i` of a line of `played.length` moves. */
function caption(
  view: View,
  i: number,
  played: readonly Played[],
  arrow: Arrow | null,
  blunder: ReportBlunder,
): string {
  const before = percent(blunder.winBefore);
  const after = percent(blunder.winAfter);
  const first = played[0];
  if (i === 0 && first) {
    return view === "allowed"
      ? `The red arrow is the move you played, ${first.san}; step forward to see what it allowed.`
      : `The green arrow is the better move, ${first.san}; step forward to see how the game could have gone.`;
  }
  const last = played[i - 1];
  if (!last) return "";
  if (!arrow) {
    if (i === 1) {
      return view === "allowed"
        ? `After ${last.san} your winning chances fell from ${before} to ${after}; the engine stored no line to show how.`
        : `After ${last.san} your winning chances stay at about ${before}.`;
    }
    return view === "allowed"
      ? `${last.words}: that is the end of the line, and your winning chances fell from ${before} to ${after}.`
      : `${last.words}: that is the end of the engine's line, and your winning chances stay at about ${before}.`;
  }
  if (i === 1) {
    return view === "allowed"
      ? `After ${last.san}, look at ${arrowWords(arrow).slice(0, -1)}: that is how your opponent punishes it.`
      : `After ${last.san}, ${arrowWords(arrow)} is your opponent's best reply.`;
  }
  if (arrow.kind === "opponent") return `${last.words}; ${arrowWords(arrow)} is their best reply.`;
  return view === "allowed"
    ? `${last.words}; ${arrowWords(arrow)} is your best answer.`
    : `${last.words}; ${arrowWords(arrow)} is your next good move.`;
}

function boardLine(view: View, blunder: ReportBlunder, moves: readonly Move[]): BoardLine {
  const { positions, played } = play(blunder.fenBefore, moves);
  const steps = positions.map((pos, i): BoardStep => {
    const next = played[i];
    const arrow: Arrow | null = next
      ? { from: next.from, to: next.to, kind: arrowKind(view, i, next.mine), san: next.san }
      : null;
    const last = played[i - 1];
    return {
      board: boardText(pos),
      lastMove: last ? [last.from, last.to] : null,
      check: checkSquare(pos),
      arrow,
      caption: caption(view, i, played, arrow, blunder),
    };
  });
  return {
    moves: moveList(
      blunder.ply,
      played.map((p) => p.san),
    ),
    steps,
  };
}

function uciMove(uci: string): Move {
  const move = parseUci(uci);
  if (!move) throw new Error(`Not a UCI move: ${uci}`);
  return move;
}

/** The move played and the refutation of the text report, as moves. */
function allowedMoves(blunder: ReportBlunder, uci: string): Move[] {
  const pos = position(blunder.fenBefore);
  const first = normalizeMove(pos, uciMove(uci));
  const moves: Move[] = [first];
  pos.play(first);
  for (const san of blunder.refutationSan) {
    const move = parseSan(pos, san);
    if (!move) throw new Error(`Illegal refutation move ${san} after ply ${blunder.ply}`);
    moves.push(move);
    pos.play(move);
  }
  return moves;
}

/**
 * The engine's stored lines (principal variations, PVs) for a position, in UCI, best first: the
 * deeper pass, then the newest engine config.
 */
export function storedLines(db: Database, fenKey: string): string[][] {
  return db
    .prepare<[string], { pv: string }>(
      `SELECT e.pv_uci AS pv FROM eval_cache e
       JOIN engine_configs c ON c.id = e.engine_config_id
       WHERE e.fen_key = ?
       ORDER BY c.pass DESC, c.id DESC`,
    )
    .all(fenKey)
    .map((r) => JSON.parse(r.pv) as string[]);
}

/** A line of UCI moves played from `fen`, in SAN. */
export function sanLine(fen: string, line: readonly string[]): string[] {
  return play(fen, line.map(uciMove)).played.map((p) => p.san);
}

/**
 * The engine's best line from the position before the move: the stored line that starts with
 * `move_evals.best_uci`; otherwise the best move alone. At most `REFUTATION_MAX_PLIES` plies.
 */
function betterMoves(db: Database, row: MoveRow): Move[] {
  const line = storedLines(db, row.fenKey).find((pv) => pv[0] === row.bestUci) ?? [row.bestUci];
  return line.slice(0, REFUTATION_MAX_PLIES).map(uciMove);
}

function boardBlunder(db: Database, gameId: string, blunder: ReportBlunder): BoardBlunder {
  const row = db
    .prepare<[string, number], MoveRow>(
      `SELECT p.uci, m.best_uci AS bestUci, p.fen_key_before AS fenKey
       FROM plies p JOIN move_evals m ON m.game_id = p.game_id AND m.ply = p.ply
       WHERE p.game_id = ? AND p.ply = ?`,
    )
    .get(gameId, blunder.ply);
  if (!row) throw new Error(`No move or engine numbers for ply ${blunder.ply} of ${gameId}`);
  return {
    ply: blunder.ply,
    played: moveLabel(blunder.ply, blunder.san),
    better: moveLabel(blunder.ply, blunder.bestSan),
    winBefore: blunder.winBefore,
    winAfter: blunder.winAfter,
    clockMs: blunder.clockMs,
    timeBucket: blunder.timeBucket,
    allowed: boardLine("allowed", blunder, allowedMoves(blunder, row.uci)),
    betterLine: boardLine("better", blunder, betterMoves(db, row)),
  };
}

/**
 * The board page's data for an analysed report: the same blunders in the same order. Null
 * when there is nothing to draw (no games, or the last game is not analysed), so no page is
 * written then (AC6).
 */
export function boardPageData(db: Database, report: LastGameReport): BoardPageData | null {
  if (report.kind !== "analysed") return null;
  return {
    orientation: report.game.myColor,
    blunders: report.blunders.map((b) => boardBlunder(db, report.game.id, b)),
    totalBlunders: report.totalBlunders,
  };
}

/** The page data for one move of a game, shown on its own (M2-06). */
export function examplePageData(
  db: Database,
  game: ReportGame,
  blunder: ReportBlunder,
): BoardPageData {
  return {
    orientation: game.myColor,
    blunders: [boardBlunder(db, game.id, blunder)],
    totalBlunders: 1,
  };
}
