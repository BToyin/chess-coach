/** Set-up for the M2-10 acceptance tests: positions from move lists, and the mirrored position. */

import { fenAfter } from "../M1-06/helpers.ts";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** The position after these UCI moves from the starting position. An illegal move throws. */
export const after = (moves: string): string => moves.split(" ").reduce(fenAfter, START);

/** A move for the other colour: e2e4 becomes e7e5. */
export const mirrorUci = (uci: string) => uci.replace(/[1-8]/g, (rank) => String(9 - Number(rank)));

/** The same position with the colours swapped: the board upside down, the other side to move. */
export function mirrorFen(fen: string): string {
  const swapCase = (s: string) =>
    s.replace(/[a-z]/gi, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
  const [board = "", turn, castling = "-", ep = "-", ...clocks] = fen.split(" ");
  const rights = [...swapCase(castling)].sort().join(""); // capitals first: KQkq
  const flipped = swapCase(board).split("/").reverse().join("/");
  return [flipped, turn === "w" ? "b" : "w", rights, mirrorUci(ep), ...clocks].join(" ");
}
