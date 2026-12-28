/** M2-08: the accepted limits and error texts (spec 15, questions 10, 12 and 25). */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { analyzeCommand } from "../../../src/cli/commands/analyze.ts";
import { initCommand } from "../../../src/cli/commands/init.ts";
import { downloadNewGames, syncCommand } from "../../../src/cli/commands/sync.ts";
import { configPath, loadConfig } from "../../../src/config/index.ts";
import {
  CHESSCOM_RETRY_AFTER_MAX_MS,
  ChessComRateLimitedError,
  EngineNotFoundError,
  MONTH_END_MARGIN_MS,
} from "../../../src/core/index.ts";
import { isMonthComplete, monthEndMs } from "../../../src/data/chesscom/archives.ts";
import { ChessComClient } from "../../../src/data/chesscom/http.ts";
import { deps, tempHome } from "../M1-01/helpers.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const NOW = Date.UTC(2026, 11, 27, 12);
const URL_ANY = "https://example.invalid/profile";
const RATE_LIMITED = [
  "Error: chess.com is rate-limiting requests",
  "Fix: Wait a few minutes and run the command again.",
];

let home: string;
let cleanup: () => void;
beforeEach(() => {
  ({ home, cleanup } = tempHome());
});
afterEach(() => cleanup());

function writeConfig(value: unknown): void {
  const path = configPath(home);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value));
}

const goodConfig = () => ({
  username: "Me",
  engine: { path: "/usr/bin/stockfish" },
  dbPath: join(home, "coach.db"),
});

/** A chess.com that answers each request with the next response; the last one repeats. */
function chessCom(...answers: { status: number; retryAfter?: string }[]) {
  const calls: string[] = [];
  const sleeps: number[] = [];
  const fetch = (async (input: string | URL | Request) => {
    calls.push(String(input));
    const { status, retryAfter } = answers[Math.min(calls.length, answers.length) - 1] ?? {
      status: 200,
    };
    return new Response("{}", {
      status,
      ...(retryAfter === undefined ? {} : { headers: { "Retry-After": retryAfter } }),
    });
  }) as typeof globalThis.fetch;
  const sleep = async (ms: number) => {
    sleeps.push(ms);
  };
  return { fetch, sleep, calls, sleeps };
}

const maxSeconds = CHESSCOM_RETRY_AFTER_MAX_MS / 1000;

describe("AC1 long waits", () => {
  const client = (fake: ReturnType<typeof chessCom>) =>
    new ChessComClient({ fetch: fake.fetch, sleep: fake.sleep, now: () => NOW });

  it("a longer wait than the limit stops at once, with no wait and no retry", async () => {
    const fake = chessCom({ status: 429, retryAfter: String(maxSeconds + 1) });
    const error = await client(fake)
      .get(URL_ANY)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChessComRateLimitedError);
    expect((error as ChessComRateLimitedError).retryAfterMs).toBe((maxSeconds + 1) * 1000);
    expect(fake.calls).toHaveLength(1);
    expect(fake.sleeps).toEqual([]);
  });

  it("a wait of exactly the limit is kept to, then retried", async () => {
    const fake = chessCom({ status: 429, retryAfter: String(maxSeconds) }, { status: 200 });
    expect((await client(fake).get(URL_ANY)).status).toBe(200);
    expect(fake.sleeps).toContain(CHESSCOM_RETRY_AFTER_MAX_MS);
    expect(fake.calls).toHaveLength(2);
  });

  it("a Retry-After date is measured from the injected clock", async () => {
    const at = (ms: number) => new Date(NOW + ms).toUTCString();
    const late = chessCom({ status: 429, retryAfter: at(CHESSCOM_RETRY_AFTER_MAX_MS + 1000) });
    await expect(client(late).get(URL_ANY)).rejects.toBeInstanceOf(ChessComRateLimitedError);
    expect(late.sleeps).toEqual([]);

    const soon = chessCom({ status: 429, retryAfter: at(60_000) }, { status: 200 });
    await client(soon).get(URL_ANY);
    expect(soon.sleeps).toContain(60_000);
  });

  it("coach init stops with the rate-limit error and writes no config", async () => {
    const fake = chessCom({ status: 429, retryAfter: "3600" });
    const { deps: d, errors } = deps(home, { fetch: fake.fetch, sleep: fake.sleep });
    expect(await initCommand({ username: "Me" }, d)).toBe(1);
    expect(errors).toEqual(RATE_LIMITED);
    expect(fake.calls).toHaveLength(1);
    expect(existsSync(configPath(home))).toBe(false);
  });

  it("coach sync stops with the rate-limit error", async () => {
    writeConfig(goodConfig());
    const fake = chessCom({ status: 429, retryAfter: "3600" });
    const errors: string[] = [];
    const code = await syncCommand(
      {},
      { home, fetch: fake.fetch, sleep: fake.sleep, out: () => {}, err: (l) => errors.push(l) },
    );
    expect(code).toBe(1);
    expect(errors).toEqual(RATE_LIMITED);
    expect(fake.calls).toHaveLength(1);
    expect(fake.sleeps).toEqual([]);
  });

  it("coach analyze warns and goes on with the saved games, as for any rate limit", async () => {
    writeConfig(goodConfig());
    const fake = chessCom({ status: 429, retryAfter: "3600" });
    const errors: string[] = [];
    const code = await analyzeCommand({
      home,
      out: () => {},
      err: (l) => errors.push(l),
      download: () => downloadNewGames({ home, fetch: fake.fetch, sleep: fake.sleep }),
    });
    expect(code).toBe(0);
    expect(errors).toEqual([
      "Warning: chess.com is rate-limiting requests; new games may be missing. Analysing the games already saved.",
    ]);
    expect(fake.calls).toHaveLength(1);
    expect(fake.sleeps).toEqual([]);
  });
});

describe("AC2 month end", () => {
  const url = "https://example.invalid/games/2026/11";

  it("a month ends MONTH_END_MARGIN_MS after midnight UTC on the 1st, as before", () => {
    const end = Date.UTC(2026, 11, 1, 12);
    expect(monthEndMs(url)).toBe(Date.UTC(2026, 11, 1) + MONTH_END_MARGIN_MS);
    expect(monthEndMs(url)).toBe(end);
    expect(isMonthComplete(url, end - 1)).toBe(false);
    expect(isMonthComplete(url, end)).toBe(true);
  });

  it("archives.ts takes the constant from src/core and defines none of its own", () => {
    const source = readFileSync(join(ROOT, "src/data/chesscom/archives.ts"), "utf8");
    expect(source).toMatch(/MONTH_END_MARGIN_MS,\n\} from "\.\.\/\.\.\/core\/index\.ts";/);
    expect(source).not.toMatch(/const MONTH_END_MARGIN_MS/);
  });
});

describe("AC3 config fix", () => {
  const edit = (field: string) => `Edit "${field}" in ~/.chess-coach/config.json.`;
  const fixOf = (): unknown => {
    try {
      loadConfig(configPath(home));
    } catch (error) {
      return (error as { fix: string }).fix;
    }
    return null;
  };

  it.each([
    ["timeClasses[0]", { timeClasses: ["bullet2"] }],
    ["engine.path", { engine: { path: "" } }],
    ["username", { username: "" }],
    ["thresholds", { thresholds: { BLUNDER_DORP: 12 } }],
  ])("an invalid %s says to edit that field", (field, change) => {
    writeConfig({ ...goodConfig(), ...change });
    expect(fixOf()).toBe(edit(field));
  });

  it("a file that can't be read as a whole keeps the earlier fix", () => {
    writeConfig("not json");
    expect(fixOf()).toBe('Fix "(whole file)" in ~/.chess-coach/config.json, or run "coach init".');
  });

  it("coach analyze prints the fix", async () => {
    writeConfig({ ...goodConfig(), countMissedMate: "yes" });
    const errors: string[] = [];
    expect(await analyzeCommand({ home, out: () => {}, err: (l) => errors.push(l) })).toBe(1);
    expect(errors[1]).toBe(`Fix: ${edit("countMissedMate")}`);
  });

  it("coach init --force can't repair another field, so it says to edit it", async () => {
    writeConfig({ ...goodConfig(), timeClasses: ["bullet2"] });
    const { deps: d, errors } = deps(home);
    expect(await initCommand({ username: "Me", force: true }, d)).toBe(1);
    expect(errors[1]).toBe(`Fix: ${edit("timeClasses[0]")}`);
  });

  it.each([
    ["username", { username: " " }],
    ["engine.path", { username: "Me", engine: "" }],
  ])("coach init given an empty %s still offers coach init", async (field, options) => {
    const { deps: d, errors } = deps(home);
    expect(await initCommand(options, d)).toBe(1);
    expect(errors[1]).toBe(
      `Fix: Fix "${field}" in ~/.chess-coach/config.json, or run "coach init".`,
    );
  });
});

describe("AC4 name not found", () => {
  const FIX = "Fix: Check the username and run coach init again.";

  it.each([404, 410])("coach init on a %i says to check the username", async (status) => {
    const { deps: d, errors } = deps(home, { fetch: chessCom({ status }).fetch });
    expect(await initCommand({ username: "NoSuchUser" }, d)).toBe(1);
    expect(errors).toEqual(['Error: chess.com has no player: no player named "NoSuchUser"', FIX]);
  });

  it("says the same when a config already exists", async () => {
    writeConfig(goodConfig());
    const { deps: d, errors } = deps(home, { fetch: chessCom({ status: 404 }).fetch });
    expect(await initCommand({ username: "NoSuchUser", force: true }, d)).toBe(1);
    expect(errors[1]).toBe(FIX);
  });
});

describe("AC5 install hint", () => {
  const PLAIN = "Fix: Install Stockfish and set engine.path in ~/.chess-coach/config.json.";

  async function run(platform: NodeJS.Platform): Promise<string[]> {
    const fixtureHome = makeFixtureHome();
    try {
      const errors: string[] = [];
      await analyzeCommand({
        home: fixtureHome,
        out: () => {},
        err: (line) => errors.push(line),
        openEngine: () => Promise.reject(new EngineNotFoundError("/usr/bin/stockfish")),
        platform,
      });
      return errors;
    } finally {
      rmSync(fixtureHome, { recursive: true, force: true });
    }
  }

  it("on macOS the hint is part of the Fix line and is printed once", async () => {
    const errors = await run("darwin");
    const { fix } = new EngineNotFoundError("/usr/bin/stockfish", { platform: "darwin" });
    expect(errors).toEqual(["Error: Stockfish not found at /usr/bin/stockfish", `Fix: ${fix}`]);
    expect(errors.join("\n").split("brew install stockfish")).toHaveLength(2);
  });

  it("on other systems there is no hint", async () => {
    expect(await run("linux")).toEqual(["Error: Stockfish not found at /usr/bin/stockfish", PLAIN]);
  });
});
