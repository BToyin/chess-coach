import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { FixtureGame } from "../../src/core/index.ts";
import {
  ALLOWED_TAGS,
  anonymiseArchive,
  anonymisePgn,
  DUMMY,
  formatClock,
  stripClocks,
} from "./anonymise.ts";
import { fenKey, pliesFromPgn } from "./plies.ts";

// A made-up game in chess.com's PGN layout. The names are invented.
const RAW_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.01"]
[White "Alice_Example"]
[Black "bob-example"]
[Result "0-1"]
[WhiteElo "900"]
[BlackElo "910"]
[TimeControl "600+5"]
[Termination "bob-example won by checkmate"]
[Link "https://example.invalid/game/live/1"]

1. f3 {[%clk 0:09:58.8]} 1... e5 {[%clk 0:10:03.1]} 2. g4 {A comment [%clk 0:10:01]} 2... Qh4# {[%clk 0:10:06.5]} 0-1
`;

const RAW_ARCHIVE = {
  games: [
    {
      url: "https://example.invalid/game/live/1",
      pgn: RAW_PGN,
      time_control: "600+5",
      end_time: 1_797_000_000,
      rated: true,
      accuracies: { white: 10, black: 90 },
      tcn: "abc",
      uuid: "real-uuid",
      initial_setup: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      fen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
      time_class: "rapid",
      rules: "chess",
      eco: "https://example.invalid/openings/x",
      white: {
        rating: 900,
        result: "checkmated",
        "@id": "x",
        username: "Alice_Example",
        uuid: "a",
      },
      black: { rating: 910, result: "win", "@id": "y", username: "bob-example", uuid: "b" },
    },
  ],
};

describe("anonymisePgn (AC6)", () => {
  it("keeps only the allowed tags and replaces the players", () => {
    const out = anonymisePgn(RAW_PGN, "ALICE_example ");
    expect(out).toBe(`[White "Me"]
[Black "Opponent"]
[Result "0-1"]
[TimeControl "600+5"]
[Termination "Opponent won by checkmate"]

1. f3 {[%clk 0:09:58.8]} 1... e5 {[%clk 0:10:03.1]} 2. g4 {[%clk 0:10:01]} 2... Qh4# {[%clk 0:10:06.5]} 0-1
`);
    const tags = [...out.matchAll(/^\[(\w+) /gm)].map((m) => m[1]);
    expect(tags.every((t) => (ALLOWED_TAGS as readonly string[]).includes(t ?? ""))).toBe(true);
  });

  it("makes the owner Me when playing black", () => {
    const out = anonymisePgn(RAW_PGN, "Bob-Example");
    expect(out).toContain('[White "Opponent"]');
    expect(out).toContain('[Black "Me"]');
    expect(out).toContain('[Termination "Me won by checkmate"]');
  });

  it("refuses a game the owner did not play", () => {
    expect(() => anonymisePgn(RAW_PGN, "carol")).toThrow(/neither White nor Black/);
  });

  it("formats clocks like chess.com", () => {
    expect(formatClock(598.8)).toBe("0:09:58.8");
    expect(formatClock(601)).toBe("0:10:01");
    expect(formatClock(3725.25)).toBe("1:02:05.3");
  });

  it("strips clocks for the no-clock fixture", () => {
    expect(stripClocks(anonymisePgn(RAW_PGN, "alice_example"))).not.toContain("%clk");
  });
});

describe("anonymiseArchive (AC4)", () => {
  it("replaces names, links, ids and ratings with dummies", () => {
    const out = anonymiseArchive(RAW_ARCHIVE, "alice_example");
    const text = JSON.stringify(out);
    for (const secret of ["Alice_Example", "bob-example", "real-uuid", "live/1", "900", "910"]) {
      expect(text).not.toContain(secret);
    }
    expect(out.games[0]).toMatchObject({
      time_control: "600+5",
      time_class: "rapid",
      rules: "chess",
      end_time: DUMMY.endTime,
      white: { username: "Me", rating: DUMMY.rating, result: "checkmated" },
      black: { username: "Opponent", rating: DUMMY.rating, result: "win" },
    });
    expect(Object.keys(out.games[0] ?? {})).not.toContain("tcn");
  });

  it("keeps only the first N games when asked", () => {
    const two = { games: [RAW_ARCHIVE.games[0], RAW_ARCHIVE.games[0]] } as typeof RAW_ARCHIVE;
    expect(anonymiseArchive(two, "alice_example", 1).games).toHaveLength(1);
  });
});

describe("pliesFromPgn (AC3)", () => {
  it("builds FENs, keys, SAN, UCI, sides and clocks", () => {
    const plies = pliesFromPgn(anonymisePgn(RAW_PGN, "alice_example"));
    expect(plies.map((p) => [p.san, p.uci, p.side, p.clockMsAfter])).toEqual([
      ["f3", "f2f3", "white", 598_800],
      ["e5", "e7e5", "black", 603_100],
      ["g4", "g2g4", "white", 601_000],
      ["Qh4#", "d8h4", "black", 606_500],
    ]);
    expect(plies[0]?.fenKeyBefore).toBe("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -");
    expect(plies.every((p) => p.clockKnown)).toBe(true);
  });

  it("keeps an en-passant square in fen_key only when the capture is legal", () => {
    const pgn = '[White "Me"]\n[Black "Opponent"]\n[Result "*"]\n\n1. e4 d5 2. e5 f5 *';
    const plies = pliesFromPgn(pgn);
    expect(plies[1]?.fenKeyBefore).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -");
    expect(fenKey(plies[3]?.fenAfter ?? "")).toBe(
      "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6",
    );
  });
});

describe("committed fixture games (AC1-AC3)", () => {
  const dir = fileURLToPath(new URL("../fixtures/games/", import.meta.url));
  const games: FixtureGame[] = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(`${dir}${f}`, "utf8")));

  it("has at least 10 rapid games with clocks, the skewer game and one without clocks", () => {
    const withClocks = games.filter((g) => g.plies.every((p) => p.clockKnown));
    expect(withClocks.length).toBeGreaterThanOrEqual(10);
    expect(games.map((g) => g.name)).toContain("missed-rook-skewer");
    const noClocks = games.filter((g) => g.plies.every((p) => !p.clockKnown));
    expect(noClocks.length).toBeGreaterThanOrEqual(1);
    expect(noClocks.every((g) => g.plies.every((p) => p.clockMsAfter === null))).toBe(true);
  });

  it.each(games.map((g) => [g.name, g] as const))("%s: plies match its PGN", (_name, game) => {
    expect(game.plies).toEqual(pliesFromPgn(game.pgn));
    expect(game.myColor).toBe(/\[White "Me"\]/.test(game.pgn) ? "white" : "black");
  });

  it("the skewer game has Bg5+ available at plies 51, 53 and 55", () => {
    const game = games.find((g) => g.name === "missed-rook-skewer");
    for (const ply of [51, 53, 55]) {
      const before = game?.plies[ply - 1];
      expect(before?.side).toBe("white");
      expect(before?.fenBefore).toMatch(/^3r/); // rook still on d8
    }
  });
});
