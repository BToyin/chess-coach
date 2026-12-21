import { describe, expect, it } from "vitest";
import { renderBoard } from "../../../src/cli/board.ts";

const START = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

describe("renderBoard", () => {
  it("draws White's view: rank 8 on top, files a to h", () => {
    expect(renderBoard(START, "white")).toEqual([
      "8 ♜ ♞ ♝ ♛ ♚ ♝ ♞ ♜",
      "7 ♟ ♟ ♟ ♟ ♟ ♟ ♟ ♟",
      "6 · · · · · · · ·",
      "5 · · · · · · · ·",
      "4 · · · · ♙ · · ·",
      "3 · · · · · · · ·",
      "2 ♙ ♙ ♙ ♙ · ♙ ♙ ♙",
      "1 ♖ ♘ ♗ ♕ ♔ ♗ ♘ ♖",
      "  a b c d e f g h",
    ]);
  });

  it("draws Black's view: rank 1 on top, files h to a", () => {
    expect(renderBoard(START, "black")).toEqual([
      "1 ♖ ♘ ♗ ♔ ♕ ♗ ♘ ♖",
      "2 ♙ ♙ ♙ · ♙ ♙ ♙ ♙",
      "3 · · · · · · · ·",
      "4 · · · ♙ · · · ·",
      "5 · · · · · · · ·",
      "6 · · · · · · · ·",
      "7 ♟ ♟ ♟ ♟ ♟ ♟ ♟ ♟",
      "8 ♜ ♞ ♝ ♚ ♛ ♝ ♞ ♜",
      "  h g f e d c b a",
    ]);
  });

  it("rejects a board that is not eight ranks of eight squares", () => {
    expect(() => renderBoard("8/8/8 w - - 0 1", "white")).toThrow(/Not a FEN board/);
    expect(() => renderBoard("9/8/8/8/8/8/8/8 w - - 0 1", "white")).toThrow(/Not a FEN board/);
    expect(() => renderBoard("x7/8/8/8/8/8/8/8 w - - 0 1", "white")).toThrow(/Not a FEN board/);
  });
});
