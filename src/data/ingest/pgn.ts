/**
 * PGN → plies (spec 4, 5; M1-03 AC1, AC2): positions, moves and clocks of a game's main line,
 * with the shared notation helpers (M1-00), so they equal the M0-05 fixture plies.
 */

import { makeFen } from "chessops/fen";
import { parseComment, parsePgn, startingPosition } from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import { fenKey, standardUci } from "../../chess/notation.ts";
import type { Color, FixturePly } from "../../core/index.ts";

const SECOND_MS = 1000;

/** The `plies` columns the PGN alone determines (the same shape as a fixture ply). */
export type PgnPly = FixturePly;

/**
 * What became of a game's PGN:
 * - `plies`: read; a game with no moves gives an empty list;
 * - `unreadable`: no game in the text, an invalid starting position, or an illegal move.
 */
export type PgnOutcome =
  { kind: "plies"; plies: PgnPly[] } | { kind: "unreadable"; reason: string };

/**
 * Reads the main line of the first game in `pgn`. `clockMsAfter` is the mover's `[%clk]` after
 * the move, rounded to the millisecond; `clockKnown` is true on every ply when any move has a
 * clock comment (spec 6.4).
 */
export function readPgn(pgn: string): PgnOutcome {
  const game = parsePgn(pgn)[0];
  if (!game) return { kind: "unreadable", reason: "no game in the PGN" };
  const start = startingPosition(game.headers);
  if (start.isErr) return { kind: "unreadable", reason: "invalid starting position" };
  const pos = start.value;

  const nodes = [...game.moves.mainlineNodes()];
  const clocks = nodes.map((node) =>
    (node.data.comments ?? []).map((c) => parseComment(c).clock).find((c) => c !== undefined),
  );
  const clockKnown = clocks.some((c) => c !== undefined);

  const plies: PgnPly[] = [];
  for (const [index, node] of nodes.entries()) {
    const side: Color = pos.turn;
    const fenBefore = makeFen(pos.toSetup());
    const move = parseSan(pos, node.data.san);
    if (!move) {
      return { kind: "unreadable", reason: `illegal move ${node.data.san} at ply ${index + 1}` };
    }
    const uci = standardUci(makeUci(move), fenBefore);
    const san = makeSanAndPlay(pos, move);
    const clock = clocks[index];
    plies.push({
      fenBefore,
      fenAfter: makeFen(pos.toSetup()),
      fenKeyBefore: fenKey(fenBefore),
      san,
      uci,
      side,
      clockMsAfter: clock === undefined ? null : Math.round(clock * SECOND_MS),
      clockKnown,
    });
  }
  return { kind: "plies", plies };
}
