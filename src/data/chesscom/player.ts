/**
 * Player lookup: `GET /pub/player/{username}` (chess.com Published-Data API, "Player
 * Profile"). Used by `coach init` to check the username exists.
 */

import { z } from "zod";
import { ChessComNotFoundError, ChessComUnavailableError } from "../../core/index.ts";
import { CHESSCOM_API_BASE, type ChessComClient } from "./http.ts";

/**
 * The username as chess.com URLs need it: trimmed and lowercased (spec 5). Every chess.com
 * URL built from the config username goes through this.
 */
export function apiUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function playerUrl(username: string): string {
  return `${CHESSCOM_API_BASE}/player/${encodeURIComponent(apiUsername(username))}`;
}

/** The fields of the profile the coach uses; chess.com sends more, which are ignored. */
const playerSchema = z.object({
  username: z.string(),
  player_id: z.number(),
});

export type ChessComPlayer = z.infer<typeof playerSchema>;

/**
 * `duringInit` makes the not-found fix say to check the username, not the config file, which
 * `coach init` hasn't written yet (spec 15, question 12).
 *
 * @throws ChessComNotFoundError if chess.com has no such player (404 or 410).
 * @throws ChessComUnavailableError on any other non-200 answer or an unreadable body.
 */
export async function fetchPlayer(
  client: ChessComClient,
  username: string,
  { duringInit = false }: { duringInit?: boolean } = {},
): Promise<ChessComPlayer> {
  const response = await client.get(playerUrl(username));
  if (response.status === 404 || response.status === 410) {
    const detail = `no player named "${username.trim()}"`;
    throw new ChessComNotFoundError("player", detail, { duringInit });
  }
  if (response.status !== 200) throw new ChessComUnavailableError(response.status);
  try {
    return playerSchema.parse(JSON.parse(response.body));
  } catch (error) {
    throw new ChessComUnavailableError(response.status, { cause: error });
  }
}
