/**
 * The typical ideas of the two openings (spec 6.5, "Opening ideas"): one small condition for each,
 * true or false of a move from the board alone. No opening book, and no engine is run.
 */

import { attacks, between, pawnAttacks } from "chessops/attacks";
import type { Chess } from "chessops/chess";
import { makeSquare, opposite, parseSquare } from "chessops/util";
import {
  type Color,
  DEVELOP_MAX_MOVE,
  HABIT_COST_MIN,
  type PieceRole,
  type Ply,
  type San,
  type Square,
  type Uci,
} from "../core/index.ts";
import { isCastling } from "./develop.ts";
import { candidate, isAttacked, mostValuable } from "./ideas.ts";
import type { OwnerMove } from "./load.ts";
import type { Opening } from "./openings.ts";
import { positionOf } from "./position.ts";

export type OpeningIdeaId =
  "d4" | "c3" | "nd5" | "e5" | "f7" | "break" | "ng4" | "nfd7" | "b5" | "pin";

export interface OpeningIdea {
  ply: number;
  id: OpeningIdeaId;
  /** The move that is the idea, as stored. */
  san: San;
  /** The piece it attacks, for `nd5` and `b5`; null when the sentence names none. */
  target: PieceRole | null;
}

/** What a condition is judged on: a move that takes nothing, and the owner's moves before it. */
interface Move {
  role: PieceRole;
  from: Square;
  to: Square;
  owner: Color;
  before: Chess;
  after: Chess;
  earlier: readonly Ply[];
}

/** The piece attacked, null when the idea names none, or undefined when the move isn't the idea. */
type Finding = PieceRole | null | undefined;
const when = (isIdea: boolean): Finding => (isIdea ? null : undefined);

/** In the order of the spec's table, which the reports follow. A move fits at most one. */
const FIND = {
  italian: [
    ["d4", (move) => when(goes(move, "pawn", ["d2", "d3"], ["d4"]))],
    ["c3", (move) => when(goes(move, "pawn", ["c2"], ["c3"]) && preparesD4(move))],
    ["nd5", (move) => (goes(move, "knight", ["c3"], ["d5"]) ? pieceAttacked(move) : undefined)],
    ["e5", (move) => when(goes(move, "pawn", ["e4"], ["e5"]) && chased(move) === "knight")],
    ["f7", (move) => when(aimsAtF7(move))],
  ],
  pirc: [
    ["break", (move) => when(goes(move, "pawn", null, ["e5", "c5"]))],
    ["ng4", (move) => when(goes(move, "knight", ["f6"], ["g4"]) && pawnOnE5(move.after))],
    ["nfd7", (move) => when(goes(move, "knight", ["f6"], ["d7"]) && attackedByE5(move))],
    ["b5", (move) => (goes(move, "pawn", null, ["b5"]) ? chasedOrSpace(move) : undefined)],
    ["pin", (move) => when(goes(move, "bishop", null, ["g4"]) && pinsKnight(move))],
  ],
} as const satisfies Record<
  Opening,
  readonly (readonly [OpeningIdeaId, (move: Move) => Finding])[]
>;

/** The ideas of each opening, in the order the reports show them. */
export const OPENING_IDEAS: Readonly<Record<Opening, readonly OpeningIdeaId[]>> = {
  italian: FIND.italian.map(([id]) => id),
  pirc: FIND.pirc.map(([id]) => id),
};

/**
 * The ideas among the owner's first `DEVELOP_MAX_MOVE` moves, in the order played. Missed: only the
 * engine's best move was that idea, and the move played cost at least `HABIT_COST_MIN`.
 */
export function openingIdeas(opening: Opening, moves: readonly OwnerMove[]) {
  const missedIdeas: OpeningIdea[] = [];
  const playedIdeas: OpeningIdea[] = [];
  const earlier: Ply[] = [];
  for (const { ply, numbers } of moves.slice(0, DEVELOP_MAX_MOVE)) {
    const played = ideaOf(opening, ply, ply.uci, ply.san, earlier);
    if (numbers.drop >= HABIT_COST_MIN) {
      const best = ideaOf(opening, ply, numbers.bestUci, numbers.bestSan, earlier);
      if (best && best.id !== played?.id) missedIdeas.push(best);
    } else if (played) playedIdeas.push(played);
    earlier.push(ply);
  }
  return { missedIdeas, playedIdeas };
}

/** The idea of one move the owner could play instead of `ply`, or did play; null if none. */
function ideaOf(
  opening: Opening,
  { ply, fenBefore, side }: Ply,
  uci: Uci,
  san: San,
  earlier: readonly Ply[],
): OpeningIdea | null {
  if (san.includes("x")) return null; // a capture is never one of these ideas
  const before = positionOf(fenBefore);
  const { role, from, to, after } = candidate(fenBefore, before, uci);
  const squares = { from: makeSquare(from), to: makeSquare(to) };
  const move: Move = { role, ...squares, owner: side, before, after, earlier };
  for (const [id, find] of FIND[opening]) {
    const target = find(move);
    if (target !== undefined) return { ply, id, san, target };
  }
  return null;
}

/** Whether this piece goes from one of these squares (null: from anywhere) to one of those. */
const goes = (
  { role, from, to }: Move,
  piece: PieceRole,
  starts: readonly Square[] | null,
  ends: readonly Square[],
) => role === piece && (starts?.includes(from) ?? true) && ends.includes(to);

/** c3: d4 is free, no owner pawn has been there yet, and one can still go there. */
function preparesD4({ before, earlier }: Move): boolean {
  const ownPawn = (name: Square) => stands(before, name, "pawn", "white");
  const beenOnD4 = earlier.some(({ san, uci }) => /^[a-h]/.test(san) && uci.slice(2, 4) === "d4");
  return !beenOnD4 && !before.board.occupied.has(at("d4")) && (ownPawn("d2") || ownPawn("d3"));
}

/** The most valuable piece on the squares that the moved piece now looks at; no pawn or king. */
function pieceAttacked({ to, owner, after }: Move): PieceRole | undefined {
  const piece = after.board.get(at(to));
  const { board } = after;
  const seen = piece && attacks(piece, at(to), board.occupied).intersect(board[opposite(owner)]);
  return seen && mostValuable(after, [...seen.diff(board.pawn)]);
}

/** The bishop or knight that the moved pawn attacks. Not when a pin keeps it from taking. */
function chased(move: Move): PieceRole | undefined {
  const { to, owner, after } = move;
  const { board } = after;
  const minors = board.bishop.union(board.knight).intersect(board[opposite(owner)]);
  const hit = [...pawnAttacks(owner, at(to)).intersect(minors)];
  return mostValuable(
    after,
    hit.filter((square) => isAttacked(after, owner, square)),
  );
}

/** ...b5: the piece it attacks, or null when it only gains space: it stands protected. */
function chasedOrSpace(move: Move): Finding {
  const { to, owner, after } = move;
  const { board } = after;
  const isProtected = [...board[owner]].some((square) => {
    const piece = board.get(square);
    return piece && attacks(piece, square, board.occupied).has(at(to));
  });
  return chased(move) ?? when(isProtected);
}

/** Ng5, or Qb3, with the bishop on c4 or b3 looking at the pawn on f7. */
function aimsAtF7(move: Move): boolean {
  const { after } = move;
  if (!goes(move, "knight", null, ["g5"]) && !goes(move, "queen", null, ["b3"])) return false;
  const isOpen = (from: Square) => between(at(from), at("f7")).isDisjoint(after.board.occupied);
  return (
    stands(after, "f7", "pawn", "black") &&
    (["c4", "b3"] as const).some((from) => stands(after, from, "bishop", "white") && isOpen(from))
  );
}

const pawnOnE5 = (pos: Chess) => stands(pos, "e5", "pawn", "white");

/** The knight on f6 was attacked, and the pawn on e5 did that. */
const attackedByE5 = ({ before }: Move) =>
  pawnOnE5(before) && isAttacked(before, "white", at("f6"));

/** ...Bg4 with the knight in front of the queen, once ...Bg7 and castling have been done. */
const pinsKnight = ({ after, earlier }: Move) =>
  stands(after, "f3", "knight", "white") &&
  stands(after, "d1", "queen", "white") &&
  !after.board.occupied.has(at("e2")) &&
  isFianchettoed(earlier);

/** Pirc: the bishop has been to g7 and the owner has castled. */
export const isFianchettoed = (earlier: readonly Ply[]): boolean =>
  earlier.some(({ san, uci }) => san.startsWith("B") && uci.slice(2, 4) === "g7") &&
  earlier.some(({ san }) => isCastling(san));

/** Whether this piece stands on a square. */
function stands(pos: Chess, name: Square, role: PieceRole, color: Color): boolean {
  const piece = pos.board.get(at(name));
  return piece?.role === role && piece.color === color;
}

function at(name: Square): number {
  const square = parseSquare(name);
  if (square === undefined) throw new Error(`No square ${name}`);
  return square;
}
