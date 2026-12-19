/** M1-00: errors, constants, notation helpers and fixture order the M1 lanes share. */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, it } from "vitest";
import { fenKey, standardUci } from "../../../src/chess/notation.ts";
import {
  type Blunder,
  type BlunderRule,
  CHESSCOM_BACKOFF_FIRST_MS,
  CHESSCOM_MAX_RETRIES,
  CHESSCOM_REQUEST_DELAY_MS,
  ChessComUnavailableError,
  COUNT_MISSED_MATE,
  type Config,
  ConfigMissingError,
  type ContextInput,
  type ContextTags,
  DEFAULT_THRESHOLDS,
  type DetectOptions,
  ENGINE_REQUEST_TIMEOUT_MS,
  EngineCrashedError,
  type EnginePass,
  type Eval,
  type MoveEvidence,
  type Ply,
  type Thresholds,
  type Uci,
} from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { loadFixtures, readFixture } from "../../helpers/load-fixtures.ts";

const GAMES = fileURLToPath(new URL("../../fixtures/games/", import.meta.url));
const fixtureFiles = readdirSync(GAMES)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => join(GAMES, f));
const fixtures = fixtureFiles.map(readFixture);

describe("AC3 errors", () => {
  it("config missing says to run coach init", () => {
    const e = new ConfigMissingError("/home/me/.chess-coach/config.json");
    expect(e.code).toBe("CONFIG_MISSING");
    expect(e.message).toContain("/home/me/.chess-coach/config.json");
    expect(e.fix).toContain("coach init");
  });

  it("chess.com unavailable covers network errors and HTTP statuses", () => {
    expect(new ChessComUnavailableError(null).message).toBe("Could not reach chess.com");
    const e = new ChessComUnavailableError(503);
    expect(e.code).toBe("CHESSCOM_UNAVAILABLE");
    expect(e.status).toBe(503);
    expect(e.message).toContain("503");
    expect(e.fix).toContain("games already downloaded are kept");
  });

  it("engine crashed names the exit code and points at engine.path", () => {
    const e = new EngineCrashedError(139);
    expect(e.code).toBe("ENGINE_CRASHED");
    expect(e.message).toContain("139");
    expect(e.fix).toContain("engine.path");
    expect(new EngineCrashedError(null).message).toBe("Stockfish exited unexpectedly");
  });
});

describe("AC4 constants", () => {
  it("has positive chess.com and engine limits", () => {
    for (const value of [
      CHESSCOM_REQUEST_DELAY_MS,
      CHESSCOM_BACKOFF_FIRST_MS,
      CHESSCOM_MAX_RETRIES,
      ENGINE_REQUEST_TIMEOUT_MS,
    ]) {
      expect(value).toBeGreaterThan(0);
    }
  });
});

describe("AC8 detector contract", () => {
  it("BlunderRule is the three rules of spec 6.2", () => {
    expectTypeOf<BlunderRule>().toEqualTypeOf<"drop" | "allowed_mate" | "missed_mate">();
  });

  it("MoveEvidence carries the move, its pass and both evals", () => {
    expectTypeOf<MoveEvidence>().toEqualTypeOf<{
      uci: Uci;
      pass: EnginePass;
      before: Eval;
      after: Eval;
    }>();
  });

  it("ContextInput takes the stored ply; ContextTags are the blunder row's tag columns", () => {
    expectTypeOf<ContextInput["ply"]>().toEqualTypeOf<Ply>();
    expectTypeOf<Omit<ContextTags, "refutationSan">>().toEqualTypeOf<
      Pick<
        Blunder,
        | "phase"
        | "pieceMoved"
        | "pieceLost"
        | "materialLost"
        | "clockMs"
        | "timeSpentMs"
        | "timeBucket"
        | "fastMove"
      >
    >();
  });

  it("DetectOptions defaults come from constants, and config can override every one", () => {
    const defaults: DetectOptions = {
      blunderDrop: DEFAULT_THRESHOLDS.BLUNDER_DROP,
      allowedMateMax: DEFAULT_THRESHOLDS.ALLOWED_MATE_MAX,
      missedMateMax: DEFAULT_THRESHOLDS.MISSED_MATE_MAX,
      countMissedMate: COUNT_MISSED_MATE,
    };
    expect(defaults).toEqual({
      blunderDrop: 15,
      allowedMateMax: 3,
      missedMateMax: 2,
      countMissedMate: true,
    });
    expectTypeOf<"BLUNDER_DROP" | "ALLOWED_MATE_MAX" | "MISSED_MATE_MAX">().toExtend<
      keyof Thresholds
    >();
    expectTypeOf<Config["countMissedMate"]>().toEqualTypeOf<boolean | undefined>();
  });
});

describe("AC7 notation helpers", () => {
  it("fenKey equals fen_key_before on every fixture ply", () => {
    for (const fixture of fixtures) {
      for (const ply of fixture.plies) expect(fenKey(ply.fenBefore)).toBe(ply.fenKeyBefore);
    }
  });

  it("fenKey orders castling rights and drops an en-passant square with no legal capture", () => {
    expect(fenKey("r3k2r/8/8/8/8/8/8/R3K2R w qkQK - 0 1")).toBe("r3k2r/8/8/8/8/8/8/R3K2R w KQkq -");
    expect(fenKey("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2")).toBe(
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -",
    );
    expect(fenKey("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2")).toBe("4k3/8/8/3pP3/8/8/8/4K3 w - d6");
    // The only capturer is pinned along the rank, so the en-passant square goes.
    expect(fenKey("4k3/8/8/KPp4r/8/8/8/8 w - c6 0 2")).toBe("4k3/8/8/KPp4r/8/8/8/8 w - -");
  });

  const CASTLE = "r3k2r/8/8/8/8/8/8/R3K2R";
  it.each([
    ["e1h1", `${CASTLE} w KQkq - 0 1`, "e1g1"],
    ["e1a1", `${CASTLE} w KQkq - 0 1`, "e1c1"],
    ["e8h8", `${CASTLE} b KQkq - 0 1`, "e8g8"],
    ["e8a8", `${CASTLE} b KQkq - 0 1`, "e8c8"],
    ["e1g1", `${CASTLE} w KQkq - 0 1`, "e1g1"],
    ["e1d1", `${CASTLE} w KQkq - 0 1`, "e1d1"],
    ["a1a8", `${CASTLE} w KQkq - 0 1`, "a1a8"],
    ["e7e8q", "8/4P3/8/8/8/8/8/K6k w - - 0 1", "e7e8q"],
  ])("standardUci(%s) is %s → %s", (uci, fen, expected) => {
    expect(standardUci(uci, fen)).toBe(expected);
  });

  it("no fixture ply has king-takes-rook castling", () => {
    for (const fixture of fixtures) {
      for (const ply of fixture.plies) expect(standardUci(ply.uci, ply.fenBefore)).toBe(ply.uci);
    }
  });
});

describe("AC9 fixture order", () => {
  it("every fixture game has a distinct end_time, with the skewer game the latest", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    loadFixtures(db, fixtureFiles);
    const rows = db
      .prepare("SELECT id, end_time FROM games ORDER BY end_time DESC")
      .all() as Array<{
      id: string;
      end_time: number;
    }>;
    expect(rows).toHaveLength(fixtures.length);
    expect(new Set(rows.map((r) => r.end_time)).size).toBe(rows.length);
    expect(rows[0]?.id).toBe("fixture:missed-rook-skewer");
    expect(rows.every((r) => r.end_time > 0)).toBe(true);
  });
});
