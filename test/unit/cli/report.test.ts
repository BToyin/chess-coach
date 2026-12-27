import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  clockText,
  clockWords,
  gameLine,
  gameTime,
  numberedLine,
  reportCommand,
  reportLines,
  resultWords,
  timeControlWords,
  wrap,
} from "../../../src/cli/commands/report.ts";
import type { ReportBlunder, ReportGame } from "../../../src/report/index.ts";

const game: ReportGame = {
  id: "fixture:x",
  endTime: Date.UTC(2026, 0, 31, 23, 30),
  timeClass: "rapid",
  timeControl: "600",
  baseMs: 600_000,
  incrementMs: 0,
  myColor: "black",
  outcome: "won",
  ending: "by resignation",
};

const blunder: ReportBlunder = {
  ply: 8,
  san: "Nf6",
  fenBefore: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
  bestSan: "e5",
  winBefore: 49.6,
  winAfter: 20.2,
  drop: 29.4,
  refutationSan: ["e5", "Nd5", "c4", "Nb6"],
  clockMs: 25_900,
  timeBucket: "time_trouble",
};

describe("gameTime", () => {
  it("writes the end time as YYYY-MM-DD HH:MM in the given time zone", () => {
    expect(gameTime(game.endTime, "UTC")).toBe("2026-01-31 23:30");
    expect(gameTime(game.endTime, "Pacific/Auckland")).toBe("2026-02-01 12:30");
    expect(gameTime(Date.UTC(2026, 6, 1, 0, 5), "Europe/London")).toBe("2026-07-01 01:05");
  });
});

describe("game header", () => {
  it("words the time control", () => {
    expect(timeControlWords(game)).toBe("10 min");
    expect(timeControlWords({ baseMs: 900_000, incrementMs: 10_000, timeControl: "900+10" })).toBe(
      "15 min + 10 s",
    );
    expect(timeControlWords({ baseMs: 90_000, incrementMs: null, timeControl: "90" })).toBe("90 s");
    expect(timeControlWords({ baseMs: null, incrementMs: null, timeControl: "1/259200" })).toBe(
      "1/259200",
    );
  });

  it("words the result from the owner's side", () => {
    expect(resultWords({ outcome: "lost", ending: "on time" })).toBe("you lost on time");
    expect(resultWords({ outcome: "drawn", ending: "by agreement" })).toBe("a draw by agreement");
    expect(resultWords({ outcome: "won", ending: "game abandoned" })).toBe(
      "you won, game abandoned",
    );
    expect(resultWords({ outcome: "won", ending: null })).toBe("you won");
  });

  it("names the game by date, time control, colour and result, never by id", () => {
    const line = gameLine(game, "UTC");
    expect(line).toBe("2026-01-31 23:30, rapid 10 min, you played Black, you won by resignation");
    expect(line).not.toContain(game.id);
  });
});

describe("move lines", () => {
  it("numbers a line as in a game score, from either side", () => {
    expect(numberedLine(9, ["e5", "Nd5", "c4"])).toBe("5. e5 Nd5 6. c4");
    expect(numberedLine(56, ["Ba4+", "Kc3", "Bxd1", "h3"])).toBe("28... Ba4+ 29. Kc3 Bxd1 30. h3");
  });
});

describe("clock", () => {
  it("writes m:ss or h:mm:ss, rounding down", () => {
    expect(clockText(169_900)).toBe("2:49");
    expect(clockText(5_000)).toBe("0:05");
    expect(clockText(3_725_000)).toBe("1:02:05");
  });

  it("adds the time bucket, or says clock unknown", () => {
    expect(clockWords(blunder)).toBe("0:25 left (time trouble)");
    expect(clockWords({ clockMs: 200_000, timeBucket: "low" })).toBe("3:20 left (low)");
    expect(clockWords({ clockMs: 500_000, timeBucket: "comfortable" })).toBe(
      "8:20 left (comfortable)",
    );
    expect(clockWords({ clockMs: null, timeBucket: "unknown" })).toBe("clock unknown");
  });
});

describe("reportLines", () => {
  it("prints a Black blunder with its numbers", () => {
    const lines = reportLines(
      { kind: "analysed", game, blunders: [blunder], totalBlunders: 1 },
      "UTC",
    );
    expect(lines.slice(0, 3)).toEqual([
      "Your last game: 2026-01-31 23:30, rapid 10 min, you played Black, you won by resignation.",
      "1 blunder in this game:",
      "",
    ]);
    expect(lines).toContain("Blunder 1 of 1: 4... Nf6");
    expect(lines).toContain("  Better was:    4... e5");
    expect(lines).toContain("  Win chance:    50% → 20%");
    expect(lines).toContain("  It allowed:    5. e5 Nd5 6. c4 Nb6");
    expect(lines).toContain("  Your clock:    0:25 left (time trouble)");
  });

  it("says how many blunders are not shown", () => {
    const blunders = [blunder, blunder, blunder];
    const one = reportLines({ kind: "analysed", game, blunders, totalBlunders: 4 }, "UTC");
    expect(one[1]).toBe("4 blunders in this game. The 3 worst, worst first:");
    expect(one.at(-1)).toBe("1 more blunder in this game is not shown.");
    const two = reportLines({ kind: "analysed", game, blunders, totalBlunders: 5 }, "UTC");
    expect(two.at(-1)).toBe("2 more blunders in this game are not shown.");
    const three = reportLines({ kind: "analysed", game, blunders, totalBlunders: 3 }, "UTC");
    expect(three[1]).toBe("3 blunders in this game, worst first:");
    expect(three.at(-1)).toBe("The rest of the game had no blunders.");
  });

  it("says when no line was stored", () => {
    const lines = reportLines(
      { kind: "analysed", game, blunders: [{ ...blunder, refutationSan: [] }], totalBlunders: 1 },
      "UTC",
    );
    expect(lines).toContain("  It allowed:    (no line stored)");
  });
});

describe("wrap", () => {
  it("breaks between words, at the width and not before", () => {
    expect(wrap("one two three", 7)).toEqual(["one two", "three"]);
    expect(wrap("one two three", 13)).toEqual(["one two three"]);
  });

  it("keeps a word longer than a line whole", () => {
    expect(wrap("a checkmate b", 5)).toEqual(["a", "checkmate", "b"]);
  });
});

describe("reportCommand", () => {
  it.each([{}, { last: true }])(
    "prints the error and its fix without a config: %o",
    async (opts) => {
      const home = mkdtempSync(join(tmpdir(), "coach-report-"));
      try {
        const err: string[] = [];
        const code = await reportCommand({ home, out: () => {}, err: (l) => err.push(l) }, opts);
        expect(code).toBe(1);
        expect(err[0]).toMatch(/^Error: No config file at /);
        expect(err[1]).toBe('Fix: Run "coach init" to create it.');
      } finally {
        rmSync(home, { recursive: true, force: true });
      }
    },
  );
});
