/** Shared by the engine unit tests and the M1-04 acceptance tests. */

import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PoolOptions } from "../../../src/engine/index.ts";

const HERE = fileURLToPath(new URL(".", import.meta.url));
export const ROOT = join(HERE, "../../..");
export const REPLAY_ENGINE = join(ROOT, "test/tools/replay-engine.ts");
export const FAKE_ENGINE = join(HERE, "fixtures/fake-engine.ts");
/** The small hand-made recordings (Stockfish 19 output, trimmed). */
export const RECORDINGS = join(HERE, "fixtures/recordings");

export const E4_FEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
export const MATE_IN_ONE_FEN = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
export const MATED_IN_TWO_FEN = "k7/8/1K6/8/8/8/8/2R5 b - - 0 1";
export const CHECKMATED_FEN = "3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 1 1";
export const STALEMATE_FEN = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

/** The replay engine over the hand-made recordings, as the client starts it. */
export function replayEngine(extra: Partial<PoolOptions> = {}): PoolOptions {
  return { path: process.execPath, args: [REPLAY_ENGINE, RECORDINGS], ...extra };
}

/** A fake engine in `mode` with a fresh state dir; see fixtures/fake-engine.ts. */
export function fakeEngine(
  mode: string,
  extra: Partial<PoolOptions> = {},
): { options: PoolOptions; events: () => string[] } {
  const dir = mkdtempSync(join(tmpdir(), "coach-fake-engine-"));
  return {
    options: { path: process.execPath, args: [FAKE_ENGINE, dir, mode], ...extra },
    events: () => readFileSync(join(dir, "events.log"), "utf8").split("\n").filter(Boolean),
  };
}

/** The pids that started, in order. */
export function startedPids(events: readonly string[]): string[] {
  return events.filter((e) => e.endsWith(" start")).map((e) => e.split(" ")[0] ?? "");
}

/** The commands one process received. */
export function commandsOf(events: readonly string[], pid: string): string[] {
  const prefix = `${pid} < `;
  return events.filter((e) => e.startsWith(prefix)).map((e) => e.slice(prefix.length));
}

export function isRunning(pid: string): boolean {
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}

/** Waits until `pid` has exited (SIGKILL is asynchronous). */
export async function waitForExit(pid: string, timeoutMs = 5_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  while (isRunning(pid) && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
  return !isRunning(pid);
}
