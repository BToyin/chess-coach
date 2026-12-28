/**
 * The one HTTP client for the chess.com public API (spec 12, M1-01 AC8). Every chess.com
 * request goes through `ChessComClient.get`:
 *
 * - requests are serial, with `CHESSCOM_REQUEST_DELAY_MS` between them;
 * - a 429 waits (Retry-After, or `CHESSCOM_BACKOFF_FIRST_MS` doubled on each retry) and
 *   retries up to `CHESSCOM_MAX_RETRIES` times, then throws `ChessComRateLimitedError`;
 *   a Retry-After longer than `CHESSCOM_RETRY_AFTER_MAX_MS` throws it at once;
 * - a network error, a timeout or a 5xx throws `ChessComUnavailableError`;
 * - every other status (200, 304, 404, …) is returned to the caller, so conditional requests
 *   (ETag / Last-Modified, M1-02) work through it unchanged.
 */

import {
  CHESSCOM_BACKOFF_FIRST_MS,
  CHESSCOM_MAX_RETRIES,
  CHESSCOM_REQUEST_DELAY_MS,
  CHESSCOM_RETRY_AFTER_MAX_MS,
  CHESSCOM_TIMEOUT_MS,
  ChessComRateLimitedError,
  ChessComUnavailableError,
} from "../../core/index.ts";

export const CHESSCOM_API_BASE = "https://api.chess.com/pub";

/** Names the tool; no personal data unless the owner sets `userAgentContact` (spec 12). */
export function userAgent(contact?: string): string {
  const base = "chess-coach (personal chess training tool)";
  return contact ? `${base} contact: ${contact}` : base;
}

export interface ChessComResponse {
  status: number;
  headers: Headers;
  body: string;
}

export interface ChessComClientOptions {
  /** Injected in tests; defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /** Injected in tests so waits take no time. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected in tests; the time a Retry-After date is measured from. Default `Date.now`. */
  now?: () => number;
  /** From config; added to the User-Agent only when set. */
  userAgentContact?: string | undefined;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Retry-After as milliseconds: either delay-seconds or an HTTP date. Null if absent or bad. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (value === null || value.trim() === "") return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

export class ChessComClient {
  readonly #fetch: typeof fetch;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #now: () => number;
  readonly #userAgent: string;
  /** Tail of the request queue: each request starts after the previous one settles. */
  #queue: Promise<unknown> = Promise.resolve();
  #sentAny = false;

  constructor(options: ChessComClientOptions = {}) {
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#sleep = options.sleep ?? realSleep;
    this.#now = options.now ?? Date.now;
    this.#userAgent = userAgent(options.userAgentContact);
  }

  /** GETs a chess.com URL. Requests made at the same time still run one after another. */
  get(url: string, headers: Record<string, string> = {}): Promise<ChessComResponse> {
    const run = this.#queue.then(() => this.#getWithRetries(url, headers));
    this.#queue = run.catch(() => undefined);
    return run;
  }

  async #getWithRetries(url: string, headers: Record<string, string>): Promise<ChessComResponse> {
    for (let retry = 0; ; retry++) {
      const response = await this.#send(url, headers);
      if (response.status !== 429) return response;
      const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), this.#now());
      // Too long to wait for, and retrying sooner would ignore what chess.com asked.
      const tooLong = retryAfterMs !== null && retryAfterMs > CHESSCOM_RETRY_AFTER_MAX_MS;
      if (tooLong || retry >= CHESSCOM_MAX_RETRIES) {
        throw new ChessComRateLimitedError(retryAfterMs);
      }
      await this.#sleep(retryAfterMs ?? CHESSCOM_BACKOFF_FIRST_MS * 2 ** retry);
    }
  }

  async #send(url: string, headers: Record<string, string>): Promise<ChessComResponse> {
    if (this.#sentAny) await this.#sleep(CHESSCOM_REQUEST_DELAY_MS);
    this.#sentAny = true;

    let response: Response;
    let body: string;
    try {
      response = await this.#fetch(url, {
        headers: { ...headers, "User-Agent": this.#userAgent, Accept: "application/json" },
        signal: AbortSignal.timeout(CHESSCOM_TIMEOUT_MS),
      });
      body = await response.text();
    } catch (error) {
      throw new ChessComUnavailableError(null, { cause: error });
    }
    if (response.status >= 500) throw new ChessComUnavailableError(response.status);
    return { status: response.status, headers: response.headers, body };
  }
}
