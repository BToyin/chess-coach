/**
 * `coach analyze` (spec 2.1 S3, 6.1, 6.2, M1-05, M1-06, M1-14): first downloads new games from
 * chess.com as `coach sync` does (M1-19, unless `--no-sync`), then evaluates the owner's most
 * recent games not analysed yet, newest first, with Stockfish in two passes, stores the numbers for each of the owner's moves, and finds and
 * stores the owner's blunders. The work is done in `src/analysis/`; this file draws the
 * progress bar. Last, it picks and stores the habit to work on when a new one is due (spec 6.5,
 * M2-03), and prints it with its rule. `--verbose` instead prints the summary and the blunders
 * found in each game, each game named the way `coach report --last` names it (M1-17, M2-06).
 */

import { availableParallelism, homedir } from "node:os";
import { type Command, InvalidArgumentError, Option } from "commander";
import {
  type AnalysisCounts,
  type AnalysisEvent,
  analysisSettings,
  analyzeGames,
  detectionSettings,
  type Evaluator,
  type FoundBlunder,
} from "../../analysis/index.ts";
import { configPath, loadConfig } from "../../config/index.ts";
import {
  ALLOWED_MATE_MAX,
  ANALYZE_RECENT_GAMES,
  BLUNDER_DROP,
  CHESSCOM_RETRY_AFTER_MAX_MS,
  ChessComNotFoundError,
  ChessComRateLimitedError,
  ChessComUnavailableError,
  CoachError,
  ENGINE_POOL_MAX,
  MISSED_MATE_MAX,
} from "../../core/index.ts";
import { openMigratedDatabase, resolveDbPath } from "../../db/index.ts";
import { gamesToAnalyse } from "../../db/repos/move-evals.ts";
import { EnginePool, poolSize } from "../../engine/index.ts";
import { updateFocus } from "../../patterns/index.ts";
import { focusReport } from "../../report/focus.ts";
import { reportGameById } from "../../report/last.ts";
import { gameLine } from "../../report/words.ts";
import { fixFor } from "../install-hint.ts";
import { focusRuleLines } from "./report.ts";
import { type DownloadSummary, downloadNewGames } from "./sync.ts";

/** An engine the command can close; `EnginePool` fits. */
export interface ClosableEvaluator extends Evaluator {
  close(): Promise<void>;
}

export interface AnalyzeDeps {
  home: string;
  out: (line: string) => void;
  err: (line: string) => void;
  /** Redraws the progress bar; left out when stderr is not a terminal. */
  progress?: (line: string | null) => void;
  /** Starts the engine; default an `EnginePool` on `engine.path`. */
  openEngine?: (path: string, size: number) => Promise<ClosableEvaluator>;
  /** IANA time zone for the games' dates; default the system's. */
  timeZone?: string;
  /** The operating system, for the missing-engine fix; default `process.platform`. */
  platform?: NodeJS.Platform;
  /**
   * Downloads new games first, as `coach sync` does (M1-19). Left out, nothing is downloaded
   * and no request is made; the CLI passes it unless `--no-sync` is given.
   */
  download?: () => Promise<DownloadSummary>;
}

/** Which games to analyse: the `recent` most recent (default `ANALYZE_RECENT_GAMES`), or all. */
export interface AnalyzeScope {
  recent?: number;
  all?: boolean;
}

/** What `runAnalyze` looks at, and what it prints. */
export interface RunOptions extends AnalyzeScope {
  /** Print the numbers and the blunders of each game, not the focus. */
  verbose?: boolean;
}

/** The number of recent games to consider, or undefined for every game. */
export function scopeRecent(scope: AnalyzeScope = {}): number | undefined {
  return scope.all ? undefined : (scope.recent ?? ANALYZE_RECENT_GAMES);
}

/** Printed when there is nothing to do; names the window so older games aren't a surprise. */
export function nothingToAnalyse(scope: AnalyzeScope = {}): string {
  const recent = scopeRecent(scope);
  return recent === undefined
    ? "Nothing to analyse: every game is analysed already (0 engine calls)."
    : `Nothing to analyse: ${recent === 1 ? "your most recent game is" : `your ${recent} most recent games are`} analysed already (0 engine calls). Use --recent <n> or --all for older games.`;
}

export const NOTHING_TO_ANALYSE = nothingToAnalyse();

/** The progress line while the download runs (M1-19 AC3). */
export const CHECKING_LINE = "Checking chess.com for new games…";

/** After a stop on an unknown username: how to analyse what is saved (M1-19 AC5). */
export const NO_SYNC_HINT = 'To analyse the games already saved, run "coach analyze --no-sync".';

/** The one line printed after the download worked (M1-19 AC2); never a game id. */
export function checkedLine(summary: DownloadSummary): string {
  const found = summary.newGames === 0 ? "no new games" : plural(summary.newGames, "new game");
  const skipped =
    summary.unreadable > 0 ? ` (${plural(summary.unreadable, "unreadable game")} skipped)` : "";
  return `Checked chess.com: ${found}${skipped}.`;
}

/** The warning printed when the download failed but the analysis goes on (M1-19 AC4). */
export function downloadWarning(error: CoachError): string {
  return `Warning: ${error.message}; new games may be missing. Analysing the games already saved.`;
}

/** Runs the download; offline or rate-limited, warns and returns so the analysis goes on. */
async function downloadFirst(deps: AnalyzeDeps, download: () => Promise<DownloadSummary>) {
  deps.progress?.(CHECKING_LINE);
  try {
    const summary = await download();
    deps.progress?.(null);
    deps.out(checkedLine(summary));
  } catch (error) {
    deps.progress?.(null);
    const carryOn =
      error instanceof ChessComUnavailableError || error instanceof ChessComRateLimitedError;
    if (!carryOn) throw error;
    deps.err(downloadWarning(error));
  }
}

const BAR_WIDTH = 20;

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The progress bar: games done out of the total, and positions so far. */
export function progressLine(counts: AnalysisCounts, width = BAR_WIDTH): string {
  const filled = counts.games === 0 ? width : Math.floor((width * counts.gamesDone) / counts.games);
  const bar = `${"#".repeat(filled)}${".".repeat(width - filled)}`;
  return `[${bar}] ${counts.gamesDone}/${plural(counts.games, "game")}, ${plural(counts.positions, "position")}`;
}

/** The summary printed when the run is done. */
export function summaryLines(counts: AnalysisCounts): string[] {
  return [
    `Analysed ${plural(counts.gamesDone, "game")}.`,
    `Positions: ${counts.positions} (${counts.cacheHits} from the cache, ${plural(counts.engineCalls, "engine call")})`,
    `Moves checked again in depth (pass 2): ${counts.pass2Moves}`,
  ];
}

/** A move as a reader finds it in the game score: `28. Red1` or `16... Na5`. */
export function moveLabel(ply: number, san: string): string {
  return ply % 2 === 1 ? `${(ply + 1) / 2}. ${san}` : `${ply / 2}... ${san}`;
}

/**
 * The blunders found, game by game in the order analysed (M1-06 AC9). Each game is given by
 * its name (`gameLine`, M1-17), never its id.
 */
export function blunderLines(
  games: readonly { name: string; blunders: readonly Pick<FoundBlunder, "ply" | "san">[] }[],
): string[] {
  const total = games.reduce((n, g) => n + g.blunders.length, 0);
  return [
    `Blunders found: ${total}`,
    ...games.map(({ name, blunders }) => {
      const moves = blunders.map((b) => moveLabel(b.ply, b.san)).join(", ");
      return `  ${name}: ${plural(blunders.length, "blunder")}${moves ? ` (${moves})` : ""}`;
    }),
  ];
}

/** Printed for a game that is no longer stored; it can't happen in one run, but never the id. */
export const UNKNOWN_GAME = "a game no longer in the database";

function defaultOpenEngine(path: string, size: number): Promise<ClosableEvaluator> {
  return EnginePool.open({ path, size });
}

/**
 * Runs `coach analyze`. Returns the totals, or null when there was nothing to analyse (the
 * engine is not started then). Either way, it picks a new focus if one is due.
 *
 * @throws a `CoachError` for config, engine or database errors; games finished before the
 *   error are stored, and every engine result is cached, so a re-run resumes.
 */
export async function runAnalyze(
  deps: AnalyzeDeps,
  { verbose = false, ...scope }: RunOptions = {},
): Promise<AnalysisCounts | null> {
  const recent = scopeRecent(scope);
  const config = loadConfig(configPath(deps.home));
  const thresholds = config.thresholds ?? {};
  if (deps.download) await downloadFirst(deps, deps.download);
  const db = openMigratedDatabase({ dbPath: resolveDbPath(config.dbPath, deps.home) });
  try {
    if (gamesToAnalyse(db, recent).length === 0) {
      deps.out(nothingToAnalyse(scope));
      // Games analysed before the focus existed still get one.
      updateFocus(db, { overrides: thresholds });
      return null;
    }
    const size = poolSize(availableParallelism(), thresholds.ENGINE_POOL_MAX ?? ENGINE_POOL_MAX);
    const engine = await (deps.openEngine ?? defaultOpenEngine)(config.engine.path, size);
    const games: { gameId: string; blunders: FoundBlunder[] }[] = [];
    const onEvent = (event: AnalysisEvent) => {
      if (event.type === "game") games.push({ gameId: event.gameId, blunders: event.blunders });
      deps.progress?.(progressLine(event.counts));
    };
    try {
      const counts = await analyzeGames({
        db,
        engine,
        settings: analysisSettings(thresholds),
        detection: detectionSettings(thresholds, config.countMissedMate),
        onEvent,
        ...(recent === undefined ? {} : { recent }),
      });
      deps.progress?.(null);
      const named = games.map(({ gameId, blunders }) => {
        const game = reportGameById(db, gameId);
        return { name: game ? gameLine(game, deps.timeZone) : UNKNOWN_GAME, blunders };
      });
      const [analysed = "", ...numbers] = summaryLines(counts);
      deps.out(analysed);
      if (verbose) for (const line of [...numbers, ...blunderLines(named)]) deps.out(line);
      // Last, so that an error here can't cost any analysis: every game is stored already.
      updateFocus(db, { overrides: thresholds });
      if (!verbose)
        for (const line of ["", ...focusRuleLines(focusReport(db, thresholds))]) deps.out(line);
      return counts;
    } finally {
      deps.progress?.(null);
      await engine.close();
    }
  } finally {
    db.close();
  }
}

/** Runs `coach analyze` and prints any error with its fix. Returns the exit code. */
export async function analyzeCommand(deps: AnalyzeDeps, options: RunOptions = {}): Promise<number> {
  try {
    await runAnalyze(deps, options);
    return 0;
  } catch (error) {
    if (!(error instanceof CoachError)) throw error;
    deps.err(`Error: ${error.message}`);
    deps.err(`Fix: ${fixFor(error, deps.platform)}`);
    if (error instanceof ChessComNotFoundError) deps.err(NO_SYNC_HINT);
    return 1;
  }
}

/** Parses `--recent`: a whole number of at least 1. */
export function positiveInt(value: string): number {
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < 1 || !Number.isSafeInteger(n))
    throw new InvalidArgumentError("Give a whole number of 1 or more.");
  return n;
}

/** The options the `coach analyze` action reads; commander sets `sync` false for `--no-sync`. */
export interface AnalyzeOptions {
  recent?: number;
  all?: boolean;
  sync?: boolean;
  verbose?: boolean;
}

/**
 * The deps the CLI action passes to `analyzeCommand`: the terminal, and the real download
 * (the global `fetch`) unless `--no-sync` was given (M1-19 AC8).
 */
export function commandDeps(options: AnalyzeOptions, home = homedir()): AnalyzeDeps {
  const progress = process.stderr.isTTY
    ? (line: string | null) => process.stderr.write(line === null ? "\r\x1b[K" : `\r${line}`)
    : undefined;
  return {
    home,
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
    ...(progress ? { progress } : {}),
    ...(options.sync === false
      ? {}
      : { download: () => downloadNewGames({ home, fetch: globalThis.fetch }) }),
  };
}

export function configure(command: Command): void {
  command
    .addHelpText(
      "after",
      `
First downloads your new games from chess.com, exactly as "coach sync" does, and prints one
line: "Checked chess.com: 2 new games." A "too many requests" answer is retried after a
pause. If chess.com can't be reached, still answers "too many requests" after the retries,
or asks for a wait of more than ${CHESSCOM_RETRY_AFTER_MAX_MS / 60_000} minutes, the command prints a warning and analyses
the games already saved. If chess.com doesn't know your username, it stops with the error
and its fix. --no-sync skips the download and analyses only the games already saved.

Then evaluates your ${ANALYZE_RECENT_GAMES} most recent games that are not analysed yet, newest first, with
Stockfish (engine.path in ~/.chess-coach/config.json). --recent <n> looks at your n most
recent games instead, and --all at every game (use one or the other). It then stores, for
each of your moves, your winning chances before and after it, how much they dropped, and the
engine's best move.

Pass 1 looks at every position of a game quickly. Pass 2 looks again, deeper, at your moves
that lost a lot (or that had a forced mate on the board), before any of them can count as a
blunder. Several engine processes share the work across games.

Each of your moves checked in pass 2 is a blunder if your winning chances dropped by at
least ${BLUNDER_DROP} points, or it allowed a mate in ${ALLOWED_MATE_MAX} or less when you were not already getting mated,
or it missed your own mate in ${MISSED_MATE_MAX} or less ("countMissedMate": false in the config stops
counting those). Each blunder is stored with the game phase, the piece you moved, the first
piece of yours the engine's reply wins, your clock and its time bucket.

Every engine result is saved by position, so a position is never evaluated twice. If the
run is stopped, run it again: it carries on with the games that are left. When those games
are all analysed it prints "${NOTHING_TO_ANALYSE}"

Prints a progress bar while it runs (in a terminal), then the number of games, then your
focus: the one habit to work on, and its rule for your next game. It picks a new focus when
one is due. Then "coach report --last" says if your last game kept to it.

--verbose prints this instead of your focus: the number of games and positions, how many came
from the cache, and how many engine calls were made, then the blunders found in each game,
with their moves. Each game is named as in "coach report --last": when it ended (in your
computer's time zone), its time control, your colour and the result.`,
    )
    .addOption(
      new Option(
        "--recent <n>",
        `analyse your n most recent games (default ${ANALYZE_RECENT_GAMES})`,
      )
        .argParser(positiveInt)
        .conflicts("all"),
    )
    .addOption(new Option("--all", "analyse every game, oldest included").conflicts("recent"))
    .addOption(new Option("--no-sync", "don't download new games from chess.com first"))
    .addOption(new Option("--verbose", "list the blunders in each game instead of your focus"))
    .action(async (opts: AnalyzeOptions) => {
      process.exitCode = await analyzeCommand(commandDeps(opts), {
        ...(opts.recent === undefined ? {} : { recent: opts.recent }),
        ...(opts.all ? { all: true } : {}),
        ...(opts.verbose ? { verbose: true } : {}),
      });
    });
}
