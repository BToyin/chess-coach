/**
 * Shared set-up for the M1-02 acceptance tests: a temporary HOME with a config, and a fake
 * chess.com built from the M0-05 recorded archives. No network.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixtureConfig } from "../../../scripts/evidence.ts";
import type { SyncDeps } from "../../../src/cli/commands/sync.ts";
import { configPath, writeConfig } from "../../../src/config/index.ts";
import type { TimeClass } from "../../../src/core/index.ts";
import { archiveListUrl } from "../../../src/data/chesscom/archives.ts";
import { openMigratedDatabase } from "../../../src/db/index.ts";

const FIXTURES = new URL("../../fixtures/chesscom/", import.meta.url);

/**
 * A recorded month's game objects (rapid standard games of the fixture player `Me`). The two
 * recorded months reuse the same dummy uuids, so December's get `…-1000` and up here.
 */
export function recordedGames(month: "2026-11" | "2026-12"): Record<string, unknown>[] {
  const text = readFileSync(new URL(`archive-${month}.json`, FIXTURES), "utf8");
  const games = (JSON.parse(text) as { games: Record<string, unknown>[] }).games;
  if (month === "2026-11") return games;
  return games.map((game, i) => ({ ...game, uuid: uuid(1000 + i) }));
}

/** A dummy game uuid. */
export function uuid(n: number): string {
  return `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
}

/** A copy of a game with a new uuid and the given fields changed. */
export function variant(
  game: Record<string, unknown>,
  uuid: string,
  changes: Record<string, unknown>,
): Record<string, unknown> {
  return { ...structuredClone(game), uuid, ...changes };
}

export const LIST_URL = archiveListUrl("Me");
export const monthUrl = (yyyy: string, mm: string) =>
  LIST_URL.replace(/archives$/, `${yyyy}/${mm}`);
export const NOV = monthUrl("2026", "11");
export const DEC = monthUrl("2026", "12");

/** 19 December 2026, 12:00 UTC: November has ended, December has not. */
export const NOW = Date.UTC(2026, 11, 19, 12);

export interface Answer {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface Recorded {
  url: string;
  headers: Record<string, string>;
}

/**
 * A fake chess.com. `routes` maps a URL to its answer, or to a list of answers given in turn
 * (the last repeats). An answer with an `ETag` header gets a 304 when the request sends that
 * ETag in `If-None-Match`, unless `ignoreConditional` is set. `fail` makes a URL throw.
 */
export function fakeChessCom(
  routes: Map<string, Answer | Answer[]>,
  options: { ignoreConditional?: boolean; fail?: Set<string> } = {},
) {
  const requests: Recorded[] = [];
  const counts = new Map<string, number>();
  let inFlight = 0;
  let maxInFlight = 0;
  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = { ...(init?.headers as Record<string, string>) };
    requests.push({ url, headers });
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((resolve) => setImmediate(resolve));
    inFlight--;
    if (options.fail?.has(url)) throw new TypeError("fetch failed");
    const n = counts.get(url) ?? 0;
    counts.set(url, n + 1);
    const route = routes.get(url);
    const answer: Answer = Array.isArray(route)
      ? (route[Math.min(n, route.length - 1)] ?? {})
      : (route ?? { status: 404, body: {} });
    const etag = answer.headers?.ETag;
    if (!options.ignoreConditional && etag && headers["If-None-Match"] === etag) {
      return new Response(null, { status: 304, headers: answer.headers ?? {} });
    }
    const status = answer.status ?? 200;
    return new Response(JSON.stringify(answer.body ?? {}), {
      status,
      headers: answer.headers ?? {},
    });
  };
  return {
    fetch: fn as typeof fetch,
    requests,
    get maxInFlight() {
      return maxInFlight;
    },
  };
}

/** The routes for an archive list of November and December with the given month bodies. */
export function routes(
  nov: Answer | Answer[],
  dec: Answer | Answer[] = { body: { games: [] }, headers: { ETag: 'W/"dec-1"' } },
): Map<string, Answer | Answer[]> {
  return new Map<string, Answer | Answer[]>([
    [LIST_URL, { body: { archives: [NOV, DEC] } }],
    [NOV, nov],
    [DEC, dec],
  ]);
}

/** A temporary HOME whose config is the evidence home's (player `Me`), with these classes. */
export function tempHome(timeClasses?: TimeClass[]) {
  const home = mkdtempSync(join(tmpdir(), "coach-m1-02-"));
  const config = fixtureConfig(home);
  writeConfig(configPath(home), timeClasses ? { ...config, timeClasses } : config);
  return {
    home,
    db: () => openMigratedDatabase({ dbPath: config.dbPath }),
    cleanup: () => rmSync(home, { recursive: true, force: true }),
  };
}

export function deps(home: string, fetchFn: typeof fetch, overrides: Partial<SyncDeps> = {}) {
  const lines: string[] = [];
  const errors: string[] = [];
  const sleeps: number[] = [];
  const value: SyncDeps = {
    home,
    fetch: fetchFn,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    now: () => NOW,
    out: (line) => lines.push(line),
    err: (line) => errors.push(line),
    ...overrides,
  };
  return { deps: value, lines, errors, sleeps };
}
