/**
 * The engine pool (spec 6.1): `max(1, min(cores − 1, 4))` single-threaded engine processes
 * taking requests from one queue, so positions from every game share the processes.
 *
 * Failures (spec 12): a request that times out is retried once on a restarted process before
 * `EngineTimeoutError` reaches the caller; a process that crashes fails its request with
 * `EngineCrashedError` and is replaced before the next request in its slot.
 */

import { availableParallelism } from "node:os";
import { ENGINE_POOL_MAX, ENGINE_POOL_RESERVED_CORES, EngineTimeoutError } from "../core/index.ts";
import { type EngineOptions, UciEngine } from "./client.ts";
import type { SearchRequest, SearchResult } from "./uci.ts";

/** Times a timed-out request is retried on a restarted process (M1-04 AC4). */
const TIMEOUT_RETRIES = 1;

/** Processes for a machine with `cores` cores: `max(1, min(cores − 1, max))`. */
export function poolSize(cores: number, max: number = ENGINE_POOL_MAX): number {
  return Math.max(1, Math.min(cores - ENGINE_POOL_RESERVED_CORES, max));
}

export interface PoolOptions extends EngineOptions {
  /** Number of processes. Default `poolSize(availableParallelism())`. */
  size?: number;
}

interface Job {
  request: SearchRequest;
  resolve: (result: SearchResult) => void;
  reject: (error: unknown) => void;
}

function closedError(): Error {
  return new Error("The engine pool is closed");
}

export class EnginePool {
  readonly size: number;
  /** The engine's `id name` (e.g. "Stockfish 19"), for the eval cache key (spec 6.1). */
  readonly idName: string;
  readonly #options: EngineOptions;
  readonly #engines: (UciEngine | null)[];
  readonly #busy: boolean[];
  readonly #queue: Job[] = [];
  readonly #running = new Set<Promise<void>>();
  #closed = false;

  private constructor(options: EngineOptions, engines: UciEngine[]) {
    this.#options = options;
    this.#engines = engines;
    this.#busy = engines.map(() => false);
    this.size = engines.length;
    this.idName = engines[0]?.idName ?? "unknown";
  }

  /**
   * Starts every process. Throws `EngineNotFoundError` if the binary is missing, or the
   * start-up error of the first process that failed; none is left running.
   */
  static async open(options: PoolOptions): Promise<EnginePool> {
    const size = Math.max(1, options.size ?? poolSize(availableParallelism()));
    const started = await Promise.allSettled(
      Array.from({ length: size }, () => UciEngine.start(options)),
    );
    const engines = started.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = started.find((r) => r.status === "rejected");
    if (failed) {
      for (const engine of engines) engine.kill();
      throw failed.reason;
    }
    return new EnginePool(options, engines);
  }

  /** Queues one request; resolves when a process has searched it. */
  search(request: SearchRequest): Promise<SearchResult> {
    if (this.#closed) return Promise.reject(closedError());
    return new Promise((resolve, reject) => {
      this.#queue.push({ request, resolve, reject });
      this.#pump();
    });
  }

  /**
   * Rejects requests still queued, waits for those being searched, then quits every process.
   */
  async close(): Promise<void> {
    this.#closed = true;
    for (const job of this.#queue.splice(0)) job.reject(closedError());
    await Promise.allSettled([...this.#running]);
    await Promise.all(this.#engines.map((engine) => engine?.quit()));
    this.#engines.fill(null);
  }

  #pump(): void {
    for (let slot = 0; slot < this.size && this.#queue.length > 0; slot++) {
      const job = this.#busy[slot] ? undefined : this.#queue.shift();
      if (!job) continue;
      this.#busy[slot] = true;
      const run: Promise<void> = this.#run(slot, job.request)
        .then(job.resolve, job.reject)
        .finally(() => {
          this.#busy[slot] = false;
          this.#running.delete(run);
          this.#pump();
        });
      this.#running.add(run);
    }
  }

  async #run(slot: number, request: SearchRequest): Promise<SearchResult> {
    for (let attempt = 0; ; attempt++) {
      let engine = this.#engines[slot];
      if (!engine || engine.dead) {
        this.#engines[slot] = null;
        engine = await UciEngine.start(this.#options);
        this.#engines[slot] = engine;
      }
      try {
        return await engine.search(request);
      } catch (error) {
        engine.kill();
        this.#engines[slot] = null;
        if (!(error instanceof EngineTimeoutError) || attempt >= TIMEOUT_RETRIES) throw error;
      }
    }
  }
}
