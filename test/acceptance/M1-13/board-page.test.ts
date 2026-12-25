/**
 * M1-13: blunders on a board. Expected answers come from the tables the analysis wrote
 * (`plies`, `move_evals`, `eval_cache`, `blunders`), read here with plain SQL, and from the text
 * report of M1-07; the page is read back through the JSON it embeds.
 */

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fixtureConfig, makeFixtureHome } from "../../../scripts/evidence.ts";
import { analyzeGames } from "../../../src/analysis/index.ts";
import {
  BROWSER_FAILED,
  blunderLines,
  gameLine,
  NO_GAMES,
  reportCommand,
  reportLines,
  tildePath,
} from "../../../src/cli/commands/report.ts";
import { browserCommand, openInBrowser, type Spawn } from "../../../src/cli/open-file.ts";
import { REFUTATION_MAX_PLIES } from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { insertMoveEvals } from "../../../src/db/repos/move-evals.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import {
  contrast,
  PALETTE,
  type PageState,
  PIECE_NAMES,
  renderBoardPage,
  step,
  TEXT_PAIRS,
  WCAG_AA_LARGE_TEXT,
  WCAG_AA_TEXT,
} from "../../../src/report/board-page/index.ts";
import {
  type BoardPageData,
  boardPageData,
  type LastGameReport,
  lastGameReport,
} from "../../../src/report/index.ts";
import { checkFile } from "../../privacy/privacy.ts";
import { fixtureDb, gameId, replayPool } from "../M1-05/helpers.ts";
import { EVIDENCE_PAGE, embeddedData, fixturePage, placement, ROOT, square } from "./helpers.ts";

let pool: EnginePool;
beforeAll(async () => {
  pool = await replayPool(2);
});
afterAll(async () => {
  await pool.close();
});

async function analysedDb(games: readonly string[]): Promise<Database> {
  const db = fixtureDb(games);
  await analyzeGames({
    db,
    engine: { idName: pool.idName, size: pool.size, search: (r) => pool.search(r) },
  });
  return db;
}

function analysed(report: LastGameReport) {
  if (report.kind !== "analysed") throw new Error(`Expected analysed, got ${report.kind}`);
  return report;
}

/** The page for the last game in `db`, rendered in-process, and the data it embeds. */
function page(db: Database): { html: string; data: BoardPageData; report: LastGameReport } {
  const report = analysed(lastGameReport(db));
  const data = boardPageData(db, report);
  if (!data) throw new Error("no page data");
  const html = renderBoardPage({ game: gameLine(report.game, "UTC"), data });
  return { html, data: embeddedData(html), report };
}

/** Plays SAN moves from `fen` with chessops and returns each placement after a move. */
function placements(fen: string, sans: readonly string[]): string[] {
  const setup = parseFen(fen);
  if (setup.isErr) throw new Error(fen);
  const pos = Chess.fromSetup(setup.value).unwrap();
  return sans.map((san) => {
    const move = parseSan(pos, san);
    if (!move) throw new Error(san);
    pos.play(move);
    return placement(`${makeBoardFen(pos)} w - - 0 1`);
  });
}

function makeBoardFen(pos: Chess): string {
  let fen = "";
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const piece = pos.board.get(rank * 8 + file);
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) fen += String(empty);
      empty = 0;
      const ch = piece.role === "knight" ? "n" : (piece.role[0] ?? "");
      fen += piece.color === "white" ? ch.toUpperCase() : ch;
    }
    if (empty) fen += String(empty);
    if (rank) fen += "/";
  }
  return fen;
}

/** SAN without the move number: "28. Red1" → "Red1", "28... Ba4+" → "Ba4+". */
const bare = (label: string) => label.replace(/^\d+\.(\.\.)? /, "");

const SKEWER = gameId("missed-rook-skewer");

describe("M1-13 AC1: page written and opened", () => {
  it("prints the M1-07 report, then the page path with the home folder as ~", async () => {
    const home = makeFixtureHome();
    try {
      const db = openDatabase(join(home, ".chess-coach", "coach.db"));
      await analyzeGames({
        db,
        engine: { idName: pool.idName, size: pool.size, search: (r) => pool.search(r) },
      });
      const text = reportLines(lastGameReport(db), "UTC");
      db.close();
      const out: string[] = [];
      const opened: string[] = [];
      const code = await reportCommand(
        {
          home,
          out: (l) => out.push(l),
          err: (l) => out.push(l),
          timeZone: "UTC",
          openFile: async (path) => {
            opened.push(path);
          },
        },
        { last: true, board: true },
      );
      expect(code).toBe(0);
      const page = join(home, ".chess-coach", "reports", "last-game.html");
      expect(out.slice(0, text.length)).toEqual(text);
      expect(out.slice(text.length)).toEqual([
        "",
        "Board page: ~/.chess-coach/reports/last-game.html",
        "Opening it in your browser.",
      ]);
      expect(existsSync(page)).toBe(true);
      expect(opened).toEqual([page]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("shows a path under the home folder with ~, and any other path as it is", () => {
    expect(tildePath("/home/me/.chess-coach/reports/last-game.html", "/home/me")).toBe(
      "~/.chess-coach/reports/last-game.html",
    );
    expect(tildePath("/home/meadow/x.html", "/home/me")).toBe("/home/meadow/x.html");
    expect(tildePath("/tmp/x.html", "/home/me")).toBe("/tmp/x.html");
  });

  it.each([
    ["darwin", { command: "open", args: ["/p/last-game.html"], verbatim: false }],
    ["linux", { command: "xdg-open", args: ["/p/last-game.html"], verbatim: false }],
    [
      "win32",
      { command: "cmd", args: ["/c", "start", '""', '"/p/last-game.html"'], verbatim: true },
    ],
  ] as const)("chooses the browser command for %s", (platform, expected) => {
    expect(browserCommand(platform, "/p/last-game.html")).toEqual(expected);
  });

  it("with --no-open writes the page and prints the path without opening it", async () => {
    const home = makeFixtureHome();
    try {
      const db = openDatabase(join(home, ".chess-coach", "coach.db"));
      await analyzeGames({
        db,
        engine: { idName: pool.idName, size: pool.size, search: (r) => pool.search(r) },
      });
      db.close();
      const out: string[] = [];
      const openFile = vi.fn(async () => {});
      const code = await reportCommand(
        { home, out: (l) => out.push(l), err: (l) => out.push(l), openFile },
        { last: true, board: true, open: false },
      );
      expect(code).toBe(0);
      expect(openFile).not.toHaveBeenCalled();
      expect(out.at(-1)).toBe("Board page: ~/.chess-coach/reports/last-game.html");
      expect(existsSync(join(home, ".chess-coach", "reports", "last-game.html"))).toBe(true);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("still exits 0 and prints the path when the browser can't be started", async () => {
    const home = makeFixtureHome();
    try {
      const db = openDatabase(join(home, ".chess-coach", "coach.db"));
      await analyzeGames({
        db,
        engine: { idName: pool.idName, size: pool.size, search: (r) => pool.search(r) },
      });
      db.close();
      const out: string[] = [];
      const err: string[] = [];
      // A browser command that doesn't exist: spawn fails with ENOENT.
      const missing: Spawn = (_command, args, options) =>
        spawn("coach-no-such-browser-m1-13", args, options);
      const code = await reportCommand(
        {
          home,
          out: (l) => out.push(l),
          err: (l) => err.push(l),
          openFile: (path) => openInBrowser(path, "linux", missing),
        },
        { last: true, board: true },
      );
      expect(code).toBe(0);
      expect(out).toContain("Board page: ~/.chess-coach/reports/last-game.html");
      expect(err).toEqual([BROWSER_FAILED]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe("M1-13 AC2: what the move allowed", () => {
  it("starts before the move with the move played as a red arrow, then plays it and the refutation", async () => {
    const db = await analysedDb(["missed-rook-skewer"]);
    const { data, report } = page(db);
    const { blunders } = analysed(report);
    expect(data.blunders.map((b) => b.ply)).toEqual(blunders.map((b) => b.ply));
    expect(data.orientation).toBe("white");
    for (const [i, b] of data.blunders.entries()) {
      const source = blunders[i];
      if (!source) throw new Error("missing blunder");
      const ply = db
        .prepare<[string, number], { uci: string; before: string; after: string; san: string }>(
          "SELECT uci, fen_before AS before, fen_after AS after, san FROM plies WHERE game_id = ? AND ply = ?",
        )
        .get(SKEWER, b.ply);
      if (!ply) throw new Error("missing ply");
      const { moves, steps } = b.allowed;
      // The move played, then the same refutation as the text report.
      expect(moves.map(bare)).toEqual([ply.san, ...source.refutationSan]);
      expect(source.refutationSan.length).toBeLessThanOrEqual(REFUTATION_MAX_PLIES);
      expect(steps).toHaveLength(moves.length + 1);
      // Step 0: the board before the move, the move as a red ("played") arrow, nothing played.
      expect(steps[0]?.board).toBe(placement(ply.before));
      expect(steps[0]?.lastMove).toBeNull();
      expect(steps[0]?.arrow).toMatchObject({
        from: square(ply.uci.slice(0, 2)),
        to: square(ply.uci.slice(2, 4)),
        kind: "played",
        san: ply.san,
      });
      // Step 1: the board after the move, its squares highlighted.
      expect(steps[1]?.board).toBe(placement(ply.after));
      expect(steps[1]?.lastMove).toEqual([
        square(ply.uci.slice(0, 2)),
        square(ply.uci.slice(2, 4)),
      ]);
      // Then the refutation: opponent moves orange, the owner's answers blue; each step's last
      // move is the previous step's arrow.
      const after = placements(ply.after, source.refutationSan);
      for (let s = 1; s < steps.length; s++) {
        const arrow = steps[s]?.arrow;
        if (s < steps.length - 1) {
          expect(arrow?.kind).toBe(s % 2 === 1 ? "opponent" : "reply");
          expect(arrow?.san).toBe(source.refutationSan[s - 1]);
        } else {
          expect(arrow).toBeNull();
        }
        const previous = steps[s - 1]?.arrow;
        expect(steps[s]?.lastMove).toEqual([previous?.from, previous?.to]);
        if (s >= 2) expect(steps[s]?.board).toBe(after[s - 2]);
      }
    }
  });

  it("shows 28. Red1 and the skewer that wins the rook, in plain words", async () => {
    const { data } = page(await analysedDb(["missed-rook-skewer"]));
    const worst = data.blunders[0];
    expect(worst?.played).toBe("28. Red1");
    expect(worst?.allowed.moves).toEqual(["28. Red1", "Ba4+", "29. Kc3", "Bxd1", "30. h3"]);
    expect(worst?.allowed.steps.map((s) => s.caption)).toEqual([
      "The red arrow is the move you played, Red1; step forward to see what it allowed.",
      "After Red1, look at the orange arrow, Ba4+: that is how your opponent punishes it.",
      "Their bishop goes to a4, with check; the blue arrow, Kc3, is your best answer.",
      "Your king goes to c3; the orange arrow, Bxd1, is their best reply.",
      "Their bishop takes your rook on d1; the blue arrow, h3, is your best answer.",
      "Your pawn goes to h3: that is the end of the line, and your winning chances fell from 93% to 38%.",
    ]);
    // The king in check after Ba4+ is marked.
    expect(worst?.allowed.steps[2]?.check).toBe(square("c2"));
  });

  it("draws the board from Black's side when the owner had Black", async () => {
    const { data, html } = page(await analysedDb(["rapid-09"]));
    expect(data.orientation).toBe("black");
    expect(html).toContain('"orientation":"black"');
  });
});

describe("M1-13 AC3: better move", () => {
  it("starts from the same position with the best move as a green arrow and steps the pass-2 line", async () => {
    const db = await analysedDb(["missed-rook-skewer"]);
    const { data } = page(db);
    for (const b of data.blunders) {
      const row = db
        .prepare<[string, number], { best: string; before: string; pv: string }>(
          `SELECT m.best_uci AS best, p.fen_before AS before, e.pv_uci AS pv
           FROM move_evals m JOIN plies p ON p.game_id = m.game_id AND p.ply = m.ply
           JOIN eval_cache e ON e.fen_key = p.fen_key_before
           JOIN engine_configs c ON c.id = e.engine_config_id AND c.pass = 2
           WHERE m.game_id = ? AND m.ply = ?`,
        )
        .get(SKEWER, b.ply);
      if (!row) throw new Error("missing pass-2 row");
      const pv = (JSON.parse(row.pv) as string[]).slice(0, REFUTATION_MAX_PLIES);
      expect(pv[0]).toBe(row.best);
      const { moves, steps } = b.betterLine;
      expect(moves).toHaveLength(pv.length);
      expect(steps).toHaveLength(pv.length + 1);
      expect(steps[0]?.board).toBe(b.allowed.steps[0]?.board);
      expect(steps[0]?.board).toBe(placement(row.before));
      pv.forEach((uci, i) => {
        const arrow = steps[i]?.arrow;
        expect([arrow?.from, arrow?.to]).toEqual([
          square(uci.slice(0, 2)),
          square(uci.slice(2, 4)),
        ]);
        expect(arrow?.kind).toBe(i % 2 === 0 ? "best" : "opponent");
        expect(arrow?.san).toBe(bare(moves[i] ?? ""));
      });
      expect(steps.at(-1)?.arrow).toBeNull();
      expect(bare(moves[0] ?? "")).toBe(bare(b.better));
    }
    const worst = data.blunders[0];
    expect(worst?.betterLine.moves).toEqual(["28. a4", "Rh8", "29. h4", "Rhxh4"]);
    expect(worst?.betterLine.steps[0]?.caption).toBe(
      "The green arrow is the better move, a4; step forward to see how the game could have gone.",
    );
    expect(worst?.betterLine.steps[1]?.caption).toBe(
      "After a4, the orange arrow, Rh8, is your opponent's best reply.",
    );
  });
});

describe("M1-13 AC4: stepping", () => {
  const lengths = [
    { allowed: 6, better: 5 },
    { allowed: 3, better: 2 },
  ];
  const start: PageState = { blunder: 0, view: "allowed", step: 0 };

  it("stays at the start on previous and at the end on next", () => {
    expect(step(start, { type: "previous" }, lengths)).toEqual(start);
    let state = start;
    for (let i = 0; i < 10; i++) state = step(state, { type: "next" }, lengths);
    expect(state).toEqual({ ...start, step: 5 });
    expect(step(state, { type: "previous" }, lengths)).toEqual({ ...start, step: 4 });
  });

  it("goes to move n, clamped to the line", () => {
    expect(step(start, { type: "goto", step: 3 }, lengths)).toEqual({ ...start, step: 3 });
    expect(step(start, { type: "goto", step: 99 }, lengths)).toEqual({ ...start, step: 5 });
    expect(step(start, { type: "goto", step: -1 }, lengths)).toEqual(start);
  });

  it("switching view starts the new view from its first position", () => {
    const later = { ...start, step: 4 };
    expect(step(later, { type: "view", view: "better" }, lengths)).toEqual({
      blunder: 0,
      view: "better",
      step: 0,
    });
    const better: PageState = { blunder: 0, view: "better", step: 0 };
    let state = better;
    for (let i = 0; i < 10; i++) state = step(state, { type: "next" }, lengths);
    expect(state.step).toBe(4);
  });

  it("choosing another blunder starts it from what the move allowed", () => {
    const state = { blunder: 0, view: "better" as const, step: 3 };
    expect(step(state, { type: "blunder", blunder: 1 }, lengths)).toEqual({
      blunder: 1,
      view: "allowed",
      step: 0,
    });
    expect(step(state, { type: "blunder", blunder: 7 }, lengths).blunder).toBe(1);
  });

  it("the page's script calls this same function, and binds buttons and arrow keys to it", async () => {
    const { html } = page(await analysedDb(["missed-rook-skewer"]));
    expect(html).toContain(`const step = ${step.toString()};`);
    expect(html).toContain("state = step(state, action, lengths);");
    expect(html).toContain('"ArrowLeft"');
    expect(html).toContain('"ArrowRight"');
    expect(html).toContain('id="prev"');
    expect(html).toContain('id="next"');
  });

  it("every step of every line has a one-sentence caption", async () => {
    const { data } = page(await analysedDb(["missed-rook-skewer", "rapid-09", "rapid-10"]));
    for (const b of data.blunders) {
      for (const s of [...b.allowed.steps, ...b.betterLine.steps]) {
        expect(s.caption).toMatch(/^[A-Z][^.]*(\.\.\.[^.]*)?\.$/);
      }
    }
  });
});

describe("M1-13 AC5: numbers beside the board", () => {
  it("shows the move, the better move, win % before and after, and the clock as the text report does", async () => {
    const db = await analysedDb(["missed-rook-skewer"]);
    const { html, data, report } = page(db);
    const { blunders, game } = analysed(report);
    blunders.forEach((source, i) => {
      const text = blunderLines(source, i, blunders.length, game.myColor);
      const value = (label: string) =>
        text.find((l) => l.startsWith(`  ${label}`))?.slice(17) ?? "missing";
      const b = data.blunders[i];
      expect(b?.played).toBe(value("You played:"));
      expect(b?.better).toBe(value("Better was:"));
      expect(html).toContain(`<dt>You played</dt><dd class="played">${value("You played:")}</dd>`);
      expect(html).toContain(
        `<dt>Better was</dt><dd class="better-move">${value("Better was:")}</dd>`,
      );
      expect(html).toContain(`<dt>Your clock</dt><dd>${value("Your clock:")}</dd>`);
      const [before, after] = value("Win chance:").split(" → ");
      expect(html).toContain(
        `style="width:${before?.replace("%", "")}%"></div></div><span class="bar-value">${before}</span>`,
      );
      expect(html).toContain(
        `style="width:${after?.replace("%", "")}%"></div></div><span class="bar-value">${after}</span>`,
      );
      expect(b?.winBefore).toBe(source.winBefore);
      expect(b?.winAfter).toBe(source.winAfter);
    });
    expect(html).toContain("<dd>2:49 left (low)</dd>");
  });

  it('says "clock unknown" for a game without clock times', async () => {
    const { html } = page(await analysedDb(["rapid-01-no-clocks"]));
    expect(html).toContain("<dt>Your clock</dt><dd>clock unknown</dd>");
  });
});

describe("M1-13 AC6: fewer, none, nothing to show", () => {
  it("one blunder: shows it and says the rest of the game had none", async () => {
    const { html, data } = page(await analysedDb(["rapid-04"]));
    expect(data.blunders).toHaveLength(1);
    expect(html).toContain("<p>1 blunder in this game.</p>");
    expect(html).toContain("The rest of the game had no blunders.");
    expect(html).not.toContain('class="picker"');
  });

  it("two blunders: shows both, worst first, and says the rest had none", async () => {
    const db = await analysedDb(["rapid-10"]);
    const { html, data } = page(db);
    const plies = db
      .prepare<[], { ply: number }>(`SELECT ply FROM blunders ORDER BY "drop" DESC, ply`)
      .all()
      .map((r) => r.ply);
    expect(data.blunders.map((b) => b.ply)).toEqual(plies);
    expect(plies).toHaveLength(2);
    expect(html).toContain("2 blunders in this game, worst first.");
    expect(html).toContain("The rest of the game had no blunders.");
  });

  it("no blunders: the page says so and draws no board", () => {
    const db = fixtureDb(["rapid-04"]);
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
    const data = boardPageData(db, report);
    expect(data?.blunders).toEqual([]);
    if (!data) throw new Error("no page data");
    const html = renderBoardPage({ game: gameLine(report.game, "UTC"), data });
    expect(html).toContain("<p>The game had no blunders.</p>");
    expect(html).not.toContain('id="board"');
    expect(html).not.toContain("<script");
  });

  it("empty or unanalysed database: no page is written and the M1-07 message is printed", async () => {
    const empty = mkdtempSync(join(tmpdir(), "coach-m113-"));
    const unanalysed = makeFixtureHome();
    try {
      mkdirSync(join(empty, ".chess-coach"));
      writeFileSync(
        join(empty, ".chess-coach", "config.json"),
        JSON.stringify(fixtureConfig(empty)),
      );
      const db = openDatabase(join(empty, ".chess-coach", "coach.db"));
      migrate(db);
      db.close();
      for (const [home, first] of [
        [empty, NO_GAMES],
        [
          unanalysed,
          "Your last game: 2026-01-31 12:00, rapid 10 min, you played White, you lost on time.",
        ],
      ] as const) {
        const out: string[] = [];
        const openFile = vi.fn(async () => {});
        const code = await reportCommand(
          { home, out: (l) => out.push(l), err: (l) => out.push(l), timeZone: "UTC", openFile },
          { last: true, board: true },
        );
        expect(code).toBe(0);
        expect(out[0]).toBe(first);
        expect(out.some((l) => l.startsWith("Board page:"))).toBe(false);
        expect(openFile).not.toHaveBeenCalled();
        expect(existsSync(join(home, ".chess-coach", "reports"))).toBe(false);
      }
    } finally {
      rmSync(empty, { recursive: true, force: true });
      rmSync(unanalysed, { recursive: true, force: true });
    }
  });
});

describe("M1-13 AC7: chess work in Node, not in the page", () => {
  const pageDir = join(ROOT, "src/report/board-page");
  const sources = readdirSync(pageDir).map((f) => readFileSync(join(pageDir, f), "utf8"));

  it("the page's script does no chess: no chessops, no SAN or FEN parsing", async () => {
    const { html } = page(await analysedDb(["missed-rook-skewer"]));
    const script = html.slice(html.indexOf("<script>"));
    expect(script).not.toMatch(/chessops|parseSan|parseFen|parseUci|makeSan/);
    const client = readFileSync(join(pageDir, "client.js"), "utf8");
    expect(client).not.toMatch(/\bimport\b|require\(|chessops/);
  });

  it("src/report/board-page/ returns the HTML as a string and never writes files, starts programs or prints", () => {
    for (const source of sources) {
      expect(source).not.toMatch(
        /writeFile|mkdir|child_process|spawn\(|console\.|process\.std(out|err)/,
      );
    }
    const cli = readFileSync(join(ROOT, "src/cli/commands/report.ts"), "utf8");
    expect(cli).toMatch(/writeFileSync\(page, renderBoardPage\(/);
  });
});

describe("M1-13 AC8: self-contained and deterministic", () => {
  it("has no http or https URL and no src= or href= to another file", async () => {
    const { html } = page(await analysedDb(["missed-rook-skewer"]));
    expect(html).not.toMatch(/https?:/i);
    expect(html).not.toMatch(/\bsrc\s*=/i);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/@import|url\(/i);
    for (const [, target] of html.matchAll(/\bhref\s*=\s*["']([^"']*)/gi)) {
      expect(target).toMatch(/^#/);
    }
  });

  it("names the game by when it ended, never by the time the page was made", async () => {
    const { html } = page(await analysedDb(["missed-rook-skewer"]));
    expect(html).toContain("2026-01-31 12:00, rapid 10 min, you played White, you lost on time.");
  });

  it("rendering twice gives identical bytes", async () => {
    const db = await analysedDb(["missed-rook-skewer"]);
    expect(page(db).html).toBe(page(db).html);
  });

  it("the committed evidence page is the page the CLI writes, byte for byte", {
    timeout: 60_000,
  }, () => {
    const fresh = fixturePage();
    expect(fresh.status).toBe(0);
    expect(fresh.html).toBe(readFileSync(EVIDENCE_PAGE, "utf8"));
    // And a second run of the CLI writes the same bytes again.
    expect(fixturePage().html).toBe(fresh.html);
  });
});

describe("M1-13 AC9: pieces and licence", () => {
  const assets = join(ROOT, "src/report/assets/cburnett");
  const licence = readFileSync(join(assets, "LICENSE.md"), "utf8");

  it("stores the 12 cburnett pieces with a licence naming the source URL, commit and GPLv2+", () => {
    expect(licence).toContain("Colin M.L. Burnett");
    expect(licence).toContain("GPLv2+");
    expect(licence).toMatch(/https:\/\/github\.com\/lichess-org\/lila/);
    expect(licence).toMatch(/Commit: `[0-9a-f]{40}`/);
    for (const name of PIECE_NAMES) {
      const bytes = readFileSync(join(assets, `${name}.svg`));
      const hash = createHash("sha256").update(bytes).digest("hex");
      expect(licence).toContain(`${hash}  ${name}.svg`);
    }
  });

  it("inlines every piece and credits the set in the page footer", async () => {
    const { html } = page(await analysedDb(["missed-rook-skewer"]));
    for (const name of PIECE_NAMES) expect(html).toContain(`<symbol id="piece-${name}"`);
    expect(html).toMatch(
      /<footer>Pieces: the &quot;cburnett&quot; set by Colin M\.L\. Burnett, GPLv2 or later, from the Lichess project\.<\/footer>/,
    );
  });
});

describe("M1-13 AC10: readable on a phone screen too", () => {
  it.each(TEXT_PAIRS)("palette text $text on $background meets WCAG AA", (pair) => {
    const ratio = contrast(PALETTE[pair.text], PALETTE[pair.background]);
    expect(ratio).toBeGreaterThanOrEqual(pair.large ? WCAG_AA_LARGE_TEXT : WCAG_AA_TEXT);
  });

  it("uses only palette colours, stacks below 820 px and shows keyboard focus", async () => {
    const { html } = page(await analysedDb(["missed-rook-skewer"]));
    const style = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
    const colours = new Set(Object.values(PALETTE));
    for (const [colour] of style.matchAll(/#[0-9a-f]{6}\b/gi)) expect(colours).toContain(colour);
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    const phone = style.slice(style.indexOf("@media (max-width:820px){"));
    expect(phone).toContain("\n.card{grid-template-columns:minmax(0,1fr);");
    expect(style).toContain("button:focus-visible{outline:3px solid var(--focus)");
  });
});

describe("M1-13 AC11: privacy", () => {
  it("the page holds no username, game id, rating or game link", async () => {
    const db = await analysedDb(["missed-rook-skewer"]);
    const { html } = page(db);
    expect(html).not.toContain(SKEWER);
    expect(html).not.toMatch(/username|rating|chess\.com/i);
    expect(
      checkFile("docs/evidence/M1-13/last-game.html", readFileSync(EVIDENCE_PAGE, "utf8")),
    ).toEqual([]);
  });
});

describe("M1-13 AC12: docs", () => {
  it("coach report --help describes the page and --no-open", () => {
    const result = spawnSync(
      process.execPath,
      [join(ROOT, "src/cli/index.ts"), "report", "--help"],
      {
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(
      /--no-open\s+write the board page but don't open it in the browser/,
    );
    expect(result.stdout).toContain("~/.chess-coach/reports/last-game.html");
    expect(result.stdout).toContain("What your move allowed");
    expect(result.stdout).toContain("The better move");
  });

  it("the README's usage section describes the board page and --no-open", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    const usage = readme.slice(readme.indexOf("## Usage"));
    const section = usage.slice(0, usage.indexOf("\n## ", 3));
    expect(section).toContain("last-game.html");
    expect(section).toContain("--no-open");
  });
});
