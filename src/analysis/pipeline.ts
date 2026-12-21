/**
 * The eval pipeline (spec 6.1, S3): evaluates every unanalysed game in two passes, caches each
 * result by position and engine config, and stores `move_evals` for the owner's moves.
 *
 * - Pass 1: all N+1 positions of a game at `PASS1_NODES`, MultiPV 1.
 * - Pass 2: for owner moves with a pass-1 drop of at least `BLUNDER_DROP − PASS2_MARGIN`, or a
 *   mate score before or after, the before position at `PASS2_NODES` with `PASS2_MULTIPV`
 *   lines and the after position at `PASS2_NODES`, MultiPV 1.
 *
 * Several games are in flight at once, so positions from different games share the engine
 * queue. Each engine result is cached as soon as it arrives, and each game's `move_evals` are
 * written in one transaction when the game is done, so an interrupted run loses no engine work
 * and a re-run analyses only what is left. Progress is reported as events; nothing is printed.
 */

import type { Database } from "better-sqlite3";
import { fenKey } from "../chess/notation.ts";
import {
  BLUNDER_DROP,
  ENGINE_HASH_MB,
  ENGINE_THREADS,
  type EnginePass,
  type Eval,
  type Fen,
  type MoveEval,
  PASS1_NODES,
  PASS2_MARGIN,
  PASS2_MULTIPV,
  PASS2_NODES,
  type Ply,
  type Thresholds,
} from "../core/index.ts";
import { engineConfigId } from "../db/repos/engine-configs.ts";
import { getEval, putEval } from "../db/repos/eval-cache.ts";
import { gamesToAnalyse, insertMoveEvals } from "../db/repos/move-evals.ts";
import { getPlies } from "../db/repos/plies.ts";
import type { SearchRequest, SearchResult } from "../engine/index.ts";
import { sanOf } from "./san.ts";
import { moveNumbers, needsPass2 } from "./win.ts";

/** What the pipeline needs from the engine: the `EnginePool` fits. */
export interface Evaluator {
  /** The engine's `id name`: the `binary_version` of the cache key. */
  readonly idName: string;
  /** Engine processes; this many games are analysed at once. */
  readonly size: number;
  search(request: SearchRequest): Promise<SearchResult>;
}

/** The engine settings of spec 6.1, with the config's threshold overrides applied. */
export interface AnalysisSettings {
  pass1Nodes: number;
  pass2Nodes: number;
  pass2MultiPv: number;
  blunderDrop: number;
  pass2Margin: number;
}

export function analysisSettings(overrides: Partial<Thresholds> = {}): AnalysisSettings {
  return {
    pass1Nodes: overrides.PASS1_NODES ?? PASS1_NODES,
    pass2Nodes: overrides.PASS2_NODES ?? PASS2_NODES,
    pass2MultiPv: PASS2_MULTIPV,
    blunderDrop: overrides.BLUNDER_DROP ?? BLUNDER_DROP,
    pass2Margin: overrides.PASS2_MARGIN ?? PASS2_MARGIN,
  };
}

/** Running totals. A position is one evaluation the analysis needed; cached or not. */
export interface AnalysisCounts {
  games: number;
  gamesDone: number;
  positions: number;
  /** Positions answered from the cache (stored, or already asked for in this run). */
  cacheHits: number;
  /** Searches sent to the engine. */
  engineCalls: number;
  /** Owner moves re-evaluated in pass 2. */
  pass2Moves: number;
}

export type AnalysisEvent =
  | { type: "start"; counts: AnalysisCounts }
  | { type: "position"; counts: AnalysisCounts }
  | { type: "game"; gameId: string; counts: AnalysisCounts };

export interface AnalyzeOptions {
  db: Database;
  engine: Evaluator;
  settings?: AnalysisSettings;
  onEvent?: (event: AnalysisEvent) => void;
}

/**
 * Analyses every game in `gamesToAnalyse` and returns the totals. If a search fails, no new
 * game is started, the games in flight finish or fail, and the first error is thrown; what
 * was done before it is kept.
 */
export async function analyzeGames(options: AnalyzeOptions): Promise<AnalysisCounts> {
  const { db, engine } = options;
  const settings = options.settings ?? analysisSettings();
  const emit = options.onEvent ?? (() => {});
  const queue = gamesToAnalyse(db);
  const counts: AnalysisCounts = {
    games: queue.length,
    gamesDone: 0,
    positions: 0,
    cacheHits: 0,
    engineCalls: 0,
    pass2Moves: 0,
  };
  emit({ type: "start", counts: { ...counts } });
  if (queue.length === 0) return counts;

  const configId = (pass: EnginePass, nodes: number) =>
    engineConfigId(db, {
      binaryVersion: engine.idName,
      nodes,
      threads: ENGINE_THREADS,
      hashMb: ENGINE_HASH_MB,
      pass,
    });
  const pass1Config = configId(1, settings.pass1Nodes);
  const pass2Config = configId(2, settings.pass2Nodes);
  const inRun = new Map<string, Promise<Eval>>();

  /** One position's result: from this run, from the cache, or from the engine. */
  function evaluate(fen: Fen, config: number, nodes: number, multipv: number): Promise<Eval> {
    counts.positions++;
    const key = fenKey(fen);
    const runKey = `${config}|${key}`;
    let result = inRun.get(runKey);
    if (result) {
      counts.cacheHits++;
    } else {
      const cached = getEval(db, key, config);
      if (cached) {
        counts.cacheHits++;
        result = Promise.resolve(cached);
      } else {
        counts.engineCalls++;
        result = engine.search({ fen, nodes, multipv }).then((search) => {
          const fresh = toEval(search, key, config);
          putEval(db, fresh);
          return fresh;
        });
        result.catch(() => inRun.delete(runKey));
      }
      inRun.set(runKey, result);
    }
    return result.then((value) => {
      emit({ type: "position", counts: { ...counts } });
      return value;
    });
  }

  async function ownerMove(ply: Ply, before: Eval, after: Eval): Promise<MoveEval> {
    const pass1 = moveNumbers(before, after);
    if (!needsPass2(before, after, pass1, settings)) return moveEval(ply, before, after, 1);
    counts.pass2Moves++;
    const [before2, after2] = await Promise.all([
      evaluate(ply.fenBefore, pass2Config, settings.pass2Nodes, settings.pass2MultiPv),
      evaluate(ply.fenAfter, pass2Config, settings.pass2Nodes, 1),
    ]);
    return moveEval(ply, before2, after2, 2);
  }

  async function analyseGame(gameId: string): Promise<void> {
    const plies = getPlies(db, gameId);
    const fens = [...plies.map((p) => p.fenBefore), ...plies.slice(-1).map((p) => p.fenAfter)];
    const pass1 = await Promise.all(
      fens.map((fen) => evaluate(fen, pass1Config, settings.pass1Nodes, 1)),
    );
    const rows = await Promise.all(
      plies.flatMap((ply, i) => {
        const before = pass1[i];
        const after = pass1[i + 1];
        return ply.isMine && before && after ? [ownerMove(ply, before, after)] : [];
      }),
    );
    insertMoveEvals(db, rows);
    counts.gamesDone++;
    emit({ type: "game", gameId, counts: { ...counts } });
  }

  let failure: { error: unknown } | null = null;
  async function worker(): Promise<void> {
    for (let id = queue.shift(); id !== undefined && !failure; id = queue.shift()) {
      try {
        await analyseGame(id);
      } catch (error) {
        failure ??= { error };
      }
    }
  }
  const inFlight = Math.max(1, Math.min(engine.size, queue.length));
  await Promise.all(Array.from({ length: inFlight }, worker));
  if (failure) throw (failure as { error: unknown }).error;
  return counts;
}

/** An engine result as `eval_cache` stores it: MultiPV line 1 and the engine's best move. */
export function toEval(search: SearchResult, key: string, engineConfigId: number): Eval {
  const line = search.lines.find((l) => l.multipv === 1);
  if (!line) throw new Error(`The engine printed no score for ${key}`);
  return {
    fenKey: key,
    engineConfigId,
    cp: line.cp,
    mate: line.mate,
    bestUci: search.bestUci,
    pvUci: line.pvUci,
    depth: line.depth,
    nodes: line.nodes,
  };
}

function moveEval(ply: Ply, before: Eval, after: Eval, pass: EnginePass): MoveEval {
  const bestUci = before.bestUci ?? before.pvUci[0];
  if (!bestUci) throw new Error(`No best move before ply ${ply.ply} of ${ply.gameId}`);
  return {
    gameId: ply.gameId,
    ply: ply.ply,
    ...moveNumbers(before, after),
    bestUci,
    bestSan: sanOf(ply.fenBefore, bestUci),
    pass,
  };
}
