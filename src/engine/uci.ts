/**
 * The UCI protocol, as pure functions: the commands the client sends (spec 6.1) and the parser
 * for what the engine prints back. No process handling here, so both are tested on recorded
 * output alone.
 */

import { ENGINE_HASH_MB, ENGINE_THREADS, type Fen, type Uci } from "../core/index.ts";

/** One engine request: a position searched to a fixed node count (spec 6.1). */
export interface SearchRequest {
  fen: Fen;
  nodes: number;
  /** Lines to search; 1 for pass 1, `PASS2_MULTIPV` on a pass-2 before position. */
  multipv: number;
}

/** The engine's final report for one MultiPV line. Scores are from the side to move. */
export interface PvLine {
  /** 1 is the best line. */
  multipv: number;
  /** Centipawns; null when `mate` is set. */
  cp: number | null;
  /**
   * Moves to mate: positive if the side to move mates, negative if it is mated. `0` when the
   * side to move is already checkmated (Stockfish prints `score mate 0` and `bestmove (none)`).
   */
  mate: number | null;
  depth: number;
  /** Nodes searched when the line was printed. */
  nodes: number;
  pvUci: Uci[];
}

export interface SearchResult {
  /** Null when there is no legal move (checkmate or stalemate: `bestmove (none)`). */
  bestUci: Uci | null;
  /** One entry per MultiPV index the engine reported, best first. */
  lines: PvLine[];
}

/** Sent once after `uci`/`uciok`: the deterministic settings of spec 6.1, then `isready`. */
export function startupCommands(): string[] {
  return [
    `setoption name Threads value ${ENGINE_THREADS}`,
    `setoption name Hash value ${ENGINE_HASH_MB}`,
    "isready",
  ];
}

/**
 * Sent for every request. `ucinewgame` clears the hash, so a result never depends on what the
 * process searched before (spec 6.1); `isready` waits for that to finish.
 */
export function requestCommands(request: SearchRequest): string[] {
  return [
    `setoption name MultiPV value ${request.multipv}`,
    "ucinewgame",
    "isready",
    `position fen ${request.fen}`,
    `go nodes ${request.nodes}`,
  ];
}

/** The value of `id name`, or null if the line is something else. */
export function parseIdName(line: string): string | null {
  const match = /^id\s+name\s+(.+)$/.exec(line.trim());
  return match?.[1]?.trim() ?? null;
}

function integer(token: string | undefined): number | null {
  if (token === undefined || !/^-?\d+$/.test(token)) return null;
  return Number(token);
}

/**
 * One `info` line with a score, or null for anything else (`info string`, `currmove` lines,
 * `readyok`, `bestmove`). A `lowerbound`/`upperbound` token after the score is skipped.
 */
export function parseInfo(line: string): PvLine | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== "info") return null;
  const info: PvLine = { multipv: 1, cp: null, mate: null, depth: 0, nodes: 0, pvUci: [] };
  let scored = false;
  for (let i = 1; i < tokens.length; i++) {
    const key = tokens[i];
    if (key === "string") return null;
    if (key === "pv") {
      info.pvUci = tokens.slice(i + 1);
      break;
    }
    if (key === "score") {
      const value = integer(tokens[i + 2]);
      if (value === null) return null;
      if (tokens[i + 1] === "cp") info.cp = value;
      else if (tokens[i + 1] === "mate") info.mate = value;
      else return null;
      scored = true;
      i += 2;
      continue;
    }
    if (key === "depth" || key === "multipv" || key === "nodes") {
      const value = integer(tokens[i + 1]);
      if (value !== null) info[key] = value;
      i += 1;
    }
  }
  return scored ? info : null;
}

/** True for an `info` line whose score is a `lowerbound` or `upperbound`. */
function isBound(line: string): boolean {
  const tokens = line.trim().split(/\s+/);
  const pv = tokens.indexOf("pv");
  const head = pv === -1 ? tokens : tokens.slice(0, pv);
  return head.includes("lowerbound") || head.includes("upperbound");
}

/** The move of a `bestmove` line: null for `bestmove (none)`, undefined if not a bestmove line. */
export function parseBestmove(line: string): Uci | null | undefined {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== "bestmove") return undefined;
  const move = tokens[1];
  return move === undefined || move === "(none)" ? null : move;
}

/**
 * The result of one search from everything the engine printed for it, up to `bestmove`. The
 * final scored `info` line for each MultiPV index gives the score, depth and nodes, bound or
 * not, since that is the engine's last word on the line when the node limit stopped it.
 *
 * A `lowerbound`/`upperbound` line's PV is often cut short (two plies), so when the final line
 * is a bound, the PV comes from the last line without a bound for that index if it starts with
 * the same move; otherwise the engine changed its mind and the bound line's PV is kept (M1-12,
 * spec open question 18).
 */
export function parseSearch(lines: readonly string[]): SearchResult {
  const byIndex = new Map<number, PvLine>();
  const exactPv = new Map<number, Uci[]>();
  let bestUci: Uci | null = null;
  for (const line of lines) {
    const best = parseBestmove(line);
    if (best !== undefined) {
      bestUci = best;
      break;
    }
    const info = parseInfo(line);
    if (!info) continue;
    if (isBound(line)) {
      const exact = exactPv.get(info.multipv);
      if (exact && exact[0] === info.pvUci[0] && exact.length > info.pvUci.length) {
        info.pvUci = exact;
      }
    } else {
      exactPv.set(info.multipv, info.pvUci);
    }
    byIndex.set(info.multipv, info);
  }
  return { bestUci, lines: [...byIndex.values()].sort((a, b) => a.multipv - b.multipv) };
}
