/** Shared set-up for the M1-01 acceptance tests: a temporary HOME and a fake chess.com. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { InitDeps } from "../../../src/cli/commands/init.ts";

export interface FakeRequest {
  url: string;
  headers: Record<string, string>;
}

/** A `fetch` that answers from a list of statuses (the last one repeats) and records calls. */
export function fakeFetch(
  statuses: number[],
  body: (url: string) => unknown = (url) => ({
    username: url.slice(url.lastIndexOf("/") + 1),
    player_id: 1,
  }),
) {
  const requests: FakeRequest[] = [];
  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, headers: { ...(init?.headers as Record<string, string>) } });
    const status = statuses[Math.min(requests.length - 1, statuses.length - 1)] ?? 200;
    const text = status === 200 ? JSON.stringify(body(url)) : "{}";
    return new Response(status === 304 ? null : text, { status });
  };
  return { fetch: fn as typeof fetch, requests };
}

export function tempHome(): { home: string; cleanup: () => void } {
  const home = mkdtempSync(join(tmpdir(), "coach-m1-01-"));
  return { home, cleanup: () => rmSync(home, { recursive: true, force: true }) };
}

export function deps(home: string, overrides: Partial<InitDeps> = {}) {
  const lines: string[] = [];
  const errors: string[] = [];
  const asked: { message: string; defaultValue: string }[] = [];
  const value: InitDeps = {
    home,
    interactive: false,
    pathEnv: "",
    sleep: async () => {},
    fetch: fakeFetch([200]).fetch,
    ask: async (message, defaultValue) => {
      asked.push({ message, defaultValue });
      return defaultValue;
    },
    confirm: async () => false,
    out: (line) => lines.push(line),
    err: (line) => errors.push(line),
    ...overrides,
  };
  return { deps: value, lines, errors, asked };
}
