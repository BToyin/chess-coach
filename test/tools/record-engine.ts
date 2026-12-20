/**
 * Engine recorder (M1-08). Runs a real Stockfish over every position of the fixture games and
 * writes the replay format of the M1 plan ("Shared formats"):
 *
 * - `test/fixtures/engine/meta.json`: `{ idName, recordedOn }`.
 * - `test/fixtures/engine/recordings.jsonl`: one `{ fenKey, fen, nodes, multipv, lines }` per
 *   request, `lines` being everything the engine printed after `go nodes` up to `bestmove`.
 *
 * Pass 1 records every position (N+1 per game) at `PASS1_NODES`, MultiPV 1. Pass 2 records,
 * for each owner move whose pass-1 drop is at least `BLUNDER_DROP − PASS2_MARGIN` or with a mate
 * score in its pass-1 before or after position, the before position at `PASS2_NODES` with
 * MultiPV `PASS2_MULTIPV` and the after position at `PASS2_NODES` with MultiPV 1 (spec 6.1).
 * It then writes `candidates.json` (the pass-2 candidates with their pass-1 drops) and
 * `candidate-blunders.json` (spec 6.2 rules 1–3 on the pass-2 numbers).
 *
 * This is the Tester's own UCI driver and arithmetic: it imports nothing from `src/` except
 * `src/core/`, so it is independent of the engine lane (M1-04, M1-05, M1-06).
 *
 * Usage: node test/tools/record-engine.ts --engine <stockfish> [--jobs 4] [--offline]
 * Requests already in recordings.jsonl are not run again, so a re-run only fills gaps;
 * `--offline` never starts the engine and only rewrites the derived JSON files.
 */

import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Chess } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import {
  ALLOWED_MATE_MAX,
  BLUNDER_DROP,
  ENGINE_HASH_MB,
  ENGINE_THREADS,
  MISSED_MATE_MAX,
  PASS1_NODES,
  PASS2_MARGIN,
  PASS2_MULTIPV,
  PASS2_NODES,
  WIN_PERCENT_K,
  WIN_PERCENT_MATE,
  WIN_PERCENT_MATED,
} from "../../src/core/constants.ts";
import type { FixtureGame } from "../../src/core/index.ts";

export const FIXTURES_DIR = fileURLToPath(new URL("../fixtures/", import.meta.url));
export const GAMES_DIR = join(FIXTURES_DIR, "games");
export const ENGINE_DIR = join(FIXTURES_DIR, "engine");

// ── Formats ─────────────────────────────────────────────────────────────────

export interface EngineRequest {
  fen: string;
  nodes: number;
  multipv: number;
}

export interface Recording extends EngineRequest {
  fenKey: string;
  lines: string[];
}

export interface Meta {
  idName: string;
  recordedOn: string;
}

/** A score from the side to move: centipawns, or mate in `mate` moves (negative: getting mated). */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined };

// ── Notation ────────────────────────────────────────────────────────────────

/**
 * `fen_key` (spec 5): the first four FEN fields, castling in `KQkq` order, en-passant square only
 * when an en-passant capture is legal. chessops normalises both when it writes a position back.
 */
export function fenKey(fen: string): string {
  const setup = parseFen(fen);
  if (setup.isErr) throw new Error(`Invalid FEN: ${fen}`);
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) throw new Error(`Illegal position: ${fen}`);
  return makeFen(pos.value.toSetup()).split(" ").slice(0, 4).join(" ");
}

export function requestKey(r: { fenKey: string; nodes: number; multipv: number }): string {
  return `${r.fenKey}|${r.nodes}|${r.multipv}`;
}

// ── Reading engine output ───────────────────────────────────────────────────

/**
 * The final score of each PV line: the last `info` line with a score for that `multipv` index
 * before `bestmove` (what a UCI GUI shows when the search ends). A checkmated or stalemated
 * position prints `info depth 0 score …` without a multipv index; that counts as line 1.
 */
export function finalScores(lines: readonly string[]): Map<number, Score> {
  const scores = new Map<number, Score>();
  for (const line of lines) {
    if (!line.startsWith("info ")) continue;
    const score = / score (cp|mate) (-?\d+)/.exec(line);
    if (!score) continue;
    const multipv = Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1);
    const value = Number(score[2]);
    scores.set(multipv, score[1] === "cp" ? { cp: value } : { mate: value });
  }
  return scores;
}

export function bestScore(lines: readonly string[]): Score {
  const score = finalScores(lines).get(1);
  if (!score) throw new Error(`No score in engine output ending "${lines.at(-1)}"`);
  return score;
}

/** Win % (spec 6.1, Lichess model) for the side to move. `mate 0` means it is mated. */
export function winForSideToMove(score: Score): number {
  if (score.mate !== undefined) return score.mate > 0 ? WIN_PERCENT_MATE : WIN_PERCENT_MATED;
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_K * score.cp)) - 1);
}

/** The after position has the opponent to move, so the mover's win % is its complement. */
export function winForMoverAfter(scoreAfter: Score): number {
  return 100 - winForSideToMove(scoreAfter);
}

export interface MoveNumbers {
  winBefore: number;
  winAfter: number;
  drop: number;
  /** Mate scores, from the side to move in each position (absent when the score is cp). */
  mateBefore?: number;
  mateAfter?: number;
}

export function moveNumbers(before: Score, after: Score): MoveNumbers {
  const winBefore = winForSideToMove(before);
  const winAfter = winForMoverAfter(after);
  const numbers: MoveNumbers = { winBefore, winAfter, drop: Math.max(0, winBefore - winAfter) };
  if (before.mate !== undefined) numbers.mateBefore = before.mate;
  if (after.mate !== undefined) numbers.mateAfter = after.mate;
  return numbers;
}

/** Pass-2 selection (spec 6.1, M1-05 AC2): a near-blunder drop or any mate score. */
export function isPass2Candidate(n: MoveNumbers): boolean {
  return (
    n.drop >= BLUNDER_DROP - PASS2_MARGIN || n.mateBefore !== undefined || n.mateAfter !== undefined
  );
}

export type BlunderRule = "drop" | "allowed_mate" | "missed_mate";

/**
 * Spec 6.2 rules 1–3 on pass-2 numbers. Mate counts are from the side to move: in the before
 * position that is the owner, in the after position the opponent.
 *
 * 1. drop ≥ BLUNDER_DROP.
 * 2. Allowed mate: the opponent mates in 1..ALLOWED_MATE_MAX after the move (after score
 *    `mate +k`), and had no forced mate of any length before it (before score is not `mate −j`;
 *    owner's decision, spec D20).
 * 3. Missed mate: the owner mated in 1..MISSED_MATE_MAX before the move (before score
 *    `mate +k`), and after it no longer has a forced mate (after score is not `mate ≤ 0`, i.e. the
 *    opponent is neither checkmated nor getting mated).
 */
export function blunderRules(n: MoveNumbers): BlunderRule[] {
  const rules: BlunderRule[] = [];
  if (n.drop >= BLUNDER_DROP) rules.push("drop");
  const opponentMatesAfter = n.mateAfter !== undefined && n.mateAfter > 0;
  const opponentHadMateBefore = n.mateBefore !== undefined && n.mateBefore < 0;
  if (opponentMatesAfter && (n.mateAfter as number) <= ALLOWED_MATE_MAX && !opponentHadMateBefore) {
    rules.push("allowed_mate");
  }
  const ownerMatedBefore =
    n.mateBefore !== undefined && n.mateBefore > 0 && n.mateBefore <= MISSED_MATE_MAX;
  const keepsMate = n.mateAfter !== undefined && n.mateAfter <= 0;
  if (ownerMatedBefore && !keepsMate) rules.push("missed_mate");
  return rules;
}

// ── Fixture games ───────────────────────────────────────────────────────────

export function loadGames(dir = GAMES_DIR): FixtureGame[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as FixtureGame);
}

/** The N+1 positions of a game: before each ply, then after the last one. */
export function positions(game: FixtureGame): string[] {
  const last = game.plies.at(-1);
  return [...game.plies.map((p) => p.fenBefore), ...(last ? [last.fenAfter] : [])];
}

/** Owner plies, 1-based, with the before and after FEN. */
export function ownerMoves(game: FixtureGame) {
  return game.plies.flatMap((p, i) =>
    p.side === game.myColor
      ? [{ ply: i + 1, san: p.san, uci: p.uci, fenBefore: p.fenBefore, fenAfter: p.fenAfter }]
      : [],
  );
}

export function pass1Requests(games: readonly FixtureGame[]): EngineRequest[] {
  return games.flatMap((g) => positions(g).map((fen) => ({ fen, nodes: PASS1_NODES, multipv: 1 })));
}

// ── Recordings store ────────────────────────────────────────────────────────

export class RecordingStore {
  readonly byKey = new Map<string, Recording>();

  static read(path: string): RecordingStore {
    const store = new RecordingStore();
    if (!existsSync(path)) return store;
    for (const line of readFileSync(path, "utf8").split("\n")) {
      if (line.trim()) store.add(JSON.parse(line) as Recording);
    }
    return store;
  }

  add(r: Recording): void {
    const key = requestKey(r);
    if (!this.byKey.has(key)) this.byKey.set(key, r);
  }

  get(fen: string, nodes: number, multipv: number): Recording | undefined {
    return this.byKey.get(requestKey({ fenKey: fenKey(fen), nodes, multipv }));
  }

  need(fen: string, nodes: number, multipv: number): Recording {
    const r = this.get(fen, nodes, multipv);
    if (!r) throw new Error(`Not recorded: ${fen} nodes ${nodes} multipv ${multipv}`);
    return r;
  }

  has(r: EngineRequest): boolean {
    return this.get(r.fen, r.nodes, r.multipv) !== undefined;
  }

  /** One object per line, keys in the plan's order. */
  toJsonl(): string {
    return [...this.byKey.values()]
      .map(({ fenKey, fen, nodes, multipv, lines }) =>
        JSON.stringify({ fenKey, fen, nodes, multipv, lines }),
      )
      .map((l) => `${l}\n`)
      .join("");
  }
}

// ── Candidates and blunders ─────────────────────────────────────────────────

const round1 = (x: number): number => Math.round(x * 10) / 10;

function rounded(n: MoveNumbers) {
  return {
    ...n,
    winBefore: round1(n.winBefore),
    winAfter: round1(n.winAfter),
    drop: round1(n.drop),
  };
}

export interface CandidateMove {
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  pass1: MoveNumbers;
}

export function pass1Candidates(game: FixtureGame, store: RecordingStore): CandidateMove[] {
  return ownerMoves(game).flatMap((m) => {
    const before = bestScore(store.need(m.fenBefore, PASS1_NODES, 1).lines);
    const after = bestScore(store.need(m.fenAfter, PASS1_NODES, 1).lines);
    const pass1 = moveNumbers(before, after);
    return isPass2Candidate(pass1) ? [{ ...m, pass1 }] : [];
  });
}

export function pass2Requests(candidates: readonly CandidateMove[]): EngineRequest[] {
  return candidates.flatMap((c) => [
    { fen: c.fenBefore, nodes: PASS2_NODES, multipv: PASS2_MULTIPV },
    { fen: c.fenAfter, nodes: PASS2_NODES, multipv: 1 },
  ]);
}

export function pass2Numbers(c: CandidateMove, store: RecordingStore): MoveNumbers {
  const before = bestScore(store.need(c.fenBefore, PASS2_NODES, PASS2_MULTIPV).lines);
  const after = bestScore(store.need(c.fenAfter, PASS2_NODES, 1).lines);
  return moveNumbers(before, after);
}

/** The engine's best move in the pass-2 before position (`bestmove`). */
export function bestMove(lines: readonly string[]): string | undefined {
  return /^bestmove (\S+)/.exec(lines.at(-1) ?? "")?.[1];
}

export function candidatesFile(games: readonly FixtureGame[], store: RecordingStore) {
  return {
    rule: `Owner moves with pass-1 drop >= BLUNDER_DROP - PASS2_MARGIN (${BLUNDER_DROP - PASS2_MARGIN}) or a mate score in the pass-1 before or after position (spec 6.1, M1-05 AC2). Win % from the mover's view; mates from the side to move. A position's score is the last info line with a score for that multipv before bestmove, bound or not.`,
    games: games.map((g) => ({
      game: g.name,
      candidates: pass1Candidates(g, store).map((c) => ({
        ply: c.ply,
        san: c.san,
        uci: c.uci,
        fenBefore: c.fenBefore,
        fenAfter: c.fenAfter,
        pass1: rounded(c.pass1),
      })),
    })),
  };
}

export function blundersFile(games: readonly FixtureGame[], store: RecordingStore) {
  return {
    rules: `Spec 6.2 rules 1-3 on the pass-2 numbers (PASS2_NODES, MultiPV ${PASS2_MULTIPV} before / 1 after): drop >= ${BLUNDER_DROP}; allowed mate in <= ${ALLOWED_MATE_MAX}; missed mate in <= ${MISSED_MATE_MAX}. Win % before from the best line, after from the after position, both from the mover's view. A position's score is the last info line with a score for that multipv before bestmove, bound or not. Rule 2 reads 'before the move they did not' as 'the before score was not a forced mate for the opponent of any length' (owner's decision, spec D20); rule 3 counts a move as keeping the mate when the after score is mate <= 0 for the opponent.`,
    games: games.map((g) => ({
      game: g.name,
      myColor: g.myColor,
      blunders: pass1Candidates(g, store).flatMap((c) => {
        const pass2 = pass2Numbers(c, store);
        const rules = blunderRules(pass2);
        if (rules.length === 0) return [];
        const before = store.need(c.fenBefore, PASS2_NODES, PASS2_MULTIPV).lines;
        return [
          {
            ply: c.ply,
            moveNumber: Math.ceil(c.ply / 2),
            san: c.san,
            uci: c.uci,
            rules,
            ...rounded(pass2),
            bestUci: bestMove(before),
            fenBefore: c.fenBefore,
          },
        ];
      }),
    })),
  };
}

// ── UCI driving ─────────────────────────────────────────────────────────────

/** One engine process, used for one request at a time. */
export class UciEngine {
  private readonly proc: ChildProcessWithoutNullStreams;
  private readonly waiters: Array<(line: string) => boolean> = [];
  idName = "";

  constructor(path: string) {
    this.proc = spawn(path, [], { stdio: "pipe" });
    createInterface({ input: this.proc.stdout }).on("line", (line) => {
      const waiter = this.waiters[0];
      if (waiter?.(line)) this.waiters.shift();
    });
  }

  private send(command: string): void {
    this.proc.stdin.write(`${command}\n`);
  }

  /** Resolves with every line up to and including the first that matches. */
  private until(match: (line: string) => boolean): Promise<string[]> {
    return new Promise((resolve) => {
      const seen: string[] = [];
      this.waiters.push((line) => {
        seen.push(line);
        if (!match(line)) return false;
        resolve(seen);
        return true;
      });
    });
  }

  async start(): Promise<void> {
    const hello = this.until((l) => l === "uciok");
    this.send("uci");
    for (const line of await hello) {
      if (line.startsWith("id name ")) this.idName = line.slice("id name ".length);
    }
    this.send(`setoption name Threads value ${ENGINE_THREADS}`);
    this.send(`setoption name Hash value ${ENGINE_HASH_MB}`);
    await this.ready();
  }

  private async ready(): Promise<void> {
    const ok = this.until((l) => l === "readyok");
    this.send("isready");
    await ok;
  }

  /** Spec 6.1: `ucinewgame` before each position, fixed nodes. */
  async analyse(request: EngineRequest): Promise<string[]> {
    this.send(`setoption name MultiPV value ${request.multipv}`);
    this.send("ucinewgame");
    await this.ready();
    const done = this.until((l) => l.startsWith("bestmove"));
    this.send(`position fen ${request.fen}`);
    this.send(`go nodes ${request.nodes}`);
    return done;
  }

  quit(): void {
    this.send("quit");
    this.proc.stdin.end();
  }
}

/** Runs requests over `jobs` engines; results come back in request order. */
export async function runRequests(
  enginePath: string,
  requests: readonly EngineRequest[],
  jobs: number,
  onDone: (done: number) => void = () => {},
): Promise<{ idName: string; recordings: Recording[] }> {
  const engines = Array.from({ length: Math.max(1, jobs) }, () => new UciEngine(enginePath));
  await Promise.all(engines.map((e) => e.start()));
  const results: Recording[] = new Array(requests.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    engines.map(async (engine) => {
      while (next < requests.length) {
        const index = next++;
        const request = requests[index] as EngineRequest;
        const lines = await engine.analyse(request);
        results[index] = { fenKey: fenKey(request.fen), ...request, lines };
        onDone(++done);
      }
    }),
  );
  for (const e of engines) e.quit();
  const ids = new Set(engines.map((e) => e.idName));
  if (ids.size !== 1) throw new Error(`Engines disagree on id name: ${[...ids].join(", ")}`);
  return { idName: [...ids][0] as string, recordings: results };
}

// ── Main ────────────────────────────────────────────────────────────────────

function unique(store: RecordingStore, requests: readonly EngineRequest[]): EngineRequest[] {
  const seen = new Set<string>();
  return requests.filter((r) => {
    const key = requestKey({ fenKey: fenKey(r.fen), nodes: r.nodes, multipv: r.multipv });
    if (seen.has(key) || store.has(r)) return false;
    seen.add(key);
    return true;
  });
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      engine: { type: "string" },
      jobs: { type: "string", default: String(Math.max(1, availableParallelism() - 1)) },
      offline: { type: "boolean", default: false },
      out: { type: "string", default: ENGINE_DIR },
    },
  });
  const out = values.out;
  const recordingsPath = join(out, "recordings.jsonl");
  const metaPath = join(out, "meta.json");
  const store = RecordingStore.read(recordingsPath);
  const games = loadGames();
  let meta: Meta | undefined = existsSync(metaPath)
    ? (JSON.parse(readFileSync(metaPath, "utf8")) as Meta)
    : undefined;

  const record = async (pass: string, requests: EngineRequest[]): Promise<void> => {
    const todo = unique(store, requests);
    if (todo.length === 0) return;
    if (values.offline || !values.engine) {
      throw new Error(`${todo.length} ${pass} requests are not recorded; pass --engine <path>`);
    }
    const started = Date.now();
    const { idName, recordings } = await runRequests(
      values.engine,
      todo,
      Number(values.jobs),
      (n) => process.stderr.write(`\r${pass}: ${n}/${todo.length}`),
    );
    process.stderr.write(` (${((Date.now() - started) / 1000).toFixed(0)} s)\n`);
    if (meta && meta.idName !== idName) {
      throw new Error(`Recordings are from ${meta.idName}, this engine is ${idName}`);
    }
    meta = { idName, recordedOn: new Date().toISOString().slice(0, 10) };
    for (const r of recordings) store.add(r);
    writeFileSync(recordingsPath, store.toJsonl());
    writeJson(metaPath, meta);
  };

  await record("pass 1", pass1Requests(games));
  const candidates = games.flatMap((g) => pass1Candidates(g, store));
  await record("pass 2", pass2Requests(candidates));

  writeJson(join(out, "candidates.json"), candidatesFile(games, store));
  writeJson(join(out, "candidate-blunders.json"), blundersFile(games, store));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
