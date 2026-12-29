/**
 * `coach report` (spec S7, 6.5, M2-05): the one habit to work on, in a few plain lines, with every
 * habit, the clock measures and the opening notes (M2-07, M2-13) under `--details`. `--last`
 * (M2-06): whether the last game kept to it, one thing to take into the next game, and one typical
 * idea of its opening (M2-13). `--board` (M2-06): one example of the focus on the board page.
 * `--last --board` (M1-07, M1-13): the worst blunders of the last game, as text and on the board
 * page. The data comes from `src/report/`, and so do the sentences about habits and openings; this
 * file prints it.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, sep } from "node:path";
import type { Database } from "better-sqlite3";
import { type Command, Option } from "commander";
import { contextSettings, timeBucketOf } from "../../analysis/context.ts";
import { configPath, loadConfig } from "../../config/index.ts";
import {
  CLOCK_LATE_MOVE,
  CLOCK_LATE_SHARE,
  CLOCK_MEASURE_MOVE,
  CoachError,
  FAST_MOVE_MS,
  FOCUS_GAMES,
  LOW_TIME_BASE_SHARE,
  OPENING_TIP_MIN_GAMES,
  REFUTATION_MAX_PLIES,
  type Thresholds,
  TIME_TROUBLE_BASE_SHARE,
  TIME_TROUBLE_MS,
  TREND_MIN_CHECKED,
  WINDOW_GAMES,
} from "../../core/index.ts";
import { openMigratedDatabase, resolveDbPath } from "../../db/index.ts";
import { type BoardPageInput, renderBoardPage } from "../../report/board-page/index.ts";
import * as words from "../../report/habit-words.ts";
import {
  type BucketOf,
  boardPageData,
  type ClockMeasures,
  clockMeasures,
  clockWords,
  type ExampleReport,
  type ExampleView,
  exampleReport,
  type FocusReport,
  type FocusView,
  focusReport,
  type LastFocusReport,
  type LastGameReport,
  lastFocusReport,
  lastGameReport,
  moveLabel,
  type OpeningNote,
  openingNotes,
  type ReportBlunder,
  type ReportGame,
  WORST_BLUNDERS,
} from "../../report/index.ts";
import { gameLine } from "../../report/words.ts";
import { renderBoard } from "../board.ts";
import { openInBrowser } from "../open-file.ts";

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

/** Where the board pages are written, under the home folder (M1-13 AC1). */
const PAGES = [".chess-coach", "reports"] as const;
/** The page of `--last --board`. */
export const PAGE_PATH = [...PAGES, "last-game.html"] as const;
/** The page of `--board`. */
export const EXAMPLE_PAGE_PATH = [...PAGES, "focus-example.html"] as const;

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

const lastGameHeader = (game: ReportGame, timeZone?: string) =>
  `Your last game: ${gameLine(game, timeZone)}.`;

/** What `coach report --last --board` prints, before the page's path. */
export function reportLines(report: LastGameReport, timeZone?: string): string[] {
  if (report.kind === "no_games") return [NO_GAMES];
  const header = lastGameHeader(report.game, timeZone);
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

/** Sentences below each other, each on as many lines as it needs. Null: nothing to say. */
const paragraph = (...lines: (string | null)[]): string[] =>
  lines.flatMap((line) => (line === null ? [] : wrap(line)));

/** The focus and its rule: what `coach report` starts with and `coach analyze` ends with. */
export function focusRuleLines(report: FocusReport): string[] {
  switch (report.kind) {
    case "no_games":
      return [NO_GAMES];
    case "not_analysed":
      return [words.NOT_ANALYSED];
    case "no_focus":
      return [words.NO_FOCUS];
    case "focus":
      return [
        words.focusHeading(report),
        words.focusName(report),
        "",
        ...paragraph(words.nextGameLine(report)),
      ];
  }
}

/** What `coach report` prints (M2-05 AC1 to AC4, AC6, AC8). With `clock`, `--details` too (AC5). */
export function focusLines(
  report: FocusReport,
  clock: ClockMeasures | null = null,
  openings: readonly OpeningNote[] = [],
): string[] {
  if (report.kind !== "focus") return focusRuleLines(report);
  const extra = paragraph(
    words.alsoWatchLine(report),
    words.openingIdeaLine(report),
    words.goingWellLine(report),
  );
  return [
    ...focusRuleLines(report),
    ...paragraph(
      words.whyLine(report),
      words.trendLine(report),
      words.missedMostLine(report),
      words.progressLine(report),
    ),
    ...(extra.length > 0 ? ["", ...extra] : []),
    ...(clock ? ["", ...detailLines(report, clock, openings)] : []),
  ];
}

/** What `--details` adds. Without a known opening there is no part about openings. */
function detailLines(
  view: FocusView,
  clock: ClockMeasures,
  openings: readonly OpeningNote[],
): string[] {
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
    ...(openings.length > 0
      ? [
          "",
          words.openingsHeading(view),
          ...table([words.OPENING_COLUMNS, ...openings.map(words.openingRow)]),
          ...paragraph(...openings.map(words.openingTip)),
          ...openings.flatMap(openingIdeaLines),
        ]
      : []),
  ];
}

/** The typical ideas of one opening (M2-13 AC5), after an empty line. Empty when there are none. */
function openingIdeaLines(note: OpeningNote): string[] {
  const ideas = note.ideas.flatMap((idea) => words.openingIdeaCounts(note.opening, idea));
  if (ideas.length === 0) return [];
  const indented = ideas.flatMap((idea) =>
    wrap(idea, LINE_WIDTH - 4).map((line, i) => `${i === 0 ? "  " : "    "}${line}`),
  );
  return ["", words.openingIdeasTitle(note), ...indented];
}

/** What `coach report --last` prints (M2-06 AC1 to AC4, AC6, AC9). */
export function lastFocusLines(report: LastFocusReport, timeZone?: string): string[] {
  if (report.kind === "no_games" || report.kind === "not_analysed")
    return reportLines(report, timeZone);
  const header = lastGameHeader(report.game, timeZone);
  if (report.kind === "no_focus") return [header, words.NO_FOCUS, "", words.LAST_BOARD_HINT];
  const opening = words.lastOpeningLine(report);
  return [
    header,
    ...paragraph(words.goalLine(report.focus.habit, report.goal), words.beforeFocusLine(report)),
    "",
    ...paragraph(words.takeawayLine(report), ...words.slipLines(report)),
    ...(opening ? ["", ...wrap(opening)] : []),
    "",
    words.LAST_BOARD_HINT,
  ];
}

/** What the example shows, for the text and for the page. */
const exampleNotes = (view: ExampleView): string[] =>
  [words.exampleLine(view), words.slipSentence(view.slip)].filter((line) => line !== null);

/** What `coach report --board` prints, before the page's path (M2-06 AC6, AC7, AC9). */
export function exampleLines(report: ExampleReport, timeZone?: string): string[] {
  if (report.kind !== "example" && report.kind !== "no_example") return focusRuleLines(report);
  const { habit } = report.focus;
  return [
    words.habitName(habit),
    "",
    ...paragraph(words.nextGameLine(report)),
    "",
    ...(report.kind === "no_example"
      ? paragraph(words.noExampleLine(habit, report.windowGames))
      : [...paragraph(...exampleNotes(report)), `The game: ${gameLine(report.game, timeZone)}.`]),
  ];
}

/** Opens the owner's database for one report. */
function withDatabase<T>(
  deps: ReportDeps,
  use: (db: Database, thresholds: Partial<Thresholds>) => T,
): T {
  const config = loadConfig(configPath(deps.home));
  const db = openMigratedDatabase({ dbPath: resolveDbPath(config.dbPath, deps.home) });
  try {
    return use(db, config.thresholds ?? {});
  } finally {
    db.close();
  }
}

/** The time buckets of spec 6.4, with the config's thresholds. */
function bucketsOf(thresholds: Partial<Thresholds>): BucketOf {
  const settings = contextSettings(thresholds);
  return (clockMs, baseMs) => timeBucketOf(clockMs, baseMs, settings);
}

/** Runs `coach report`, with or without `--details`. */
function runFocusReport(deps: ReportDeps, details: boolean): null {
  return withDatabase(deps, (db, thresholds) => {
    const clock = details ? clockMeasures(db, bucketsOf(thresholds), thresholds) : null;
    const openings = details ? openingNotes(db, thresholds) : [];
    for (const line of focusLines(focusReport(db, thresholds), clock, openings)) deps.out(line);
    return null;
  });
}

/** Runs `coach report --last`. */
function runLastFocus(deps: ReportDeps): null {
  return withDatabase(deps, (db, thresholds) => {
    for (const line of lastFocusLines(lastFocusReport(db, thresholds), deps.timeZone))
      deps.out(line);
    return null;
  });
}

/** Runs `coach report --board`. Returns the page's path, or null when there is no example. */
function runExample(deps: ReportDeps): string | null {
  return withDatabase(deps, (db, thresholds) => {
    const report = exampleReport(db, bucketsOf(thresholds), thresholds);
    for (const line of exampleLines(report, deps.timeZone)) deps.out(line);
    if (report.kind !== "example") return null;
    return writePage(deps, EXAMPLE_PAGE_PATH, {
      game: gameLine(report.game, deps.timeZone),
      example: {
        title: words.habitName(report.focus.habit),
        rule: words.nextGameLine(report),
        notes: exampleNotes(report),
      },
      data: report.data,
    });
  });
}

/** Writes a board page, prints its path and returns it. */
function writePage(deps: ReportDeps, path: readonly string[], input: BoardPageInput): string {
  const page = join(deps.home, ...path);
  mkdirSync(dirname(page), { recursive: true });
  writeFileSync(page, renderBoardPage(input));
  deps.out("");
  deps.out(`Board page: ${tildePath(page, deps.home)}`);
  return page;
}

/** A path with the home folder shown as `~`, so printed paths don't depend on it. */
export function tildePath(path: string, home: string): string {
  return path === home || path.startsWith(`${home}${sep}`) ? `~${path.slice(home.length)}` : path;
}

/**
 * Runs `coach report --last --board`: reads the database and prints the report. When the last game
 * is analysed it also writes the board page and prints its path (M1-13 AC1, AC6). The page
 * is not opened here: `reportCommand` does that.
 */
export function runReportLast(deps: ReportDeps): LastGameReport {
  return runLastBoard(deps).report;
}

function runLastBoard(deps: ReportDeps): { report: LastGameReport; page: string | null } {
  return withDatabase(deps, (db) => {
    const report = lastGameReport(db);
    for (const line of reportLines(report, deps.timeZone)) deps.out(line);
    const data = boardPageData(db, report);
    if (!data || report.kind !== "analysed") return { report, page: null };
    const game = gameLine(report.game, deps.timeZone);
    return { report, page: writePage(deps, PAGE_PATH, { game, data }) };
  });
}

/** The options of `coach report`; commander sets `open` false for `--no-open`. */
export interface ReportOptions {
  last?: boolean;
  details?: boolean;
  board?: boolean;
  open?: boolean;
}

/** Runs the report the options ask for. Returns the page it wrote, or null. */
function runReport(deps: ReportDeps, { last, board, details }: ReportOptions): string | null {
  if (last && board) return runLastBoard(deps).page;
  if (last) return runLastFocus(deps);
  if (board) return runExample(deps);
  return runFocusReport(deps, details ?? false);
}

/**
 * Runs `coach report` and prints any error with its fix. Returns the exit code. A board page that
 * was written is opened in the browser unless `open` is false; if that fails the command still
 * succeeds, and the printed path is the way to the page.
 */
export async function reportCommand(deps: ReportDeps, opts: ReportOptions): Promise<number> {
  let page: string | null = null;
  try {
    page = runReport(deps, opts);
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
      new Option("--details", "add every habit and how you use your clock").conflicts([
        "last",
        "board",
      ]),
    )
    .option("--last", "say if your most recent game kept to your focus")
    .option("--board", "show an example of your focus, or with --last your worst blunders")
    .option("--no-open", "write the board page but don't open it in the browser")
    .addHelpText(
      "after",
      `
Without --last it shows your focus: the one habit to work on in your next ${FOCUS_GAMES} games. You see
its rule, why it was picked, the idea behind the better move you miss most, and in how many
of those games you kept to it. Once you have ${2 * WINDOW_GAMES} analysed games, it also says whether it goes
better or worse than in the ${WINDOW_GAMES} games before, if the habit could be checked in at least ${TREND_MIN_CHECKED}
of each ${WINDOW_GAMES}. Then one more habit to watch, a typical idea of the Italian or the Pirc if
you missed it in at least ${OPENING_TIP_MIN_GAMES} of your last ${WINDOW_GAMES} games, and a habit that goes well. "coach
analyze" picks the focus. If there is none yet, the report says what to run.

--details adds, over your last ${WINDOW_GAMES} analysed games:
  All your habits   the games each could be checked in, the games where it went wrong, and
                    how many of those you didn't win
  Your clock        how often you blunder with little time left and on fast moves, how often
                    you ran very low on time, and the clock you usually have after move ${CLOCK_MEASURE_MOVE}
  Your openings     your results in the Italian as White and the Pirc as Black, if you played
                    them, a tip once the same early mistake cost you in ${OPENING_TIP_MIN_GAMES} games, and
                    the typical ideas of each that you missed or played
Low on time is under ${LOW_TIME_BASE_SHARE * 100}% of your starting time. Very low is under ${TIME_TROUBLE_BASE_SHARE * 100}%, or under ${TIME_TROUBLE_MS / 1000}
seconds. A fast move takes under ${FAST_MOVE_MS / 1000} seconds.

--last says if your most recent game kept to your focus. Then it gives one rule for your next
game, the moves where it went wrong, the check or capture you overlooked if that was it, and
the idea behind the better move at one of them. The rule is the one of your focus if you
didn't keep to it, else that of another habit that went wrong. If you met the goal for your
clock but ran very low on time later, the rule is to have ${CLOCK_LATE_SHARE * 100}% of your starting time left
at move ${CLOCK_LATE_MOVE}. After an Italian as White or a Pirc as Black it names one typical idea of that
opening: the one that cost you most to miss, or else the last one you played. An idea is
missed only when it was the engine's best move and yours cost you something. The game is named
by when it ended (in your computer's time zone), its time control, your colour and the result.
With no games yet it tells you to run "coach sync"; if your last game is not analysed yet,
"coach analyze".

--board shows one example of your focus on a board: of your last ${WINDOW_GAMES} analysed games, the move
that cost you most. It writes one page, ~/.chess-coach/reports/focus-example.html, prints its
path and opens it in your browser (--no-open writes it without opening it). A focus on your
clock has no example.

--last --board shows the ${WORST_BLUNDERS} worst blunders of your most recent game, worst first: the
ones where your winning chances dropped the most. For each blunder it shows the board before
your move, from your side (White pieces are outlined, Black pieces filled), then:
  You played   the move number and the move
  Better was   the engine's best move in that position
  Win chance   your winning chances before → after the move, in %
  It allowed   how the opponent punishes it: the engine's line, its first ${REFUTATION_MAX_PLIES} moves
               (theirs and yours)
  Your clock   your clock after the move and its time bucket (time trouble, low or
               comfortable), or "clock unknown" when the game has no clock times
With fewer blunders it shows those and says the rest of the game had none. It writes the same
blunders to ~/.chess-coach/reports/last-game.html and opens that page too.

On either page, each move has two views:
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
