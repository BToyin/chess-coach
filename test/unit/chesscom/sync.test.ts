import { describe, expect, it } from "vitest";
import { ChessComNotFoundError, ChessComUnavailableError } from "../../../src/core/index.ts";
import {
  archiveListUrl,
  archiveMonth,
  conditionalHeaders,
  fetchArchiveList,
  isMonthComplete,
  MONTH_END_MARGIN_MS,
  monthEndMs,
} from "../../../src/data/chesscom/archives.ts";
import { parseTimeControl, pgnTag, toGame } from "../../../src/data/chesscom/games.ts";
import { ChessComClient } from "../../../src/data/chesscom/http.ts";

const month = (yyyy: number, mm: number) =>
  archiveListUrl("Me").replace(/archives$/, `${yyyy}/${String(mm).padStart(2, "0")}`);

function clientAnswering(response: Response) {
  return new ChessComClient({
    fetch: (async () => response) as typeof fetch,
    sleep: async () => {},
  });
}

describe("parseTimeControl", () => {
  it("reads base+increment and base alone, in ms", () => {
    expect(parseTimeControl("600+5")).toEqual({ baseMs: 600_000, incrementMs: 5_000 });
    expect(parseTimeControl("1800")).toEqual({ baseMs: 1_800_000, incrementMs: 0 });
  });

  it("gives nulls for daily and anything else", () => {
    for (const tc of ["1/259200", "-", "", "600+", "+5", "10|5", "600+5.5"]) {
      expect(parseTimeControl(tc)).toEqual({ baseMs: null, incrementMs: null });
    }
  });
});

describe("pgnTag", () => {
  it("reads a tag and gives null when it is missing", () => {
    const pgn = '[Result "1/2-1/2"]\n[Termination "Game drawn by repetition"]\n\n1. e4 1/2-1/2';
    expect(pgnTag(pgn, "Result")).toBe("1/2-1/2");
    expect(pgnTag(pgn, "Termination")).toBe("Game drawn by repetition");
    expect(pgnTag(pgn, "TimeControl")).toBeNull();
  });
});

describe("toGame", () => {
  const config = { username: "Me", timeClasses: ["rapid" as const] };
  const game = {
    uuid: "u",
    url: "x",
    pgn: '[Result "1/2-1/2"]\n\n1. e4 1/2-1/2',
    time_control: "600",
    end_time: 2,
    time_class: "rapid",
    rules: "chess",
    white: { username: "me" },
    black: { username: "Opponent" },
  };

  it("keeps a draw, with null ratings and empty termination when absent", () => {
    const outcome = toGame(game, config, 5);
    expect(outcome).toMatchObject({
      kind: "game",
      game: { result: "1/2-1/2", termination: "", myRating: null, oppRating: null, endTime: 2000 },
    });
  });

  it("names the missing field of an unreadable game", () => {
    const { url: _url, ...noUrl } = game;
    expect(toGame(noUrl, config, 0)).toEqual({
      kind: "unreadable",
      reason: "field url is missing or invalid",
    });
    expect(toGame(null, config, 0)).toMatchObject({ kind: "unreadable" });
  });

  it("is unreadable when the owner is both players or neither", () => {
    expect(toGame({ ...game, black: { username: "ME" } }, config, 0)).toMatchObject({
      kind: "unreadable",
    });
    expect(toGame({ ...game, white: { username: "x" } }, config, 0)).toMatchObject({
      kind: "unreadable",
    });
  });

  it("excludes an unknown time class rather than calling it unreadable", () => {
    expect(toGame({ ...game, time_class: "classical" }, config, 0)).toEqual({ kind: "excluded" });
  });
});

describe("month completeness", () => {
  it("reads the month from the archive URL", () => {
    expect(archiveMonth(month(2026, 11))).toBe("2026-11");
    expect(archiveMonth("https://example.invalid/whatever")).toBeNull();
  });

  it("ends a month 12 hours after midnight UTC, and December rolls into the next year", () => {
    expect(monthEndMs(month(2026, 11))).toBe(Date.UTC(2026, 11, 1) + MONTH_END_MARGIN_MS);
    expect(monthEndMs(month(2026, 12))).toBe(Date.UTC(2027, 0, 1, 12));
    const end = monthEndMs(month(2026, 12)) ?? 0;
    expect(isMonthComplete(month(2026, 12), end - 1)).toBe(false);
    expect(isMonthComplete(month(2026, 12), end)).toBe(true);
  });

  it("never marks an archive URL without a month complete", () => {
    expect(monthEndMs("https://example.invalid/x")).toBeNull();
    expect(isMonthComplete("https://example.invalid/x", Number.MAX_SAFE_INTEGER)).toBe(false);
  });
});

describe("conditionalHeaders", () => {
  it("sends only the validators that are stored", () => {
    const stored = { url: "u", fetchedAt: 0, isComplete: false };
    expect(conditionalHeaders(null)).toEqual({});
    expect(conditionalHeaders({ ...stored, etag: "e", lastModified: null })).toEqual({
      "If-None-Match": "e",
    });
    expect(conditionalHeaders({ ...stored, etag: null, lastModified: "d" })).toEqual({
      "If-Modified-Since": "d",
    });
  });
});

describe("fetchArchiveList", () => {
  it("asks for the lowercased username", () => {
    expect(archiveListUrl(" MyName ")).toMatch(/\/player\/myname\/games\/archives$/);
  });

  it("treats 404 as not found", async () => {
    const client = clientAnswering(new Response("{}", { status: 404 }));
    await expect(fetchArchiveList(client, "Me")).rejects.toBeInstanceOf(ChessComNotFoundError);
  });

  it("treats an unexpected status or body as unavailable", async () => {
    await expect(
      fetchArchiveList(clientAnswering(new Response("{}", { status: 403 })), "Me"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      fetchArchiveList(clientAnswering(new Response('{"archives": "no"}')), "Me"),
    ).rejects.toBeInstanceOf(ChessComUnavailableError);
  });
});
