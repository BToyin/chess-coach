/**
 * The replay engine (spec 8.8, M1-04 AC8): answers the UCI client from recorded Stockfish
 * output, so tests, evals and evidence never need Stockfish.
 *
 *   node test/tools/replay-engine.ts <recordings-dir>
 *
 * The directory holds the M1 plan's recordings format: `meta.json` (`idName`, `recordedOn`)
 * and `recordings.jsonl` (one `{ fenKey, fen, nodes, multipv, lines }` per request). A `go`
 * is looked up by the position's `fenKey`, `nodes` and the current `MultiPV`; the recorded
 * lines are printed as they are. On a request with no recording, the request is written to
 * stderr and the process exits with code 3, so a pipeline asking for something unexpected
 * fails loudly. Exit code 2 means the recordings themselves are unreadable.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface, type Interface } from "node:readline";
import { fileURLToPath } from "node:url";
import { fenKey } from "../../src/chess/notation.ts";

export const MISS_EXIT_CODE = 3;
export const BAD_RECORDINGS_EXIT_CODE = 2;

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export interface Recording {
  fenKey: string;
  fen: string;
  nodes: number;
  multipv: number;
  /** Every line printed after `go nodes <nodes>`, up to and including `bestmove`. */
  lines: string[];
}

export interface Recordings {
  idName: string;
  byRequest: Map<string, Recording>;
}

export function requestKey(key: string, nodes: number, multipv: number): string {
  return `${key}|${nodes}|${multipv}`;
}

/** Reads a recordings directory. Throws on a malformed or duplicated recording. */
export function loadRecordings(dir: string): Recordings {
  const meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) as { idName?: unknown };
  if (typeof meta.idName !== "string") throw new Error(`${dir}/meta.json has no idName`);
  const byRequest = new Map<string, Recording>();
  const text = readFileSync(join(dir, "recordings.jsonl"), "utf8");
  text.split("\n").forEach((line, index) => {
    if (!line.trim()) return;
    const r = JSON.parse(line) as Recording;
    const valid =
      typeof r.fenKey === "string" &&
      Number.isInteger(r.nodes) &&
      Number.isInteger(r.multipv) &&
      Array.isArray(r.lines);
    if (!valid) throw new Error(`recordings.jsonl line ${index + 1} is not a recording`);
    const key = requestKey(r.fenKey, r.nodes, r.multipv);
    if (byRequest.has(key)) throw new Error(`recordings.jsonl line ${index + 1} repeats ${key}`);
    byRequest.set(key, r);
  });
  return { idName: meta.idName, byRequest };
}

/** The UCI side: feed it one command at a time; it returns the lines to print. */
export class ReplaySession {
  readonly #recordings: Recordings;
  #multipv = 1;
  #fen: string | null = null;

  constructor(recordings: Recordings) {
    this.#recordings = recordings;
  }

  /**
   * The engine's answer to one command, or `{ miss }` describing a request with no recording.
   * `quit` answers null.
   */
  handle(command: string): string[] | null | { miss: string } {
    const [name = "", ...rest] = command.trim().split(/\s+/);
    switch (name) {
      case "uci":
        return [`id name ${this.#recordings.idName}`, "id author replay engine", "uciok"];
      case "isready":
        return ["readyok"];
      case "setoption": {
        const match = /^name\s+MultiPV\s+value\s+(\d+)$/i.exec(rest.join(" "));
        if (match) this.#multipv = Number(match[1]);
        return [];
      }
      case "position":
        return this.#position(rest);
      case "go":
        return this.#go(rest);
      case "quit":
        return null;
      default:
        return []; // ucinewgame, stop and unknown commands need no answer.
    }
  }

  #position(args: string[]): string[] | { miss: string } {
    const movesAt = args.indexOf("moves");
    if (movesAt !== -1) return { miss: `position with moves is not supported: ${args.join(" ")}` };
    if (args[0] === "startpos") this.#fen = START_FEN;
    else if (args[0] === "fen") this.#fen = args.slice(1).join(" ");
    else return { miss: `unsupported position command: ${args.join(" ")}` };
    return [];
  }

  #go(args: string[]): string[] | { miss: string } {
    const nodesAt = args.indexOf("nodes");
    const nodes = nodesAt === -1 ? null : Number(args[nodesAt + 1]);
    const request = { fen: this.#fen, nodes, multipv: this.#multipv };
    if (this.#fen === null || nodes === null || !Number.isInteger(nodes)) {
      return { miss: JSON.stringify(request) };
    }
    let key: string;
    try {
      key = fenKey(this.#fen);
    } catch {
      return { miss: JSON.stringify(request) };
    }
    const recording = this.#recordings.byRequest.get(requestKey(key, nodes, this.#multipv));
    return recording ? recording.lines : { miss: JSON.stringify({ fenKey: key, ...request }) };
  }
}

/** Stops reading so the process ends once its output is flushed, with `code`. */
function stop(input: Interface, code: number): void {
  process.exitCode = code;
  input.close();
  process.stdin.destroy();
}

function main(dir: string | undefined): void {
  let recordings: Recordings;
  try {
    if (!dir) throw new Error("Usage: node test/tools/replay-engine.ts <recordings-dir>");
    recordings = loadRecordings(dir);
  } catch (error) {
    process.stderr.write(`replay-engine: ${(error as Error).message}\n`);
    process.exitCode = BAD_RECORDINGS_EXIT_CODE;
    return;
  }
  const session = new ReplaySession(recordings);
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  input.on("line", (command) => {
    if (process.exitCode !== undefined) return; // stopping; ignore lines already buffered.
    const answer = session.handle(command);
    if (answer === null) return stop(input, 0);
    if ("miss" in answer) {
      process.stderr.write(`replay-engine: no recording for ${answer.miss}\n`);
      return stop(input, MISS_EXIT_CODE);
    }
    if (answer.length > 0) process.stdout.write(`${answer.join("\n")}\n`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
