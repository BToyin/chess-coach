import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkFile, checkRepository } from "./privacy.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

// Planted values are assembled at run time so this file never contains a real-looking link.
const host = ["chess", "com"].join(".");
const CLEAN_PGN = '[White "Me"]\n[Black "Opponent"]\n[Result "1-0"]\n\n1. e4 1-0\n';

describe("privacy (spec 4)", () => {
  it("the repository passes", () => {
    expect(checkRepository(ROOT)).toEqual([]);
  });

  describe("catches planted violations", () => {
    it("a game link in any file", () => {
      expect(checkFile("README.md", `see https://www.${host}/game/live/123456`)).toHaveLength(1);
      expect(checkFile("src/x.ts", `"https://www.${host}/analysis/game/live/1"`)).toHaveLength(1);
    });

    it("a player link in any file", () => {
      expect(checkFile("docs/a.md", `https://api.${host}/pub/player/someone`)).toHaveLength(1);
      expect(checkFile("docs/a.md", `https://www.${host}/member/someone`)).toHaveLength(1);
    });

    it("a tag outside the allowed list", () => {
      const pgn = `[Event "Live Chess"]\n${CLEAN_PGN}`;
      expect(checkFile("test/fixtures/games/x.pgn", pgn)).toEqual([
        "test/fixtures/games/x.pgn: PGN tag Event is not allowed",
      ]);
    });

    it("a real player name, in a PGN inside JSON", () => {
      const json = JSON.stringify({ pgn: CLEAN_PGN.replace("Opponent", "SomeUser") });
      expect(checkFile("test/fixtures/games/x.json", json)).toEqual([
        'test/fixtures/games/x.json: player "SomeUser" is not Me or Opponent',
      ]);
    });

    it("a real name in Termination or a username field", () => {
      const pgn = `${CLEAN_PGN.split("\n\n")[0]}\n[Termination "SomeUser won on time"]\n\n1. e4 1-0`;
      expect(checkFile("evals/golden.pgn", pgn)).toHaveLength(1);
      const json = JSON.stringify({ games: [{ white: { username: "SomeUser" } }] });
      expect(checkFile("test/fixtures/chesscom/a.json", json)).toHaveLength(1);
    });
  });

  it("leaves clean files and username templates alone", () => {
    expect(checkFile("test/fixtures/games/x.pgn", CLEAN_PGN)).toEqual([]);
    expect(checkFile("docs/SPEC.md", `/pub/player/{username}/games/archives on ${host}`)).toEqual(
      [],
    );
  });
});
