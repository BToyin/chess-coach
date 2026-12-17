import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import {
  loadFixtures,
  parseTimeControl,
  readFixture,
  timeClassOf,
} from "../../helpers/load-fixtures.ts";

const SAMPLE = fileURLToPath(new URL("../../helpers/scholars-mate.fixture.json", import.meta.url));

describe("AC5 fixture loader", () => {
  it("loads exactly the fixture's game and plies", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    const fixture = readFixture(SAMPLE);

    expect(loadFixtures(db, [SAMPLE])).toEqual(["fixture:scholars-mate"]);

    expect(db.prepare("SELECT * FROM games").all()).toEqual([
      {
        id: "fixture:scholars-mate",
        url: "fixture:scholars-mate",
        end_time: 0,
        time_class: "rapid",
        time_control: "600+5",
        base_ms: 600_000,
        increment_ms: 5_000,
        rules: "chess",
        my_color: "white",
        my_rating: null,
        opp_rating: null,
        result: "1-0",
        termination: "Me won by checkmate",
        pgn: fixture.pgn,
        fetched_at: 0,
      },
    ]);

    const plies = db
      .prepare("SELECT * FROM plies WHERE game_id = ? ORDER BY ply")
      .all("fixture:scholars-mate");
    expect(plies).toEqual(
      fixture.plies.map((p, i) => ({
        game_id: "fixture:scholars-mate",
        ply: i + 1,
        fen_before: p.fenBefore,
        fen_after: p.fenAfter,
        fen_key_before: p.fenKeyBefore,
        san: p.san,
        uci: p.uci,
        side: p.side,
        clock_ms_after: p.clockMsAfter,
        clock_known: p.clockKnown ? 1 : 0,
        time_spent_ms: null,
        time_spent_approx: 0,
        is_mine: p.side === "white" ? 1 : 0,
      })),
    );
    expect(plies).toHaveLength(7);
    expect(db.prepare("SELECT count(*) AS n FROM plies").get()).toEqual({ n: 7 });
    db.close();
  });

  it("loads nothing if any fixture fails", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    expect(() => loadFixtures(db, [SAMPLE, SAMPLE])).toThrow(/UNIQUE/);
    expect(db.prepare("SELECT count(*) AS n FROM games").get()).toEqual({ n: 0 });
    db.close();
  });

  it("parses time controls the way chess.com classes them", () => {
    expect(parseTimeControl("600+5")).toEqual({ baseMs: 600_000, incrementMs: 5_000 });
    expect(parseTimeControl("180")).toEqual({ baseMs: 180_000, incrementMs: 0 });
    expect(parseTimeControl("1/259200")).toEqual({ baseMs: null, incrementMs: null });
    expect(timeClassOf("60")).toBe("bullet");
    expect(timeClassOf("180+2")).toBe("blitz");
    expect(timeClassOf("600")).toBe("rapid");
    expect(timeClassOf("1/259200")).toBe("daily");
  });
});
