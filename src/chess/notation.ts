/**
 * The two notation helpers both M1 lanes share (M1-00 AC7), so the `fen_key` and `uci` that
 * ingest writes and the engine lane looks up can never differ.
 */

import { Chess } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import { makeSquare, parseSquare } from "chessops/util";
import type { Fen, FenKey, Uci } from "../core/index.ts";

function position(fen: Fen): Chess {
  const setup = parseFen(fen);
  if (setup.isErr) throw new Error(`Invalid FEN: ${fen}`);
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) throw new Error(`Illegal position: ${fen}`);
  return pos.value;
}

/**
 * `fen_key` (spec 5): the first four FEN fields, with castling rights in `KQkq` order (`-` if
 * none) and the en-passant square kept only when an en-passant capture is legal.
 */
export function fenKey(fen: Fen): FenKey {
  return makeFen(position(fen).toSetup()).split(" ").slice(0, 4).join(" ");
}

/**
 * Standard UCI for a move in the position `fenBefore` (ADR 001). chessops writes castling as
 * king-takes-rook (`e1h1`); Stockfish and the spec use king-to-destination (`e1g1`). Every other
 * move, and castling already in standard form, is returned unchanged.
 */
export function standardUci(uci: string, fenBefore: Fen): Uci {
  const from = parseSquare(uci.slice(0, 2));
  const to = parseSquare(uci.slice(2, 4));
  if (from === undefined || to === undefined || uci.length > 5) {
    throw new Error(`Not a UCI move: ${uci}`);
  }
  const board = position(fenBefore).board;
  const mover = board.get(from);
  const target = board.get(to);
  if (mover?.role !== "king" || target?.role !== "rook" || target.color !== mover.color) {
    return uci;
  }
  const rank = from >> 3;
  const file = to > from ? 6 : 2;
  return `${uci.slice(0, 2)}${makeSquare(rank * 8 + file)}`;
}
