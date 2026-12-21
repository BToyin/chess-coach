/** The `engine_configs` table (spec 5): the engine settings that are part of the cache key. */

import type { Database } from "better-sqlite3";
import type { EngineConfig } from "../../core/index.ts";

/** An engine config without its row id. */
export type EngineConfigKey = Omit<EngineConfig, "id">;

/** The row id for `key`, inserting the row the first time the config is used. */
export function engineConfigId(db: Database, key: EngineConfigKey): number {
  db.prepare(
    `INSERT INTO engine_configs (binary_version, nodes, threads, hash_mb, pass)
     VALUES (@binaryVersion, @nodes, @threads, @hashMb, @pass)
     ON CONFLICT (binary_version, nodes, threads, hash_mb, pass) DO NOTHING`,
  ).run(key);
  const row = db
    .prepare<EngineConfigKey, { id: number }>(
      `SELECT id FROM engine_configs WHERE binary_version = @binaryVersion AND nodes = @nodes
       AND threads = @threads AND hash_mb = @hashMb AND pass = @pass`,
    )
    .get(key);
  if (!row) throw new Error("engine_configs row missing right after insert");
  return row.id;
}
