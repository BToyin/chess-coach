/**
 * M1-19 AC1 to AC5: `coach analyze` downloads new games first, exactly as `coach sync` does,
 * prints one line about it, and carries on with the games already saved when chess.com can't
 * be reached. A fake chess.com answers from the recorded archives; a fake engine analyses.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyzeCommand,
  CHECKING_LINE,
  NO_SYNC_HINT,
  nothingToAnalyse,
  runAnalyze,
} from "../../../src/cli/commands/analyze.ts";
import { runSync } from "../../../src/cli/commands/sync.ts";
import { configPath } from "../../../src/config/index.ts";
import {
  DEC,
  fakeChessCom,
  LIST_URL,
  NOV,
  recordedGames,
  deps as syncDeps,
  tempHome,
  uuid,
  variant,
} from "../M1-02/helpers.ts";
import { analyzeDeps, archive, dec, dump, namesNewestFirst, nov } from "./helpers.ts";

let t: ReturnType<typeof tempHome>;
const extraHomes: ReturnType<typeof tempHome>[] = [];
beforeEach(() => {
  t = tempHome();
});
afterEach(() => {
  t.cleanup();
  for (const h of extraHomes.splice(0)) h.cleanup();
});

/** The stored games and plies of a home, read once. */
function stored(home: ReturnType<typeof tempHome>) {
  const db = home.db();
  try {
    return dump(db);
  } finally {
    db.close();
  }
}

function names(home: ReturnType<typeof tempHome>): string[] {
  const db = home.db();
  try {
    return namesNewestFirst(db);
  } finally {
    db.close();
  }
}

/** The game lines `coach analyze --verbose` prints, each game's name followed by its blunders. */
const gameLines = (out: string[]) => out.filter((line) => line.startsWith("  "));

const WARNING_END = "; new games may be missing. Analysing the games already saved.";

describe("M1-19 AC1: downloads, then analyses", () => {
  it("sends the same requests and stores the same games and moves as coach sync, over two runs", async () => {
    const syncHome = tempHome();
    extraHomes.push(syncHome);
    const syncServer = fakeChessCom(archive());
    for (let run = 0; run < 2; run++)
      await runSync({}, syncDeps(syncHome.home, syncServer.fetch).deps);

    const server = fakeChessCom(archive());
    for (let run = 0; run < 2; run++) await runAnalyze(analyzeDeps(t.home, server.fetch).deps);

    expect(server.requests).toEqual(syncServer.requests);
    // Run 2: November is complete and skipped; December is asked for with its ETag.
    expect(server.requests.map((r) => r.url)).toEqual([LIST_URL, NOV, DEC, LIST_URL, DEC]);
    expect(server.requests[4]?.headers["If-None-Match"]).toBe('W/"dec-1"');
    const analysed = stored(t);
    expect(analysed.games).toHaveLength(6);
    expect(analysed.plies.length).toBeGreaterThan(0);
    expect(analysed).toEqual(stored(syncHome));
  });

  it("analyses the new games in the same run, newest first", async () => {
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch);
    const counts = await runAnalyze(run.deps, { verbose: true });
    expect(counts?.gamesDone).toBe(6);
    expect(run.out().slice(0, 2)).toEqual(["Checked chess.com: 6 new games.", "Analysed 6 games."]);
    expect(gameLines(run.out())).toEqual(names(t).map((name) => `  ${name}: 0 blunders`));
  });

  it("keeps to the window: --recent 2 analyses the 2 newest of the new games", async () => {
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch);
    await runAnalyze(run.deps, { recent: 2, verbose: true });
    expect(run.out().slice(0, 2)).toEqual(["Checked chess.com: 6 new games.", "Analysed 2 games."]);
    expect(gameLines(run.out())).toEqual(
      names(t)
        .slice(0, 2)
        .map((name) => `  ${name}: 0 blunders`),
    );
  });
});

describe("M1-19 AC2: one line for the download", () => {
  it("says how many new games, before any analysis output", async () => {
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch);
    await runAnalyze(run.deps);
    expect(run.printed[0]).toEqual({ to: "out", line: "Checked chess.com: 6 new games." });
    expect(run.out().filter((line) => line.startsWith("Checked chess.com"))).toHaveLength(1);
  });

  it("says 1 new game", async () => {
    const one = archive({ nov: nov([recordedGames("2026-11")[0] ?? {}]), dec: dec([]) });
    const run = analyzeDeps(t.home, fakeChessCom(one).fetch);
    await runAnalyze(run.deps);
    expect(run.out()[0]).toBe("Checked chess.com: 1 new game.");
  });

  it("says no new games, then the Nothing to analyse message", async () => {
    const server = fakeChessCom(archive());
    await runAnalyze(analyzeDeps(t.home, server.fetch).deps);
    const again = analyzeDeps(t.home, server.fetch);
    await runAnalyze(again.deps);
    expect(again.out()).toEqual(["Checked chess.com: no new games.", nothingToAnalyse()]);
  });

  it("counts unreadable games (bad game data, a PGN that can't be read) without naming them", async () => {
    const base = recordedGames("2026-11")[0] ?? {};
    const noOwner = variant(base, uuid(302), { black: { username: "Opponent" } });
    const badPgn = variant(base, uuid(401), {
      pgn: String(base.pgn).replace("2. f3 {", "2. Qh8 {"),
    });
    const server = fakeChessCom(
      archive({ nov: nov([...recordedGames("2026-11"), noOwner, badPgn]), dec: dec([]) }),
    );
    const run = analyzeDeps(t.home, server.fetch);
    await runAnalyze(run.deps);
    // coach sync counts the game with the bad PGN as new too: it is stored, without moves.
    expect(run.out()[0]).toBe("Checked chess.com: 4 new games (2 unreadable games skipped).");
    expect(run.out().join("\n")).not.toContain(uuid(401));
  });

  it("says 1 unreadable game skipped", async () => {
    const base = recordedGames("2026-11")[0] ?? {};
    const noOwner = variant(base, uuid(302), { black: { username: "Opponent" } });
    const server = fakeChessCom(archive({ nov: nov([noOwner]), dec: dec([]) }));
    const run = analyzeDeps(t.home, server.fetch);
    await runAnalyze(run.deps);
    expect(run.out()[0]).toBe("Checked chess.com: no new games (1 unreadable game skipped).");
  });

  it("prints no month lines and no game id, username, rating or link", async () => {
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch);
    await runAnalyze(run.deps);
    const text = run.printed.map((p) => p.line ?? "").join("\n");
    expect(text).not.toMatch(/^\d{4}-\d{2}:/m);
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/\bMe\b|Opponent/);
    expect(text).not.toMatch(/00000000-0000/);
    const ratings = [...recordedGames("2026-11"), ...recordedGames("2026-12")].flatMap((g) =>
      ["white", "black"].map((side) => String((g[side] as { rating: number }).rating)),
    );
    for (const rating of new Set(ratings)) expect(text).not.toContain(rating);
  });
});

describe("M1-19 AC3: progress while downloading", () => {
  it("shows Checking chess.com for new games… and clears it before the next output", async () => {
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch, { progress: true });
    await runAnalyze(run.deps);
    expect(run.printed.slice(0, 3)).toEqual([
      { to: "progress", line: CHECKING_LINE },
      { to: "progress", line: null },
      { to: "out", line: "Checked chess.com: 6 new games." },
    ]);
    expect(CHECKING_LINE).toBe("Checking chess.com for new games…");
  });

  it("prints nothing extra without a progress callback", async () => {
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch);
    await runAnalyze(run.deps);
    expect(run.printed.every((p) => p.to === "out")).toBe(true);
    expect(run.out()).not.toContain(CHECKING_LINE);
  });
});

describe("M1-19 AC4: offline or rate-limited, warn and carry on", () => {
  /** Saves November's 3 games with coach sync, as an earlier run would have. */
  async function saveNovember() {
    await runSync({}, syncDeps(t.home, fakeChessCom(archive({ dec: dec([]) })).fetch).deps);
  }

  const timeout = (async () => {
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  }) as typeof fetch;

  const cases: [string, () => typeof fetch, string][] = [
    [
      "a network error",
      () => fakeChessCom(archive(), { fail: new Set([LIST_URL]) }).fetch,
      "Could not reach chess.com",
    ],
    ["a timeout", () => timeout, "Could not reach chess.com"],
    [
      "a 5xx",
      () => fakeChessCom(archive({ list: { status: 503 } })).fetch,
      "chess.com answered with HTTP 503",
    ],
    [
      "429 every time",
      () => fakeChessCom(archive({ list: { status: 429 } })).fetch,
      "chess.com is rate-limiting requests",
    ],
  ];

  for (const [what, fetchFn, message] of cases) {
    it(`on ${what}: one warning line, then the games already saved, exit code 0`, async () => {
      await saveNovember();
      const run = analyzeDeps(t.home, fetchFn());
      expect(await analyzeCommand(run.deps, { verbose: true })).toBe(0);
      expect(run.err()).toEqual([`Warning: ${message}${WARNING_END}`]);
      expect(run.out()[0]).toBe("Analysed 3 games.");
      expect(gameLines(run.out())).toHaveLength(3);
    });
  }

  it("prints the example warning of the task file word for word", async () => {
    const run = analyzeDeps(t.home, timeout);
    await analyzeCommand(run.deps);
    expect(run.err()).toEqual([
      "Warning: Could not reach chess.com; new games may be missing. Analysing the games already saved.",
    ]);
  });

  it("analyses the games stored before the failure", async () => {
    const server = fakeChessCom(archive({ dec: { status: 503 } }));
    const run = analyzeDeps(t.home, server.fetch);
    expect(await analyzeCommand(run.deps)).toBe(0);
    expect(run.err()).toEqual([`Warning: chess.com answered with HTTP 503${WARNING_END}`]);
    expect(run.out()[0]).toBe("Analysed 3 games.");
    expect(stored(t).games).toHaveLength(3);
  });

  it("clears the progress line before the warning", async () => {
    const run = analyzeDeps(t.home, timeout, { progress: true });
    await analyzeCommand(run.deps);
    expect(run.printed.slice(0, 3)).toEqual([
      { to: "progress", line: CHECKING_LINE },
      { to: "progress", line: null },
      { to: "err", line: `Warning: Could not reach chess.com${WARNING_END}` },
    ]);
  });
});

describe("M1-19 AC5: unknown username, stop", () => {
  it("prints Error, Fix and the --no-sync line, starts no engine, exits 1", async () => {
    await runSync({}, syncDeps(t.home, fakeChessCom(archive({ dec: dec([]) })).fetch).deps);
    const run = analyzeDeps(t.home, fakeChessCom(archive({ list: { status: 404 } })).fetch);
    expect(await analyzeCommand(run.deps)).toBe(1);
    expect(run.err()).toEqual([
      'Error: chess.com has no player: no game archives for "Me"',
      "Fix: Check the username in ~/.chess-coach/config.json, or run coach init.",
      NO_SYNC_HINT,
    ]);
    expect(NO_SYNC_HINT).toBe('To analyse the games already saved, run "coach analyze --no-sync".');
    expect(run.out()).toEqual([]);
    expect(run.engine.opened).toBe(0);
  });

  it("stops before any request when the config is missing", async () => {
    const home = mkdtempSync(join(tmpdir(), "coach-m1-19-"));
    try {
      const download = vi.fn();
      const run = analyzeDeps(home, fakeChessCom(archive()).fetch);
      expect(await analyzeCommand({ ...run.deps, download })).toBe(1);
      expect(download).not.toHaveBeenCalled();
      expect(run.err()[0]).toMatch(/^Error: No config file at /);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("stops before any request when the config is invalid", async () => {
    writeFileSync(configPath(t.home), '{ "username": 7 }\n');
    const download = vi.fn();
    const run = analyzeDeps(t.home, fakeChessCom(archive()).fetch);
    expect(await analyzeCommand({ ...run.deps, download })).toBe(1);
    expect(download).not.toHaveBeenCalled();
    expect(run.err()[0]).toMatch(/^Error: /);
  });
});
