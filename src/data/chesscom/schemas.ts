/**
 * zod schemas for the chess.com game archive endpoints (spec 3.2: chess.com JSON is
 * validated at the boundary). Only the fields the coach uses are listed; the rest are dropped.
 *
 * - `GET /pub/player/{username}/games/archives` → `{ archives: [url, …] }`, oldest first.
 * - `GET /pub/player/{username}/games/{YYYY}/{MM}` → `{ games: [game, …] }`.
 */

import { z } from "zod";

export const archiveListSchema = z.object({
  archives: z.array(z.string().min(1)),
});

/** A month's body. Games are checked one by one, so one odd game can't sink the month. */
export const monthSchema = z.object({
  games: z.array(z.unknown()),
});

/** Just enough of a game to decide whether it is stored (spec 5: standard, configured classes). */
export const gameFilterSchema = z.object({
  rules: z.string(),
  time_class: z.string(),
});

const playerSchema = z.object({
  username: z.string().min(1),
  rating: z.number().int().optional(),
});

/** A game the coach stores. */
export const chessComGameSchema = z.object({
  uuid: z.string().min(1),
  url: z.string().min(1),
  pgn: z.string().min(1),
  time_control: z.string(),
  /** Unix seconds. */
  end_time: z.number().int().nonnegative(),
  time_class: z.enum(["bullet", "blitz", "rapid", "daily"]),
  rules: z.string(),
  white: playerSchema,
  black: playerSchema,
});

export type ChessComGame = z.infer<typeof chessComGameSchema>;
