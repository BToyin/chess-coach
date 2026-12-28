/** The `develop_first` habit (spec 6.5): early moves that cost something while a piece waits. */

import { parseFen } from "chessops/fen";
import { parseSquare } from "chessops/util";
import {
  type Color,
  DEVELOP_MAX_MOVE,
  HABIT_COST_MIN,
  type San,
  type Square,
  type Uci,
} from "../core/index.ts";
import type { OwnerMove } from "./load.ts";

type Minor = "knight" | "bishop";

/** Where each side's knights and bishops start. */
const HOME: Record<Color, Record<Minor, readonly Square[]>> = {
  white: { knight: ["b1", "g1"], bishop: ["c1", "f1"] },
  black: { knight: ["b8", "g8"], bishop: ["c8", "f8"] },
};

/** The slips among the owner's first `DEVELOP_MAX_MOVE` moves, in the order played. */
export function developSlips(moves: readonly OwnerMove[]): OwnerMove[] {
  return moves.slice(0, DEVELOP_MAX_MOVE).filter((move) => {
    const { uci, san, side } = move.ply;
    const { bestUci, bestSan, drop } = move.numbers;
    const missedDeveloping = develops(bestUci, bestSan, side) && !develops(uci, san, side);
    return drop >= HABIT_COST_MIN && missedDeveloping && hasPieceAtHome(move);
  });
}

export const isCastling = (san: San) => san.startsWith("O-O");

/** Developing is castling, or moving a knight or bishop off its own starting square. */
export function develops(uci: Uci, san: San, side: Color): boolean {
  const from = uci.slice(0, 2);
  return (
    isCastling(san) ||
    (san.startsWith("N") && HOME[side].knight.includes(from)) ||
    (san.startsWith("B") && HOME[side].bishop.includes(from))
  );
}

/** Whether an owner knight or bishop stands on its own starting square before the move. */
function hasPieceAtHome({ ply }: OwnerMove): boolean {
  const { board } = parseFen(ply.fenBefore).unwrap();
  return (["knight", "bishop"] as const).some((role) =>
    HOME[ply.side][role].some((name) => {
      const square = parseSquare(name);
      const piece = square === undefined ? undefined : board.get(square);
      return piece?.role === role && piece.color === ply.side;
    }),
  );
}
