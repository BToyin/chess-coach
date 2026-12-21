/**
 * The cburnett chess pieces (M1-13 AC9), read from `src/report/assets/cburnett/` and turned
 * into SVG `<symbol>` elements the page inlines, so the page needs no other file. The page
 * draws a piece with `<use href="#piece-wK">`.
 */

import { readFileSync } from "node:fs";

const ASSETS = new URL("../assets/cburnett/", import.meta.url);

/** File names, white then black: king, queen, rook, bishop, knight, pawn. */
export const PIECE_NAMES = [
  "wK",
  "wQ",
  "wR",
  "wB",
  "wN",
  "wP",
  "bK",
  "bQ",
  "bR",
  "bB",
  "bN",
  "bP",
] as const;

/** The footer credit (AC9). */
export const PIECES_CREDIT =
  'Pieces: the "cburnett" set by Colin M.L. Burnett, GPLv2 or later, from the Lichess project.';

/**
 * One piece file as a `<symbol>`: its `viewBox` and drawing, without the `xmlns` and other
 * attributes of the outer `<svg>` (inline SVG in HTML needs none).
 */
export function pieceSymbol(name: string, svg: string): string {
  const text = svg.trim();
  const open = /^<svg\b[^>]*>/.exec(text);
  const viewBox = open ? /\bviewBox="([^"]+)"/.exec(open[0])?.[1] : undefined;
  const end = text.lastIndexOf("</svg>");
  if (!open || !viewBox || end === -1) throw new Error(`Not a piece SVG: ${name}`);
  const body = text.slice(open[0].length, end);
  return `<symbol id="piece-${name}" viewBox="${viewBox}">${body}</symbol>`;
}

/** Every piece as a symbol, in `PIECE_NAMES` order. */
export function pieceSymbols(): string {
  return PIECE_NAMES.map((name) =>
    pieceSymbol(name, readFileSync(new URL(`${name}.svg`, ASSETS), "utf8")),
  ).join("\n");
}
