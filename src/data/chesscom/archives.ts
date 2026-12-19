/**
 * Archive sync (spec 2.1 S2, 5, 12; M1-02): the archive list, then each month that is not
 * complete, with conditional requests. Every request goes through `ChessComClient`.
 */

import type { Database } from "better-sqlite3";
import {
  type Archive,
  ChessComNotFoundError,
  ChessComUnavailableError,
  type Config,
  type Game,
} from "../../core/index.ts";
import { getArchive, saveArchive } from "../../db/repos/archives.ts";
import { insertNewGames } from "../../db/repos/games.ts";
import { toGame } from "./games.ts";
import type { ChessComClient } from "./http.ts";
import { playerUrl } from "./player.ts";
import { archiveListSchema, monthSchema } from "./schemas.ts";

/** `GET /pub/player/{username}/games/archives`, with the username trimmed and lowercased. */
export function archiveListUrl(username: string): string {
  return `${playerUrl(username)}/games/archives`;
}

/**
 * How long after midnight UTC a month counts as ended. chess.com files games by a US time
 * zone, not UTC (a game that ended at 05:14 UTC on 1 January is in December's archive), so
 * a month is treated as ended once it has ended everywhere: in UTC−12, 12 hours after
 * midnight UTC. Fetching earlier could mark a month complete that still gains games.
 */
export const MONTH_END_MARGIN_MS = 12 * 60 * 60 * 1000;

/** `YYYY-MM` from an archive URL ending in `/YYYY/MM`, or null. */
export function archiveMonth(url: string): string | null {
  const match = /\/(\d{4})\/(\d{2})\/?$/.exec(url);
  return match ? `${match[1]}-${match[2]}` : null;
}

/** When the archive's month has ended everywhere, in epoch ms; null if the URL has no month. */
export function monthEndMs(url: string): number | null {
  const month = archiveMonth(url);
  if (!month) return null;
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  // Date.UTC takes a 0-based month, so passing the 1-based number gives the next month.
  return Date.UTC(year, monthNumber, 1) + MONTH_END_MARGIN_MS;
}

/** Spec 5: complete once the month is in the past and was fetched after it ended. */
export function isMonthComplete(url: string, fetchedAt: number): boolean {
  const end = monthEndMs(url);
  return end !== null && fetchedAt >= end;
}

/** The archive URLs for a player, oldest first as chess.com lists them. */
export async function fetchArchiveList(
  client: ChessComClient,
  username: string,
): Promise<string[]> {
  const response = await client.get(archiveListUrl(username));
  if (response.status === 404 || response.status === 410) {
    throw new ChessComNotFoundError("player", `no game archives for "${username.trim()}"`);
  }
  if (response.status !== 200) throw new ChessComUnavailableError(response.status);
  try {
    return archiveListSchema.parse(JSON.parse(response.body)).archives;
  } catch (error) {
    throw new ChessComUnavailableError(response.status, { cause: error });
  }
}

/** The conditional-request headers for a stored archive (AC2). */
export function conditionalHeaders(stored: Archive | null): Record<string, string> {
  const headers: Record<string, string> = {};
  if (stored?.etag) headers["If-None-Match"] = stored.etag;
  if (stored?.lastModified) headers["If-Modified-Since"] = stored.lastModified;
  return headers;
}

export interface MonthResult {
  url: string;
  /** `YYYY-MM`, or the URL if it has no month. */
  month: string;
  /** False on a 304: no games were stored (a 304 after the month ended only marks it complete). */
  modified: boolean;
  newGames: number;
  /** Games that should have been stored but couldn't be read (see `toGame`). */
  unreadable: number;
  complete: boolean;
}

export interface SyncResult {
  months: MonthResult[];
  /** Complete months in the archive list, which were not requested. */
  completeSkipped: number;
  newGames: number;
}

export interface SyncOptions {
  db: Database;
  client: ChessComClient;
  config: Pick<Config, "username" | "timeClasses">;
  now: () => number;
  /** Called after each month is stored, so progress survives a later error. */
  onMonth?: (month: MonthResult) => void;
}

async function syncMonth(options: SyncOptions, url: string, stored: Archive | null) {
  const month = archiveMonth(url) ?? url;
  const response = await options.client.get(url, conditionalHeaders(stored));
  if (response.status === 304) {
    // A 304 after the month ended proves the stored copy is final: mark the month complete
    // (owner's decision, M1-11). Before the month ends, nothing is stored or changed.
    const fetchedAt = options.now();
    if (stored && !stored.isComplete && isMonthComplete(url, fetchedAt)) {
      saveArchive(options.db, { ...stored, fetchedAt, isComplete: true });
      return { url, month, modified: false, newGames: 0, unreadable: 0, complete: true };
    }
    const complete = stored?.isComplete ?? false;
    return { url, month, modified: false, newGames: 0, unreadable: 0, complete };
  }
  if (response.status !== 200) throw new ChessComUnavailableError(response.status);

  let rawGames: unknown[];
  try {
    rawGames = monthSchema.parse(JSON.parse(response.body)).games;
  } catch (error) {
    throw new ChessComUnavailableError(response.status, { cause: error });
  }
  const fetchedAt = options.now();
  const games: Game[] = [];
  let unreadable = 0;
  for (const raw of rawGames) {
    const outcome = toGame(raw, options.config, fetchedAt);
    if (outcome.kind === "game") games.push(outcome.game);
    if (outcome.kind === "unreadable") unreadable++;
  }
  const archive: Archive = {
    url,
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
    fetchedAt,
    isComplete: isMonthComplete(url, fetchedAt),
  };
  const newGames = options.db.transaction(() => {
    const inserted = insertNewGames(options.db, games);
    saveArchive(options.db, archive);
    return inserted;
  })();
  return { url, month, modified: true, newGames, unreadable, complete: archive.isComplete };
}

/**
 * Syncs every month that is not complete. Each month's games and archive row are stored in
 * one transaction, so an error part-way keeps every month stored before it.
 *
 * @throws ChessComUnavailableError on a network error, a timeout, a 5xx or an unreadable body.
 * @throws ChessComRateLimitedError if chess.com keeps answering 429.
 * @throws ChessComNotFoundError if chess.com has no archives for the username.
 */
export async function syncArchives(options: SyncOptions): Promise<SyncResult> {
  const urls = await fetchArchiveList(options.client, options.config.username);
  const result: SyncResult = { months: [], completeSkipped: 0, newGames: 0 };
  for (const url of urls) {
    const stored = getArchive(options.db, url);
    if (stored?.isComplete) {
      result.completeSkipped++;
      continue;
    }
    const month = await syncMonth(options, url, stored);
    result.months.push(month);
    result.newGames += month.newGames;
    options.onMonth?.(month);
  }
  return result;
}
