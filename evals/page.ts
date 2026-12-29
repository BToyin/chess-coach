/**
 * The review page (M2-04 AC2): one self-contained HTML file in the look of the M1 board page. The
 * boards are drawn here, so the page's script only turns pages and keeps the answers. It says
 * which examples are made up.
 */

import { readFileSync } from "node:fs";
import type { Color, Fen, PieceRole, San, Uci } from "../src/core/index.ts";
import {
  escapeHtml,
  PALETTE,
  PIECES_CREDIT,
  pieceSymbols,
} from "../src/report/board-page/index.ts";
import { moveLabel } from "../src/report/words.ts";
import { position, square } from "./words.ts";

const CLIENT = readFileSync(new URL("./page-client.js", import.meta.url), "utf8");

/** What the page shows of an example. */
export interface PageExample {
  id: string;
  kind: "slip" | "made_up";
  ply: number;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  /** The same as `uci` when the owner played the good move. */
  bestUci: Uci;
  replyUci?: Uci | null;
  what: string;
  says: string | null;
  /** Left out: no general rule under what the coach says. */
  rule?: string;
}

/** The words around the examples. */
export interface PageWords {
  title: string;
  set: string;
  heading: string;
  intro: string;
  /** Above `what` in each example. */
  about: string;
  question: string;
  /** The answers are kept in the browser under this name. */
  storage: string;
}

export const THIRD_PAGE: PageWords = {
  title: "Is this fair advice?",
  set: "example review, third set",
  heading: "Would this help you?",
  intro:
    'The coach now says which check or capture you overlooked. Its rule about bringing your pieces out also changed. Each example shows one move and what the coach would say about it. Some are made up, and say so. Judge the advice, not the move. If you can\'t tell, "Not sure" is a good answer.',
  about: "What happened",
  question: "Is this fair advice?",
  storage: "example-review-3",
};

export const OPENINGS_PAGE: PageWords = {
  title: "Are these the ideas you want?",
  set: "opening ideas",
  heading: "Are these the ideas you want?",
  intro:
    'The coach now names typical ideas of your two openings, the Italian and the Pirc. Each example shows one move and what the coach would say about it. Some are made up, and say so. Judge whether the idea is useful and right for your opening. "Not sure" is fine.',
  about: "The opening",
  question: "Is this useful and right for your opening?",
  storage: "opening-ideas-review",
};

/** Dark theme: the colours that change. The board and arrows stay the same. */
export const DARK = {
  page: "#16181c",
  surface: "#22262c",
  border: "#444b55",
  text: "#eceef1",
  muted: "#b3bac4",
  better: "#1a7f43",
  betterTint: "#1c3326",
  focus: "#8fb0ff",
  barTrack: "#3a414b",
} as const satisfies Partial<Record<keyof typeof PALETTE, string>>;

type ArrowKind = "played" | "best" | "opponent";

const SIZE = 100;
const MARGIN = 30;
const LETTERS: Readonly<Record<PieceRole, string>> = {
  king: "K",
  queen: "Q",
  rook: "R",
  bishop: "B",
  knight: "N",
  pawn: "P",
};
const ROLES = Object.keys(LETTERS) as PieceRole[];

/** Top-left corner of a square (a1 = 0) from the owner's side. */
function corner(at: number, white: boolean): [number, number] {
  const file = at % 8;
  const rank = Math.floor(at / 8);
  return [MARGIN + (white ? file : 7 - file) * SIZE, (white ? 7 - rank : rank) * SIZE];
}

/** `aside` moves the arrow to its own left, so two arrows on one line can both be seen. */
function arrow(uci: string, kind: ArrowKind, white: boolean, aside: number): string {
  const centre = (name: string) => corner(square(name), white).map((v) => v + SIZE / 2);
  const [x1 = 0, y1 = 0] = centre(uci.slice(0, 2));
  const [x2 = 0, y2 = 0] = centre(uci.slice(2, 4));
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const tip = [x2 - ux * 8, y2 - uy * 8] as const;
  const base = [tip[0] - ux * 42, tip[1] - uy * 42] as const;
  const side = (p: readonly [number, number], w: number) => [
    p[0] - uy * (w + aside),
    p[1] + ux * (w + aside),
  ];
  const start = [x1, y1] as const;
  const points = [
    side(start, 9),
    side(base, 9),
    side(base, 24),
    side(tip, 0),
    side(base, -24),
    side(base, -9),
    side(start, -9),
  ].map((p) => p.map((v) => v.toFixed(1)).join(","));
  return `<polygon class="arrow arrow-${kind}" points="${points.join(" ")}"/>`;
}

const between = (uci: string) => `from ${uci.slice(0, 2)} to ${uci.slice(2, 4)}`;

/** The arrows of an example, in the order drawn, with their legend. */
function arrows(e: PageExample): { uci: string; kind: ArrowKind; legend: string }[] {
  if (e.uci === e.bestUci)
    return [{ uci: e.uci, kind: "best", legend: "Green: your move, which was a good one" }];
  return [
    { uci: e.bestUci, kind: "best" as const, legend: "Green: the better move" },
    { uci: e.uci, kind: "played" as const, legend: "Red: your move" },
    ...(e.replyUci
      ? [{ uci: e.replyUci, kind: "opponent" as const, legend: "Orange: their reply" }]
      : []),
  ];
}

/** The position and the arrows in words, for a screen reader. */
function boardText(e: PageExample): string {
  const { board } = position(e.fenBefore);
  const side = (color: "white" | "black") =>
    ROLES.flatMap((role) => {
      const squares = [...board.pieces(color, role)].map(
        (at) => `${"abcdefgh"[at % 8]}${Math.floor(at / 8) + 1}`,
      );
      if (squares.length === 0) return [];
      return `${role}${squares.length > 1 ? "s" : ""} ${squares.join(", ")}`;
    }).join("; ");
  const lines = arrows(e).map((a) => `${a.legend}, ${between(a.uci)}.`);
  return `Chess board before the move. White: ${side("white")}. Black: ${side("black")}. ${lines.join(" ")}`;
}

function boardSvg(e: PageExample): string {
  const white = e.color === "white";
  const { board } = position(e.fenBefore);
  const parts = [`<use href="#squares"/>`];
  for (const [at, piece] of board) {
    const [x, y] = corner(at, white);
    const name = `${piece.color === "white" ? "w" : "b"}${LETTERS[piece.role]}`;
    parts.push(`<use href="#piece-${name}" x="${x}" y="${y}" width="${SIZE}" height="${SIZE}"/>`);
  }
  const back = (uci: string) => uci.slice(2, 4) + uci.slice(0, 2);
  for (const a of arrows(e)) {
    const meets = arrows(e).some((b) => b.uci === back(a.uci));
    parts.push(arrow(a.uci, a.kind, white, meets ? 18 : 0));
  }
  parts.push(`<use href="#coords-${e.color}"/>`);
  return `<svg class="board" viewBox="0 0 830 838" role="img" aria-label="${escapeHtml(boardText(e))}">${parts.join("")}</svg>`;
}

/** The empty board and its letters and numbers, shared by every example. */
function boardSymbols(): string {
  const squares = Array.from({ length: 64 }, (_, at) => {
    const [x, y] = corner(at, true);
    const light = (Math.floor(at / 8) + (at % 8)) % 2 === 1;
    return `<rect class="${light ? "sq-light" : "sq-dark"}" x="${x}" y="${y}" width="${SIZE}" height="${SIZE}"/>`;
  });
  const coords = (["white", "black"] as const).map((color) => {
    const marks = Array.from({ length: 8 }, (_, i) => {
      const file = "abcdefgh"[color === "white" ? i : 7 - i];
      const rank = color === "white" ? 8 - i : i + 1;
      return `<text class="coord" x="${MARGIN + i * SIZE + 50}" y="828" text-anchor="middle">${file}</text><text class="coord" x="15" y="${i * SIZE + 60}" text-anchor="middle">${rank}</text>`;
    });
    return `<g id="coords-${color}">${marks.join("")}</g>`;
  });
  return `<g id="squares">${squares.join("")}</g>${coords.join("")}`;
}

const ANSWERS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["not sure", "Not sure"],
] as const;

function exampleHtml(e: PageExample, index: number, total: number, words: PageWords): string {
  const colour = e.color === "white" ? "White" : "Black";
  const made = e.kind === "made_up" ? "Made up, not from your games" : "From one of your games";
  const legend = arrows(e)
    .reverse()
    .sort((a, b) => Number(b.kind === "played") - Number(a.kind === "played"))
    .map((a) => `<li><span class="swatch sw-${a.kind}"></span>${escapeHtml(a.legend)}</li>`)
    .join("");
  const rule = e.rule === undefined ? "" : escapeHtml(e.rule);
  const under = rule && `<p class="rule">The general rule: ${rule}</p>`;
  const coach = `<p class="says">${e.says ? `${escapeHtml(e.says)}</p>${under}` : `${rule}</p>`}`;
  const buttons = ANSWERS.map(
    ([value, label]) =>
      `<button type="button" class="answer" data-answer="${value}" aria-pressed="false">${label}</button>`,
  ).join("");
  return `<section class="card example" id="${e.id}" data-id="${e.id}" aria-labelledby="${e.id}-title">
<div class="head">
<p class="eyebrow">${e.id} · ${made}</p>
<h2 id="${e.id}-title" tabindex="-1">Example ${index + 1} of ${total}</h2>
<p class="who">You are ${colour}, move ${Math.ceil(e.ply / 2)}.</p>
</div>
<div class="board-side">
${boardSvg(e)}
<ul class="legend">${legend}</ul>
<p class="code muted">Move played: ${escapeHtml(moveLabel(e.ply, e.san))}</p>
</div>
<div class="facts-side">
<h3>${words.about}</h3>
<p class="what">${escapeHtml(e.what)}</p>
<div class="coach"><h3>The coach would say:</h3>${coach}</div>
<fieldset class="question" aria-labelledby="${e.id}-question">
<h3 id="${e.id}-question">${words.question}</h3>
<div class="answers">${buttons}</div>
</fieldset>
</div>
</section>`;
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const vars = (colours: Readonly<Record<string, string>>) =>
  Object.entries(colours)
    .map(([name, value]) => `--${kebab(name)}:${value};`)
    .join("");

const css = () => `:root{${vars(PALETTE)}color-scheme:light}
@media (prefers-color-scheme:dark){:root{${vars(DARK)}color-scheme:dark}}
*{box-sizing:border-box}
.example[hidden],.nav[hidden]{display:none}
body{margin:0;background:var(--page);color:var(--text);font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1120px;margin:0 auto;padding:24px 20px 32px}
h1{font-size:1.75rem;line-height:1.2;margin:0 0 6px}
h2{font-size:1.25rem;line-height:1.3;margin:0}
h2:focus{outline:none}
h3{font-size:1rem;line-height:1.3;margin:0 0 4px}
p{margin:0 0 8px}
.eyebrow{color:var(--muted);font-size:.9rem;font-weight:600;letter-spacing:.02em;margin:0 0 4px}
.muted{color:var(--muted)}
.who{font-weight:600;margin:0}
button{font:inherit;color:inherit;cursor:pointer}
textarea{width:100%;min-height:10em;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--page);color:var(--text);font:1rem/1.5 ui-monospace,Menlo,Consolas,monospace}
button:focus-visible,textarea:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.progress{margin:14px 0 18px}
progress{appearance:none;display:block;width:100%;height:10px;border:0;border-radius:5px;background:var(--bar-track);overflow:hidden}
progress::-webkit-progress-bar{background:var(--bar-track)}
progress::-webkit-progress-value{background:var(--better)}
progress::-moz-progress-bar{background:var(--better)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px}
.example{display:grid;grid-template-columns:minmax(0,560px) minmax(0,1fr);grid-template-areas:"board head" "board facts";grid-template-rows:auto 1fr;gap:18px 28px;margin-bottom:14px;scroll-margin-top:8px}
.head{grid-area:head}
.board-side{grid-area:board}
.facts-side{grid-area:facts}
.board{display:block;width:100%;height:auto}
.coord{fill:var(--muted);font:600 28px system-ui,sans-serif}
.sq-light{fill:var(--light-square)}
.sq-dark{fill:var(--dark-square)}
.arrow{opacity:.88;stroke:var(--arrow-edge);stroke-opacity:.35;stroke-width:3;stroke-linejoin:round}
.arrow-played{fill:var(--arrow-played)}
.arrow-best{fill:var(--arrow-best)}
.arrow-opponent{fill:var(--arrow-opponent)}
.legend{display:flex;flex-wrap:wrap;gap:4px 18px;list-style:none;margin:10px 0 0;padding:0;font-size:.95rem}
.legend li{display:flex;align-items:center;gap:8px}
.swatch{width:26px;height:10px;border-radius:5px;flex:none}
.sw-played{background:var(--arrow-played)}
.sw-best{background:var(--arrow-best)}
.sw-opponent{background:var(--arrow-opponent)}
.code{font-size:.85rem;margin:6px 0 0}
.what{font-size:1.05rem}
.coach{margin:18px 0;padding:12px 14px;border-left:6px solid var(--better);border-radius:6px;background:var(--better-tint)}
.says{margin:0;font-size:1.1rem;font-weight:600}
.rule{margin:8px 0 0;font-size:.95rem}
.question{min-width:0;margin:0;padding:0;border:0}
.question h3{font-size:1.1rem;margin-bottom:8px}
.answers{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.answer,.nav-btn{min-height:48px;padding:8px 12px;border:2px solid var(--text);border-radius:10px;background:var(--surface);font-weight:700}
.answer[aria-pressed=true]{background:var(--text);color:var(--surface)}
.answer[aria-pressed=true]::before{content:"✓ "}
.nav{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 28px}
.nav-btn:disabled{border-color:var(--border);color:var(--muted);cursor:default}
#next{margin-left:auto}
.ready{background:var(--better);border-color:var(--better);color:var(--on-accent)}
.out label{display:block;font-weight:600;margin:12px 0 6px}
#status{min-height:1.5em;margin:8px 0 0}
footer{margin-top:28px;font-size:.9rem;color:var(--muted)}
.sprite{position:absolute;width:0;height:0;overflow:hidden}
@media (max-width:820px){
main{padding:16px 12px 24px}
h1{font-size:1.45rem}
.example{grid-template-columns:minmax(0,1fr);grid-template-areas:"head" "board" "facts";grid-template-rows:none;gap:12px}
.card{padding:12px}
.coach{margin:14px 0}
.nav{display:grid;grid-template-columns:1fr 1fr}
#skip{grid-column:1/-1;order:3}
#next{margin-left:0}
}`;

/** The whole page. */
export function renderReviewPage(
  examples: readonly PageExample[],
  words: PageWords = THIRD_PAGE,
): string {
  const total = examples.length;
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
<svg class="sprite" aria-hidden="true"><defs>
${boardSymbols()}
${pieceSymbols()}
</defs></svg>
<main>
<header>
<p class="eyebrow">Chess Coach · ${words.set}</p>
<h1>${words.heading}</h1>
<p>${words.intro}</p>
</header>
<div class="progress">
<p id="count" aria-live="polite">0 of ${total} answered</p>
<progress id="bar" max="${total}" value="0" aria-labelledby="count"></progress>
</div>
${examples.map((e, i) => exampleHtml(e, i, total, words)).join("\n")}
<nav class="nav" id="nav" aria-label="Examples" hidden>
<button type="button" class="nav-btn" id="prev">← Previous</button>
<button type="button" class="nav-btn" id="skip">Next unanswered</button>
<button type="button" class="nav-btn" id="next">Next →</button>
</nav>
<section class="card out" aria-labelledby="out-title">
<h2 id="out-title">Your answers</h2>
<p>You can stop at any time and send what you have.</p>
<button type="button" class="nav-btn" id="copy">Copy my answers</button>
<p id="status" role="status"></p>
<label for="text">Or select this text and copy it:</label>
<textarea id="text" readonly spellcheck="false"></textarea>
</section>
<footer>${escapeHtml(PIECES_CREDIT)}</footer>
</main>
<script>
${CLIENT.replace(THIRD_PAGE.storage, words.storage)}</script>
</body>
</html>
`;
}
