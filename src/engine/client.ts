/**
 * Our own thin UCI client (spec 3.2): one engine process, one request at a time. Start-up and
 * every request have a time limit; a process that overruns it is killed. Restarting and
 * retrying are the pool's job (`pool.ts`).
 */

import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import {
  ENGINE_REQUEST_TIMEOUT_MS,
  ENGINE_STARTUP_TIMEOUT_MS,
  EngineCrashedError,
  EngineNotFoundError,
  EngineTimeoutError,
} from "../core/index.ts";
import {
  parseBestmove,
  parseIdName,
  parseSearch,
  requestCommands,
  type SearchRequest,
  type SearchResult,
  startupCommands,
} from "./uci.ts";

export interface EngineOptions {
  /** The engine binary, e.g. `engine.path` from config. */
  path: string;
  /** Arguments for the binary; Stockfish takes none, the replay engine takes its recordings. */
  args?: readonly string[];
  /** Default `ENGINE_REQUEST_TIMEOUT_MS`. */
  requestTimeoutMs?: number;
  /** Default `ENGINE_STARTUP_TIMEOUT_MS`; also the grace period for `quit`. */
  startupTimeoutMs?: number;
}

/** How much of the engine's stderr is kept for the crash error's cause. */
const STDERR_TAIL_CHARS = 2_000;

interface Waiter {
  until: (line: string) => boolean;
  lines: string[];
  resolve: (lines: string[]) => void;
  reject: (error: Error) => void;
}

export class UciEngine {
  readonly #path: string;
  readonly #proc: ChildProcessWithoutNullStreams;
  readonly #closed: Promise<void>;
  readonly #requestTimeoutMs: number;
  readonly #startupTimeoutMs: number;
  #waiter: Waiter | null = null;
  #failure: Error | null = null;
  #stderr = "";
  #idName = "unknown";

  private constructor(options: EngineOptions) {
    this.#path = options.path;
    this.#requestTimeoutMs = options.requestTimeoutMs ?? ENGINE_REQUEST_TIMEOUT_MS;
    this.#startupTimeoutMs = options.startupTimeoutMs ?? ENGINE_STARTUP_TIMEOUT_MS;
    this.#proc = spawn(options.path, options.args ?? [], { stdio: ["pipe", "pipe", "pipe"] });
    this.#proc.stdin.on("error", () => {}); // EPIPE after a crash; the close handler reports it.
    this.#proc.stderr.on("data", (chunk: Buffer) => {
      this.#stderr = (this.#stderr + chunk.toString()).slice(-STDERR_TAIL_CHARS);
    });
    createInterface({ input: this.#proc.stdout, crlfDelay: Infinity }).on("line", (line) =>
      this.#onLine(line),
    );
    this.#proc.on("error", (error: NodeJS.ErrnoException) => {
      const missing = error.code === "ENOENT" || error.code === "EACCES";
      this.#fail(
        missing
          ? new EngineNotFoundError(this.#path, { cause: error })
          : new EngineCrashedError(null, { cause: error }),
      );
    });
    this.#closed = new Promise((resolve) => {
      this.#proc.on("close", (code) => {
        const stderr = this.#stderr.trim();
        this.#fail(new EngineCrashedError(code, stderr ? { cause: new Error(stderr) } : undefined));
        resolve();
      });
    });
  }

  /**
   * Starts the binary, reads `id name`, and applies the spec 6.1 settings. Throws
   * `EngineNotFoundError`, `EngineCrashedError` or `EngineTimeoutError`.
   */
  static async start(options: EngineOptions): Promise<UciEngine> {
    const engine = new UciEngine(options);
    try {
      const timeout = engine.#startupTimeoutMs;
      const hello = await engine.#exchange(["uci"], (l) => l.trim() === "uciok", timeout);
      for (const line of hello) engine.#idName = parseIdName(line) ?? engine.#idName;
      await engine.#exchange(startupCommands(), (l) => l.trim() === "readyok", timeout);
    } catch (error) {
      engine.kill();
      throw error;
    }
    return engine;
  }

  /** The engine's `id name`, e.g. "Stockfish 19": part of the eval cache key (spec 6.1). */
  get idName(): string {
    return this.#idName;
  }

  /** True once the process has failed, timed out or exited; it can't be used again. */
  get dead(): boolean {
    return this.#failure !== null;
  }

  /** Searches one position. Throws `EngineTimeoutError` (the process is killed) or `EngineCrashedError`. */
  async search(request: SearchRequest): Promise<SearchResult> {
    const output = await this.#exchange(
      requestCommands(request),
      (line) => parseBestmove(line) !== undefined,
      this.#requestTimeoutMs,
    );
    return parseSearch(output);
  }

  /** Sends `quit` and waits for the process to exit, killing it after the start-up time limit. */
  async quit(): Promise<void> {
    if (!this.dead) {
      this.#proc.stdin.end("quit\n");
      const timer = setTimeout(() => this.kill(), this.#startupTimeoutMs);
      await this.#closed;
      clearTimeout(timer);
    }
  }

  kill(): void {
    this.#proc.kill("SIGKILL");
  }

  #exchange(commands: string[], until: Waiter["until"], timeoutMs: number): Promise<string[]> {
    if (this.#failure) return Promise.reject(this.#failure);
    if (this.#waiter) return Promise.reject(new Error("UciEngine handles one request at a time"));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#waiter = null;
        this.#failure ??= new EngineTimeoutError(timeoutMs);
        this.kill();
        reject(new EngineTimeoutError(timeoutMs));
      }, timeoutMs);
      this.#waiter = {
        until,
        lines: [],
        resolve: (lines) => {
          clearTimeout(timer);
          resolve(lines);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      this.#proc.stdin.write(commands.map((c) => `${c}\n`).join(""));
    });
  }

  #onLine(line: string): void {
    const waiter = this.#waiter;
    if (!waiter) return;
    waiter.lines.push(line);
    if (waiter.until(line)) {
      this.#waiter = null;
      waiter.resolve(waiter.lines);
    }
  }

  #fail(error: Error): void {
    this.#failure ??= error;
    const waiter = this.#waiter;
    this.#waiter = null;
    waiter?.reject(this.#failure);
  }
}
