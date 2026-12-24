/** M1-01 acceptance tests: `coach init`, the config loader and the chess.com HTTP client. */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fixtureConfig } from "../../../scripts/evidence.ts";
import { InitUsageError, initCommand, runInit } from "../../../src/cli/commands/init.ts";
import { buildProgram } from "../../../src/cli/program.ts";
import {
  configPath,
  FALLBACK_ENGINE_PATH,
  loadConfig,
  parseConfig,
} from "../../../src/config/index.ts";
import {
  CHESSCOM_BACKOFF_FIRST_MS,
  CHESSCOM_MAX_RETRIES,
  CHESSCOM_REQUEST_DELAY_MS,
  ChessComNotFoundError,
  ChessComRateLimitedError,
  ChessComUnavailableError,
  ConfigInvalidError,
  ConfigMissingError,
} from "../../../src/core/index.ts";
import { ChessComClient } from "../../../src/data/chesscom/http.ts";
import { openDatabase } from "../../../src/db/index.ts";
import { deps as baseDeps, fakeFetch, tempHome } from "./helpers.ts";

// M1-17 AC9: the operating system is passed in, so Homebrew's folders on a Mac don't change
// what these tests check.
const deps: typeof baseDeps = (home, overrides = {}) =>
  baseDeps(home, { platform: "linux", ...overrides });

let home: string;
let cleanup: () => void;
beforeEach(() => {
  ({ home, cleanup } = tempHome());
});
afterEach(() => cleanup());

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
}

describe("AC1 writes config", () => {
  it("writes rapid, the default engine and database paths, and migrates the database", async () => {
    const { deps: d } = deps(home);
    expect(await runInit({ username: "MyName" }, d)).toBe(true);

    const written = readJson(configPath(home));
    expect(written).toMatchObject({
      username: "MyName",
      timeClasses: ["rapid"],
      engine: { path: FALLBACK_ENGINE_PATH },
      dbPath: "~/.chess-coach/coach.db",
    });
    const db = openDatabase(join(home, ".chess-coach", "coach.db"));
    const migrations = db.prepare("SELECT name FROM schema_migrations").all();
    db.close();
    expect(migrations).toEqual([{ name: "001-initial.sql" }, { name: "002-focuses.sql" }]);
  });

  it("uses the stockfish found on PATH as the default engine path", async () => {
    const bin = join(home, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "stockfish"), "#!/bin/sh\n", { mode: 0o755 });
    const { deps: d } = deps(home, { pathEnv: bin });
    await runInit({ username: "MyName" }, d);
    expect(loadConfig(configPath(home)).engine.path).toBe(join(bin, "stockfish"));
  });
});

describe("AC2 interactive", () => {
  it("asks for the username and engine path with defaults shown, and writes the AC1 config", async () => {
    const { deps: d, asked } = deps(home, {
      interactive: true,
      ask: async (message, defaultValue) => {
        asked.push({ message, defaultValue });
        return message.includes("username") ? "MyName" : defaultValue;
      },
    });
    await runInit({}, d);
    expect(asked).toEqual([
      { message: "chess.com username", defaultValue: "" },
      { message: "Path to Stockfish", defaultValue: FALLBACK_ENGINE_PATH },
    ]);

    const other = tempHome();
    try {
      await runInit({ username: "MyName" }, deps(other.home).deps);
      expect(readJson(configPath(home))).toEqual(readJson(configPath(other.home)));
    } finally {
      other.cleanup();
    }
  });

  it("without a terminal and without --username, asks nothing and explains the flag", async () => {
    const { deps: d, asked } = deps(home);
    await expect(runInit({}, d)).rejects.toThrow(InitUsageError);
    expect(asked).toEqual([]);
    expect(existsSync(configPath(home))).toBe(false);
  });
});

describe("AC3 unknown user", () => {
  it("a 404 gives the not-found error with its fix and writes no config", async () => {
    const { deps: d } = deps(home, { fetch: fakeFetch([404]).fetch });
    const error = await runInit({ username: "NoSuchUser" }, d).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChessComNotFoundError);
    expect((error as ChessComNotFoundError).message).toContain("NoSuchUser");
    expect((error as ChessComNotFoundError).fix).toMatch(/coach init/);
    expect(existsSync(configPath(home))).toBe(false);
    expect(existsSync(join(home, ".chess-coach", "coach.db"))).toBe(false);
  });

  it("the command prints the error and the fix and exits non-zero", async () => {
    const { deps: d, errors } = deps(home, { fetch: fakeFetch([404]).fetch });
    expect(await initCommand({ username: "NoSuchUser" }, d)).toBe(1);
    expect(errors).toEqual([
      'Error: chess.com has no player: no player named "NoSuchUser"',
      "Fix: Check the username in ~/.chess-coach/config.json, or run coach init.",
    ]);
    expect(existsSync(configPath(home))).toBe(false);
  });
});

describe("AC4 username handling", () => {
  it('stores " MyName " trimmed with its case kept, and requests it lowercased', async () => {
    const fake = fakeFetch([200]);
    const { deps: d } = deps(home, { fetch: fake.fetch });
    await runInit({ username: " MyName " }, d);
    expect(readJson(configPath(home)).username).toBe("MyName");
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]?.url.endsWith("/pub/player/myname")).toBe(true);
  });
});

describe("AC5 invalid config", () => {
  it('names the field and the fix for timeClasses: ["bullet2"]', () => {
    const path = configPath(home);
    writeJson(path, { ...fixtureConfig(home), timeClasses: ["bullet2"] });
    const error = (() => {
      try {
        loadConfig(path);
      } catch (e) {
        return e;
      }
    })() as ConfigInvalidError;
    expect(error).toBeInstanceOf(ConfigInvalidError);
    expect(error.field).toBe("timeClasses[0]");
    expect(error.message).toContain("timeClasses[0]");
    expect(error.fix).toContain("timeClasses[0]");
    expect(error.fix).toContain("~/.chess-coach/config.json");
  });

  it("names nested and threshold fields", () => {
    expect(() => parseConfig({ ...fixtureConfig(home), engine: { path: "" } })).toThrow(
      /"engine\.path"/,
    );
    expect(() => parseConfig({ ...fixtureConfig(home), thresholds: { BLUNDER_DORP: 12 } })).toThrow(
      /"thresholds"/,
    );
  });

  it("a missing config file says to run coach init", () => {
    const error = (() => {
      try {
        loadConfig(configPath(home));
      } catch (e) {
        return e;
      }
    })() as ConfigMissingError;
    expect(error).toBeInstanceOf(ConfigMissingError);
    expect(error.fix).toContain("coach init");
  });

  it("accepts the evidence home's config", () => {
    expect(parseConfig(fixtureConfig(home))).toEqual(fixtureConfig(home));
  });
});

describe("AC6 existing config", () => {
  const extra = {
    timeClasses: ["rapid", "blitz"],
    dbPath: "~/elsewhere/coach.db",
    userAgentContact: "me at example dot org",
    thresholds: { BLUNDER_DROP: 12 },
    countMissedMate: false,
    myNote: "keep me",
    engine: { path: "/old/stockfish", extraFlag: true },
  };

  it("asks before overwriting, and keeps the file when the owner says no", async () => {
    const path = configPath(home);
    writeJson(path, { ...fixtureConfig(home), ...extra });
    const before = readFileSync(path, "utf8");
    const questions: string[] = [];
    const fake = fakeFetch([200]);
    const { deps: d, lines } = deps(home, {
      interactive: true,
      fetch: fake.fetch,
      confirm: async (message) => {
        questions.push(message);
        return false;
      },
    });
    expect(await runInit({ username: "Other" }, d)).toBe(false);
    expect(questions).toHaveLength(1);
    expect(questions[0]).toContain("Overwrite");
    expect(lines.join("\n")).toContain("Kept");
    expect(readFileSync(path, "utf8")).toBe(before);
    expect(fake.requests).toEqual([]);
  });

  it("overwrites after a yes and keeps every field it didn't ask about", async () => {
    const path = configPath(home);
    writeJson(path, { ...fixtureConfig(home), ...extra });
    const { deps: d } = deps(home, { interactive: true, confirm: async () => true });
    await runInit({ username: "Other", engine: "/new/stockfish" }, d);
    const written = readJson(path);
    expect(written).toMatchObject({
      ...extra,
      username: "Other",
      engine: { path: "/new/stockfish", extraFlag: true },
      llm: fixtureConfig(home).llm,
    });
  });

  it("--force overwrites without asking, keeping the old engine path when none is given", async () => {
    const path = configPath(home);
    writeJson(path, { ...fixtureConfig(home), ...extra });
    const asked: string[] = [];
    const { deps: d } = deps(home, {
      confirm: async (message) => {
        asked.push(message);
        return false;
      },
    });
    await runInit({ username: "Other", force: true }, d);
    expect(asked).toEqual([]);
    expect(readJson(path)).toMatchObject({ ...extra, username: "Other" });
  });

  it("without a terminal and without --force, refuses and leaves the file alone", async () => {
    const path = configPath(home);
    writeJson(path, fixtureConfig(home));
    const before = readFileSync(path, "utf8");
    await expect(runInit({ username: "Other" }, deps(home).deps)).rejects.toThrow(/--force/);
    expect(readFileSync(path, "utf8")).toBe(before);
  });
});

describe("AC7 help", () => {
  it("coach init --help documents --username, --engine and --force", async () => {
    const program = await buildProgram();
    const init = program.commands.find((c) => c.name() === "init");
    const help = init?.helpInformation() ?? "";
    for (const flag of ["--username <name>", "--engine <path>", "--force"]) {
      expect(help).toContain(flag);
    }
  });
});

describe("AC8 chess.com HTTP client", () => {
  function client(statuses: number[], contact?: string) {
    const fake = fakeFetch(statuses);
    const sleeps: number[] = [];
    const c = new ChessComClient({
      fetch: fake.fetch,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      userAgentContact: contact,
    });
    return { c, fake, sleeps };
  }

  it("runs requests one at a time, with the delay between them", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const sleeps: number[] = [];
    const c = new ChessComClient({
      fetch: (async () => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        return new Response("{}", { status: 200 });
      }) as typeof fetch,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    await Promise.all([c.get("https://a/1"), c.get("https://a/2"), c.get("https://a/3")]);
    expect(maxInFlight).toBe(1);
    expect(sleeps).toEqual([CHESSCOM_REQUEST_DELAY_MS, CHESSCOM_REQUEST_DELAY_MS]);
  });

  it("retries a 429 with doubling back-off, then succeeds", async () => {
    const { c, fake, sleeps } = client([429, 429, 200]);
    expect((await c.get("https://a/1")).status).toBe(200);
    expect(fake.requests).toHaveLength(3);
    expect(sleeps.filter((ms) => ms !== CHESSCOM_REQUEST_DELAY_MS)).toEqual([
      CHESSCOM_BACKOFF_FIRST_MS,
      CHESSCOM_BACKOFF_FIRST_MS * 2,
    ]);
  });

  it("gives the rate-limit error after the retry limit", async () => {
    const { c, fake } = client([429]);
    await expect(c.get("https://a/1")).rejects.toBeInstanceOf(ChessComRateLimitedError);
    expect(fake.requests).toHaveLength(CHESSCOM_MAX_RETRIES + 1);
  });

  it("gives the unavailable error for a 5xx and for a network error", async () => {
    await expect(client([503]).c.get("https://a/1")).rejects.toMatchObject({ status: 503 });
    const down = new ChessComClient({
      fetch: (async () => {
        throw new TypeError("fetch failed");
      }) as typeof fetch,
      sleep: async () => {},
    });
    const error = await down.get("https://a/1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChessComUnavailableError);
    expect((error as ChessComUnavailableError).status).toBeNull();
  });

  it("names the tool in the User-Agent and adds the contact only when configured", async () => {
    const plain = client([200]);
    await plain.c.get("https://a/1");
    const ua = plain.fake.requests[0]?.headers["User-Agent"] ?? "";
    expect(ua).toMatch(/^chess-coach/);
    expect(ua).not.toContain("contact");

    const withContact = client([200], "me at example dot org");
    await withContact.c.get("https://a/1");
    expect(withContact.fake.requests[0]?.headers["User-Agent"]).toContain(
      "contact: me at example dot org",
    );
  });

  it("passes request headers through and hands back a 304 with its headers", async () => {
    const c = new ChessComClient({
      fetch: (async (_url: string, init?: RequestInit) => {
        const headers = init?.headers as Record<string, string>;
        expect(headers["If-None-Match"]).toBe('"abc"');
        return new Response(null, { status: 304, headers: { ETag: '"abc"' } });
      }) as typeof fetch,
      sleep: async () => {},
    });
    const response = await c.get("https://a/1", { "If-None-Match": '"abc"' });
    expect(response.status).toBe(304);
    expect(response.headers.get("etag")).toBe('"abc"');
    expect(response.body).toBe("");
  });

  it("init's player lookup goes through the client: a 5xx is the unavailable error", async () => {
    const { deps: d } = deps(home, { fetch: fakeFetch([500]).fetch });
    await expect(runInit({ username: "MyName" }, d)).rejects.toBeInstanceOf(
      ChessComUnavailableError,
    );
    expect(existsSync(configPath(home))).toBe(false);
  });
});
