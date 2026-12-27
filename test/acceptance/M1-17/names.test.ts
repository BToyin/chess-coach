/**
 * M1-17 AC1 to AC3: `coach analyze --verbose` names each game the way `coach report --last --board`
 * does. Since M2-06 the list of games needs `--verbose`, and the M1 report needs `--board`.
 *
 * Black-box: both commands run as the owner runs them (a Node process with TZ set), on the
 * fixture database plus one game stored like a real chess.com game (a UUID id, a link and ratings,
 * and no blunders). Expected names are worked out by hand from the games' metadata (helpers.ts)
 * and checked against what the report prints.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cleanHomes,
  coach,
  GAME_WORDS,
  homeWithUuidGame,
  idOf,
  linesNamed,
  NEWEST_FIRST,
  nameIn,
  ROOT,
  reportNames,
  UTC_NAMES,
  UUID_GAME,
  UUID_GAME_LINK,
  UUID_GAME_RATINGS,
} from "./helpers.ts";

const AUCKLAND = "Pacific/Auckland";

interface Confirmed {
  game: string;
  blunders: { ply: number; san: string }[];
}

const confirmed = (
  JSON.parse(readFileSync(join(ROOT, "test/fixtures/engine/confirmed-blunders.json"), "utf8")) as {
    games: Confirmed[];
  }
).games;

/** A move as a game score writes it: "4. Bc4" for White, "11... e6" for Black. */
const moveText = (ply: number, san: string) =>
  `${Math.ceil(ply / 2)}${ply % 2 === 1 ? "." : "..."} ${san}`;

let utcOut: string[];
let aucklandOut: string[];
let utcReport: Record<string, string>;
let aucklandReport: Record<string, string>;

beforeAll(() => {
  utcOut = coach(homeWithUuidGame(), "analyze --no-sync --verbose", "UTC");
  aucklandOut = coach(homeWithUuidGame(), "analyze --no-sync --verbose", AUCKLAND);
  const reportHome = homeWithUuidGame();
  utcReport = reportNames(reportHome, "UTC");
  aucklandReport = reportNames(reportHome, AUCKLAND);
}, 300_000);

afterAll(() => {
  cleanHomes();
});

describe("M1-17: the expected names", () => {
  it("the hand-worked UTC names are the ones coach report --last --board prints (checks the oracle)", () => {
    expect(utcReport).toEqual(UTC_NAMES);
    expect(utcReport["missed-rook-skewer"]).toBe(
      "2026-01-31 12:00, rapid 10 min, you played White, you lost on time",
    );
  });
});

describe("M1-17 AC1: games named like the report", () => {
  it("each game's line starts with its name (TZ=UTC), one line per game", () => {
    for (const game of NEWEST_FIRST) {
      const name = UTC_NAMES[game] ?? "";
      expect(linesNamed(utcOut, name), `${name}\n---\n${utcOut.join("\n")}`).toHaveLength(1);
    }
  });

  it("games stay newest first", () => {
    const at = NEWEST_FIRST.map((game) =>
      utcOut.findIndex((l) => linesNamed([l], UTC_NAMES[game] ?? "").length === 1),
    );
    expect(
      at.every((i) => i >= 0),
      utcOut.join("\n"),
    ).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("after the name come the number of blunders and the moves, as before", () => {
    for (const g of confirmed) {
      const line = linesNamed(utcOut, UTC_NAMES[g.game] ?? "")[0];
      expect(line, `${g.game}: ${utcOut.join("\n")}`).toBeDefined();
      const rest = (line ?? "").trimStart().slice((UTC_NAMES[g.game] ?? "").length);
      const n = g.blunders.length;
      expect(rest, g.game).toMatch(new RegExp(`\\b${n} blunders?\\b`));
      for (const b of g.blunders) expect(rest, g.game).toContain(moveText(b.ply, b.san));
    }
  });

  it("a game with no blunders is still listed, by its name", () => {
    const lines = linesNamed(utcOut, UTC_NAMES[UUID_GAME] ?? "");
    expect(lines, utcOut.join("\n")).toHaveLength(1);
    expect(lines[0]).toMatch(/\b(0|no) blunders\b/);
  });

  it("names are in the system's time zone (TZ=Pacific/Auckland)", () => {
    expect(nameIn("missed-rook-skewer", AUCKLAND)).toBe(
      `2026-02-01 01:00, ${GAME_WORDS["missed-rook-skewer"]}`,
    );
    for (const game of NEWEST_FIRST) {
      const name = nameIn(game, AUCKLAND);
      expect(linesNamed(aucklandOut, name), `${name}\n---\n${aucklandOut.join("\n")}`).toHaveLength(
        1,
      );
    }
  });
});

describe("M1-17 AC2: never the internal id (spec 4)", () => {
  it("no line contains a game id: fixture:<name> or a chess.com UUID", () => {
    const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    for (const out of [utcOut, aucklandOut]) {
      for (const line of out) {
        expect(line).not.toContain("fixture:");
        expect(line).not.toMatch(uuid);
        for (const game of NEWEST_FIRST) expect(line).not.toContain(idOf(game));
      }
    }
  });

  it("no line contains a username, opponent, rating or game link", () => {
    for (const out of [utcOut, aucklandOut]) {
      for (const line of out) {
        // The fixture player is "Me" (the configured username), the opponent "Opponent".
        expect(line).not.toMatch(/\bMe\b/);
        expect(line).not.toMatch(/\bOpponent\b/);
        for (const rating of UUID_GAME_RATINGS) expect(line).not.toContain(String(rating));
        expect(line).not.toContain(UUID_GAME_LINK);
        expect(line).not.toMatch(/chess\.com|https?:\/\//i);
      }
    }
  });
});

describe("M1-17 AC3: one wording", () => {
  it("each game's name in coach analyze --verbose is the name coach report --last --board gives it (TZ=UTC)", () => {
    for (const game of NEWEST_FIRST) {
      const name = utcReport[game] ?? "";
      expect(linesNamed(utcOut, name), `${game}: ${name}\n---\n${utcOut.join("\n")}`).toHaveLength(
        1,
      );
    }
  });

  it("the two commands still agree in another time zone (TZ=Pacific/Auckland)", () => {
    for (const game of NEWEST_FIRST) {
      const name = aucklandReport[game] ?? "";
      expect(name).toBe(nameIn(game, AUCKLAND));
      expect(
        linesNamed(aucklandOut, name),
        `${game}: ${name}\n---\n${aucklandOut.join("\n")}`,
      ).toHaveLength(1);
    }
  });
});
