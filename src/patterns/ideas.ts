/**
 * What the engine's best move was for (spec 6.5, "The idea behind the better move"): one short
 * check per idea, worked out from the board alone. No engine is run.
 */

import type { Database } from "better-sqlite3";
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import type { Color, Square } from "chessops/types";
import { isDrop } from "chessops/types";
import { makeUci, opposite, parseUci } from "chessops/util";
import { sanOf } from "../analysis/san.ts";
import { see } from "../analysis/see.ts";
import {
  type Fen,
  IDEAS,
  type Idea,
  type MissedIdea,
  PIECE_VALUES,
  type PieceRole,
  type San,
  type Uci,
} from "../core/index.ts";
import { develops } from "./develop.ts";
import { loadAnalysedGame, type OwnerMove } from "./load.ts";
import { isAhead, positionOf, replyUci } from "./position.ts";

/** A move the owner could play, and the position after it. */
interface Candidate {
  uci: Uci;
  san: San;
  from: Square;
  to: Square;
  /** The piece it moves, as it was before the move. */
  role: PieceRole;
  /** The piece it takes; null if none. */
  takes: PieceRole | null;
  after: Chess;
}

/** Everything an idea is judged on. */
interface Choice {
  fen: Fen;
  before: Chess;
  owner: Color;
  opponent: Color;
  best: Candidate;
  played: Candidate;
  reply: Uci | null;
}

/**
 * The piece an idea is about, null when the idea names none, or undefined when the idea isn't
 * true of the best move, or the move played did the same.
 */
type Finding = PieceRole | null | undefined;

const FIND: Record<Idea, (choice: Choice) => Finding> = {
  mate: ({ best }) => (best.after.isCheckmate() ? null : undefined),
  stop_mate: stopMate,
  win_piece: winPiece,
  move_away: (choice) => (isSaved(choice, choice.best.from) ? choice.best.role : undefined),
  protect,
  stop_check: stopCheck,
  trade: (choice) =>
    isAhead(choice.fen, choice.owner) &&
    offersTrade(choice, choice.best) &&
    !offersTrade(choice, choice.played)
      ? null
      : undefined,
  attack,
  develop,
};

/**
 * The first idea of `IDEAS` that is true of `best` and that `played` didn't have; null if none.
 * `reply` is the opponent's best reply to `played`: without it, `stop_mate` and `stop_check`
 * are never said. Throws for an unreadable position or an illegal move.
 */
export function missedIdea(
  fenBefore: Fen,
  played: Uci,
  best: Uci,
  reply: Uci | null = null,
): MissedIdea | null {
  if (played === best) return null;
  const before = positionOf(fenBefore);
  const choice: Choice = {
    fen: fenBefore,
    before,
    owner: before.turn,
    opponent: opposite(before.turn),
    best: candidate(fenBefore, before, best),
    played: candidate(fenBefore, before, played),
    reply,
  };
  if (choice.played.after.isCheckmate()) return null;
  for (const idea of IDEAS) {
    const piece = FIND[idea](choice);
    if (piece !== undefined) return { idea, piece };
  }
  return null;
}

/** The idea behind the better move at one stored move; null if it isn't an analysed owner move. */
export function slipIdea(db: Database, gameId: string, ply: number): MissedIdea | null {
  const move = loadAnalysedGame(db, gameId)?.moves.find((m) => m.ply.ply === ply);
  return move ? ideaBehind(move) : null;
}

/** The idea behind the better move at a move that is already loaded. */
export function ideaBehind(move: OwnerMove): MissedIdea | null {
  const reply = move.blunder?.facts.refutationSan[0];
  return missedIdea(
    move.ply.fenBefore,
    move.ply.uci,
    move.numbers.bestUci,
    reply === undefined ? null : replyUci(move.ply.fenAfter, reply),
  );
}

function winPiece({ fen, best, played }: Choice): Finding {
  if (best.takes === null) return undefined;
  const won = see(fen, best.uci);
  const playedAsWell = played.takes !== null && see(fen, played.uci) >= won;
  return won >= PIECE_VALUES.pawn && !playedAsWell ? best.takes : undefined;
}

/** Only pieces that stay where they are, so not the piece moved, nor a rook that castles. */
function protect(choice: Choice): Finding {
  const { before, owner, best } = choice;
  return mostValuable(
    before,
    [...before.board[owner]].filter(
      (square) => best.after.board[owner].has(square) && isSaved(choice, square),
    ),
  );
}

/** The reply was already checkmate before the owner's move, and only the best move stops that. */
function stopMate(choice: Choice): Finding {
  const { best, played, reply } = choice;
  if (reply === null || threatBefore(choice) !== 2) return undefined;
  const isMate = ({ after }: Candidate) => checkStrength(after, reply) === 2;
  return isMate(played) && !isMate(best) ? null : undefined;
}

/**
 * The same for a check that wasn't checkmate before the owner's move: that one is `stop_mate`'s.
 * After the move played it may be either: a check that became checkmate wasn't stopped.
 */
function stopCheck(choice: Choice): Finding {
  const { best, played, reply } = choice;
  if (reply === null || threatBefore(choice) !== 1) return undefined;
  const isDangerous = ({ after }: Candidate) => checkStrength(after, reply) > 0;
  return isDangerous(played) && !isDangerous(best) ? null : undefined;
}

/**
 * How dangerous the reply already was before the owner moved. 0 as well when it can't be asked,
 * or when the best move gives check: the threat may still be there once that is answered.
 */
function threatBefore({ before, best, reply }: Choice): 0 | 1 | 2 {
  const passed = passTurn(before);
  if (reply === null || passed === null || best.after.isCheck()) return 0;
  return checkStrength(passed, reply);
}

/** Never said when the owner was in check: they may have been attacking that piece already. */
function attack(choice: Choice): Finding {
  if (choice.before.isCheck()) return undefined;
  const target = newTarget(choice, choice.best);
  const playedTarget = newTarget(choice, choice.played);
  if (!target || !playedTarget) return target;
  return PIECE_VALUES[playedTarget] >= PIECE_VALUES[target] ? undefined : target;
}

function develop({ owner, best, played }: Choice): Finding {
  if (!develops(best.uci, best.san, owner) || develops(played.uci, played.san, owner)) {
    return undefined;
  }
  return best.role === "king" ? null : best.role; // the king: castling
}

/**
 * Whether the owner's piece on `square` was attacked, is safe after the best move, and is still
 * attacked after the move played. Never said when either move gives check: the opponent must
 * answer that first, so what they attack can't be asked. Always false for the king.
 */
function isSaved({ before, opponent, best, played }: Choice, square: Square): boolean {
  if (best.after.isCheck() || played.after.isCheck()) return false;
  return (
    isAttacked(before, opponent, square) &&
    !isAttacked(best.after, opponent, squareAfter(best, square)) &&
    isAttacked(played.after, opponent, squareAfter(played, square))
  );
}

/** Whether a move trades a piece for one of the same value, or lets the opponent do so. */
function offersTrade({ fen, opponent }: Choice, move: Candidate): boolean {
  const { role, takes, to, after } = move;
  if (role === "pawn" || role === "king") return false;
  const sameValue = (other: PieceRole | undefined) =>
    other !== undefined && PIECE_VALUES[other] === PIECE_VALUES[role];
  if (takes !== null) return sameValue(takes) && see(fen, move.uci) === 0;
  const canTake = capturers(after, to).some((from) => sameValue(after.board.getRole(from)));
  return canTake && mostWon(after, opponent, to) === 0; // 0: the owner takes back
}

/** The most valuable opponent piece, pawns left out, that a move attacks and wasn't attacked yet. */
function newTarget({ before, owner, opponent }: Choice, { after }: Candidate) {
  return mostValuable(
    after,
    [...after.board[opponent].diff(after.board.pawn)].filter(
      (square) => isAttacked(after, owner, square) && !isAttacked(before, owner, square),
    ),
  );
}

/** How dangerous a move is as a check: 2 for checkmate, 1 for a check that is safe, else 0. */
function checkStrength(pos: Chess, uci: Uci): 0 | 1 | 2 {
  const move = parseUci(uci);
  if (!move || !pos.isLegal(move)) return 0;
  const after = pos.clone();
  after.play(move);
  if (after.isCheckmate()) return 2;
  return after.isCheck() && see(fenOf(pos), uci) >= 0 ? 1 : 0;
}

/** Attacked: `side` could win at least a pawn there, if it were their move. */
export function isAttacked(pos: Chess, side: Color, square: Square): boolean {
  return mostWon(pos, side, square) >= PIECE_VALUES.pawn;
}

/**
 * The most `side` can win by taking the piece on `target`, if it were their move: 0 if they can't
 * or shouldn't, or if the other side would have to skip a move while in check.
 */
function mostWon(pos: Chess, side: Color, target: Square): number {
  const asked = pos.turn === side ? pos : passTurn(pos);
  if (!asked) return 0;
  const fen = fenOf(asked);
  const wins = capturers(asked, target).map((from) => {
    const promotes = asked.board.pawn.has(from) && (target < 8 || target >= 56);
    return see(fen, makeUci({ from, to: target, ...(promotes && { promotion: "queen" }) }));
  });
  return Math.max(0, ...wins);
}

/** The squares of the pieces that can legally take on `target`, for the side to move. */
function capturers(pos: Chess, target: Square): Square[] {
  const ctx = pos.ctx();
  return [...pos.board[pos.turn]].filter((from) => pos.dests(from, ctx).has(target));
}

/** The same position with the other side to move; null if the side that skips is in check. */
function passTurn(pos: Chess): Chess | null {
  if (pos.isCheck()) return null;
  const passed = pos.clone();
  passed.turn = opposite(pos.turn);
  passed.epSquare = undefined;
  return passed;
}

const BY_VALUE = ["queen", "rook", "bishop", "knight", "pawn"] as const;

/** The most valuable piece on these squares; a bishop before a knight. */
export function mostValuable(pos: Chess, squares: readonly Square[]) {
  const roles = squares.map((square) => pos.board.getRole(square));
  return BY_VALUE.find((role) => roles.includes(role));
}

/**
 * Where the owner's piece on `square` stands after a move. A rook that castles isn't followed:
 * it lands where the king just passed, and the king can't pass an attacked square.
 */
function squareAfter({ from, to }: Candidate, square: Square): Square {
  return square === from ? to : square;
}

/** Throws for an illegal move. `before` is the position of `fen`. */
export function candidate(fen: Fen, before: Chess, uci: Uci): Candidate {
  const san = sanOf(fen, uci); // throws if the move is illegal
  const move = parseUci(uci);
  const role = move && !isDrop(move) && before.board.getRole(move.from);
  if (!role) throw new Error(`Illegal move ${uci} in ${fen}`);
  const { from, to } = move;
  const after = before.clone();
  after.play(move);
  return {
    uci,
    san,
    from,
    to,
    role,
    // En passant lands on an empty square: the captured piece is a pawn.
    takes: san.includes("x") ? (before.board.getRole(to) ?? "pawn") : null,
    after,
  };
}

const fenOf = (pos: Chess): Fen => makeFen(pos.toSetup());
