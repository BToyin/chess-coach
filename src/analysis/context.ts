/**
 * Context tags (spec 6.4, M1-06 AC6): phase, the piece moved and lost, the clock tags and the
 * refutation in SAN, for one owner move. Pure, so it is tested on constructed plies.
 */

import { Chess, normalizeMove } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeSan } from "chessops/san";
import { parseSquare, parseUci } from "chessops/util";
import {
  type Color,
  type ContextInput,
  type ContextTags,
  ENDGAME_MAX_NON_PAWN_MATERIAL,
  FAST_MOVE_MS,
  type Fen,
  LOW_TIME_BASE_SHARE,
  LOW_TIME_MS_NO_BASE,
  OPENING_MAX_PLY,
  type Phase,
  PIECE_VALUES,
  type PieceRole,
  REFUTATION_MAX_PLIES,
  type San,
  type Thresholds,
  TIME_TROUBLE_BASE_SHARE,
  TIME_TROUBLE_MS,
  type TimeBucket,
  type Uci,
} from "../core/index.ts";

/** The clock thresholds of spec 6.4 that config may override. */
export interface ContextSettings {
  timeTroubleBaseShare: number;
  timeTroubleMs: number;
  lowTimeBaseShare: number;
  lowTimeMsNoBase: number;
  fastMoveMs: number;
}

export function contextSettings(overrides: Partial<Thresholds> = {}): ContextSettings {
  return {
    timeTroubleBaseShare: overrides.TIME_TROUBLE_BASE_SHARE ?? TIME_TROUBLE_BASE_SHARE,
    timeTroubleMs: overrides.TIME_TROUBLE_MS ?? TIME_TROUBLE_MS,
    lowTimeBaseShare: overrides.LOW_TIME_BASE_SHARE ?? LOW_TIME_BASE_SHARE,
    lowTimeMsNoBase: overrides.LOW_TIME_MS_NO_BASE ?? LOW_TIME_MS_NO_BASE,
    fastMoveMs: overrides.FAST_MOVE_MS ?? FAST_MOVE_MS,
  };
}

function position(fen: Fen): Chess {
  const setup = parseFen(fen);
  if (setup.isErr) throw new Error(`Invalid FEN: ${fen}`);
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) throw new Error(`Illegal position: ${fen}`);
  return pos.value;
}

/** Combined non-pawn material of both sides, in pawns (kings count 0). */
export function nonPawnMaterial(fen: Fen): number {
  let total = 0;
  for (const [, piece] of position(fen).board) {
    if (piece.role !== "pawn") total += PIECE_VALUES[piece.role];
  }
  return total;
}

/**
 * Spec 6.4 phase, measured on the position before the move (the one the owner decided in):
 * endgame when combined non-pawn material is at most `ENDGAME_MAX_NON_PAWN_MATERIAL`; else
 * opening up to `OPENING_MAX_PLY`; else middlegame.
 */
export function phaseOf(fenBefore: Fen, ply: number): Phase {
  if (nonPawnMaterial(fenBefore) <= ENDGAME_MAX_NON_PAWN_MATERIAL) return "endgame";
  return ply <= OPENING_MAX_PLY ? "opening" : "middlegame";
}

/** The role of the piece on the move's from-square (a promotion is a pawn move). */
export function pieceMovedBy(fenBefore: Fen, uci: Uci): PieceRole {
  const from = parseSquare(uci.slice(0, 2));
  const piece = from === undefined ? undefined : position(fenBefore).board.get(from);
  if (!piece) throw new Error(`No piece on the from-square of ${uci} in ${fenBefore}`);
  return piece.role;
}

/** Spec 6.4 time bucket for the owner's clock after the move. */
export function timeBucketOf(
  clockMs: number | null,
  baseMs: number | null,
  settings: ContextSettings,
): TimeBucket {
  if (clockMs === null) return "unknown";
  if (baseMs === null) {
    // Base time unknown: the absolute rules only.
    if (clockMs < settings.timeTroubleMs) return "time_trouble";
    return clockMs < settings.lowTimeMsNoBase ? "low" : "comfortable";
  }
  if (clockMs < baseMs * settings.timeTroubleBaseShare || clockMs < settings.timeTroubleMs) {
    return "time_trouble";
  }
  return clockMs < baseMs * settings.lowTimeBaseShare ? "low" : "comfortable";
}

export interface Refutation {
  /** The first owner piece the opponent captures in the line; null if none. */
  pieceLost: PieceRole | null;
  /** The line in SAN, at most `REFUTATION_MAX_PLIES` plies. */
  san: San[];
}

/**
 * Plays the refutation from the position after the owner's move. The whole line is searched
 * for the first capture of an owner piece (en passant included; castling never captures);
 * only its first `REFUTATION_MAX_PLIES` plies are written as SAN. Throws on an illegal move.
 */
export function refutationOf(fenAfter: Fen, pvUci: readonly Uci[], owner: Color): Refutation {
  const pos = position(fenAfter);
  const san: San[] = [];
  let pieceLost: PieceRole | null = null;
  for (const uci of pvUci) {
    const parsed = parseUci(uci);
    const move = parsed && normalizeMove(pos, parsed);
    if (!move || !pos.isLegal(move)) throw new Error(`Illegal refutation move ${uci}`);
    if (pieceLost === null && pos.turn !== owner && "from" in move) {
      const mover = pos.board.get(move.from);
      const target = pos.board.get(move.to);
      if (target && target.color === owner) pieceLost = target.role;
      else if (mover?.role === "pawn" && pos.epSquare === move.to) pieceLost = "pawn";
    }
    if (san.length < REFUTATION_MAX_PLIES) san.push(makeSan(pos, move));
    else if (pieceLost !== null) break;
    pos.play(move);
  }
  return { pieceLost, san };
}

/** The spec 6.4 tags for one owner move. */
export function contextTags(
  input: ContextInput,
  settings: ContextSettings = contextSettings(),
): ContextTags {
  const { ply } = input;
  const refutation = refutationOf(ply.fenAfter, input.refutationUci, ply.side);
  const timeSpentMs = ply.timeSpentMs;
  return {
    phase: phaseOf(ply.fenBefore, ply.ply),
    pieceMoved: pieceMovedBy(ply.fenBefore, ply.uci),
    pieceLost: refutation.pieceLost,
    materialLost: refutation.pieceLost === null ? 0 : PIECE_VALUES[refutation.pieceLost],
    clockMs: ply.clockMsAfter,
    timeSpentMs,
    timeBucket: timeBucketOf(ply.clockKnown ? ply.clockMsAfter : null, input.baseMs, settings),
    fastMove:
      timeSpentMs === null || ply.timeSpentApprox ? null : timeSpentMs < settings.fastMoveMs,
    refutationSan: refutation.san,
  };
}
