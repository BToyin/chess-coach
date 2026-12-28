/**
 * `coach sync` (spec 2.1 S2, M1-02): downloads the owner's finished games from the chess.com
 * public API into the database, politely and incrementally, then stores each game's moves
 * as `plies` (M1-03).
 */

import { homedir } from "node:os";
import type { Command } from "commander";
import { configPath, loadConfig } from "../../config/index.ts";
import { CHESSCOM_RETRY_AFTER_MAX_MS, CoachError } from "../../core/index.ts";
import { type MonthResult, type SyncResult, syncArchives } from "../../data/chesscom/archives.ts";
import { ChessComClient } from "../../data/chesscom/http.ts";
import { type IngestResult, ingestPending, type UnreadableGame } from "../../data/ingest/ingest.ts";
import { openMigratedDatabase, resolveDbPath } from "../../db/index.ts";

export interface SyncCommandOptions {
  verbose?: boolean;
}

export interface SyncDeps {
  home: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  out: (line: string) => void;
  err: (line: string) => void;
}

function games(n: number): string {
  return `${n} new game${n === 1 ? "" : "s"}`;
}

export function monthLine(month: MonthResult): string {
  if (!month.modified) return `${month.month}: unchanged`;
  const unreadable =
    month.unreadable > 0
      ? ` (${month.unreadable} unreadable game${month.unreadable === 1 ? "" : "s"} skipped)`
      : "";
  return `${month.month}: ${games(month.newGames)}${unreadable}`;
}

/** The line for a game whose PGN can't be read; it is tried again next run. */
export function skippedLine(game: UnreadableGame): string {
  return `Game ${game.gameId} skipped: its PGN can't be read (${game.reason}).`;
}

/** Wraps `fetch` so each HTTP request the client sends is logged, with its status. */
function loggingFetch(base: typeof fetch, log: (line: string) => void): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = Object.keys(init?.headers ?? {}).filter((h) => h.startsWith("If-"));
    const line = `GET ${String(input)}${headers.length ? ` (${headers.join(", ")})` : ""}`;
    try {
      const response = await base(input, init);
      log(`${line} -> ${response.status}`);
      return response;
    } catch (error) {
      log(`${line} -> failed`);
      throw error;
    }
  }) as typeof fetch;
}

/**
 * Runs `coach sync`, printing a line per month fetched and the total.
 *
 * @throws a `CoachError` for config, chess.com or database errors; months printed before
 *   the error are stored.
 */
export async function runSync(
  options: SyncCommandOptions,
  deps: SyncDeps,
): Promise<SyncResult & { ingest: IngestResult }> {
  const config = loadConfig(configPath(deps.home));
  const baseFetch = deps.fetch ?? globalThis.fetch;
  const client = new ChessComClient({
    fetch: options.verbose ? loggingFetch(baseFetch, deps.err) : baseFetch,
    ...(deps.sleep ? { sleep: deps.sleep } : {}),
    userAgentContact: config.userAgentContact,
  });
  const db = openMigratedDatabase({ dbPath: resolveDbPath(config.dbPath, deps.home) });
  try {
    let result: SyncResult;
    let ingest: IngestResult;
    try {
      result = await syncArchives({
        db,
        client,
        config,
        now: deps.now ?? Date.now,
        onMonth: (month) => deps.out(monthLine(month)),
      });
    } finally {
      // Every stored game without plies, also when the sync stopped part-way (M1-03 AC6).
      ingest = ingestPending(db);
      for (const game of ingest.unreadable) deps.out(skippedLine(game));
    }
    const skipped = result.completeSkipped;
    const note =
      skipped > 0 ? ` (${skipped} complete month${skipped === 1 ? "" : "s"} skipped)` : "";
    deps.out(`Total: ${games(result.newGames)}${note}.`);
    return { ...result, ingest };
  } finally {
    db.close();
  }
}

/** What the download before `coach analyze` found (M1-19). */
export interface DownloadSummary {
  newGames: number;
  /** Games skipped because their data or their PGN can't be read; never named by id. */
  unreadable: number;
}

export type DownloadDeps = Pick<SyncDeps, "home" | "fetch" | "sleep" | "now">;

/**
 * The download `coach analyze` runs first (M1-19): `coach sync` exactly (the same requests,
 * conditional headers and skipped complete months), with its lines dropped, so analyze can
 * print one line from the counts instead.
 *
 * @throws the `CoachError`s of `runSync`; games stored before the error are kept, moves too.
 */
export async function downloadNewGames(deps: DownloadDeps): Promise<DownloadSummary> {
  const result = await runSync({}, { ...deps, out: () => {}, err: () => {} });
  const badData = result.months.reduce((n, month) => n + month.unreadable, 0);
  return { newGames: result.newGames, unreadable: badData + result.ingest.unreadable.length };
}

/** Runs `coach sync` and prints any error with its fix. Returns the exit code. */
export async function syncCommand(options: SyncCommandOptions, deps: SyncDeps): Promise<number> {
  try {
    await runSync(options, deps);
    return 0;
  } catch (error) {
    if (!(error instanceof CoachError)) throw error;
    deps.err(`Error: ${error.message}`);
    deps.err(`Fix: ${error.fix}`);
    return 1;
  }
}

export function configure(command: Command): void {
  command
    .option("-v, --verbose", "log each HTTP request and its status")
    .addHelpText(
      "after",
      `
Downloads your finished games from the chess.com public API. Only standard chess games in
the time classes listed in ~/.chess-coach/config.json are stored (rapid by default).

Each run asks only for months that are not complete, with conditional requests, so
unchanged months cost one small request and complete months none. Requests go one at a
time, and a "too many requests" answer is retried after a pause. If chess.com asks for a
wait of more than ${CHESSCOM_RETRY_AFTER_MAX_MS / 60_000} minutes, the command stops instead of waiting. Prints how many
new games were stored per month and in total. If chess.com can't be reached, games already
stored are kept; run the command again later.

Each stored game's moves are then saved with their positions and clock times (and the
time you spent on each of your moves), ready for "coach analyze". This also covers games
stored by an earlier run that have no moves saved yet. A game whose PGN can't be read is
reported by its id and skipped; the rest are saved, and it is tried again next run.

"coach analyze" runs this same download first, unless you give it --no-sync.`,
    )
    .action(async (options: SyncCommandOptions) => {
      process.exitCode = await syncCommand(options, {
        home: homedir(),
        out: (line) => process.stdout.write(`${line}\n`),
        err: (line) => process.stderr.write(`${line}\n`),
      });
    });
}
