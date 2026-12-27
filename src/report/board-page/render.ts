/**
 * The board page of `coach report --last --board` (spec S15, D21, M1-13) as one self-contained HTML
 * string: inline CSS, the cburnett pieces as inline SVG, the board data as JSON and a small
 * script that only draws the data and steps through it with `step` (AC7). No URL, file or
 * clock goes in, so the same data always gives the same bytes (AC8). Only `src/cli/` writes
 * the file.
 */

import { readFileSync } from "node:fs";
import type { BoardBlunder, BoardPageData } from "../board.ts";
import { clockWords, percent } from "../words.ts";
import { PALETTE } from "./palette.ts";
import { PIECES_CREDIT, pieceSymbols } from "./pieces.ts";
import { step } from "./step.ts";

export interface BoardPageInput {
  /**
   * The game in words, with when it ended: "2026-01-31 12:00, rapid 10 min, you played White,
   * you lost on time". It is the game's own end time, never the time the page was made, so the
   * same database (in the same time zone) always gives the same page (M1-13 AC8).
   */
  game: string;
  /**
   * `coach report --board` (M2-06): the page shows one example, under these words. Left out, it
   * shows the blunders of the last game.
   */
  example?: {
    /** The habit's name, as the page's heading. */
    title: string;
    rule: string;
    /** What the example shows, one sentence or two each. */
    notes: string[];
  };
  /** With no blunders the page says so and draws no board (AC6). */
  data: BoardPageData;
}

const CLIENT = readFileSync(new URL("./client.js", import.meta.url), "utf8");

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** JSON that is safe inside a `<script>` element. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function css(): string {
  const vars = Object.entries(PALETTE)
    .map(([name, value]) => `--${kebab(name)}:${value};`)
    .join("");
  return `:root{${vars}color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--text);font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1120px;margin:0 auto;padding:24px 20px 32px}
h1{font-size:1.75rem;line-height:1.2;margin:0 0 6px}
h2{font-size:1.25rem;line-height:1.3;margin:0 0 12px}
p{margin:0 0 8px}
.eyebrow{color:var(--muted);font-size:.9rem;font-weight:600;letter-spacing:.02em;margin:0 0 4px}
.game{font-weight:600}
.muted{color:var(--muted)}
button{font:inherit;color:inherit;cursor:pointer}
button:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.picker{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}
.pick{display:flex;flex-direction:column;align-items:flex-start;gap:0;min-width:140px;padding:8px 14px;border:2px solid var(--border);border-radius:10px;background:var(--surface);text-align:left}
.pick .pick-n{font-size:.85rem;color:var(--muted);font-weight:600}
.pick .pick-move{font-weight:700}
.pick .pick-win{font-size:.9rem;color:var(--muted);white-space:nowrap}
.pick[aria-pressed=true]{border-color:var(--text);box-shadow:0 0 0 1px var(--text)}
.card{display:grid;grid-template-columns:minmax(0,560px) minmax(0,1fr);gap:28px;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px}
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
.tab{display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 12px;border-radius:10px;background:var(--surface);font-weight:700;min-height:48px;text-align:center;line-height:1.25}
.tab-allowed{border:2px solid var(--allowed);color:var(--allowed)}
.tab-better{border:2px solid var(--better);color:var(--better)}
.tab-allowed[aria-pressed=true]{background:var(--allowed);color:var(--on-accent)}
.tab-better[aria-pressed=true]{background:var(--better);color:var(--on-accent)}
.swatch{display:inline-block;width:14px;height:14px;border-radius:50%;flex:none;border:2px solid var(--surface)}
.board-frame{border:4px solid var(--allowed);border-radius:10px;padding:6px 6px 2px 2px;background:var(--surface)}
.card[data-view=better] .board-frame{border-color:var(--better)}
#board{display:block;width:100%;height:auto}
#board .coord{fill:var(--muted);font:600 28px system-ui,sans-serif}
.sq-light{fill:var(--light-square)}
.sq-dark{fill:var(--dark-square)}
.last-move{fill:var(--last-move);opacity:.55}
.check{fill:var(--check);opacity:.7}
.arrow{opacity:.88;stroke:var(--arrow-edge);stroke-opacity:.35;stroke-width:3;stroke-linejoin:round}
.arrow-played{fill:var(--arrow-played)}
.arrow-best{fill:var(--arrow-best)}
.arrow-opponent{fill:var(--arrow-opponent)}
.arrow-reply{fill:var(--arrow-reply)}
.caption{margin:12px 0 0;padding:12px 14px;border-left:6px solid var(--allowed);border-radius:6px;background:var(--allowed-tint);min-height:4.5em;font-size:1.05rem}
.card[data-view=better] .caption{border-left-color:var(--better);background:var(--better-tint)}
.caption-view{display:block;font-size:.85rem;font-weight:700;color:var(--allowed);text-transform:uppercase;letter-spacing:.04em}
.card[data-view=better] .caption-view{color:var(--better)}
.controls{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;margin-top:12px}
.step-btn{min-height:48px;padding:8px 14px;white-space:nowrap;border:2px solid var(--text);border-radius:10px;background:var(--surface);font-weight:700}
.step-btn:disabled{border-color:var(--border);color:var(--muted);cursor:default}
#prev{justify-self:start}
#next{justify-self:end}
#counter{color:var(--muted);font-size:.95rem;text-align:center}
.moves{display:flex;flex-wrap:wrap;gap:6px;list-style:none;margin:12px 0 0;padding:0}
.move{min-height:40px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface);font-weight:600}
.move[aria-current=step]{border:2px solid var(--text);background:var(--page)}
dl.numbers{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0 0 18px}
dl.numbers dt{color:var(--muted)}
dl.numbers dd{margin:0;font-weight:700}
.played{color:var(--allowed)}
.better-move{color:var(--better)}
.win{margin:0 0 18px}
.bar{display:grid;grid-template-columns:4.2em 1fr 3em;align-items:center;gap:10px;margin:6px 0}
.track{height:16px;border-radius:8px;background:var(--bar-track);overflow:hidden}
.fill{height:100%;border-radius:8px}
.fill-before{background:var(--bar-before)}
.fill-after{background:var(--allowed)}
.bar-value{font-weight:700;text-align:right}
.legend{list-style:none;margin:0;padding:14px 0 0;border-top:1px solid var(--border)}
.legend li{display:flex;align-items:center;gap:10px;margin:4px 0}
.legend .swatch{width:26px;height:10px;border-radius:5px;border:0}
.sw-played{background:var(--arrow-played)}
.sw-best{background:var(--arrow-best)}
.sw-opponent{background:var(--arrow-opponent)}
.sw-reply{background:var(--arrow-reply)}
.keys{margin-top:12px;font-size:.95rem}
.rest{margin:16px 0 0}
footer{margin-top:28px;font-size:.9rem;color:var(--muted)}
.sprite{position:absolute;width:0;height:0;overflow:hidden}
@media (max-width:820px){
main{padding:16px 12px 24px}
h1{font-size:1.45rem}
.card{grid-template-columns:minmax(0,1fr);gap:20px;padding:12px}
.pick{min-width:0;flex:1 1 30%;padding:6px 8px}
.pick .pick-win{font-size:.8rem}
.tab{font-size:.95rem;padding:8px}
.step-btn{padding:8px 10px}
}`;
}

function intro(data: BoardPageData): string {
  const total = data.totalBlunders;
  const shown = data.blunders.length;
  if (total > shown)
    return `${plural(total, "blunder")} in this game. Here are the ${shown} worst, worst first.`;
  return total > 1
    ? `${plural(total, "blunder")} in this game, worst first.`
    : "1 blunder in this game.";
}

function outro(data: BoardPageData): string {
  const more = data.totalBlunders - data.blunders.length;
  if (more <= 0) return "The rest of the game had no blunders.";
  return `${plural(more, "more blunder")} in this game ${more === 1 ? "is" : "are"} not shown.`;
}

function picker(blunders: readonly BoardBlunder[]): string {
  if (blunders.length < 2) return "";
  const buttons = blunders.map(
    (b, i) =>
      `<button type="button" class="pick" data-blunder="${i}" aria-pressed="${i === 0}"><span class="pick-n">Blunder ${i + 1}</span><span class="pick-move">${escapeHtml(b.played)}</span><span class="pick-win">${percent(b.winBefore)} → ${percent(b.winAfter)}</span></button>`,
  );
  return `<nav class="picker" aria-label="Choose a blunder">${buttons.join("")}</nav>`;
}

function bar(label: string, win: number, kind: "before" | "after"): string {
  const width = Math.min(Math.max(Math.round(win), 0), 100);
  return `<div class="bar"><span>${label}</span><div class="track" aria-hidden="true"><div class="fill fill-${kind}" style="width:${width}%"></div></div><span class="bar-value">${percent(win)}</span></div>`;
}

function facts(b: BoardBlunder, i: number, heading: string): string {
  return `<div class="facts" data-blunder="${i}"${i === 0 ? "" : " hidden"}>
<h2>${heading}: ${escapeHtml(b.played)}</h2>
<dl class="numbers">
<dt>You played</dt><dd class="played">${escapeHtml(b.played)}</dd>
<dt>Better was</dt><dd class="better-move">${escapeHtml(b.better)}</dd>
<dt>Your clock</dt><dd>${escapeHtml(clockWords(b))}</dd>
</dl>
<div class="win"><p class="muted">Your winning chances, before and after the move</p>
${bar("Before", b.winBefore, "before")}
${bar("After", b.winAfter, "after")}
</div>
</div>`;
}

const LEGEND = `<ul class="legend">
<li><span class="swatch sw-played"></span>Red arrow: the move you played</li>
<li><span class="swatch sw-opponent"></span>Orange arrow: your opponent's move</li>
<li><span class="swatch sw-reply"></span>Blue arrow: your best answer to it</li>
<li><span class="swatch sw-best"></span>Green arrow: the better move, and your good moves after it</li>
</ul>
<p class="keys muted">Step with Previous and Next, the left and right arrow keys, or by clicking a move.</p>`;

function boardSection({ data, example }: BoardPageInput): string {
  const shown = data.blunders.length;
  const heading = (i: number) => (example ? "Your move" : `Blunder ${i + 1} of ${shown}`);
  return `<section class="card" data-view="allowed">
<div class="board-side">
<div class="tabs" role="group" aria-label="What to show">
<button type="button" class="tab tab-allowed" data-view="allowed" aria-pressed="true"><span class="swatch sw-played"></span>What your move allowed</button>
<button type="button" class="tab tab-better" data-view="better" aria-pressed="false"><span class="swatch sw-best"></span>The better move</button>
</div>
<div class="board-frame"><svg id="board" viewBox="0 0 830 838" role="img" aria-label="Chess board"></svg></div>
<p class="caption" aria-live="polite"><span class="caption-view" id="caption-view"></span><span id="caption"></span></p>
<div class="controls">
<button type="button" class="step-btn" id="prev">← Previous</button>
<span id="counter"></span>
<button type="button" class="step-btn" id="next">Next →</button>
</div>
<ol class="moves" id="moves" aria-label="Moves of this line"></ol>
</div>
<div class="facts-side">
${data.blunders.map((b, i) => facts(b, i, heading(i))).join("\n")}
${LEGEND}
</div>
</section>`;
}

/** The page's title, heading and words above and below the board. */
function pageWords({ data, example }: BoardPageInput) {
  if (example) {
    return {
      title: "Your focus: one example on a board",
      eyebrow: "your focus",
      heading: example.title,
      rule: `<p>${escapeHtml(example.rule)}</p>\n`,
      above: example.notes.map(escapeHtml).join("</p>\n<p>"),
      below: "",
    };
  }
  return {
    title: "Your last game: blunders on a board",
    eyebrow: "your last game",
    heading: "Your blunders, on the board",
    rule: "",
    above: escapeHtml(intro(data)),
    below: `\n<p class="rest muted">${escapeHtml(outro(data))}</p>`,
  };
}

/** The whole page. */
export function renderBoardPage(input: BoardPageInput): string {
  const { data } = input;
  const words = pageWords(input);
  const game = input.game.charAt(0).toUpperCase() + input.game.slice(1);
  const any = data.blunders.length > 0;
  const body = any
    ? `<p>${words.above}</p>
</header>
${picker(data.blunders)}
${boardSection(input)}${words.below}`
    : `<p>The game had no blunders.</p>
</header>`;
  const script = any
    ? `<script type="application/json" id="page-data">${scriptJson(data)}</script>
<script>
"use strict";
const step = ${step.toString()};
${CLIENT}</script>
`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${words.title}</title>
<style>
${css()}
</style>
</head>
<body>
<main>
<header>
<p class="eyebrow">Chess Coach · ${words.eyebrow}</p>
<h1>${escapeHtml(words.heading)}</h1>
${words.rule}<p class="game">${escapeHtml(game)}.</p>
${body}
<footer>${escapeHtml(PIECES_CREDIT)}</footer>
</main>
${any ? `<svg class="sprite" aria-hidden="true"><defs>\n${pieceSymbols()}\n</defs></svg>` : ""}
${script}</body>
</html>
`;
}
