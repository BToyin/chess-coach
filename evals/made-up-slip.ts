/**
 * The overlooked reply of a made-up slip and the piece it wins (spec 6.5), found by the habit check itself: the
 * position goes into an empty database as a game of one move, a blunder. So a change to that rule
 * changes what `pnpm eval:habits` sees.
 */

import { makeFen } from "chessops/fen";
import { sanOf } from "../src/analysis/san.ts";
import { fenKey } from "../src/chess/notation.ts";
import type { Color, Facts, Fen, HabitSlip, Uci } from "../src/core/index.ts";
import { migrate, openDatabase } from "../src/db/index.ts";
import { insertBlunders } from "../src/db/repos/blunders.ts";
import { insertNewGames } from "../src/db/repos/games.ts";
import { insertMoveEvals } from "../src/db/repos/move-evals.ts";
import { insertPlies } from "../src/db/repos/plies.ts";
import { gameHabits } from "../src/patterns/index.ts";
import { play, position } from "./words.ts";

const gameId = "made-up";

export function madeUpSlip(fen: Fen, move: Uci, best: Uci, reply: Uci): HabitSlip {
  const before = position(fen);
  const side: Color = before.turn;
  const ply = before.fullmoves * 2 - (side === "white" ? 1 : 0);
  const fenAfter = makeFen(play(before, move).toSetup());
  const [san, bestSan, replySan] = [sanOf(fen, move), sanOf(fen, best), sanOf(fenAfter, reply)];
  // Only the position, the move and the reply matter here; the other values are fillers.
  const numbers = { winBefore: 50, winAfter: 0, drop: 50 };
  const clock = {
    clockMs: null,
    timeSpentMs: null,
    timeBucket: "unknown",
    fastMove: null,
  } as const;
  const tags = { pattern: "unclassified", subPattern: null, phase: "opening" } as const;
  const facts: Facts = {
    ...tags,
    ...numbers,
    ...clock,
    move: { san, from: move.slice(0, 2), to: move.slice(2, 4), piece: "pawn" },
    bestSan,
    refutationSan: [replySan],
    materialLost: 0,
    attacked: null,
    attacker: null,
    themeReminder: "",
  };

  const db = openDatabase(":memory:");
  try {
    migrate(db);
    insertNewGames(db, [
      {
        id: gameId,
        url: "",
        endTime: 0,
        timeClass: "rapid",
        timeControl: "-",
        baseMs: null,
        incrementMs: null,
        rules: "chess",
        myColor: side,
        myRating: null,
        oppRating: null,
        result: "1/2-1/2",
        termination: "",
        pgn: "",
        fetchedAt: 0,
      },
    ]);
    insertPlies(db, [
      {
        gameId,
        ply,
        fenBefore: fen,
        fenAfter,
        fenKeyBefore: fenKey(fen),
        san,
        uci: move,
        side,
        clockMsAfter: null,
        clockKnown: false,
        timeSpentMs: null,
        timeSpentApprox: false,
        isMine: true,
      },
    ]);
    insertMoveEvals(db, [{ gameId, ply, ...numbers, bestUci: best, bestSan, pass: 2 }]);
    insertBlunders(db, [
      {
        gameId,
        ply,
        ...tags,
        ...clock,
        drop: numbers.drop,
        secondaryPatterns: [],
        pieceMoved: "pawn",
        pieceLost: null,
        materialLost: 0,
        facts,
        classifierVersion: 0,
      },
    ]);
    const slip = gameHabits(db, gameId)?.results.look_at_reply.slips[0];
    if (!slip) throw new Error(`${replySan} after ${san} is no check or capture`);
    return slip;
  } finally {
    db.close();
  }
}
