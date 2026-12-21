/**
 * `coach report --last` (spec S7, M1-07): the worst blunders of the owner's most recent game,
 * each on a board with the move played, the better move, the winning chances before and after,
 * the opponent's punishing line and the owner's clock. The data comes from `src/report/`; this
 * file only words and prints it.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, sep } from "node:path";
import type { Command } from "commander";
import { configPath, loadConfig } from "../../config/index.ts";
import { CoachError, REFUTATION_MAX_PLIES } from "../../core/index.ts";
import { openMigratedDatabase, resolveDbPath } from "../../db/index.ts";
import { renderBoardPage } from "../../report/board-page/index.ts";
import {
  boardPageData,
  clockWords,
  type LastGameReport,
  lastGameReport,
  type ReportBlunder,
  type ReportGame,
  WORST_BLUNDERS,
} from "../../report/index.ts";
import { renderBoard } from "../board.ts";
import { openInBrowser } from "../open-file.ts";
import { moveLabel } from "./analyze.ts";

export { clockText, clockWords } from "../../report/index.ts";

export interface ReportDeps {
  home: string;
  out: (line: string) => void;
  err: (line: string) => void;
  /** IANA time zone for the game's date; default the system's. */
  timeZone?: string;
  /** Starts the browser on the board page; default `openInBrowser` (M1-13). */
  openFile?: (path: string) => Promise<void>;
}

/** Where the board page is written, under the home folder (M1-13 AC1). */
export const PAGE_PATH = [".chess-coach", "reports", "last-game.html"] as const;

export const BROWSER_FAILED =
  "Couldn't open your browser. Open the board page above in your browser yourself.";

export const NO_GAMES =
  'No games yet. Run "coach sync" to download your games from chess.com, then "coach analyze".';

/** The usage line printed when `coach report` is run without choosing a report. */
export const CHOOSE_REPORT = 'Choose a report: "coach report --last" shows your last game.';

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** When the game ended, as `YYYY-MM-DD HH:MM` in `timeZone` (default the system's). */
export function gameTime(endTime: number, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(timeZone === undefined ? {} : { timeZone }),
  }).formatToParts(endTime);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}

/** Seconds as "45 s", or whole minutes as "10 min". */
function duration(ms: number): string {
  return ms % 60_000 === 0 ? `${ms / 60_000} min` : `${ms / 1000} s`;
}

/** The time control in words: "10 min", "15 min + 10 s", or chess.com's text if unparsed. */
export function timeControlWords(game: Pick<ReportGame, "baseMs" | "incrementMs" | "timeControl">) {
  if (game.baseMs === null) return game.timeControl;
  const increment = game.incrementMs ? ` + ${game.incrementMs / 1000} s` : "";
  return `${duration(game.baseMs)}${increment}`;
}

/** The result from the owner's side: "you lost on time", "a draw by agreement". */
export function resultWords(game: Pick<ReportGame, "outcome" | "ending">): string {
  const base = game.outcome === "drawn" ? "a draw" : `you ${game.outcome}`;
  if (game.ending === null) return base;
  return game.ending === "game abandoned" ? `${base}, game abandoned` : `${base} ${game.ending}`;
}

/**
 * The game as a person recognises it: when it ended, its time class and control, the owner's
 * colour and the result. Never the opponent, ratings, the chess.com link or the internal id.
 */
export function gameLine(game: ReportGame, timeZone?: string): string {
  return `${gameTime(game.endTime, timeZone)}, ${gameSummary(game)}`;
}

/**
 * The game without when it ended: "rapid 10 min, you played White, you lost on time". The
 * board page uses this, so the same database always gives the same page (M1-13 AC8).
 */
export function gameSummary(game: ReportGame): string {
  const colour = game.myColor === "white" ? "White" : "Black";
  return `${game.timeClass} ${timeControlWords(game)}, you played ${colour}, ${resultWords(game)}`;
}

/** A line of moves numbered as in a game score, starting at `firstPly`: "28... Ba4+ 29. Kc3". */
export function numberedLine(firstPly: number, sans: readonly string[]): string {
  return sans
    .map((san, i) => {
      const ply = firstPly + i;
      return ply % 2 === 1 || i === 0 ? moveLabel(ply, san) : san;
    })
    .join(" ");
}

const percent = (win: number) => `${Math.round(win)}%`;

/** One blunder: heading, board from the owner's side, then the numbers. */
export function blunderLines(
  blunder: ReportBlunder,
  index: number,
  shown: number,
  myColor: ReportGame["myColor"],
): string[] {
  const line = blunder.refutationSan.length
    ? numberedLine(blunder.ply + 1, blunder.refutationSan)
    : "(no line stored)";
  return [
    `Blunder ${index + 1} of ${shown}: ${moveLabel(blunder.ply, blunder.san)}`,
    "",
    ...renderBoard(blunder.fenBefore, myColor).map((row) => `    ${row}`),
    "",
    `  You played:    ${moveLabel(blunder.ply, blunder.san)}`,
    `  Better was:    ${moveLabel(blunder.ply, blunder.bestSan)}`,
    `  Win chance:    ${percent(blunder.winBefore)} → ${percent(blunder.winAfter)}`,
    `  It allowed:    ${line}`,
    `  Your clock:    ${clockWords(blunder)}`,
  ];
}

/** The whole report as lines. */
export function reportLines(report: LastGameReport, timeZone?: string): string[] {
  if (report.kind === "no_games") return [NO_GAMES];
  const header = `Your last game: ${gameLine(report.game, timeZone)}.`;
  if (report.kind === "not_analysed") {
    return [header, 'It is not analysed yet. Run "coach analyze", then this report again.'];
  }
  const { blunders, totalBlunders } = report;
  if (totalBlunders === 0) return [header, "", "The game had no blunders."];
  const intro =
    totalBlunders > blunders.length
      ? `${plural(totalBlunders, "blunder")} in this game. The ${blunders.length} worst, worst first:`
      : `${plural(totalBlunders, "blunder")} in this game${totalBlunders > 1 ? ", worst first" : ""}:`;
  const footer =
    totalBlunders > blunders.length
      ? `${plural(totalBlunders - blunders.length, "more blunder")} in this game ${totalBlunders - blunders.length === 1 ? "is" : "are"} not shown.`
      : "The rest of the game had no blunders.";
  return [
    header,
    intro,
    ...blunders.flatMap((b, i) => [
      "",
      ...blunderLines(b, i, blunders.length, report.game.myColor),
    ]),
    "",
    footer,
  ];
}

/** A path with the home folder shown as `~`, so printed paths don't depend on it. */
export function tildePath(path: string, home: string): string {
  return path === home || path.startsWith(`${home}${sep}`) ? `~${path.slice(home.length)}` : path;
}

/** The board page's path under `home`. */
export function pagePath(home: string): string {
  return join(home, ...PAGE_PATH);
}

/**
 * Runs `coach report --last`: reads the database and prints the report. When the last game
 * is analysed it also writes the board page and prints its path (M1-13 AC1, AC6). The page
 * is not opened here: `reportCommand` does that.
 */
export function runReportLast(deps: ReportDeps): LastGameReport {
  return runReport(deps).report;
}

function runReport(deps: ReportDeps): { report: LastGameReport; page: string | null } {
  const config = loadConfig(configPath(deps.home));
  const db = openMigratedDatabase({ dbPath: resolveDbPath(config.dbPath, deps.home) });
  try {
    const report = lastGameReport(db);
    for (const line of reportLines(report, deps.timeZone)) deps.out(line);
    const data = boardPageData(db, report);
    if (!data || report.kind !== "analysed") return { report, page: null };
    const page = pagePath(deps.home);
    mkdirSync(dirname(page), { recursive: true });
    writeFileSync(page, renderBoardPage({ game: gameSummary(report.game), data }));
    deps.out("");
    deps.out(`Board page: ${tildePath(page, deps.home)}`);
    return { report, page };
  } finally {
    db.close();
  }
}

/**
 * Runs `coach report` and prints any error with its fix. Returns the exit code. With `open`
 * (the default) the board page is opened in the browser; if that fails the command still
 * succeeds, and the printed path is the way to the page.
 */
export async function reportCommand(
  deps: ReportDeps,
  opts: { last?: boolean; open?: boolean },
): Promise<number> {
  if (!opts.last) {
    deps.err(CHOOSE_REPORT);
    return 1;
  }
  let page: string | null;
  try {
    page = runReport(deps).page;
  } catch (error) {
    if (!(error instanceof CoachError)) throw error;
    deps.err(`Error: ${error.message}`);
    deps.err(`Fix: ${error.fix}`);
    return 1;
  }
  if (page && opts.open !== false) {
    deps.out("Opening it in your browser.");
    try {
      await (deps.openFile ?? openInBrowser)(page);
    } catch {
      deps.err(BROWSER_FAILED);
    }
  }
  return 0;
}

export function configure(command: Command): void {
  command
    .option("--last", "show the worst blunders of your most recent game")
    .option("--no-open", "write the board page but don't open it in the browser")
    .addHelpText(
      "after",
      `
--last shows the ${WORST_BLUNDERS} worst blunders of your most recent game, worst first: the
ones where your winning chances dropped the most. The game is named by when it ended (in
your computer's time zone), its time control, your colour and the result.

For each blunder it shows the board before your move, from your side (White pieces are
outlined, Black pieces filled), then:
  You played   the move number and the move
  Better was   the engine's best move in that position
  Win chance   your winning chances before → after the move, in %
  It allowed   how the opponent punishes it: the engine's line, its first ${REFUTATION_MAX_PLIES} moves
               (theirs and yours)
  Your clock   your clock after the move and its time bucket (time trouble, low or
               comfortable), or "clock unknown" when the game has no clock times

With fewer blunders it shows those and says the rest of the game had none. With no games
yet it tells you to run "coach sync"; if your last game is not analysed yet, "coach analyze".

It also writes the same blunders on a board to one page,
~/.chess-coach/reports/last-game.html, prints its path and opens it in your browser
(--no-open writes it without opening it). For each blunder the page has two views:
  What your move allowed   your move as a red arrow, then the opponent's punishing line
                           (orange arrows; your best answers in blue)
  The better move          the engine's best move as a green arrow, then its line
Step through a line with the Previous and Next buttons, the left and right arrow keys, or
by clicking a move. Beside the board: the move, the better move, your winning chances
before and after (also as bars) and your clock. If the browser can't be opened, open the
printed path yourself. The page works offline and holds no names, ratings or links.

The report only reads your database: it never runs the engine or goes online.`,
    )
    .action(async (opts: { last?: boolean; open?: boolean }) => {
      process.exitCode = await reportCommand(
        {
          home: homedir(),
          out: (line) => process.stdout.write(`${line}\n`),
          err: (line) => process.stderr.write(`${line}\n`),
        },
        opts,
      );
    });
}
