/** SAN for the engine's best move (`move_evals.best_san`). */

import { Chess, normalizeMove } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeSan } from "chessops/san";
import { parseUci } from "chessops/util";
import type { Fen, San, Uci } from "../core/index.ts";

/** The SAN of a legal move given in UCI (castling as `e1g1` or `e1h1`). Throws if illegal. */
export function sanOf(fen: Fen, uci: Uci): San {
  const setup = parseFen(fen);
  if (setup.isErr) throw new Error(`Invalid FEN: ${fen}`);
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) throw new Error(`Illegal position: ${fen}`);
  const move = parseUci(uci);
  if (!move || !pos.value.isLegal(normalizeMove(pos.value, move))) {
    throw new Error(`Illegal move ${uci} in ${fen}`);
  }
  return makeSan(pos.value, move);
}
