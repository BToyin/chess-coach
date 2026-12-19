import { accessSync, constants, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fixtureConfig, makeFixtureHome, ROOT } from "../../../scripts/evidence.ts";
import { openDatabase } from "../../../src/db/index.ts";

describe("M1-00 AC5: the fixture home", () => {
  let home: string | null = null;
  afterEach(() => {
    if (home) rmSync(home, { recursive: true, force: true });
    home = null;
  });

  it("holds a config for the fixture player, rapid only, with the replay engine", () => {
    home = makeFixtureHome();
    const config = JSON.parse(readFileSync(join(home, ".chess-coach", "config.json"), "utf8"));
    expect(config).toEqual(fixtureConfig(home));
    expect(config.username).toBe("Me");
    expect(config.timeClasses).toEqual(["rapid"]);
    expect(config.llm.enabled).toBe(false);
    expect(config.dbPath).toBe(join(home, ".chess-coach", "coach.db"));
    expect(config.engine.path).toBe(join(home, "bin", "stockfish"));
  });

  it("has an executable stockfish shim that runs the replay engine over the recordings", () => {
    home = makeFixtureHome();
    const shim = join(home, "bin", "stockfish");
    accessSync(shim, constants.X_OK);
    const script = readFileSync(shim, "utf8");
    expect(script).toContain(join(ROOT, "test/tools/replay-engine.ts"));
    expect(script).toContain(join(ROOT, "test/fixtures/engine"));
  });

  it("has the fixture games in the configured database", () => {
    home = makeFixtureHome();
    const db = openDatabase(join(home, ".chess-coach", "coach.db"));
    try {
      const { n } = db.prepare("SELECT count(*) AS n FROM games").get() as { n: number };
      expect(n).toBeGreaterThanOrEqual(12);
    } finally {
      db.close();
    }
  });
});
