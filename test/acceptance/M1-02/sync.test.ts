/** M1-02 acceptance tests: `coach sync` against a fake chess.com (injected `fetch`, no network). */

import { readFileSync, writeFileSync } from "node:fs";
import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runSync, syncCommand } from "../../../src/cli/commands/sync.ts";
import { buildProgram } from "../../../src/cli/program.ts";
import { configPath } from "../../../src/config/index.ts";
import {
  CHESSCOM_BACKOFF_FIRST_MS,
  CHESSCOM_REQUEST_DELAY_MS,
  ChessComRateLimitedError,
  ChessComUnavailableError,
  type TimeClass,
} from "../../../src/core/index.ts";
import { userAgent } from "../../../src/data/chesscom/http.ts";
import {
  type Answer,
  DEC,
  deps,
  fakeChessCom,
  LIST_URL,
  NOV,
  NOW,
  recordedGames,
  routes,
  tempHome,
  uuid,
  variant,
} from "./helpers.ts";

const NOV_HEADERS = {
  ETag: 'W/"nov-1"',
  "Last-Modified": "Thursday, 03-Dec-2026 10:00:00 GMT+0000",
};
const DEC_HEADERS = { ETag: 'W/"dec-1"', "Last-Modified": "Friday, 18-Dec-2026 20:00:00 GMT+0000" };
const nov = (games = recordedGames("2026-11")): Answer => ({
  body: { games },
  headers: NOV_HEADERS,
});
const dec = (games = recordedGames("2026-12")): Answer => ({
  body: { games },
  headers: DEC_HEADERS,
});
const HOUR = 60 * 60 * 1000;

let home: string;
let cleanup: () => void;
let openDb: () => Database;

function setUp(timeClasses?: TimeClass[]) {
  cleanup?.();
  ({ home, cleanup, db: openDb } = tempHome(timeClasses));
}

beforeEach(() => setUp());
afterEach(() => cleanup());

function query<T>(sql: string): T[] {
  const db = openDb();
  try {
    return db.prepare(sql).all() as T[];
  } finally {
    db.close();
  }
}

const archives = () => query<Record<string, unknown>>("SELECT * FROM archives ORDER BY url");
const allGames = () => query<Record<string, unknown>>("SELECT * FROM games ORDER BY id");
const gameIds = () => allGames().map((g) => g.id);

describe("AC1 archives", () => {
  it("fetches each month in the archive list and stores its archives row with etag, last_modified and fetched_at", async () => {
    const server = fakeChessCom(routes(nov(), dec()));
    await runSync({}, deps(home, server.fetch).deps);

    expect(server.requests.map((r) => r.url)).toEqual([LIST_URL, NOV, DEC]);
    expect(archives()).toEqual([
      {
        url: NOV,
        etag: NOV_HEADERS.ETag,
        last_modified: NOV_HEADERS["Last-Modified"],
        fetched_at: NOW,
        is_complete: 1,
      },
      {
        url: DEC,
        etag: DEC_HEADERS.ETag,
        last_modified: DEC_HEADERS["Last-Modified"],
        fetched_at: NOW,
        is_complete: 0,
      },
    ]);
    expect(allGames()).toHaveLength(6);
  });

  it("stores null etag and last_modified when chess.com sends neither", async () => {
    const server = fakeChessCom(routes({ body: { games: [] } }));
    await runSync({}, deps(home, server.fetch).deps);
    expect(archives()[0]).toMatchObject({ url: NOV, etag: null, last_modified: null });
  });

  it("marks a month complete only once it is in the past and was fetched after it ended", async () => {
    const server = fakeChessCom(routes(nov()), { ignoreConditional: true });
    const run = (now: number) => runSync({}, deps(home, server.fetch, { now: () => now }).deps);
    const novComplete = () => archives().find((a) => a.url === NOV)?.is_complete;

    await run(Date.UTC(2026, 10, 30, 23)); // during November
    expect(novComplete()).toBe(0);
    // 06:00 UTC on 1 December is still 30 November in US time zones, where chess.com
    // files games, so November can still gain games.
    await run(Date.UTC(2026, 11, 1, 6));
    expect(novComplete()).toBe(0);
    await run(Date.UTC(2026, 11, 1, 12)); // November has ended everywhere
    expect(novComplete()).toBe(1);

    const before = server.requests.length;
    await run(Date.UTC(2026, 11, 2));
    expect(server.requests.slice(before).map((r) => r.url)).toEqual([LIST_URL, DEC]);
  });
});

describe("AC2 conditional requests", () => {
  it("sends If-None-Match and If-Modified-Since from the stored row", async () => {
    const server = fakeChessCom(routes(nov(), dec()));
    await runSync({}, deps(home, server.fetch).deps);
    await runSync({}, deps(home, server.fetch, { now: () => NOW + HOUR }).deps);

    const decRequests = server.requests.filter((r) => r.url === DEC);
    expect(decRequests[0]?.headers["If-None-Match"]).toBeUndefined();
    expect(decRequests[0]?.headers["If-Modified-Since"]).toBeUndefined();
    expect(decRequests[1]?.headers).toMatchObject({
      "If-None-Match": DEC_HEADERS.ETag,
      "If-Modified-Since": DEC_HEADERS["Last-Modified"],
    });
  });

  it("on a 304, stores nothing and changes nothing for that month", async () => {
    // The second December answer has a new game but the same ETag, so the server says 304.
    const extra = variant(recordedGames("2026-12")[0] ?? {}, uuid(2000), {});
    const server = fakeChessCom(routes(nov(), [dec(), dec([...recordedGames("2026-12"), extra])]));
    await runSync({}, deps(home, server.fetch).deps);
    const archivesBefore = archives();
    const gamesBefore = allGames();

    await runSync({}, deps(home, server.fetch, { now: () => NOW + HOUR }).deps);
    expect(server.requests.at(-1)?.url).toBe(DEC);
    expect(archives()).toEqual(archivesBefore);
    expect(allGames()).toEqual(gamesBefore);
    expect(gameIds()).not.toContain(uuid(2000));
  });

  it("M1-11: a 304 after the month ended marks it complete, and changes nothing else", async () => {
    // November is last fetched during November, then only ever answered with a 304.
    const extra = variant(recordedGames("2026-11")[0] ?? {}, uuid(2001), {});
    const server = fakeChessCom(routes([nov(), nov([...recordedGames("2026-11"), extra])]));
    const run = (now: number) => runSync({}, deps(home, server.fetch, { now: () => now }).deps);
    const novRow = () => archives().find((a) => a.url === NOV);

    await run(Date.UTC(2026, 10, 30, 23)); // during November
    const gamesBefore = allGames();
    const rowBefore = novRow();
    await run(Date.UTC(2026, 11, 1, 6)); // 304, but November may still gain games
    expect(novRow()).toEqual(rowBefore);
    expect(novRow()?.is_complete).toBe(0);

    const after = Date.UTC(2026, 11, 1, 12); // November has ended everywhere
    await run(after);
    expect(novRow()).toMatchObject({
      is_complete: 1,
      fetched_at: after,
      etag: NOV_HEADERS.ETag,
      last_modified: NOV_HEADERS["Last-Modified"],
    });
    expect(allGames()).toEqual(gamesBefore);
    expect(gameIds()).not.toContain(uuid(2001));

    const before = server.requests.length;
    await run(Date.UTC(2026, 11, 2));
    expect(server.requests.slice(before).map((r) => r.url)).not.toContain(NOV);
  });

  it("never requests a complete month again, whatever chess.com would answer", async () => {
    const server = fakeChessCom(
      routes([nov(), { status: 200, body: { games: [] }, headers: { ETag: 'W/"nov-2"' } }], dec()),
    );
    await runSync({}, deps(home, server.fetch).deps);
    expect(archives().find((a) => a.url === NOV)?.is_complete).toBe(1);

    for (let run = 1; run <= 3; run++) {
      await runSync({}, deps(home, server.fetch, { now: () => NOW + run * HOUR }).deps);
    }
    expect(server.requests.filter((r) => r.url === NOV)).toHaveLength(1);
  });
});

describe("AC3 filtering", () => {
  const mixedMonth = () => {
    const [rapid] = recordedGames("2026-11");
    const base = rapid ?? {};
    return [
      ...recordedGames("2026-11"),
      variant(base, uuid(101), { time_class: "blitz", time_control: "180+2" }),
      variant(base, uuid(102), { time_class: "daily", time_control: "1/259200" }),
      variant(base, uuid(103), { time_class: "bullet", time_control: "60" }),
      variant(base, uuid(104), { rules: "chess960" }),
      variant(base, uuid(105), { rules: "crazyhouse", time_class: "blitz" }),
      variant(base, uuid(106), { rules: "bughouse", time_class: "daily" }),
    ];
  };

  it("stores only rules = chess games in the default time class (rapid)", async () => {
    const server = fakeChessCom(routes(nov(mixedMonth())));
    const { deps: d, lines } = deps(home, server.fetch);
    await runSync({}, d);
    expect(gameIds()).toEqual([uuid(1), uuid(2), uuid(3)]);
    expect(lines[0]).toBe("2026-11: 3 new games");
  });

  it("stores rapid, blitz and daily standard games when the config lists those classes", async () => {
    setUp(["rapid", "blitz", "daily"]);
    const server = fakeChessCom(routes(nov(mixedMonth())));
    await runSync({}, deps(home, server.fetch).deps);
    expect(gameIds()).toEqual([uuid(1), uuid(2), uuid(3), uuid(101), uuid(102)]);
    expect(new Set(allGames().map((g) => g.rules))).toEqual(new Set(["chess"]));
  });
});

describe("AC4 game fields", () => {
  it("sets my_color by comparing the config username case-insensitively, for both colours", async () => {
    const path = configPath(home);
    writeFileSync(
      path,
      JSON.stringify({ ...JSON.parse(readFileSync(path, "utf8")), username: "mE" }),
    );
    const games = recordedGames("2026-11").map((g, i) =>
      i === 2 ? { ...g, white: { ...(g.white as object), username: "ME" } } : g,
    );
    const server = fakeChessCom(routes(nov(games)));
    await runSync({}, deps(home, server.fetch).deps);

    expect(server.requests[0]?.url).toBe(LIST_URL);
    expect(allGames().map((g) => [g.id, g.my_color])).toEqual([
      [uuid(1), "black"], // White "Opponent", Black "Me"
      [uuid(2), "white"], // White "Me"
      [uuid(3), "white"], // White "ME"
    ]);
  });

  it("parses base_ms and increment_ms from time_control, null when it can't be parsed", async () => {
    setUp(["rapid", "daily"]);
    const base = recordedGames("2026-11")[0] ?? {};
    const server = fakeChessCom(
      routes(
        nov([
          variant(base, uuid(201), { time_control: "600+5" }),
          variant(base, uuid(202), { time_control: "600" }),
          variant(base, uuid(203), { time_class: "daily", time_control: "1/259200" }),
          variant(base, uuid(204), { time_control: "-" }),
        ]),
      ),
    );
    await runSync({}, deps(home, server.fetch).deps);
    expect(allGames().map((g) => [g.time_control, g.base_ms, g.increment_ms])).toEqual([
      ["600+5", 600_000, 5_000],
      ["600", 600_000, 0],
      ["1/259200", null, null],
      ["-", null, null],
    ]);
  });

  it("stores the PGN result and Termination tag, end time in ms, ratings and the PGN", async () => {
    const [first, second] = recordedGames("2026-11");
    const game = variant(first ?? {}, uuid(1), {
      white: { ...(first?.white as object), rating: 1612 },
      black: { ...(first?.black as object), rating: 845 },
    });
    const server = fakeChessCom(routes(nov([game, second ?? {}])));
    await runSync({}, deps(home, server.fetch).deps);

    const [row, row2] = allGames();
    expect(row).toEqual({
      id: uuid(1),
      url: game.url,
      end_time: 1_700_000_000_000,
      time_class: "rapid",
      time_control: "600",
      base_ms: 600_000,
      increment_ms: 0,
      rules: "chess",
      my_color: "black",
      my_rating: 845,
      opp_rating: 1612,
      result: "0-1",
      termination: "Me won by checkmate",
      pgn: game.pgn,
      fetched_at: NOW,
    });
    expect(row2).toMatchObject({ result: "0-1", termination: "Opponent won on time" });
  });

  it("skips and reports a game with no final result, without the owner, or missing a field", async () => {
    const base = recordedGames("2026-11")[0] ?? {};
    const pgn = String(base.pgn);
    const server = fakeChessCom(
      routes(
        nov([
          ...recordedGames("2026-11"),
          variant(base, uuid(301), { pgn: pgn.replace('[Result "0-1"]', '[Result "*"]') }),
          variant(base, uuid(302), { black: { username: "Opponent" } }),
          variant(base, "", {}),
        ]),
      ),
    );
    const { deps: d, lines } = deps(home, server.fetch);
    await runSync({}, d);
    expect(gameIds()).toEqual([uuid(1), uuid(2), uuid(3)]);
    expect(lines[0]).toBe("2026-11: 3 new games (3 unreadable games skipped)");
  });
});

describe("AC5 etiquette", () => {
  it("sends every request through M1-01's client: one at a time, with the delay and User-Agent", async () => {
    const server = fakeChessCom(routes(nov(), dec()));
    const { deps: d, sleeps } = deps(home, server.fetch);
    await runSync({}, d);

    expect(server.requests).toHaveLength(3);
    expect(server.maxInFlight).toBe(1);
    for (const request of server.requests) {
      expect(request.headers["User-Agent"]).toBe(userAgent());
    }
    expect(sleeps).toEqual([CHESSCOM_REQUEST_DELAY_MS, CHESSCOM_REQUEST_DELAY_MS]);
  });

  it("retries a 429 during a month fetch after a back-off, and the run continues", async () => {
    const server = fakeChessCom(routes([{ status: 429 }, nov()], dec()));
    const { deps: d, sleeps, lines } = deps(home, server.fetch);
    expect(await syncCommand({}, d)).toBe(0);

    expect(server.requests.map((r) => r.url)).toEqual([LIST_URL, NOV, NOV, DEC]);
    expect(sleeps).toContain(CHESSCOM_BACKOFF_FIRST_MS);
    expect(allGames()).toHaveLength(6);
    expect(lines).toEqual(["2026-11: 3 new games", "2026-12: 3 new games", "Total: 6 new games."]);
  });

  it("gives the rate-limit error with its fix when the 429s don't stop, keeping earlier months", async () => {
    const server = fakeChessCom(routes(nov(), { status: 429 }));
    const { deps: d } = deps(home, server.fetch);
    await expect(runSync({}, d)).rejects.toBeInstanceOf(ChessComRateLimitedError);
    expect(allGames()).toHaveLength(3);
  });
});

describe("AC6 idempotent", () => {
  it("a second run against the same responses writes no new rows and requests no complete month", async () => {
    const server = fakeChessCom(routes(nov(), dec()));
    await runSync({}, deps(home, server.fetch).deps);
    const gamesBefore = allGames();
    const archivesBefore = archives();

    const firstRun = server.requests.length;
    const { deps: d, lines } = deps(home, server.fetch, { now: () => NOW + HOUR });
    const result = await runSync({}, d);
    expect(server.requests.slice(firstRun).map((r) => r.url)).toEqual([LIST_URL, DEC]);
    expect(result.newGames).toBe(0);
    expect(allGames()).toEqual(gamesBefore);
    expect(archives()).toEqual(archivesBefore);
    expect(lines).toEqual(["2026-12: unchanged", "Total: 0 new games (1 complete month skipped)."]);
  });

  it("writes no new game rows even when chess.com ignores the conditional request", async () => {
    const server = fakeChessCom(routes(nov(), dec()), { ignoreConditional: true });
    await runSync({}, deps(home, server.fetch).deps);
    const gamesBefore = allGames();

    const result = await runSync({}, deps(home, server.fetch, { now: () => NOW + HOUR }).deps);
    expect(result.newGames).toBe(0);
    expect(allGames()).toEqual(gamesBefore);
    expect(archives()).toHaveLength(2);
    expect(server.requests.filter((r) => r.url === NOV)).toHaveLength(1);
  });
});

describe("AC7 errors", () => {
  it("a network error gives the chess.com-unavailable error with its fix, and games already stored are kept", async () => {
    const server = fakeChessCom(routes(nov(), dec()), { fail: new Set([DEC]) });
    const { deps: d, lines, errors } = deps(home, server.fetch);
    expect(await syncCommand({}, d)).toBe(1);

    expect(lines).toEqual(["2026-11: 3 new games"]);
    expect(errors).toEqual([
      "Error: Could not reach chess.com",
      `Fix: ${new ChessComUnavailableError(null).fix}`,
    ]);
    expect(errors[1]).toMatch(/games already downloaded are kept/);
    expect(gameIds()).toEqual([uuid(1), uuid(2), uuid(3)]);
    expect(archives().map((a) => a.url)).toEqual([NOV]);
  });

  it("a 5xx on a month gives the same error and keeps the months stored before it", async () => {
    const server = fakeChessCom(routes(nov(), { status: 503 }));
    const { deps: d, errors } = deps(home, server.fetch);
    expect(await syncCommand({}, d)).toBe(1);
    expect(errors[0]).toBe("Error: chess.com answered with HTTP 503");
    expect(allGames()).toHaveLength(3);
  });

  it("a 5xx on the archive list keeps every game from earlier runs", async () => {
    const good = fakeChessCom(routes(nov(), dec()));
    await runSync({}, deps(home, good.fetch).deps);
    const gamesBefore = allGames();

    const down = fakeChessCom(new Map([[LIST_URL, { status: 500 }]]));
    const { deps: d, errors } = deps(home, down.fetch);
    expect(await syncCommand({}, d)).toBe(1);
    expect(errors[0]).toBe("Error: chess.com answered with HTTP 500");
    expect(allGames()).toEqual(gamesBefore);
  });
});

describe("AC8 output", () => {
  it("prints how many new games it stored per month and in total", async () => {
    const server = fakeChessCom(routes(nov(), dec(recordedGames("2026-12").slice(0, 1))));
    const { deps: d, lines, errors } = deps(home, server.fetch);
    expect(await syncCommand({}, d)).toBe(0);
    expect(lines).toEqual(["2026-11: 3 new games", "2026-12: 1 new game", "Total: 4 new games."]);
    expect(errors).toEqual([]);
  });

  it("--verbose logs each HTTP request with its status, including retries and conditional headers", async () => {
    const server = fakeChessCom(routes([{ status: 429 }, nov()], dec()));
    const { deps: d, errors } = deps(home, server.fetch);
    await runSync({ verbose: true }, d);
    expect(errors).toEqual([
      `GET ${LIST_URL} -> 200`,
      `GET ${NOV} -> 429`,
      `GET ${NOV} -> 200`,
      `GET ${DEC} -> 200`,
    ]);

    const second = deps(home, server.fetch, { now: () => NOW + HOUR });
    await runSync({ verbose: true }, second.deps);
    expect(second.errors).toEqual([
      `GET ${LIST_URL} -> 200`,
      `GET ${DEC} (If-None-Match, If-Modified-Since) -> 304`,
    ]);
  });

  it("coach sync --help documents --verbose", async () => {
    const program = await buildProgram();
    const help = program.commands.find((c) => c.name() === "sync")?.helpInformation() ?? "";
    expect(help).toMatch(/-v, --verbose\s+log each HTTP request/);
  });
});
