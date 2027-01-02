/**
 * M2-06 AC4 to AC7 and AC9, run as commands on the 12 fixture games with the recorded engine
 * output, and `coach report --board` on small constructed games.
 *
 * The slips of the fixture games are M2-02's hand-checked table, and their ideas M2-10's.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import {
  type AnalyzeDeps,
  nothingToAnalyse,
  type RunOptions,
  runAnalyze,
} from "../../../src/cli/commands/analyze.ts";
import {
  exampleLines,
  type ReportOptions,
  reportCommand,
  reportLines,
} from "../../../src/cli/commands/report.ts";
import type { Habit } from "../../../src/core/index.ts";
import { exampleReport, lastGameReport } from "../../../src/report/index.ts";
import { gameId, openHomeDb } from "../M1-06/helpers.ts";
import { EVIDENCE_PAGE, embeddedData } from "../M1-13/helpers.ts";
import { emptyDb } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { pick, playGame, text } from "../M2-05/helpers.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const HINT = 'To see your worst moves on a board, run "coach report --last --board".';
const PAGE_LINE = "Board page: ~/.chess-coach/reports/focus-example.html";

let home: string;
beforeEach(() => {
  home = makeFixtureHome();
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function deps() {
  const out: string[] = [];
  const all: AnalyzeDeps = {
    home,
    out: (line) => out.push(line),
    err: (line) => out.push(`! ${line}`),
    timeZone: "UTC",
  };
  return { out, all };
}

async function analyze(options?: RunOptions): Promise<string[]> {
  const { out, all } = deps();
  await runAnalyze(all, options);
  return out;
}

async function report(options: ReportOptions) {
  const { out, all } = deps();
  const opened: string[] = [];
  const openFile = async (path: string) => void opened.push(path);
  expect(await reportCommand({ ...all, openFile }, options)).toBe(0);
  return { out, opened };
}

function withDb<T>(use: (db: Database) => T): T {
  const db = openHomeDb(home);
  try {
    return use(db);
  } finally {
    db.close();
  }
}

/** Makes `habit` the focus, and forgets the games that are newer than `last`. */
function focusOn(habit: Habit, last = "missed-rook-skewer") {
  withDb((db) => {
    db.prepare(
      `UPDATE games SET end_time = -1 WHERE end_time >
         (SELECT end_time FROM games WHERE id = ?)`,
    ).run(gameId(last));
    pick(db, habit, "evidence");
  });
}

const reports = () => join(home, ".chess-coach", "reports");
const page = (name: string) => readFileSync(join(reports(), name), "utf8");

describe("M2-06 AC4: boards on request", () => {
  it("--last writes no page, opens nothing and names the command with the boards", async () => {
    await analyze();
    const { out, opened } = await report({ last: true });
    expect(out.at(-1)).toBe(HINT);
    expect(opened).toEqual([]);
    expect(existsSync(reports())).toBe(false);
  });

  it("--last --board is the old report, page and browser; --no-open only skips the browser", async () => {
    await analyze();
    const old = withDb((db) => reportLines(lastGameReport(db), "UTC"));
    const written = ["", "Board page: ~/.chess-coach/reports/last-game.html"];
    const shown = await report({ last: true, board: true });
    expect(shown.out).toEqual([...old, ...written, "Opening it in your browser."]);
    expect(shown.opened).toEqual([join(reports(), "last-game.html")]);
    const html = page("last-game.html");
    // The page committed before this task. M1-13 AC8 compares the two byte for byte.
    expect(embeddedData(html)).toEqual(embeddedData(readFileSync(EVIDENCE_PAGE, "utf8")));
    rmSync(reports(), { recursive: true });
    const quiet = await report({ last: true, board: true, open: false });
    expect(quiet).toEqual({ out: [...old, ...written], opened: [] });
    expect(page("last-game.html")).toBe(html);
  });
});

describe("M2-06 AC5: analyze ends with the focus", () => {
  it("the number of games, then the focus and its rule, and no moves", async () => {
    expect(await analyze({ recent: 3 })).toEqual([
      "Analysed 3 games.",
      "",
      "YOUR FOCUS FOR NOW",
      "Look at their checks and captures.",
      "",
      "In your next game: before you move, look at every check and capture they would",
      "have, even from across the board.",
    ]);
    expect(await analyze()).toEqual([
      "Analysed 9 games.",
      "",
      "YOUR FOCUS FOR 10 GAMES",
      "Keep time for the end.",
      "",
      "In your next game: have 5 minutes left at move 20.",
    ]);
  });

  it("--verbose lists the games and moves, without the focus", async () => {
    const out = await analyze({ recent: 1, verbose: true });
    expect(out[0]).toBe("Analysed 1 game.");
    expect(out.slice(3)).toEqual([
      "Blunders found: 4",
      "  2026-01-31 12:00, rapid 10 min, you played White, you lost on time: 4 blunders (4. Bc4, 5. Ne5, 28. Red1, 34. h4)",
    ]);
  });

  it("nothing to analyse: the same line as before, alone, with --verbose too", async () => {
    await analyze({ recent: 1 });
    expect(await analyze({ recent: 1 })).toEqual([nothingToAnalyse({ recent: 1 })]);
    expect(await analyze({ recent: 1, verbose: true })).toEqual([nothingToAnalyse({ recent: 1 })]);
  });
});

describe("M2-06 AC6: not analysed, or no focus", () => {
  it("both reports say to run coach analyze, and --board writes no page", async () => {
    expect((await report({ last: true })).out).toEqual([
      "Your last game: 2026-01-31 12:00, rapid 10 min, you played White, you lost on time.",
      'It is not analysed yet. Run "coach analyze", then this report again.',
    ]);
    expect(await report({ board: true })).toEqual({
      out: ['Your games are not analysed yet. Run "coach analyze", then this report again.'],
      opened: [],
    });
    await analyze({ recent: 1 });
    withDb((db) => db.prepare("DELETE FROM focuses").run());
    const noFocus = 'You have no focus right now. Run "coach analyze" to get one.';
    expect((await report({ last: true })).out[1]).toBe(noFocus);
    expect(await report({ board: true })).toEqual({ out: [noFocus], opened: [] });
    expect(existsSync(reports())).toBe(false);
  });
});

describe("M2-06 AC9: the idea, on the fixture games", () => {
  it("--last: of the costliest slip that has one", async () => {
    await analyze();
    focusOn("look_at_reply");
    // Slips at moves 4, 5 and 28; move 28 cost most.
    expect(text((await report({ last: true })).out)).toContain(
      "have, even from across the board. It went wrong at moves 4, 5 and 28. " +
        "At move 28 you missed their bishop check. It could cost you your rook. The better move stopped that check. ",
    );
    // Slips at moves 17, 18 and 19; move 17 cost most.
    focusOn("look_at_reply", "rapid-09");
    const { out } = await report({ last: true });
    // The reply at move 17 only took back, so the one at move 18 is named (M2-11).
    expect(text(out)).toContain(
      "It went wrong at moves 17, 18 and 19. At move 18 you missed their knight check. The better move brought out a knight. ",
    );
    // One slip, at move 56, without an idea: only the reply (M2-11).
    focusOn("look_at_reply", "rapid-07");
    // The opening comes after it, in a paragraph of its own (M2-13).
    expect((await report({ last: true })).out.slice(-5, -2)).toEqual([
      "At move 56 you missed their rook check. It could cost you your rook.",
      "",
      "You played the Pirc, with a typical idea at move 10: ...Bg4.",
    ]);
  });
});

describe("M2-06 AC7: one example of the focus", () => {
  it("the costliest slip on the page, under the habit's name, rule and idea, with no engine", async () => {
    await analyze();
    focusOn("careful_when_winning");
    rmSync(join(home, "bin", "stockfish"));
    // Slips: move 28 of missed-rook-skewer (55 points) and move 18 of rapid-08 (79 points).
    const { out, opened } = await report({ board: true });
    expect(out).toEqual([
      "Stay careful when you're winning.",
      "",
      "In your next game: when you're ahead in pieces, first check if one of yours is",
      "attacked. Move it away or protect it. If none is, offer a trade.",
      "",
      "One example from your last 12 games, the one that cost you most: move 18.",
      "At move 18 the better move attacked their bishop.",
      "The game: 2026-01-09 12:00, rapid 10 min, you played White, you lost on time.",
      "",
      PAGE_LINE,
      "Opening it in your browser.",
    ]);
    expect(opened).toEqual([join(reports(), "focus-example.html")]);
    const html = page("focus-example.html");
    const words = html.slice(html.indexOf("<header>"), html.indexOf("</header>"));
    expect(words).toContain("<h1>Stay careful when you&#39;re winning.</h1>");
    expect(words).toContain("<p>In your next game: when you&#39;re ahead in pieces, first check");
    expect(words).toContain("<p>At move 18 the better move attacked their bishop.</p>");
    expect(words).toContain("2026-01-09 12:00, rapid 10 min, you played White, you lost on time.");
    const { blunders } = embeddedData(html);
    expect(blunders.map((b) => b.played)).toEqual(["18. Bd2"]);
    expect(html).toContain("<h2>Your move: 18. Bd2</h2>");
    expect(html).not.toMatch(/last game|in this game|Blunder 1|https?:|class="pick"/i);
  });

  it("--no-open writes the same page without opening it", async () => {
    await analyze();
    focusOn("look_at_reply");
    const { out } = await report({ board: true });
    const html = page("focus-example.html");
    rmSync(reports(), { recursive: true });
    const quiet = await report({ board: true, open: false });
    expect(quiet).toEqual({ out: out.slice(0, -1), opened: [] });
    expect(quiet.out.at(-1)).toBe(PAGE_LINE);
    expect(page("focus-example.html")).toBe(html);
    expect(readdirSync(reports())).toEqual(["focus-example.html"]);
  });

  it("a slip too cheap to be a blunder: the lines come from the stored engine results", async () => {
    await analyze();
    focusOn("develop_first");
    withDb((db) => {
      // Only rapid-01 is left: its slip at move 8, where castling was better, cost 11 points.
      db.prepare("DELETE FROM move_evals WHERE game_id <> ?").run(gameId("rapid-01"));
    });
    const { out } = await report({ board: true });
    expect(out).toContain("One example from your last game, the one that cost you most: move 8.");
    const [example] = embeddedData(page("focus-example.html")).blunders;
    expect(Math.round((example?.winBefore ?? 0) - (example?.winAfter ?? 0))).toBe(11);
    expect(example?.allowed.moves).toHaveLength(5);
    expect(example?.betterLine.moves).toHaveLength(4);
    const clock = withDb((db) =>
      db
        .prepare("SELECT clock_ms_after FROM plies WHERE game_id = ? AND ply = ?")
        .pluck()
        .get(gameId("rapid-01"), example?.ply),
    );
    expect(example?.clockMs).toBe(clock);
  });

  it("keep_time: there is no example, and no page", async () => {
    await analyze();
    expect(await report({ board: true })).toEqual({
      out: [
        "Keep time for the end.",
        "",
        "In your next game: have 5 minutes left at move 20.",
        "",
        "There is no example to show: this habit is about your clock, not about one move.",
      ],
      opened: [],
    });
    expect(existsSync(reports())).toBe(false);
  });
});

describe("M2-06 AC7: which slip", () => {
  let db: Database;
  beforeEach(() => {
    db = emptyDb();
  });
  afterEach(() => {
    db.close();
  });

  const example = () => exampleReport(db, () => "comfortable");
  /** The games' ids, newest first. */
  const ids = () =>
    db.prepare<[], string>("SELECT id FROM games ORDER BY end_time DESC").pluck().all();
  const cost = (id: string | undefined, drop: number) =>
    db.prepare(`UPDATE move_evals SET "drop" = ? WHERE game_id = ? AND "drop" > 0`).run(drop, id);
  const shown = () => {
    const report = example();
    return report.kind === "example" ? report.game.id : report.kind;
  };

  it("the one that cost most; the same cost: the newest", () => {
    play(db, ["R-", "R-", "R+", "+"]);
    pick(db, "look_at_reply", "evidence");
    const [, third, second, first] = ids();
    expect(shown()).toBe(third);
    cost(first, 30);
    cost(second, 30);
    expect(shown()).toBe(second);
    cost(first, 30.5);
    expect(shown()).toBe(first);
  });

  it("only the last 20 analysed games count", () => {
    play(db, ["R-", "R-", ...times(19, "+")]);
    pick(db, "look_at_reply", "evidence");
    cost(ids()[20], 90);
    expect(shown()).toBe(ids()[19]);
    play(db, ["+"]);
    expect(text(exampleLines(example()))).toContain(
      "There is no example to show: this didn't go wrong in your last 20 games.",
    );
  });

  it("names the reply, or a piece that could be taken for free, and no idea without one", () => {
    play(db, ["R-"]);
    pick(db, "look_at_reply", "too_few_games");
    expect(exampleLines(example())).toContain(
      "At move 4 you missed that their pawn could take your pawn.",
    );
    expect(text(exampleLines(example()))).not.toMatch(/free|better move/);
    // 3. Qxe5+ leaves the queen to the knight.
    playGame(db, {
      moves: "e2e4 e7e5 d1h5 b8c6 h5e5 c6e5",
      notes: { 3: { blunder: { reply: "c6e5" } } },
    });
    expect(exampleLines(example())).toContain(
      "At move 3 you left a queen that could be taken for free.",
    );
  });
});

describe("M2-06: docs", () => {
  const cli = (...args: string[]) =>
    spawnSync(process.execPath, [join(ROOT, "src/cli/index.ts"), ...args], { encoding: "utf8" });

  it("the help and the README describe --last, --board and --verbose", () => {
    const { stdout } = cli("report", "--help");
    expect(stdout).toMatch(/--last\s+say if your most recent game kept to your focus/);
    expect(stdout).toMatch(/--board\s+show an example of your focus/);
    expect(cli("analyze", "--help").stdout).toMatch(/--verbose\s+list the blunders in each game/);
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    for (const command of ["report --board", "report --last", "report --last --board"])
      expect(readme).toContain(`| \`coach ${command}\` |`);
    expect(readme).toContain("`coach analyze --verbose`");
  });

  it("--details and --board don't go together", () => {
    const { status, stderr } = cli("report", "--details", "--board");
    expect(status).toBe(1);
    expect(stderr).toContain("cannot be used with option '--board'");
  });
});
