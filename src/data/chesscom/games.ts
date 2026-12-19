/**
 * Turning one chess.com game object into a `games` row (spec 5, M1-02 AC3 and AC4).
 */

import type { Config, Game, GameResult, TimeClass } from "../../core/index.ts";
import { apiUsername } from "./player.ts";
import { chessComGameSchema, gameFilterSchema } from "./schemas.ts";

const SECOND_MS = 1000;

/**
 * Base and increment in milliseconds from a chess.com `time_control`: `"600+5"` gives
 * 600 000 and 5 000, `"600"` gives 600 000 and 0. Anything else (daily `"1/259200"`, `"-"`)
 * gives nulls.
 */
export function parseTimeControl(timeControl: string): {
  baseMs: number | null;
  incrementMs: number | null;
} {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(timeControl.trim());
  if (!match?.[1]) return { baseMs: null, incrementMs: null };
  return {
    baseMs: Number(match[1]) * SECOND_MS,
    incrementMs: Number(match[2] ?? 0) * SECOND_MS,
  };
}

/** The value of a PGN tag pair such as `[Result "1-0"]`, or null if the tag is missing. */
export function pgnTag(pgn: string, tag: string): string | null {
  return new RegExp(`^\\[${tag} "([^"]*)"\\]`, "m").exec(pgn)?.[1] ?? null;
}

function isResult(value: string | null): value is GameResult {
  return value === "1-0" || value === "0-1" || value === "1/2-1/2";
}

/**
 * What became of one game in a month's archive:
 * - `game`: stored;
 * - `excluded`: not standard chess, or not in the configured time classes (spec 5);
 * - `unreadable`: a game that should be stored but can't be: a required field is missing,
 *   the PGN has no `1-0` / `0-1` / `1/2-1/2` result, or neither player is the owner.
 */
export type GameOutcome =
  { kind: "game"; game: Game } | { kind: "excluded" } | { kind: "unreadable"; reason: string };

/** Converts one chess.com game object. `fetchedAt` is the time its month was fetched. */
export function toGame(
  raw: unknown,
  config: Pick<Config, "username" | "timeClasses">,
  fetchedAt: number,
): GameOutcome {
  const filter = gameFilterSchema.safeParse(raw);
  if (!filter.success) return { kind: "unreadable", reason: "no rules or time_class" };
  const { rules, time_class } = filter.data;
  if (rules !== "chess" || !config.timeClasses.includes(time_class as TimeClass)) {
    return { kind: "excluded" };
  }

  const parsed = chessComGameSchema.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") || "(game)";
    return { kind: "unreadable", reason: `field ${field} is missing or invalid` };
  }
  const g = parsed.data;

  const result = pgnTag(g.pgn, "Result");
  if (!isResult(result)) return { kind: "unreadable", reason: "PGN has no final result" };

  const me = apiUsername(config.username);
  const isWhite = apiUsername(g.white.username) === me;
  const isBlack = apiUsername(g.black.username) === me;
  if (isWhite === isBlack) return { kind: "unreadable", reason: "the owner is not one player" };
  const mine = isWhite ? g.white : g.black;
  const theirs = isWhite ? g.black : g.white;

  const { baseMs, incrementMs } = parseTimeControl(g.time_control);
  return {
    kind: "game",
    game: {
      id: g.uuid,
      url: g.url,
      endTime: g.end_time * SECOND_MS,
      timeClass: g.time_class,
      timeControl: g.time_control,
      baseMs,
      incrementMs,
      rules: g.rules,
      myColor: isWhite ? "white" : "black",
      myRating: mine.rating ?? null,
      oppRating: theirs.rating ?? null,
      result,
      termination: pgnTag(g.pgn, "Termination") ?? "",
      pgn: g.pgn,
      fetchedAt,
    },
  };
}
