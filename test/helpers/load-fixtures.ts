/**
 * Fixture loader (spec 8.4, M0-04). Puts `FixtureGame` files into the `games` and `plies`
 * tables, so engine-lane tests (M1 lane B) can run without the PGN ingest from lane A.
 *
 * It fills only what a fixture determines. Columns that come from chess.com or from lane A's
 * clock rules get fixed values: `id` and `url` are `fixture:<name>`, `end_time` is the fixture's
 * dummy `endTime` (else 0), `fetched_at` is 0, ratings are
 * null, and `time_spent_ms` is null (unknown, spec 6.4).
 */

import { readFileSync } from "node:fs";
import type { Database } from "better-sqlite3";
import { z } from "zod";
import type { FixtureGame, GameResult, TimeClass } from "../../src/core/index.ts";

const color = z.enum(["white", "black"]);

const fixtureGameSchema = z.object({
  name: z.string().regex(/^[a-z0-9-]+$/),
  description: z.string().min(1),
  myColor: color,
  endTime: z.number().int().nonnegative().optional(),
  pgn: z.string().min(1),
  plies: z
    .array(
      z.object({
        fenBefore: z.string().min(1),
        fenAfter: z.string().min(1),
        fenKeyBefore: z.string().min(1),
        san: z.string().min(1),
        uci: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/),
        side: color,
        clockMsAfter: z.number().int().nonnegative().nullable(),
        clockKnown: z.boolean(),
      }),
    )
    .min(1),
}) satisfies z.ZodType<FixtureGame>;

export function readFixture(path: string): FixtureGame {
  const parsed = fixtureGameSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!parsed.success) throw new Error(`Invalid fixture ${path}: ${parsed.error.message}`);
  return parsed.data;
}

function pgnTag(pgn: string, tag: string): string | null {
  return new RegExp(`^\\[${tag} "([^"]*)"\\]`, "m").exec(pgn)?.[1] ?? null;
}

/** "600+5" → 600 000 and 5 000 ms; anything else (e.g. daily "1/259200") → nulls. */
export function parseTimeControl(timeControl: string): {
  baseMs: number | null;
  incrementMs: number | null;
} {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(timeControl);
  if (!match?.[1]) return { baseMs: null, incrementMs: null };
  return { baseMs: Number(match[1]) * 1000, incrementMs: Number(match[2] ?? 0) * 1000 };
}

/** chess.com's split: estimated duration base + 40 × increment, under 3 min bullet, under 10 blitz. */
export function timeClassOf(timeControl: string): TimeClass {
  if (timeControl.includes("/")) return "daily";
  const { baseMs, incrementMs } = parseTimeControl(timeControl);
  if (baseMs === null || incrementMs === null) return "rapid";
  const estimateMs = baseMs + 40 * incrementMs;
  if (estimateMs < 180_000) return "bullet";
  if (estimateMs < 600_000) return "blitz";
  return "rapid";
}

function toRow(fixture: FixtureGame) {
  const timeControl = pgnTag(fixture.pgn, "TimeControl") ?? "-";
  const result = pgnTag(fixture.pgn, "Result");
  if (result !== "1-0" && result !== "0-1" && result !== "1/2-1/2") {
    throw new Error(`Fixture ${fixture.name}: PGN Result tag must be 1-0, 0-1 or 1/2-1/2`);
  }
  const { baseMs, incrementMs } = parseTimeControl(timeControl);
  const id = `fixture:${fixture.name}`;
  return {
    id,
    url: id,
    end_time: fixture.endTime ?? 0,
    time_class: timeClassOf(timeControl),
    time_control: timeControl,
    base_ms: baseMs,
    increment_ms: incrementMs,
    rules: "chess",
    my_color: fixture.myColor,
    my_rating: null,
    opp_rating: null,
    result: result satisfies GameResult,
    termination: pgnTag(fixture.pgn, "Termination") ?? "",
    pgn: fixture.pgn,
    fetched_at: 0,
  };
}

/**
 * Loads fixture files into `games` and `plies` in one transaction. Returns the game ids.
 * Loading a fixture whose game is already in the database is an error.
 */
export function loadFixtures(db: Database, paths: readonly string[]): string[] {
  const fixtures = paths.map(readFixture);

  const insertGame = db.prepare(`INSERT INTO games (
      id, url, end_time, time_class, time_control, base_ms, increment_ms, rules, my_color,
      my_rating, opp_rating, result, termination, pgn, fetched_at
    ) VALUES (
      @id, @url, @end_time, @time_class, @time_control, @base_ms, @increment_ms, @rules, @my_color,
      @my_rating, @opp_rating, @result, @termination, @pgn, @fetched_at
    )`);
  const insertPly = db.prepare(`INSERT INTO plies (
      game_id, ply, fen_before, fen_after, fen_key_before, san, uci, side, clock_ms_after,
      clock_known, time_spent_ms, time_spent_approx, is_mine
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?)`);

  return db.transaction(() =>
    fixtures.map((fixture) => {
      const game = toRow(fixture);
      insertGame.run(game);
      fixture.plies.forEach((p, index) => {
        insertPly.run(
          game.id,
          index + 1,
          p.fenBefore,
          p.fenAfter,
          p.fenKeyBefore,
          p.san,
          p.uci,
          p.side,
          p.clockMsAfter,
          p.clockKnown ? 1 : 0,
          p.side === fixture.myColor ? 1 : 0,
        );
      });
      return game.id;
    }),
  )();
}
