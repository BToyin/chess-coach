/**
 * M1-07: `coach report --last`, which is `coach report --last --board` since M2-06. Expected answers come from the database tables the analysis
 * wrote (`games`, `plies`, `move_evals`, `blunders`), read here with plain SQL, not from the
 * report code.
 */

import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { analyzeGames } from "../../../src/analysis/index.ts";
import { reportLines, runReportLast } from "../../../src/cli/commands/report.ts";
import { REFUTATION_MAX_PLIES } from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { insertMoveEvals } from "../../../src/db/repos/move-evals.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import { type LastGameReport, lastGameReport } from "../../../src/report/index.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";
import { ALL_GAMES, fixtureDb, GAMES_DIR, gameId, replayPool } from "../M1-05/helpers.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

let pool: EnginePool;
beforeAll(async () => {
  pool = await replayPool(2);
});
afterAll(async () => {
  await pool.close();
});

async function analyse(db: Database): Promise<void> {
  await analyzeGames({
    db,
    engine: { idName: pool.idName, size: pool.size, search: (r) => pool.search(r) },
  });
}

async function analysedDb(games: readonly string[] = ALL_GAMES): Promise<Database> {
  const db = fixtureDb(games);
  await analyse(db);
  return db;
}

function analysed(report: LastGameReport) {
  if (report.kind !== "analysed")
    throw new Error(`Expected an analysed report, got ${report.kind}`);
  return report;
}

/** The blunders table read directly: plies of the game's blunders, largest drop first. */
function pliesByDrop(db: Database, id: string): number[] {
  return db
    .prepare<[string], { ply: number }>(
      `SELECT ply FROM blunders WHERE game_id = ? ORDER BY "drop" DESC, ply`,
    )
    .all(id)
    .map((r) => r.ply);
}

describe("M1-07 AC1: three worst", () => {
  it("shows the three largest-drop blunders of the latest game, worst first", async () => {
    const db = await analysedDb();
    const latest = db
      .prepare<[], { id: string }>("SELECT id FROM games ORDER BY end_time DESC LIMIT 1")
      .get()?.id;
    expect(latest).toBe(gameId("missed-rook-skewer"));
    const report = analysed(lastGameReport(db));
    expect(report.game.id).toBe(latest);
    const expected = pliesByDrop(db, gameId("missed-rook-skewer"));
    expect(expected.length).toBeGreaterThan(3);
    expect(report.blunders.map((b) => b.ply)).toEqual(expected.slice(0, 3));
    expect(report.totalBlunders).toBe(expected.length);
    const drops = report.blunders.map((b) => b.drop);
    expect(drops).toEqual([...drops].sort((a, b) => b - a));
  });

  it("picks the game with the latest end_time, not the last one stored", async () => {
    const db = openDatabase(":memory:");
    migrate(db);
    // Loaded newest first, so insertion order and end_time order disagree.
    loadFixtures(
      db,
      ["missed-rook-skewer", "rapid-04"].map((g) => join(GAMES_DIR, `${g}.json`)),
    );
    await analyse(db);
    expect(analysed(lastGameReport(db)).game.id).toBe(gameId("missed-rook-skewer"));
  });
});

describe("M1-07 AC2: each blunder", () => {
  it("shows board, move, better move, win % before and after, refutation and clock", async () => {
    const db = await analysedDb(["missed-rook-skewer"]);
    const report = analysed(lastGameReport(db));
    const text = reportLines(report, "UTC").join("\n");
    for (const b of report.blunders) {
      const ply = db
        .prepare<[string, number], { fen: string; san: string; clock: number | null }>(
          "SELECT fen_before AS fen, san, clock_ms_after AS clock FROM plies WHERE game_id = ? AND ply = ?",
        )
        .get(report.game.id, b.ply);
      const evals = db
        .prepare<[string, number], { winBefore: number; winAfter: number; bestSan: string }>(
          "SELECT win_before AS winBefore, win_after AS winAfter, best_san AS bestSan FROM move_evals WHERE game_id = ? AND ply = ?",
        )
        .get(report.game.id, b.ply);
      if (!ply || !evals) throw new Error("missing rows");
      expect(b.fenBefore).toBe(ply.fen);
      expect(b.san).toBe(ply.san);
      expect(b.bestSan).toBe(evals.bestSan);
      expect(b.winBefore).toBeCloseTo(evals.winBefore, 6);
      expect(b.winAfter).toBeCloseTo(evals.winAfter, 6);
      expect(b.clockMs).toBe(ply.clock);
      expect(b.refutationSan.length).toBeGreaterThan(0);
      expect(b.refutationSan.length).toBeLessThanOrEqual(REFUTATION_MAX_PLIES);
    }
    // The worst blunder, 28. Red1 (ply 55), as printed.
    expect(text).toContain("Blunder 1 of 3: 28. Red1");
    expect(text).toContain("  You played:    28. Red1");
    expect(text).toContain("  Better was:    28. a4");
    expect(text).toMatch(/ {2}Win chance: {4}93% → 38%/);
    expect(text).toContain("  It allowed:    28... Ba4+ 29. Kc3 Bxd1 30. h3");
    expect(text).toContain("  Your clock:    2:49 left (low)");
    // Board before 28. Red1 from White's side: rank 8 on top, files a to h.
    expect(text).toContain(
      [
        "    8 · · · ♜ · · · ·",
        "    7 ♟ ♗ · ♝ ♚ · · ·",
        "    6 · · · · ♟ · · ·",
        "    5 · · · · · ♟ · ·",
        "    4 · · ♟ · · ♗ ♜ ·",
        "    3 · · · · · · ♙ ·",
        "    2 ♙ · ♔ · · ♙ · ♙",
        "    1 ♖ · · · ♖ · · ·",
        "      a b c d e f g h",
      ].join("\n"),
    );
  });

  it("draws the board from Black's side when the owner had Black", async () => {
    const db = await analysedDb(["rapid-09"]);
    const lines = reportLines(analysed(lastGameReport(db)), "UTC");
    const first = lines.findIndex((l) => l.startsWith("Blunder 1 of"));
    expect(lines[first + 2]).toMatch(/^ {4}1 /);
    expect(lines[first + 9]).toMatch(/^ {4}8 /);
    expect(lines[first + 10]).toBe("      h g f e d c b a");
    expect(lines.join("\n")).toMatch(/Blunder 1 of 3: \d+\.\.\. /);
  });

  it('says "clock unknown" for a game without clock times', async () => {
    const db = await analysedDb(["rapid-01-no-clocks"]);
    const report = analysed(lastGameReport(db));
    expect(report.blunders.map((b) => b.timeBucket)).toEqual(["unknown"]);
    expect(reportLines(report, "UTC")).toContain("  Your clock:    clock unknown");
  });
});

describe("M1-07 AC3: fewer blunders", () => {
  it("shows one blunder and says the rest of the game had none", async () => {
    const db = await analysedDb(["rapid-04"]);
    const report = analysed(lastGameReport(db));
    expect(report.blunders).toHaveLength(1);
    const lines = reportLines(report, "UTC");
    expect(lines).toContain("1 blunder in this game:");
    expect(lines.filter((l) => l.startsWith("Blunder "))).toEqual(["Blunder 1 of 1: 11. Bf4"]);
    expect(lines.at(-1)).toBe("The rest of the game had no blunders.");
  });

  it("shows two blunders, worst first, and says the rest of the game had none", async () => {
    const db = await analysedDb(["rapid-10"]);
    const report = analysed(lastGameReport(db));
    expect(report.blunders.map((b) => b.ply)).toEqual(pliesByDrop(db, gameId("rapid-10")));
    expect(report.blunders).toHaveLength(2);
    const lines = reportLines(report, "UTC");
    expect(lines).toContain("2 blunders in this game, worst first:");
    expect(lines.filter((l) => l.startsWith("Blunder "))).toHaveLength(2);
    expect(lines.at(-1)).toBe("The rest of the game had no blunders.");
  });

  it("says the game had no blunders when it has none", () => {
    const db = fixtureDb(["rapid-04"]);
    // Analysed with no blunder: every owner move has engine numbers, no blunders rows.
    const mine = db
      .prepare<[], { ply: number }>("SELECT ply FROM plies WHERE is_mine = 1 ORDER BY ply")
      .all();
    insertMoveEvals(
      db,
      mine.map(({ ply }) => ({
        gameId: gameId("rapid-04"),
        ply,
        winBefore: 50,
        winAfter: 50,
        drop: 0,
        bestUci: "e2e4",
        bestSan: "e4",
        pass: 1 as const,
      })),
    );
    const report = analysed(lastGameReport(db));
    expect(report.totalBlunders).toBe(0);
    const lines = reportLines(report, "UTC");
    expect(lines.at(-1)).toBe("The game had no blunders.");
    expect(lines.some((l) => l.startsWith("Blunder "))).toBe(false);
  });
});

describe("M1-07 AC4: no games", () => {
  it("says there are no games yet and points to coach sync on an empty database", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    const report = lastGameReport(db);
    expect(report).toEqual({ kind: "no_games" });
    const [line, ...rest] = reportLines(report);
    expect(rest).toEqual([]);
    expect(line).toMatch(/^No games yet\./);
    expect(line).toContain('"coach sync"');
  });

  it("points to coach analyze when the games are not analysed yet", () => {
    const report = lastGameReport(fixtureDb());
    expect(report.kind).toBe("not_analysed");
    const lines = reportLines(report, "UTC");
    expect(lines[0]).toBe(
      "Your last game: 2026-01-31 12:00, rapid 10 min, you played White, you lost on time.",
    );
    expect(lines[1]).toContain('"coach analyze"');
  });

  it("points to coach analyze when only older games are analysed", async () => {
    const db = await analysedDb(["rapid-04"]);
    loadFixtures(db, [join(GAMES_DIR, "rapid-10.json")]); // newer, not analysed
    const report = lastGameReport(db);
    expect(report.kind).toBe("not_analysed");
    if (report.kind === "not_analysed") expect(report.game.id).toBe(gameId("rapid-10"));
  });
});

describe("M1-07 AC5: data and printing apart", () => {
  const reportDir = join(ROOT, "src/report");
  const sources = readdirSync(reportDir)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => readFileSync(join(reportDir, f), "utf8"));

  afterEach(() => vi.restoreAllMocks());

  it("src/report/ returns plain data and never prints", async () => {
    const out = vi.spyOn(process.stdout, "write");
    const err = vi.spyOn(process.stderr, "write");
    const log = vi.spyOn(console, "log");
    const report = lastGameReport(await analysedDb(["rapid-10"]));
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
    for (const source of sources) expect(source).not.toMatch(/console\.|process\.std(out|err)/);
  });

  it("src/report/ reads the database with its own queries, not another module's", () => {
    const all = sources.join("\n");
    expect(all).toMatch(/\.prepare</);
    expect(all).not.toMatch(/from "\.\.\/db\//);
    expect(all).not.toMatch(/from "\.\.\/(cli|analysis|data|engine)\//);
  });

  it("only src/cli/ prints: runReportLast writes the lines through its out function", async () => {
    const home = makeFixtureHome();
    try {
      const out: string[] = [];
      const report = runReportLast({
        home,
        out: (l) => out.push(l),
        err: () => {},
        timeZone: "UTC",
      });
      expect(out).toEqual(reportLines(report, "UTC"));
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe("M1-07 AC6: docs", () => {
  it("coach report --help describes --last --board", () => {
    const result = spawnSync(
      process.execPath,
      [join(ROOT, "src/cli/index.ts"), "report", "--help"],
      {
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/--board\s+show .* with --last your worst blunders/);
    expect(result.stdout).toContain("--last --board shows the 3 worst blunders");
  });

  it("the README's usage section describes coach report --last --board", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    const usage = readme.slice(readme.indexOf("## Usage"));
    expect(readme).toContain("## Usage");
    expect(usage.slice(0, usage.indexOf("\n## ", 3))).toContain("coach report --last --board");
  });
});
