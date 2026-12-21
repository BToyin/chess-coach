import { describe, expect, it } from "vitest";
import {
  contrast,
  escapeHtml,
  luminance,
  PIECES_CREDIT,
  pieceSymbol,
  renderBoardPage,
  scriptJson,
} from "../../../../src/report/board-page/index.ts";
import { clockText, clockWords, moveLabel, percent } from "../../../../src/report/index.ts";

describe("pieceSymbol", () => {
  it("keeps the drawing and viewBox and drops the svg's own attributes", () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme:light only" width="45" height="45" viewBox="0 0 45 45"><path d="M1 1"/></svg>\n';
    expect(pieceSymbol("wP", svg)).toBe(
      '<symbol id="piece-wP" viewBox="0 0 45 45"><path d="M1 1"/></symbol>',
    );
  });

  it("refuses a file that is not an SVG with a viewBox", () => {
    expect(() => pieceSymbol("wP", "<svg><path/></svg>")).toThrow("Not a piece SVG: wP");
    expect(() => pieceSymbol("wP", "<p>no</p>")).toThrow();
  });
});

describe("escapeHtml and scriptJson", () => {
  it("escapes the five HTML characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });

  it("keeps a closing script tag out of embedded JSON", () => {
    const text = scriptJson({ caption: "</script><b>" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ caption: "</script><b>" });
  });
});

describe("contrast", () => {
  it("matches the WCAG reference values", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1, 6);
    expect(luminance("#000000")).toBe(0);
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 6);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 6);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});

describe("renderBoardPage", () => {
  it("capitalises the game line and escapes it", () => {
    const html = renderBoardPage({
      game: "rapid <10 min>",
      data: { orientation: "white", blunders: [], totalBlunders: 0 },
    });
    expect(html).toContain('<p class="game">Rapid &lt;10 min&gt;.</p>');
    expect(html).toContain(escapeHtml(PIECES_CREDIT));
    expect(html.startsWith("<!doctype html>\n")).toBe(true);
  });
});

describe("words", () => {
  it("numbers moves, formats clocks and rounds percentages as the text report does", () => {
    expect(moveLabel(55, "Red1")).toBe("28. Red1");
    expect(moveLabel(56, "Ba4+")).toBe("28... Ba4+");
    expect(clockText(169_900)).toBe("2:49");
    expect(clockText(3_725_000)).toBe("1:02:05");
    expect(clockWords({ clockMs: 25_900, timeBucket: "time_trouble" })).toBe(
      "0:25 left (time trouble)",
    );
    expect(clockWords({ clockMs: null, timeBucket: "unknown" })).toBe("clock unknown");
    expect(clockWords({ clockMs: 1000, timeBucket: "unknown" })).toBe("clock unknown");
    expect(percent(92.5)).toBe("93%");
  });
});
