/**
 * M2-05 AC5, AC7, AC9 and the docs: `coach report --details`, one text for the report and the
 * habit check, and a focus whose habit was dropped.
 *
 * The numbers for the 12 fixture games were not taken from the report: the habit counts are added
 * up by hand from M2-02's table, and the clock counts were made separately from the clock comments
 * of the games. The PR shows both.
 */

import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ideaSentence as evalIdea, RULES } from "../../../evals/words.ts";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { type AnalyzeDeps, analyzeCommand } from "../../../src/cli/commands/analyze.ts";
import { reportCommand } from "../../../src/cli/commands/report.ts";
import { HABITS } from "../../../src/core/index.ts";
import { updateFocus } from "../../../src/patterns/index.ts";
import { habitRule, ideaSentence } from "../../../src/report/habit-words.ts";
import { focusReport } from "../../../src/report/index.ts";
import { openHomeDb } from "../M1-06/helpers.ts";
import { emptyDb, shuffle } from "../M2-02/helpers.ts";
import { play, storedFocuses, times } from "../M2-03/helpers.ts";
import { detailLines, lines, pick, playGame, text } from "./helpers.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

/** Runs a command and returns what it printed. */
async function printed(command: (deps: AnalyzeDeps) => Promise<number>, home: string) {
  const out: string[] = [];
  const code = await command({
    home,
    out: (line) => out.push(line),
    err: (line) => out.push(`! ${line}`),
  });
  expect(code).toBe(0);
  return out;
}

/** `coach analyze` without the download, so offline, with the recorded engine output. */
const analyze = (home: string) => printed((deps) => analyzeCommand(deps), home);
const report = (home: string, details = false) =>
  printed((deps) => reportCommand(deps, { details }), home);

describe("the 12 fixture games", () => {
  let home: string;
  beforeAll(async () => {
    home = makeFixtureHome();
    await analyze(home);
  }, 60_000);
  afterAll(() => rmSync(home, { recursive: true, force: true }));

  it("M2-05 AC1 and AC2: coach report prints the first focus", async () => {
    expect(text(await report(home))).toBe(
      [
        "YOUR FOCUS FOR 10 GAMES Keep time for the end. ",
        "In your next game: have 5 minutes left at move 20.",
        "Why: you ran very low on time in 5 of your last 12 games, and you didn't win 4 of them.",
        "So far: 0 of 10 games played. ",
        "Also watch: before you move, look at every check and capture they would have, even from across the board.",
      ].join(" "),
    );
  });

  it("M2-05 AC5: --details adds every habit and the clock, below the same report", async () => {
    const short = await report(home);
    const long = await report(home, true);
    expect(long.slice(0, short.length)).toEqual(short);
    const added = long.slice(short.length);
    // Added by M2-13: the opening ideas come below the table. Its own tests check them.
    const table = added.findIndex((line) => line.startsWith("Pirc, as Black")) + 1;
    expect(added.length).toBeGreaterThan(table);
    expect(added.slice(0, table)).toEqual([
      "",
      "Better or worse: the coach can tell after 28 more analysed games.",
      "",
      "ALL YOUR HABITS, LAST 12 GAMES",
      "                                   games checked  went wrong  of those, not won",
      "Keep time for the end                         11           5                  4",
      "Look at their checks and captures             12           7                  5",
      "Stay careful when you're winning               8           2                  2",
      "Bring your pieces out first                   12           3                  1",
      "",
      "YOUR CLOCK, LAST 12 GAMES",
      "Blunders in every 100 of your moves:",
      "  with plenty of time  9  (22 in 244 moves)",
      "  low on time          3    (2 in 74 moves)",
      "  very low on time     4    (2 in 48 moves)",
      "Fast moves: these games don't say how long each move took.",
      "You ran very low on time in 5 of the 11 games with clock times.",
      "Blunders made when very low on time: 2 of 26.",
      "After move 15 you usually have 6:50 left of 10:00.",
      // Added by M2-07: the opening notes come last.
      "",
      "YOUR OPENINGS, LAST 12 GAMES",
      "                   games  won  drawn  lost",
      "Italian, as White      4    3      0     1",
      "Pirc, as Black         3    1      0     2",
    ]);
  });

  it("M2-05 AC9: coach analyze replaces a dropped habit at once, with no new games", async () => {
    const write = (use: (db: Database) => void) => {
      const homeDb = openHomeDb(home);
      use(homeDb);
      homeDb.close();
    };
    write((homeDb) => pick(homeDb, "slow_down", "evidence"));
    for (const details of [false, true])
      expect(await report(home, details)).toEqual([
        'You have no focus right now. Run "coach analyze" to get one.',
      ]);
    await analyze(home);
    write((homeDb) => {
      const rows = storedFocuses(homeDb);
      expect(rows.map((f) => f.habit)).toEqual(["keep_time", "slow_down", "look_at_reply"]);
      // look_at_reply leads the evidence: 5 games not won, against 4 and 1.
      expect(rows[2]).toMatchObject({ reason: "evidence", slipGames: 7, slipNotWon: 5 });
    });
    expect((await report(home))[1]).toBe("Look at their checks and captures.");
  });
});

describe("M2-05 AC5: the clock measures", () => {
  const NONE_AT_MOVE_15 = "No game with clock times and a known starting time reached move 15.";

  it("fast moves, buckets and the middle clock at move 15, worked out by hand", () => {
    const blunder = { reply: "" };
    // Clocks not given fall by 10 s a move, and every move takes 10 s: at move 15, 7:30 is left.
    playGame(db, {
      moves: shuffle(20),
      notes: {
        2: { spent: 2_999, blunder }, // fast
        3: { spent: 3_000, blunder }, // just not fast
        4: { spent: 1_000, approx: true, blunder }, // only estimated: neither
        5: { spent: null }, // unknown: neither
        6: { spent: 0 }, // fast
        18: { clock: 197_999, blunder }, // under 33% of 10 minutes: low
        19: { clock: 60_000 }, // exactly 10%: still low
        20: { clock: 59_999 }, // very low
      },
    });
    // At move 15 of the next two, 6:00 and 3:00 are left. The middle of the three is 6:00.
    for (const clock of [360_000, 180_000])
      playGame(db, { moves: shuffle(15), notes: { 15: { clock } } });
    // No clocks: its blunder and moves count nowhere.
    playGame(db, { moves: shuffle(15), clocks: false, notes: { 3: { blunder } } });
    pick(db, "look_at_reply", "too_few_games");
    const output = detailLines(db);
    // 50 clock-known moves: 1 very low, 3 low (18, 19 and the 3:00), 46 with plenty of time.
    // 48 known thinking times: 2 fast.
    expect(output.slice(output.indexOf("YOUR CLOCK, LAST 4 GAMES"))).toEqual([
      "YOUR CLOCK, LAST 4 GAMES",
      "Blunders in every 100 of your moves:",
      "  with plenty of time   7  (3 in 46 moves)",
      "  low on time          33   (1 in 3 moves)",
      "  very low on time      0    (0 in 1 move)",
      "  fast moves           50   (1 in 2 moves)",
      "  other moves           4  (2 in 46 moves)",
      "You ran very low on time in 1 of the 3 games with clock times.",
      "Blunders made when very low on time: 0 of 4.",
      "After move 15 you usually have 6:00 left of 10:00.",
    ]);
  });

  it("an even number of games: halfway between the two in the middle", () => {
    for (const clock of [500_000, 400_000, 300_000, 100_000])
      playGame(db, { moves: shuffle(15), notes: { 15: { clock } } });
    pick(db, "look_at_reply", "too_few_games");
    expect(detailLines(db)).toContain("After move 15 you usually have 5:50 left of 10:00.");
  });

  it("only the last 20 analysed games count", () => {
    play(db, ["T-", ...times(20, "+")]);
    pick(db, "keep_time", "first");
    const output = detailLines(db);
    expect(output).toContain("  very low on time     -        (no moves)");
    expect(output).toContain("  with plenty of time  0  (0 in 160 moves)");
    expect(output).toContain("You ran very low on time in 0 of the 20 games with clock times.");
    expect(output).toContain(NONE_AT_MOVE_15);
  });

  it("starting time unknown: it doesn't say that no game reached move 15", () => {
    for (const moves of [15, 22]) playGame(db, { moves: shuffle(moves), base: null });
    pick(db, "look_at_reply", "too_few_games");
    expect(detailLines(db).at(-1)).toBe(NONE_AT_MOVE_15);
    // Still true with a known starting time in a game that ended before move 15.
    playGame(db, { moves: shuffle(14) });
    expect(detailLines(db).at(-1)).toBe(NONE_AT_MOVE_15);
  });

  it("no clocks at all: it says so", () => {
    play(db, times(3, "n-"));
    pick(db, "look_at_reply", "too_few_games");
    expect(detailLines(db).slice(-2)).toEqual([
      "YOUR CLOCK, LAST 3 GAMES",
      "None of these games has clock times.",
    ]);
  });
});

describe("M2-05 AC7: one place for words", () => {
  it("the habit check uses the report's own sentences", () => {
    expect(evalIdea).toBe(ideaSentence);
    for (const habit of HABITS) expect(RULES[habit]).toBe(habitRule(habit, 300_000));
  });

  it("no other file holds a habit's rule or an idea's sentence", () => {
    const files = ["src", "evals"].flatMap((dir) =>
      readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
        .filter((name) => name.endsWith(".ts"))
        .map((name) => join(dir, name)),
    );
    const phrases = [
      "look at every check and capture",
      "ask if a knight or bishop",
      "took it out of danger",
    ];
    for (const phrase of phrases) {
      const holders = files.filter((f) => readFileSync(join(ROOT, f), "utf8").includes(phrase));
      expect(holders).toEqual(["src/report/habit-words.ts"]);
    }
  });
});

describe("M2-05 AC9: a dropped habit", () => {
  it("too few games: the new focus is the general one", () => {
    play(db, ["R-", "+"]);
    pick(db, "slow_down", "evidence");
    expect(updateFocus(db)).toMatchObject({ habit: "look_at_reply", reason: "too_few_games" });
  });

  it("with enough games the evidence picks, and only once", () => {
    play(db, [...times(4, "D-"), ...times(4, "+")]);
    pick(db, "slow_down", "evidence");
    expect(focusReport(db)).toEqual({ kind: "no_focus" });
    const focus = updateFocus(db);
    expect(focus).toMatchObject({ habit: "develop_first", reason: "evidence" });
    expect(updateFocus(db)).toEqual(focus);
    expect(storedFocuses(db)).toHaveLength(2);
    expect(lines(db)[1]).toBe("Bring your pieces out first.");
  });
});

describe("M2-05: docs", () => {
  const cli = (...args: string[]) =>
    spawnSync(process.execPath, [join(ROOT, "src/cli/index.ts"), "report", ...args], {
      encoding: "utf8",
    });

  it("coach report --help and the README describe the focus and --details", () => {
    const { status, stdout } = cli("--help");
    expect(status).toBe(0);
    expect(stdout).toContain("Without --last it shows your focus");
    expect(stdout).toMatch(/--details\s+add every habit and how you use your clock/);
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    expect(readme).toContain("| `coach report` |");
    expect(readme).toContain("`coach report --details`");
  });

  it("--details and --last don't go together", () => {
    const { status, stderr } = cli("--details", "--last");
    expect(status).toBe(1);
    expect(stderr).toContain("cannot be used with option '--last'");
  });
});
