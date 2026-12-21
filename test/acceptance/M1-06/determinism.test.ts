/**
 * M1-06 AC8: analysing the same games twice gives byte-identical `move_evals` and `blunders`
 * (spec 10.1). Medium-risk evidence (spec 8.7, M1).
 */

import { afterAll, describe, expect, it } from "vitest";
import { analyzeAgain, analyzedHome, cleanHomes, dump, openHomeDb } from "./helpers.ts";

afterAll(() => {
  cleanHomes();
});

function tables(home: string): { move_evals: string; blunders: string } {
  const db = openHomeDb(home);
  try {
    return {
      move_evals: dump(db, "move_evals", "game_id, ply"),
      blunders: dump(db, "blunders", "id"),
    };
  } finally {
    db.close();
  }
}

describe("M1-06 AC8: determinism", () => {
  it("two fresh fixture homes analysed by coach analyze hold byte-identical move_evals and blunders", async () => {
    const first = tables((await analyzedHome()).home);
    const second = tables((await analyzedHome()).home);
    expect(JSON.parse(first.blunders).length).toBeGreaterThan(0);
    expect(second.move_evals).toBe(first.move_evals);
    expect(second.blunders).toBe(first.blunders);
  }, 240_000);

  it("re-analysing the same games in the same database (results removed, engine cache kept) gives byte-identical rows", async () => {
    const { home } = await analyzedHome();
    const before = tables(home);
    const db = openHomeDb(home);
    try {
      db.prepare("DELETE FROM blunders").run();
      db.prepare("DELETE FROM move_evals").run();
    } finally {
      db.close();
    }
    await analyzeAgain(home);
    const after = tables(home);
    expect(JSON.parse(after.blunders).length).toBeGreaterThan(0);
    expect(after.move_evals).toBe(before.move_evals);
    expect(after.blunders).toBe(before.blunders);
  }, 240_000);

  it("a second coach analyze with nothing left to analyse changes no rows", async () => {
    const { home } = await analyzedHome();
    const before = tables(home);
    expect(JSON.parse(before.blunders).length).toBeGreaterThan(0);
    await analyzeAgain(home);
    expect(tables(home)).toEqual(before);
  }, 240_000);
});
