/**
 * A Unicode chess board for the terminal (spec S7, 6.8): drawn from one side, with rank and
 * file labels. Only the piece placement field of the FEN is read.
 */

import type { Color, Fen } from "../core/index.ts";

const PIECES: Readonly<Record<string, string>> = {
  K: "♔",
  Q: "♕",
  R: "♖",
  B: "♗",
  N: "♘",
  P: "♙",
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
};

const EMPTY = "·";
const FILES = "abcdefgh";

/** The board's eight ranks, rank 8 first, each as eight cells (a to h). */
function ranks(fen: Fen): string[][] {
  const placement = fen.split(" ")[0] ?? "";
  const rows = placement.split("/");
  if (rows.length !== 8) throw new Error(`Not a FEN board: ${fen}`);
  return rows.map((row) => {
    const cells: string[] = [];
    for (const ch of row) {
      if (/[1-8]/.test(ch)) cells.push(...Array<string>(Number(ch)).fill(EMPTY));
      else {
        const piece = PIECES[ch];
        if (!piece) throw new Error(`Not a FEN board: ${fen}`);
        cells.push(piece);
      }
    }
    if (cells.length !== 8) throw new Error(`Not a FEN board: ${fen}`);
    return cells;
  });
}

/**
 * The position as nine lines: ranks from the `side` player's view (their pieces at the bottom),
 * then the file letters. White pieces are outlined (♔), Black pieces filled (♚).
 */
export function renderBoard(fen: Fen, side: Color): string[] {
  const rows = ranks(fen).map((cells, i) => ({ rank: 8 - i, cells }));
  const view =
    side === "white" ? rows : rows.reverse().map((r) => ({ ...r, cells: r.cells.reverse() }));
  const files = side === "white" ? FILES : [...FILES].reverse().join("");
  return [
    ...view.map(({ rank, cells }) => `${rank} ${cells.join(" ")}`),
    `  ${[...files].join(" ")}`,
  ];
}
