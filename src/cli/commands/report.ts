/**
 * `coach report` (spec S7, 6.5, M2-05): the one habit to work on, in a few plain lines, with every
 * habit and the clock measures under `--details`. `coach report --last` (M1-07): the worst
 * blunders of the owner's most recent game, each on a board with the move played, the better move,
 * the winning chances before and after, the opponent's punishing line and the owner's clock. The
 * data comes from `src/report/`, and so do the sentences about habits; this file prints it.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, sep } from "node:path";
import { type Command, Option } from "commander";
import { contextSettings, timeBucketOf } from "../../analysis/context.ts";
import { configPath, loadConfig } from "../../config/index.ts";
import {
  CLOCK_MEASURE_MOVE,
  CoachError,
  FAST_MOVE_MS,
  FOCUS_GAMES,
  LOW_TIME_BASE_SHARE,
  REFUTATION_MAX_PLIES,
  TIME_TROUBLE_BASE_SHARE,
  TIME_TROUBLE_MS,
  WINDOW_GAMES,
} from "../../core/index.ts";
import { openMigratedDatabase, resolveDbPath } from "../../db/index.ts";
import { renderBoardPage } from "../../report/board-page/index.ts";
import * as words from "../../report/habit-words.ts";
import {
  boardPageData,
  type ClockMeasures,
  clockMeasures,
  clockWords,
  type FocusReport,
  type FocusView,
  focusReport,
  type LastGameReport,
  lastGameReport,
  type ReportBlunder,
  type ReportGame,
  WORST_BLUNDERS,
} from "../../report/index.ts";
import { gameLine } from "../../report/words.ts";
import { renderBoard } from "../board.ts";
import { openInBrowser } from "../open-file.ts";
import { moveLabel } from "./analyze.ts";

export { clockText, clockWords } from "../../report/index.ts";
// The game wording lives in src/report/words.ts so `coach analyze` uses it too (M1-17 AC3).
export {
  gameLine,
  gameSummary,
  gameTime,
  resultWords,
  timeControlWords,
} from "../../report/words.ts";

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

/** The habit report's lines are at most this many characters; a longer sentence is wrapped. */
export const LINE_WIDTH = 80;

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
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

/** A sentence on as many lines as it needs. */
export function wrap(text: string, width = LINE_WIDTH): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const line = lines.at(-1);
    const longer = line ? `${line} ${word}` : word;
    if (line && longer.length > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** Rows in columns: the first on the left, the others against the right edge of theirs. */
function table(rows: readonly (readonly string[])[]): string[] {
  const widths = rows[0]?.map((_, i) => Math.max(...rows.map((row) => row[i]?.length ?? 0))) ?? [];
  return rows.map((row) =>
    row
      .map((cell, i) => (i === 0 ? cell.padEnd(widths[i] ?? 0) : cell.padStart(widths[i] ?? 0)))
      .join("  ")
      .trimEnd(),
  );
}

/** What `coach report` prints (M2-05 AC1 to AC4, AC6, AC8). With `clock`, `--details` too (AC5). */
export function focusLines(report: FocusReport, clock: ClockMeasures | null = null): string[] {
  switch (report.kind) {
    case "no_games":
      return [NO_GAMES];
    case "not_analysed":
      return [words.NOT_ANALYSED];
    case "no_focus":
      return [words.NO_FOCUS];
    case "focus":
      break;
  }
  const paragraph = (...lines: (string | null)[]) =>
    lines.flatMap((line) => (line === null ? [] : wrap(line)));
  const extra = paragraph(words.alsoWatchLine(report), words.goingWellLine(report));
  return [
    words.focusHeading(report),
    words.focusName(report),
    "",
    ...paragraph(
      words.nextGameLine(report),
      words.whyLine(report),
      words.trendLine(report),
      words.missedMostLine(report),
      words.progressLine(report),
    ),
    ...(extra.length > 0 ? ["", ...extra] : []),
    ...(clock ? ["", ...detailLines(report, clock)] : []),
  ];
}

/** What `--details` adds. */
function detailLines(view: FocusView, clock: ClockMeasures): string[] {
  const noTrend = words.noTrendLine(view);
  const hasClocks = Object.values(clock.buckets).some((rate) => rate.moves > 0);
  return [
    ...(noTrend ? [...wrap(noTrend), ""] : []),
    words.habitsHeading(view),
    ...table([words.HABIT_COLUMNS, ...view.summaries.map(words.habitRow)]),
    "",
    words.clockHeading(view),
    ...(hasClocks
      ? [
          words.RATES_TITLE,
          ...table(words.rateRows(clock)).map((row) => `  ${row}`),
          ...words.clockLines(view, clock),
        ]
      : [words.NO_CLOCKS]),
  ];
}

/** Runs `coach report`: reads the database and prints the focus. */
function runFocusReport(deps: ReportDeps, details: boolean): void {
  const config = loadConfig(configPath(deps.home));
  const thresholds = config.thresholds ?? {};
  const db = openMigratedDatabase({ dbPath: resolveDbPath(config.dbPath, deps.home) });
  try {
    const settings = contextSettings(thresholds);
    const clock = details
      ? clockMeasures(db, (ms, baseMs) => timeBucketOf(ms, baseMs, settings), thresholds)
      : null;
    for (const line of focusLines(focusReport(db, thresholds), clock)) deps.out(line);
  } finally {
    db.close();
  }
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
    writeFileSync(page, renderBoardPage({ game: gameLine(report.game, deps.timeZone), data }));
    deps.out("");
    deps.out(`Board page: ${tildePath(page, deps.home)}`);
    return { report, page };
  } finally {
    db.close();
  }
}

/** The options of `coach report`; commander sets `open` false for `--no-open`. */
export interface ReportOptions {
  last?: boolean;
  details?: boolean;
  open?: boolean;
}

/**
 * Runs `coach report` and prints any error with its fix. Returns the exit code. With `last` and
 * `open` (the default) the board page is opened in the browser; if that fails the command still
 * succeeds, and the printed path is the way to the page.
 */
export async function reportCommand(deps: ReportDeps, opts: ReportOptions): Promise<number> {
  let page: string | null = null;
  try {
    if (opts.last) page = runReport(deps).page;
    else runFocusReport(deps, opts.details ?? false);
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
    .addOption(
      new Option("--details", "add every habit and how you use your clock").conflicts("last"),
    )
    .option("--last", "show the worst blunders of your most recent game")
    .option("--no-open", "write the board page but don't open it in the browser")
    .addHelpText(
      "after",
      `
Without --last it shows your focus: the one habit to work on in your next ${FOCUS_GAMES} games. You see
its rule, why it was picked, the idea behind the better move you miss most, and in how many
of those games you kept to it. Once you have ${2 * WINDOW_GAMES} analysed games, it also says whether it goes
better or worse than in the ${WINDOW_GAMES} games before. Then one more habit to watch, and one that goes
well. "coach analyze" picks the focus. If there is none yet, the report says what to run.

--details adds, over your last ${WINDOW_GAMES} analysed games:
  All your habits   the games each could be checked in, the games where it went wrong, and
                    how many of those you didn't win
  Your clock        how often you blunder with little time left and on fast moves, how often
                    you ran very low on time, and the clock you usually have after move ${CLOCK_MEASURE_MOVE}
Low on time is under ${LOW_TIME_BASE_SHARE * 100}% of your starting time. Very low is under ${TIME_TROUBLE_BASE_SHARE * 100}%, or under ${TIME_TROUBLE_MS / 1000}
seconds. A fast move takes under ${FAST_MOVE_MS / 1000} seconds.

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
    .action(async (opts: ReportOptions) => {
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
