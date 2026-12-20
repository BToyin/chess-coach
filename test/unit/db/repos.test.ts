import { describe, expect, it } from "vitest";
import type { Game } from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { getArchive, saveArchive } from "../../../src/db/repos/archives.ts";
import { insertNewGames } from "../../../src/db/repos/games.ts";

function db() {
  const database = openDatabase(":memory:");
  migrate(database);
  return database;
}

const game: Game = {
  id: "g1",
  url: "x",
  endTime: 1,
  timeClass: "rapid",
  timeControl: "600",
  baseMs: 600_000,
  incrementMs: 0,
  rules: "chess",
  myColor: "white",
  myRating: null,
  oppRating: 900,
  result: "1-0",
  termination: "Me won by resignation",
  pgn: "1. e4 1-0",
  fetchedAt: 10,
};

describe("archives repository", () => {
  it("returns null for an archive never fetched", () => {
    expect(getArchive(db(), "u")).toBeNull();
  });

  it("round-trips a row and replaces it on the next save", () => {
    const database = db();
    saveArchive(database, {
      url: "u",
      etag: "e",
      lastModified: null,
      fetchedAt: 1,
      isComplete: false,
    });
    expect(getArchive(database, "u")).toEqual({
      url: "u",
      etag: "e",
      lastModified: null,
      fetchedAt: 1,
      isComplete: false,
    });
    saveArchive(database, {
      url: "u",
      etag: null,
      lastModified: "d",
      fetchedAt: 2,
      isComplete: true,
    });
    expect(getArchive(database, "u")).toEqual({
      url: "u",
      etag: null,
      lastModified: "d",
      fetchedAt: 2,
      isComplete: true,
    });
    expect(database.prepare("SELECT COUNT(*) AS n FROM archives").get()).toEqual({ n: 1 });
  });
});

describe("games repository", () => {
  it("counts only new games and leaves a stored game unchanged", () => {
    const database = db();
    expect(insertNewGames(database, [game])).toBe(1);
    expect(insertNewGames(database, [{ ...game, fetchedAt: 99, termination: "x" }])).toBe(0);
    expect(database.prepare("SELECT fetched_at, termination FROM games").get()).toEqual({
      fetched_at: 10,
      termination: "Me won by resignation",
    });
    expect(database.prepare("SELECT COUNT(*) AS n FROM games").get()).toEqual({ n: 1 });
  });

  it("still rejects a row that breaks a constraint, rather than ignoring it", () => {
    const bad = { ...game, id: "g2", result: "*" } as unknown as Game;
    expect(() => insertNewGames(db(), [bad])).toThrow(/CHECK constraint/);
  });
});
