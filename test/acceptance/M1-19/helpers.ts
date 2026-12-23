/**
 * Shared set-up for the M1-19 acceptance tests: `coach analyze` with the download, against a
 * fake chess.com (the recorded archives of `test/fixtures/chesscom/`, via M1-02's helpers) and
 * a fake engine. No network, no Stockfish.
 *
 * The recorded archive games are not the fixture games, so the replay engine has no recordings
 * for them. The fake engine answers every position with an even score (0 centipawns) and the
 * first legal move, so no move loses anything and no blunder is found.
 */

import type { Database } from "better-sqlite3";
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeUci } from "chessops/util";
import type { AnalyzeDeps, ClosableEvaluator } from "../../../src/cli/commands/analyze.ts";
import { downloadNewGames } from "../../../src/cli/commands/sync.ts";
import type { SearchRequest, SearchResult } from "../../../src/engine/index.ts";
import { reportGameById } from "../../../src/report/last.ts";
import { gameLine } from "../../../src/report/words.ts";
import { type Answer, DEC, LIST_URL, NOV, NOW, recordedGames } from "../M1-02/helpers.ts";

export const NOV_HEADERS = { ETag: 'W/"nov-1"' };
export const DEC_HEADERS = { ETag: 'W/"dec-1"' };

export const nov = (games = recordedGames("2026-11")): Answer => ({
  body: { games },
  headers: NOV_HEADERS,
});
export const dec = (games = recordedGames("2026-12")): Answer => ({
  body: { games },
  headers: DEC_HEADERS,
});

/** The archive list (November and December), with these answers for each URL. */
export function archive(
  answers: { list?: Answer | Answer[]; nov?: Answer | Answer[]; dec?: Answer | Answer[] } = {},
): Map<string, Answer | Answer[]> {
  return new Map<string, Answer | Answer[]>([
    [LIST_URL, answers.list ?? { body: { archives: [NOV, DEC] } }],
    [NOV, answers.nov ?? nov()],
    [DEC, answers.dec ?? dec()],
  ]);
}

/** The first legal move of a position, as UCI; null if there is none. */
function firstLegalMove(fen: string): { uci: string | null; check: boolean } {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  for (const [from, dests] of pos.allDests()) {
    const piece = pos.board.get(from);
    for (const to of dests) {
      // Skip castling (the king moving two files or onto its rook); any other move will do.
      if (piece?.role === "king" && Math.abs((from % 8) - (to % 8)) > 1) continue;
      if (piece?.role === "king" && pos.board.get(to)?.color === piece.color) continue;
      const lastRank = to >> 3 === 0 || to >> 3 === 7;
      const promotion = piece?.role === "pawn" && lastRank ? "queen" : undefined;
      return { uci: makeUci(promotion ? { from, to, promotion } : { from, to }), check: false };
    }
  }
  return { uci: null, check: pos.isCheck() };
}

/** A fake engine: every position is even. Counts how often it is started and searched. */
export function fakeEngine() {
  const stats = { opened: 0, searches: 0, closed: 0 };
  const engine: ClosableEvaluator = {
    idName: "Fake 1",
    size: 1,
    search: async (request: SearchRequest): Promise<SearchResult> => {
      stats.searches++;
      const { uci, check } = firstLegalMove(request.fen);
      const line = {
        multipv: 1,
        cp: uci === null && check ? null : 0,
        mate: uci === null && check ? 0 : null,
        depth: 1,
        nodes: request.nodes,
        pvUci: uci === null ? [] : [uci],
      };
      return { bestUci: uci, lines: [line] };
    },
    close: async () => {
      stats.closed++;
    },
  };
  const openEngine = async () => {
    stats.opened++;
    return engine;
  };
  return { stats, openEngine };
}

/** One entry per call to `out`, `err` or `progress`, in the order they were made. */
export type Printed = { to: "out" | "err" | "progress"; line: string | null };

/**
 * `coach analyze`'s deps with the download from this fake `fetch`, the fake engine and the
 * clock at `NOW`. `progress` is passed only when asked for, as in a terminal.
 */
export function analyzeDeps(
  home: string,
  fetchFn: typeof fetch,
  options: { progress?: boolean; download?: boolean } = {},
) {
  const printed: Printed[] = [];
  const sleeps: number[] = [];
  const engine = fakeEngine();
  const deps: AnalyzeDeps = {
    home,
    out: (line) => printed.push({ to: "out", line }),
    err: (line) => printed.push({ to: "err", line }),
    ...(options.progress ? { progress: (line) => printed.push({ to: "progress", line }) } : {}),
    openEngine: engine.openEngine,
    timeZone: "UTC",
    ...(options.download === false
      ? {}
      : {
          download: () =>
            downloadNewGames({
              home,
              fetch: fetchFn,
              sleep: async (ms) => {
                sleeps.push(ms);
              },
              now: () => NOW,
            }),
        }),
  };
  const lines = (to: "out" | "err") =>
    printed.filter((p) => p.to === to).map((p) => p.line as string);
  return {
    deps,
    printed,
    sleeps,
    engine: engine.stats,
    out: () => lines("out"),
    err: () => lines("err"),
  };
}

/** Every stored game and ply, for comparing two databases. */
export function dump(db: Database): { games: unknown[]; plies: unknown[]; archives: unknown[] } {
  return {
    games: db.prepare("SELECT * FROM games ORDER BY id").all(),
    plies: db.prepare("SELECT * FROM plies ORDER BY game_id, ply").all(),
    archives: db.prepare("SELECT * FROM archives ORDER BY url").all(),
  };
}

/** Every stored game's name as `coach analyze` prints it (UTC), newest first. */
export function namesNewestFirst(db: Database): string[] {
  return db
    .prepare<[], { id: string }>("SELECT id FROM games ORDER BY end_time DESC, id DESC")
    .all()
    .map((row) => {
      const game = reportGameById(db, row.id);
      if (!game) throw new Error(`No game ${row.id}`);
      return gameLine(game, "UTC");
    });
}
