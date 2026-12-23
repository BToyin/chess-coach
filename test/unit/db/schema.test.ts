import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { MigrationFailedError } from "../../../src/core/index.ts";
import {
  type Migration,
  migrate,
  openDatabase,
  openMigratedDatabase,
  readMigrations,
  resolveDbPath,
} from "../../../src/db/index.ts";

/** Copied from spec section 5. `srs_state.box5_correct` is added by M0-04 (spec 6.7). */
const SPEC_TABLES: Record<string, string[]> = {
  archives: ["url", "etag", "last_modified", "fetched_at", "is_complete"],
  games: [
    "id",
    "url",
    "end_time",
    "time_class",
    "time_control",
    "base_ms",
    "increment_ms",
    "rules",
    "my_color",
    "my_rating",
    "opp_rating",
    "result",
    "termination",
    "pgn",
    "fetched_at",
  ],
  plies: [
    "game_id",
    "ply",
    "fen_before",
    "fen_after",
    "fen_key_before",
    "san",
    "uci",
    "side",
    "clock_ms_after",
    "clock_known",
    "time_spent_ms",
    "time_spent_approx",
    "is_mine",
  ],
  engine_configs: ["id", "binary_version", "nodes", "threads", "hash_mb", "pass"],
  eval_cache: ["fen_key", "engine_config_id", "cp", "mate", "best_uci", "pv_uci", "depth", "nodes"],
  move_evals: ["game_id", "ply", "win_before", "win_after", "drop", "best_uci", "best_san", "pass"],
  blunders: [
    "id",
    "game_id",
    "ply",
    "drop",
    "pattern",
    "sub_pattern",
    "secondary_patterns",
    "phase",
    "piece_moved",
    "piece_lost",
    "material_lost",
    "clock_ms",
    "time_spent_ms",
    "time_bucket",
    "fast_move",
    "facts",
    "classifier_version",
  ],
  focuses: [
    "id",
    "habit",
    "reason",
    "after_game_id",
    "after_end_time",
    "slip_games",
    "slip_not_won",
    "window_games",
    "created_at",
  ],
  explanations: [
    "id",
    "blunder_id",
    "facts_hash",
    "prompt_version",
    "source",
    "model",
    "text",
    "created_at",
    "feedback",
  ],
  puzzles: ["id", "fen", "moves", "rating", "themes", "popularity", "nb_plays"],
  drill_items: [
    "id",
    "source",
    "blunder_id",
    "puzzle_id",
    "fen",
    "theme",
    "prompt_kind",
    "acceptable_uci",
    "candidates_evaluated",
    "best_uci",
    "refutation",
    "validation",
    "created_at",
  ],
  srs_state: [
    "item_id",
    "box",
    "due_date",
    "last_result",
    "times_seen",
    "times_correct",
    "box5_correct",
  ],
  drill_sessions: ["id", "date", "theme", "timing_mode", "reminder", "completed_at"],
  drill_attempts: [
    "id",
    "session_id",
    "item_id",
    "answer_uci",
    "correct",
    "first_try",
    "seen_before",
    "timed_out",
    "ms_taken",
    "used_hint",
    "feedback",
  ],
  kpi_snapshots: [
    "date",
    "blunders_per_game_20",
    "tt_blunder_share",
    "tt_games_share",
    "fast_blunder_rate",
    "other_blunder_rate",
    "theme",
    "new_item_accuracy",
    "repeat_accuracy",
    "ratings",
    "is_baseline",
  ],
};

function schemaOf(db: Database): Record<string, string[]> {
  const tables = db
    .prepare<[], { name: string }>(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all();
  return Object.fromEntries(
    tables.map(({ name }) => [
      name,
      db
        .prepare<[], { name: string }>(`SELECT name FROM pragma_table_info('${name}')`)
        .all()
        .map((c) => c.name),
    ]),
  );
}

function schemaSql(db: Database): string[] {
  return db
    .prepare<[], { sql: string | null }>("SELECT sql FROM sqlite_schema ORDER BY name")
    .all()
    .map((r) => r.sql ?? "");
}

const opened: Database[] = [];
function freshDb(): Database {
  const db = openDatabase(":memory:");
  opened.push(db);
  return db;
}

afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

describe("AC1 tables", () => {
  it("creates every spec section 5 table with every listed column", () => {
    const db = freshDb();
    migrate(db);
    const { schema_migrations, ...tables } = schemaOf(db);
    expect(schema_migrations).toBeDefined();
    expect(tables).toEqual(SPEC_TABLES);
    // Printed for the PR evidence pack.
    for (const [table, columns] of Object.entries(tables)) {
      console.log(`${table}: ${columns.join(", ")}`);
    }
  });

  it("enforces foreign keys and the drill_items source rule", () => {
    const db = freshDb();
    migrate(db);
    expect(() =>
      db
        .prepare(
          "INSERT INTO plies VALUES ('missing', 1, 'f', 'f', 'k', 'e4', 'e2e4', 'white', NULL, 0, NULL, 0, 1)",
        )
        .run(),
    ).toThrow(/FOREIGN KEY/);
    db.prepare("INSERT INTO puzzles VALUES ('p1', 'fen', '[]', 1500, '[]', 90, 100)").run();
    const item = db.prepare(`INSERT INTO drill_items
      (source, blunder_id, puzzle_id, fen, theme, prompt_kind, acceptable_uci,
       candidates_evaluated, best_uci, refutation, validation, created_at)
      VALUES (?, NULL, ?, 'fen', 'fork', 'safe_move', '[]', '[]', 'e2e4', '[]', NULL, 0)`);
    expect(() => item.run("own", "p1")).toThrow(/CHECK/);
    expect(() => item.run("puzzle", "p1")).not.toThrow();
  });
});

describe("AC2 idempotent", () => {
  it("running migrations again changes nothing and raises no error", () => {
    const db = freshDb();
    expect(migrate(db)).toEqual(["001-initial.sql", "002-focuses.sql"]);
    const before = schemaSql(db);
    expect(migrate(db)).toEqual([]);
    expect(schemaSql(db)).toEqual(before);
    expect(db.prepare("SELECT count(*) AS n FROM schema_migrations").get()).toEqual({ n: 2 });
  });
});

describe("AC3 versioned", () => {
  const base = readMigrations();
  const extra = (version: number, sql: string): Migration => ({
    version,
    name: `${String(version).padStart(3, "0")}-test.sql`,
    sql,
  });

  it("applies numbered files in order and records them", () => {
    expect(base.map((m) => m.version)).toEqual(base.map((_, i) => i + 1));
    const db = freshDb();
    migrate(db, base);
    expect(migrate(db, [...base, extra(3, "CREATE TABLE t (x INTEGER) STRICT;")])).toEqual([
      "003-test.sql",
    ]);
    expect(
      db.prepare("SELECT version, name FROM schema_migrations ORDER BY version").all(),
    ).toEqual([
      { version: 1, name: "001-initial.sql" },
      { version: 2, name: "002-focuses.sql" },
      { version: 3, name: "003-test.sql" },
    ]);
  });

  it("rolls back a failing migration and raises MigrationFailedError", () => {
    const db = freshDb();
    migrate(db, base);
    const bad = extra(
      3,
      "CREATE TABLE half_done (x INTEGER); INSERT INTO no_such_table VALUES (1);",
    );
    const run = () => migrate(db, [...base, bad]);
    expect(run).toThrow(MigrationFailedError);
    try {
      run();
    } catch (error) {
      expect(error).toMatchObject({ code: "DB_MIGRATION_FAILED", migration: "003-test.sql" });
    }
    expect(schemaOf(db).half_done).toBeUndefined();
    expect(db.prepare("SELECT max(version) AS v FROM schema_migrations").get()).toEqual({ v: 2 });
  });

  it("refuses an applied migration whose file was edited", () => {
    const db = freshDb();
    migrate(db, base);
    const edited = base.map((m) => ({ ...m, sql: `${m.sql}\n-- edited` }));
    expect(() => migrate(db, edited)).toThrow(MigrationFailedError);
  });

  it("rejects badly named files and gaps in the numbering", () => {
    const dir = mkdtempSync(join(tmpdir(), "coach-migrations-"));
    try {
      writeFileSync(join(dir, "001-a.sql"), "");
      writeFileSync(join(dir, "003-c.sql"), "");
      expect(() => readMigrations(dir)).toThrow(MigrationFailedError);
      rmSync(join(dir, "003-c.sql"));
      writeFileSync(join(dir, "2-b.sql"), "");
      expect(() => readMigrations(dir)).toThrow(MigrationFailedError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("AC4 location", () => {
  it("defaults to ~/.chess-coach/coach.db and expands ~", () => {
    expect(resolveDbPath(undefined, "/home/me")).toBe("/home/me/.chess-coach/coach.db");
    expect(resolveDbPath("~/x/y.db", "/home/me")).toBe("/home/me/x/y.db");
    expect(resolveDbPath("/abs/coach.db", "/home/me")).toBe("/abs/coach.db");
    expect(resolveDbPath(":memory:", "/home/me")).toBe(":memory:");
  });

  it("opens the configured path, creating its folder, and migrates it", () => {
    const dir = mkdtempSync(join(tmpdir(), "coach-db-"));
    try {
      const dbPath = join(dir, "nested", "coach.db");
      const db = openMigratedDatabase({ dbPath });
      expect(db.name).toBe(dbPath);
      expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
      expect(Object.keys(schemaOf(db))).toContain("games");
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("AC6 no destructive SQL", () => {
  /** Removes comments and quoted names or strings, so a column called "drop" is not a match. */
  const code = (sql: string) =>
    sql
      .replace(/--[^\n]*/g, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/"[^"]*"|'[^']*'|`[^`]*`|\[[^\]]*\]/g, " ");

  it.each(readMigrations().map((m) => [m.name, m.sql] as const))("%s", (_name, sql) => {
    expect(code(sql)).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i);
  });

  it("the check catches a planted DROP", () => {
    expect(code("CREATE TABLE a (x INTEGER); DROP TABLE a;")).toMatch(/\bDROP\b/i);
  });
});
