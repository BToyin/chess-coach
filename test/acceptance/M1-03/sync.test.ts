/**
 * M1-03 acceptance tests AC6: `coach sync` stores plies, against the M1-02 fake chess.com
 * (injected `fetch`, no network).
 */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runSync, syncCommand } from "../../../src/cli/commands/sync.ts";
import { buildProgram } from "../../../src/cli/program.ts";
import { syncArchives } from "../../../src/data/chesscom/archives.ts";
import { ChessComClient } from "../../../src/data/chesscom/http.ts";
import { ingestGame, ingestPending, toPlies } from "../../../src/data/ingest/ingest.ts";
import { gamesWithoutPlies } from "../../../src/db/repos/plies.ts";
import {
  type Answer,
  DEC,
  deps,
  fakeChessCom,
  NOW,
  recordedGames,
  routes,
  tempHome,
  uuid,
  variant,
} from "../M1-02/helpers.ts";

const HOUR = 60 * 60 * 1000;
const nov = (games = recordedGames("2026-11")): Answer => ({
  body: { games },
  headers: { ETag: 'W/"nov-1"' },
});
const dec = (games = recordedGames("2026-12")): Answer => ({
  body: { games },
  headers: { ETag: 'W/"dec-1"' },
});

let home: string;
let cleanup: () => void;
let openDb: () => Database;

beforeEach(() => {
  ({ home, cleanup, db: openDb } = tempHome());
});
afterEach(() => cleanup());

function withDb<T>(fn: (db: Database) => T): T {
  const db = openDb();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

/** Plies stored per game id, and the number of moves in each stored game's PGN. */
function pliesPerGame() {
  return withDb((db) => {
    const games = db.prepare("SELECT id, pgn, my_color FROM games ORDER BY id").all() as {
      id: string;
      pgn: string;
    }[];
    const count = db.prepare("SELECT COUNT(*) AS n FROM plies WHERE game_id = ?");
    return games.map((g) => ({
      id: g.id,
      stored: (count.get(g.id) as { n: number }).n,
      moves: (g.pgn.match(/\{\[%clk/g) ?? []).length,
    }));
  });
}

const allPlies = () =>
  withDb((db) => db.prepare("SELECT * FROM plies ORDER BY game_id, ply").all());

describe("AC6 wired into sync", () => {
  it("stores the plies of new games in the same run", async () => {
    const server = fakeChessCom(routes(nov(), dec()));
    const result = await runSync({}, deps(home, server.fetch).deps);

    const perGame = pliesPerGame();
    expect(perGame).toHaveLength(6);
    for (const game of perGame) {
      expect(game.moves).toBeGreaterThan(0);
      expect(game.stored).toBe(game.moves);
    }
    expect(result.ingest).toEqual({
      games: 6,
      plies: perGame.reduce((sum, g) => sum + g.stored, 0),
      unreadable: [],
    });
    // The stored rows are exactly what ingest computes from each game's row.
    withDb((db) => {
      const game = db
        .prepare(
          "SELECT id, pgn, my_color AS myColor, base_ms AS baseMs, increment_ms AS incrementMs FROM games WHERE id = ?",
        )
        .get(uuid(1)) as Parameters<typeof toPlies>[0];
      const expected = toPlies(game);
      const rows = db.prepare("SELECT san, uci, is_mine FROM plies WHERE game_id = ? ORDER BY ply");
      expect(expected.kind).toBe("plies");
      if (expected.kind !== "plies") return;
      expect(rows.all(game.id)).toEqual(
        expected.plies.map((p) => ({ san: p.san, uci: p.uci, is_mine: p.isMine ? 1 : 0 })),
      );
    });
  });

  it("stores the plies of games synced before ingest existed, in the next run", async () => {
    const server = fakeChessCom(routes(nov(), dec()));
    // M1-02's sync on its own: games stored, no plies.
    const db = openDb();
    try {
      await syncArchives({
        db,
        client: new ChessComClient({ fetch: server.fetch, sleep: async () => {} }),
        config: { username: "Me", timeClasses: ["rapid"] },
        now: () => NOW,
      });
    } finally {
      db.close();
    }
    expect(pliesPerGame().map((g) => g.stored)).toEqual([0, 0, 0, 0, 0, 0]);

    const { deps: d, lines } = deps(home, server.fetch, { now: () => NOW + HOUR });
    const result = await runSync({}, d);
    expect(result.newGames).toBe(0);
    expect(result.ingest.games).toBe(6);
    for (const game of pliesPerGame()) expect(game.stored).toBe(game.moves);
    expect(lines).toEqual(["2026-12: unchanged", "Total: 0 new games (1 complete month skipped)."]);
  });

  it("re-ingesting a game is a no-op", async () => {
    const server = fakeChessCom(routes(nov(), dec()), { ignoreConditional: true });
    await runSync({}, deps(home, server.fetch).deps);
    const before = allPlies();

    const again = await runSync({}, deps(home, server.fetch, { now: () => NOW + HOUR }).deps);
    expect(again.ingest).toEqual({ games: 0, plies: 0, unreadable: [] });
    expect(allPlies()).toEqual(before);

    withDb((db) => {
      expect(gamesWithoutPlies(db)).toEqual([]);
      expect(ingestPending(db)).toEqual({ games: 0, plies: 0, unreadable: [] });
      const game = db
        .prepare(
          "SELECT id, pgn, my_color AS myColor, base_ms AS baseMs, increment_ms AS incrementMs FROM games WHERE id = ?",
        )
        .get(uuid(2)) as Parameters<typeof ingestGame>[1];
      expect(ingestGame(db, game)).toEqual({ kind: "stored", plies: 0 });
    });
    expect(allPlies()).toEqual(before);
  });

  it("reports a game whose PGN won't parse by id, skips it, and stores the rest", async () => {
    const base = recordedGames("2026-11")[0] ?? {};
    const broken = variant(base, uuid(401), {
      pgn: String(base.pgn).replace("2. f3 {", "2. Qh8 {"),
    });
    const server = fakeChessCom(routes(nov([...recordedGames("2026-11"), broken]), dec([])));
    const { deps: d, lines, errors } = deps(home, server.fetch);
    expect(await syncCommand({}, d)).toBe(0);

    expect(lines).toEqual([
      "2026-11: 4 new games",
      "2026-12: 0 new games",
      `Game ${uuid(401)} skipped: its PGN can't be read (illegal move Qh8 at ply 3).`,
      "Total: 4 new games.",
    ]);
    expect(errors).toEqual([]);
    const perGame = pliesPerGame();
    expect(perGame.find((g) => g.id === uuid(401))?.stored).toBe(0);
    for (const game of perGame.filter((g) => g.id !== uuid(401))) {
      expect(game.stored).toBe(game.moves);
    }
  });

  it("stores the plies of games stored before the run stopped at an error", async () => {
    const server = fakeChessCom(routes(nov(), dec()), { fail: new Set([DEC]) });
    const { deps: d, lines } = deps(home, server.fetch);
    expect(await syncCommand({}, d)).toBe(1);
    expect(lines).toEqual(["2026-11: 3 new games"]);
    const perGame = pliesPerGame();
    expect(perGame).toHaveLength(3);
    for (const game of perGame) expect(game.stored).toBe(game.moves);
  });

  it("coach sync --help documents the ingest", async () => {
    const program = await buildProgram();
    const help = program.commands.find((c) => c.name() === "sync");
    let text = "";
    help?.configureOutput({ writeOut: (s) => (text += s) });
    help?.outputHelp();
    expect(text).toMatch(/moves are then saved with their positions and clock times/);
    expect(text).toMatch(/A game whose PGN can't be read is\s+reported by its id and skipped/);
  });
});
