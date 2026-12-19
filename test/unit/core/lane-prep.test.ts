/** M1-00: errors, constants, notation helpers and fixture order the M1 lanes share. */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fenKey, standardUci } from "../../../src/chess/notation.ts";
import {
  CHESSCOM_BACKOFF_FIRST_MS,
  CHESSCOM_MAX_RETRIES,
  CHESSCOM_REQUEST_DELAY_MS,
  ChessComUnavailableError,
  ConfigMissingError,
  DEFAULT_THRESHOLDS,
  ENGINE_REQUEST_TIMEOUT_MS,
  EngineCrashedError,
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

  it("lets config override the mate limits of spec 6.2", () => {
    expect(DEFAULT_THRESHOLDS.ALLOWED_MATE_MAX).toBe(3);
    expect(DEFAULT_THRESHOLDS.MISSED_MATE_MAX).toBe(2);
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
