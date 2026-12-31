/** Stored positions, and two questions that both the habit checks and the ideas ask about them. */

import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import {
  AHEAD_MIN,
  type Color,
  type Fen,
  PIECE_VALUES,
  type San,
  type Uci,
} from "../core/index.ts";

/** Throws for an unreadable or impossible position. */
export const positionOf = (fen: Fen): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

/** Whether a side has at least `AHEAD_MIN` pawns' worth more pieces than the other. */
export function isAhead(fen: Fen, side: Color): boolean {
  let lead = 0;
  for (const [, piece] of parseFen(fen).unwrap().board) {
    lead += piece.color === side ? PIECE_VALUES[piece.role] : -PIECE_VALUES[piece.role];
  }
  return lead >= AHEAD_MIN;
}

/** A stored reply in UCI, given the position it was played in. */
export function replyUci(fen: Fen, reply: San): Uci {
  const move = parseSan(positionOf(fen), reply);
  if (!move) throw new Error(`Illegal stored reply ${reply} in ${fen}`);
  return makeUci(move);
}
