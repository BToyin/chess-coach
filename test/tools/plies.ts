/**
 * Ply generator (M0-05 AC3): turns an anonymised PGN into the `FixturePly` list with the
 * chess library chosen in M0-02 (chessops). M1-03's ingest must produce the same plies.
 */

import { makeFen } from "chessops/fen";
import { parseComment, parsePgn, startingPosition } from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import type { Color, FixtureGame, FixturePly } from "../../src/core/index.ts";

/**
 * `fen_key` (spec 5): the first four FEN fields. chessops writes castling rights in KQkq
 * order and writes the en-passant square only when an en-passant capture is legal, which
 * are the two normalisations the spec asks for.
 */
export function fenKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

export function pliesFromPgn(pgn: string): FixturePly[] {
  const game = parsePgn(pgn)[0];
  if (!game) throw new Error("No game in the PGN");
  const pos = startingPosition(game.headers).unwrap();

  const nodes = [...game.moves.mainlineNodes()];
  const clocks = nodes.map((node) =>
    (node.data.comments ?? []).map((c) => parseComment(c).clock).find((c) => c !== undefined),
  );
  const clockKnown = clocks.some((c) => c !== undefined);

  return nodes.map((node, index) => {
    const side: Color = pos.turn;
    const fenBefore = makeFen(pos.toSetup());
    const move = parseSan(pos, node.data.san);
    if (!move) throw new Error(`Illegal move ${node.data.san} at ply ${index + 1}`);
    const uci = makeUci(move);
    const san = makeSanAndPlay(pos, move);
    const clock = clocks[index];
    return {
      fenBefore,
      fenAfter: makeFen(pos.toSetup()),
      fenKeyBefore: fenKey(fenBefore),
      san,
      uci,
      side,
      clockMsAfter: clock === undefined ? null : Math.round(clock * 1000),
      clockKnown,
    };
  });
}

export function fixtureFromPgn(name: string, description: string, pgn: string): FixtureGame {
  const white = /^\[White "([^"]*)"\]/m.exec(pgn)?.[1];
  const myColor: Color = white === "Me" ? "white" : "black";
  return { name, description, myColor, pgn, plies: pliesFromPgn(pgn) };
}
