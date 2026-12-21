import { describe, expect, it } from "vitest";
import type { Facts } from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import {
  gameTimeControl,
  getBlunders,
  insertBlunders,
  type NewBlunder,
} from "../../../src/db/repos/blunders.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";

const SCHOLARS = new URL("../../helpers/scholars-mate.fixture.json", import.meta.url).pathname;

function fixture() {
  const db = openDatabase(":memory:");
  migrate(db);
  const [id] = loadFixtures(db, [SCHOLARS]);
  return { db, id: id ?? "" };
}

function blunder(gameId: string, ply: number, fastMove: boolean | null): NewBlunder {
  const facts = { pattern: "unclassified", themeReminder: "" } as Facts;
  return {
    gameId,
    ply,
    drop: 20.5,
    pattern: "unclassified",
    subPattern: null,
    secondaryPatterns: [],
    phase: "opening",
    pieceMoved: "queen",
    pieceLost: null,
    materialLost: 0,
    clockMs: 575_300,
    timeSpentMs: null,
    timeBucket: "comfortable",
    fastMove,
    facts,
    classifierVersion: 1,
  };
}

describe("blunders repository", () => {
  it("round-trips rows, assigns ids in the order given and keeps the first row for a ply", () => {
    const { db, id } = fixture();
    const rows = [blunder(id, 5, true), blunder(id, 3, null)];
    expect(insertBlunders(db, rows)).toBe(2);
    expect(insertBlunders(db, [{ ...blunder(id, 5, false), drop: 99 }])).toBe(0);
    expect(getBlunders(db, id)).toEqual([
      { id: 2, ...rows[1] },
      { id: 1, ...rows[0] },
    ]);
    expect(getBlunders(db)).toHaveLength(2);
    expect(getBlunders(db, "other")).toEqual([]);
  });

  it("reads the game's base time and increment", () => {
    const { db, id } = fixture();
    expect(gameTimeControl(db, id)).toEqual({ baseMs: 600_000, incrementMs: 5_000 });
    expect(() => gameTimeControl(db, "missing")).toThrow(/No game/);
  });
});
