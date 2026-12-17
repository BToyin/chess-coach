import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ACCEPT_MARGIN,
  BLUNDER_DROP,
  CANDIDATE_CAP,
  ChessComNotFoundError,
  ChessComRateLimitedError,
  CoachError,
  ConfigInvalidError,
  DEFAULT_THRESHOLDS,
  DEFAULT_TIME_CLASSES,
  DRILL_SIZE,
  EngineNotFoundError,
  EngineTimeoutError,
  type FixtureGame,
  type FixturePly,
  LEITNER_INTERVALS_DAYS,
  MISTAKE_DROP,
  MigrationFailedError,
  PATTERN_PRIORITY,
  type PatternMatch,
  PIECE_VALUES,
  TIME_THEME_MIN_SHARE,
  TIME_TROUBLE_MS,
  WIN_PERCENT_K,
} from "../../../src/core/index.ts";

describe("constants match spec section 6", () => {
  it("blunder thresholds (6.2)", () => {
    expect(BLUNDER_DROP).toBe(15);
    expect(MISTAKE_DROP).toBe(10);
  });

  it("piece values (6.3)", () => {
    expect(PIECE_VALUES).toMatchObject({ pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 });
  });

  it("classifier priority order (6.3)", () => {
    expect(PATTERN_PRIORITY).toEqual([
      "allowed_mate",
      "missed_mate",
      "missed_threat",
      "hanging_piece",
      "allowed_tactic",
      "missed_material",
      "unclassified",
    ]);
  });

  it("win% model, clock, themes, drill and SRS", () => {
    expect(WIN_PERCENT_K).toBe(0.00368208);
    expect(TIME_TROUBLE_MS).toBe(30_000);
    expect(TIME_THEME_MIN_SHARE).toBe(0.4);
    expect(DRILL_SIZE).toBe(5);
    expect(CANDIDATE_CAP).toBe(24);
    expect(ACCEPT_MARGIN).toBe(8);
    expect(LEITNER_INTERVALS_DAYS).toEqual([1, 3, 7, 14, 30]);
    expect(DEFAULT_TIME_CLASSES).toEqual(["rapid"]);
  });

  it("overridable thresholds use the named constants", () => {
    expect(DEFAULT_THRESHOLDS.BLUNDER_DROP).toBe(BLUNDER_DROP);
    for (const value of Object.values(DEFAULT_THRESHOLDS)) expect(typeof value).toBe("number");
  });
});

describe("errors", () => {
  const cases: [CoachError, string][] = [
    [new ConfigInvalidError("engine.path", "must be a string"), "CONFIG_INVALID"],
    [new EngineNotFoundError("/usr/bin/stockfish"), "ENGINE_NOT_FOUND"],
    [new EngineTimeoutError(5_000), "ENGINE_TIMEOUT"],
    [new ChessComNotFoundError("player", "no such user"), "CHESSCOM_NOT_FOUND"],
    [new ChessComRateLimitedError(null), "CHESSCOM_RATE_LIMITED"],
    [new MigrationFailedError("001-initial.sql"), "DB_MIGRATION_FAILED"],
  ];

  it.each(cases)("%s has code %s, a message and a fix", (error, code) => {
    expect(error).toBeInstanceOf(CoachError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(code);
    expect(error.name).toBe(error.constructor.name);
    expect(error.message.length).toBeGreaterThan(0);
    expect(error.fix.length).toBeGreaterThan(0);
  });

  it("names the fix from the spec for a missing engine", () => {
    const error = new EngineNotFoundError("/usr/bin/stockfish");
    expect(error.message).toBe("Stockfish not found at /usr/bin/stockfish");
    expect(error.fix).toContain("engine.path");
  });

  it("keeps the cause", () => {
    const cause = new Error("disk full");
    expect(new MigrationFailedError("001-initial.sql", { cause }).cause).toBe(cause);
  });
});

describe("types", () => {
  it("a pattern match only allows that pattern's sub-patterns", () => {
    expectTypeOf<{
      pattern: "missed_mate";
      subPattern: "mate_in_3";
    }>().not.toExtend<PatternMatch>();
    expectTypeOf<{ pattern: "allowed_mate"; subPattern: "mate_in_3" }>().toExtend<PatternMatch>();
    expectTypeOf<{ pattern: "unclassified"; subPattern: null }>().toExtend<PatternMatch>();
  });

  it("the fixture ply has exactly the fields M0-04 and M0-05 share", () => {
    expectTypeOf<keyof FixturePly>().toEqualTypeOf<
      | "fenBefore"
      | "fenAfter"
      | "fenKeyBefore"
      | "san"
      | "uci"
      | "side"
      | "clockMsAfter"
      | "clockKnown"
    >();
    expectTypeOf<FixtureGame["plies"]>().toEqualTypeOf<FixturePly[]>();
  });
});

describe("src/core holds no logic (AC5)", () => {
  const dir = fileURLToPath(new URL("../../../src/core/", import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));

  it.each(files)("%s imports only other core files and has no functions", (file) => {
    const source = readFileSync(dir + file, "utf8");
    for (const match of source.matchAll(/from\s+"([^"]+)"/g)) {
      expect(match[1]).toMatch(/^\.\/[\w-]+\.ts$/);
    }
    expect(source).not.toMatch(/\bfunction\b|=>/);
  });
});
