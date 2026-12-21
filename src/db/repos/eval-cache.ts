/**
 * The `eval_cache` table (spec 5): one engine result per position (`fen_key`) and engine
 * config. Scores are from the side to move.
 */

import type { Database } from "better-sqlite3";
import type { Eval } from "../../core/index.ts";

interface EvalRow {
  fen_key: string;
  engine_config_id: number;
  cp: number | null;
  mate: number | null;
  best_uci: string | null;
  pv_uci: string;
  depth: number;
  nodes: number;
}

/** The cached result for a position and engine config, or null if it was never evaluated. */
export function getEval(db: Database, fenKey: string, engineConfigId: number): Eval | null {
  const row = db
    .prepare<[string, number], EvalRow>(
      "SELECT * FROM eval_cache WHERE fen_key = ? AND engine_config_id = ?",
    )
    .get(fenKey, engineConfigId);
  if (!row) return null;
  return {
    fenKey: row.fen_key,
    engineConfigId: row.engine_config_id,
    cp: row.cp,
    mate: row.mate,
    bestUci: row.best_uci,
    pvUci: JSON.parse(row.pv_uci) as string[],
    depth: row.depth,
    nodes: row.nodes,
  };
}

/** Stores a result. A position already cached for that config is left exactly as it is. */
export function putEval(db: Database, result: Eval): void {
  db.prepare(
    `INSERT INTO eval_cache (fen_key, engine_config_id, cp, mate, best_uci, pv_uci, depth, nodes)
     VALUES (@fenKey, @engineConfigId, @cp, @mate, @bestUci, @pvUci, @depth, @nodes)
     ON CONFLICT (fen_key, engine_config_id) DO NOTHING`,
  ).run({ ...result, pvUci: JSON.stringify(result.pvUci) });
}
