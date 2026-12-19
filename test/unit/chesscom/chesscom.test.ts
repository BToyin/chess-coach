import { describe, expect, it } from "vitest";
import {
  CHESSCOM_BACKOFF_FIRST_MS,
  ChessComNotFoundError,
  ChessComUnavailableError,
} from "../../../src/core/index.ts";
import { ChessComClient, parseRetryAfter, userAgent } from "../../../src/data/chesscom/http.ts";
import { apiUsername, fetchPlayer, playerUrl } from "../../../src/data/chesscom/player.ts";

function respond(...responses: Response[]) {
  const urls: string[] = [];
  const sleeps: number[] = [];
  const client = new ChessComClient({
    fetch: (async (url: string) => {
      urls.push(url);
      return responses[Math.min(urls.length - 1, responses.length - 1)] ?? new Response("{}");
    }) as typeof fetch,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
  return { client, urls, sleeps };
}

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates, and null otherwise", () => {
    expect(parseRetryAfter("7")).toBe(7_000);
    expect(parseRetryAfter("Thu, 01 Jan 1970 00:00:10 GMT", 4_000)).toBe(6_000);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
  });
});

describe("ChessComClient", () => {
  it("waits for Retry-After when chess.com sends it", async () => {
    const { client, sleeps } = respond(
      new Response("{}", { status: 429, headers: { "Retry-After": "3" } }),
      new Response("{}", { status: 200 }),
    );
    expect((await client.get("https://a/1")).status).toBe(200);
    expect(sleeps).toContain(3_000);
    expect(sleeps).not.toContain(CHESSCOM_BACKOFF_FIRST_MS);
  });

  it("returns a 404 to the caller rather than throwing", async () => {
    const { client } = respond(new Response("{}", { status: 404 }));
    expect((await client.get("https://a/1")).status).toBe(404);
  });

  it("keeps serving after a failed request", async () => {
    const { client } = respond(new Response("", { status: 502 }), new Response("{}"));
    await expect(client.get("https://a/1")).rejects.toBeInstanceOf(ChessComUnavailableError);
    expect((await client.get("https://a/2")).status).toBe(200);
  });

  it("builds the User-Agent", () => {
    expect(userAgent()).toMatch(/^chess-coach \(/);
    expect(userAgent("x")).toMatch(/ contact: x$/);
  });
});

describe("player lookup", () => {
  it("lowercases and trims the username in the URL", () => {
    expect(apiUsername("  MiXed_Case ")).toBe("mixed_case");
    expect(playerUrl(" Me ").endsWith("/player/me")).toBe(true);
  });

  it("returns the profile on 200", async () => {
    const { client } = respond(
      new Response(JSON.stringify({ username: "me", player_id: 7, status: "basic" })),
    );
    expect(await fetchPlayer(client, "Me")).toEqual({ username: "me", player_id: 7 });
  });

  it("treats 410 as not found", async () => {
    const { client } = respond(new Response("{}", { status: 410 }));
    await expect(fetchPlayer(client, "Me")).rejects.toBeInstanceOf(ChessComNotFoundError);
  });

  it("treats an unexpected status or body as unavailable", async () => {
    await expect(
      fetchPlayer(respond(new Response("{}", { status: 403 })).client, "Me"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      fetchPlayer(respond(new Response("not json")).client, "Me"),
    ).rejects.toBeInstanceOf(ChessComUnavailableError);
  });
});
