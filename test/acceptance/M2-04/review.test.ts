/**
 * M2-04 AC1 and AC2: the examples the owner judges, and the page that shows them. The answers and
 * `pnpm eval:habits` (AC3 to AC5) come after the owner has answered.
 */

import { readFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import { makeSan, parseSan } from "chessops/san";
import { parseSquare, parseUci } from "chessops/util";
import { beforeAll, describe, expect, it } from "vitest";
import { DATA_FILE, dataText, PAGE_FILE } from "../../../evals/build-review.ts";
import {
  collectExamples,
  type Example,
  type FoundSlip,
  findSlips,
  spread,
  withAnalysedGames,
} from "../../../evals/examples.ts";
import { MADE_UP } from "../../../evals/made-up.ts";
import { DARK, renderReviewPage } from "../../../evals/page.ts";
import { FAST_MOVE_MS, HABITS, type Habit, TIME_TROUBLE_MS } from "../../../src/core/index.ts";
import { contrast, PALETTE } from "../../../src/report/board-page/index.ts";
import { readFixture } from "../../helpers/load-fixtures.ts";
import { checkFile } from "../../privacy/privacy.ts";

const committedData = readFileSync(DATA_FILE, "utf8");
const committedPage = readFileSync(PAGE_FILE, "utf8");
const examples: Example[] = JSON.parse(committedData);

/** Spec 6.5, "Words", copied by hand. The games are 10 minutes, so the goal is 5. */
const RULES: Record<Habit, string> = {
  keep_time: "Have 5 minutes left at move 20.",
  look_at_reply:
    "Before you move, look at every check and capture they would have, even from across the board.",
  careful_when_winning: "When you're ahead, make the safe move, not the clever one.",
  develop_first:
    "Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home.",
  slow_down: "Count to three before every move.",
};

/** Every slip in the fixture games, worked out by hand for M2-02 and M2-09. */
const SLIPS: Record<Habit, string[]> = {
  keep_time: ["missed-rook-skewer:69", "rapid-07:100", "rapid-08:55", "rapid-09:54", "rapid-10:93"],
  look_at_reply: [
    ...["missed-rook-skewer:7", "missed-rook-skewer:9", "missed-rook-skewer:55"],
    ...["rapid-04:21", "rapid-05:43", "rapid-06:17", "rapid-07:112"],
    ...["rapid-08:33", "rapid-08:35", "rapid-08:37", "rapid-09:34", "rapid-09:36", "rapid-09:38"],
  ],
  careful_when_winning: [
    ...["missed-rook-skewer:7", "missed-rook-skewer:55", "rapid-01:17", "rapid-02:32"],
    ...["rapid-03:52", "rapid-06:17", "rapid-07:100"],
    ...["rapid-08:33", "rapid-08:35", "rapid-08:37", "rapid-09:34", "rapid-10:13"],
  ],
  develop_first: [
    ...["missed-rook-skewer:9", "rapid-01:15", "rapid-01:17"],
    ...["rapid-07:24", "rapid-07:26", "rapid-09:20"],
  ],
  // From the clocks in the PGN: 4.Bc4 took 1.9 s and 3.Bc4 took 0.7 s, both early in the game.
  slow_down: ["missed-rook-skewer:7", "rapid-06:5"],
};

const keyOf = (e: { game: string | null; ply: number }) => `${e.game}:${e.ply}`;
const of = (habit: Habit, kind: Example["kind"]) =>
  examples.filter((e) => e.habit === habit && e.kind === kind);

const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

/** The SAN of a legal move; throws on an illegal one. */
function sanOf(pos: Chess, uci: string): string {
  const move = parseUci(uci);
  if (!move || !pos.isLegal(move)) throw new Error(`Illegal ${uci} in ${makeFen(pos.toSetup())}`);
  return makeSan(pos, move);
}

let fresh: { examples: Example[]; slips: Record<Habit, FoundSlip[]> };

beforeAll(async () => {
  fresh = await withAnalysedGames((db) => ({
    examples: collectExamples(db),
    slips: findSlips(db),
  }));
}, 60_000);

describe("M2-04 AC1: the examples", () => {
  it("finds exactly the slips worked out by hand", () => {
    for (const habit of HABITS) expect(fresh.slips[habit].map(keyOf)).toEqual(SLIPS[habit]);
  });

  it.each(HABITS)("%s: every slip up to 8, made up to 5 when there are fewer", (habit) => {
    const slips = of(habit, "slip").map(keyOf);
    expect(new Set(slips).size).toBe(slips.length);
    expect(slips).toHaveLength(Math.min(8, SLIPS[habit].length));
    for (const slip of slips) expect(SLIPS[habit]).toContain(slip);
    expect(of(habit, "made_up")).toHaveLength(Math.max(0, 5 - SLIPS[habit].length));
  });

  it("spreads a cut list over the games before it takes a second one from a game", () => {
    expect(new Set(of("look_at_reply", "slip").map((e) => e.game)).size).toBe(7); // of 7
    expect(new Set(of("careful_when_winning", "slip").map((e) => e.game)).size).toBe(8); // of 9
    const slip = (game: string, ply: number) => ({ game, ply, freePiece: null });
    const many = [1, 2, 3, 4, 5, 6, 7, 8].map((ply) => slip("a", ply));
    const picked = spread([...many, slip("b", 1), slip("c", 1)], new Set(["a:1"]));
    expect(picked.map(keyOf)).toEqual(["a:2", "b:1", "c:1", "a:3", "a:4", "a:5", "a:6", "a:7"]);
  });

  it("has 8 look-alikes, none of them a slip, with at least one per habit", () => {
    const alike = examples.filter((e) => e.kind === "look_alike");
    expect(alike).toHaveLength(8);
    for (const e of alike) expect(SLIPS[e.habit]).not.toContain(keyOf(e));
    expect(new Set(alike.map((e) => e.habit)).size).toBe(HABITS.length);
  });

  it("numbers the examples E01, E02, ... in page order", () => {
    expect(examples).toHaveLength(40);
    expect(examples.map((e) => e.id)).toEqual(
      examples.map((_, i) => `E${String(i + 1).padStart(2, "0")}`),
    );
  });

  it("marks made-up examples, and only those have no game", () => {
    for (const e of examples) expect(e.game === null).toBe(e.kind === "made_up");
  });

  it("made-up lines are playable from the start, fast, and not in time trouble", () => {
    for (const made of MADE_UP) {
      const pos = Chess.default();
      let fen = "";
      for (const san of made.line) {
        fen = makeFen(pos.toSetup());
        const move = parseSan(pos, san);
        if (!move) throw new Error(`Illegal ${san} in ${made.name}`);
        pos.play(move);
      }
      expect(pos.turn).not.toBe(made.myColor);
      const example = examples.find((e) => e.kind === "made_up" && e.fenBefore === fen);
      expect(example?.san).toBe(made.line.at(-1));
      expect(made.timeSpentMs).toBeLessThan(FAST_MOVE_MS);
      expect(made.clockMs).toBeGreaterThan(TIME_TROUBLE_MS * 2); // 10% of 10 minutes
    }
  });

  it("every position is legal and every move can be played", () => {
    for (const e of examples) {
      const pos = position(e.fenBefore);
      expect(pos.turn).toBe(e.color);
      expect(sanOf(pos, e.uci)).toBe(e.san);
      if (e.bestUci) expect(sanOf(pos, e.bestUci)).toBe(e.bestSan);
      if (e.bestUci) expect(e.bestUci).not.toBe(e.uci);
      const move = parseUci(e.uci);
      if (move) pos.play(move);
      if (e.replyUci) expect(sanOf(pos, e.replyUci)).toBe(e.replySan);
    }
  });

  it("the position and move are the ones in the fixture game", () => {
    for (const e of examples) {
      if (e.game === null) continue;
      const path = new URL(`../../fixtures/games/${e.game}.json`, import.meta.url).pathname;
      const ply = readFixture(path).plies[e.ply - 1];
      expect([ply?.fenBefore, ply?.san, ply?.side]).toEqual([e.fenBefore, e.san, e.color]);
    }
  });

  it("the coach says the rule of spec 6.5", () => {
    for (const e of examples) expect(e.coach).toBe(RULES[e.habit]);
  });

  it("a sentence that names a piece on a square is true on the board", () => {
    let checked = 0;
    for (const e of examples) {
      const pos = position(e.fenBefore);
      const move = parseUci(e.uci);
      if (move) pos.play(move);
      const at = (name = "") => pos.board.get(parseSquare(name) ?? -1);
      for (const [, role, square] of e.what.matchAll(/could take your (\w+) on ([a-h][1-8])/g)) {
        expect(at(square)).toMatchObject({ role, color: e.color });
        expect(e.replyUci?.slice(2, 4)).toBe(square);
        checked++;
      }
      const home = /(?:^|\. )(The [^.]*) still at home/.exec(e.what)?.[1] ?? "";
      for (const [, role, square] of home.matchAll(/(\w+) on ([a-h][1-8])/g)) {
        expect(at(square)?.role).toBe(role);
        expect(["b1", "g1", "c1", "f1", "b8", "g8", "c8", "f8"]).toContain(square);
        checked++;
      }
      if (e.what.includes("checkmate")) {
        const reply = e.replyUci ? parseUci(e.replyUci) : undefined;
        if (reply) pos.play(reply);
        expect(pos.isCheckmate()).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe("M2-04 AC2: the page", () => {
  /** What a reader can see: no styles, script, drawings or tags. */
  const visible = committedPage
    .replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"');
  const count = (text: string, part: string | RegExp) => text.split(part).length - 1;

  it("asks one question per example, with three answers", () => {
    expect(count(visible, "Is this fair advice?")).toBe(examples.length + 1); // and the title
    expect(count(visible.replace("Would this help you?", ""), "?")).toBe(examples.length + 1);
    const sections = committedPage.split('<section class="card example"').slice(1);
    expect(sections).toHaveLength(examples.length);
    sections.forEach((section, i) => {
      const answers = [...section.matchAll(/<button type="button" class="answer" [^>]*>([^<]+)/g)];
      expect(answers.map((a) => a[1])).toEqual(["Yes", "No", "Not sure"]);
      expect(count(section, "Is this fair advice?")).toBe(1);
      expect(section).toContain(`Example ${i + 1} of ${examples.length}`);
      expect(section).toMatch(
        /<svg class="board"[^>]* role="img" aria-label="Chess board[^"]{80,}"/,
      );
    });
  });

  it("needs no network: nothing is loaded and nothing is sent", () => {
    expect(committedPage).not.toMatch(/https?:|\/\/[a-z]|@import|url\(|<link|<img|<iframe/i);
    expect(committedPage).not.toMatch(
      /\bsrc=|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|import\(/,
    );
    for (const [, target] of committedPage.matchAll(/href="([^"]*)"/g)) {
      expect(target).toMatch(/^#/);
      expect(committedPage).toContain(`id="${target?.slice(1)}"`);
    }
    expect(committedPage).not.toMatch(/\b(alert|confirm|prompt)\(/);
  });

  it("shows no percentages, habit ids, engine words or games", () => {
    expect(visible).not.toContain("%");
    expect(visible).not.toMatch(/refutation|centipawn|engine|blunder|win chance/i);
    for (const habit of HABITS) expect(committedPage).not.toContain(habit);
    expect(committedPage).not.toMatch(/rapid-|missed-rook|made-up-/);
  });

  it("says which examples are made up, but not which ones were not counted", () => {
    expect(count(visible, "Made up, not from your games")).toBe(
      examples.filter((e) => e.kind === "made_up").length,
    );
    expect(committedPage).not.toMatch(/look.?alike|slip|counted/i);
  });

  it("text meets the contrast rules in the dark theme", () => {
    const dark = { ...PALETTE, ...DARK };
    for (const [text, background] of [
      ...(["page", "surface", "betterTint"] as const).map((b) => ["text", b] as const),
      ...(["page", "surface"] as const).map((b) => ["muted", b] as const),
      ["onAccent", "better"] as const,
    ]) {
      expect(contrast(dark[text], dark[background])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("holds no names, ratings or links (spec 4)", () => {
    for (const text of [committedData, committedPage]) {
      expect(text).not.toMatch(/chess\.com|lichess\.org|username|rating|\bfixture:/i);
    }
    expect(checkFile("evals/examples.json", committedData)).toEqual([]);
  });
});

describe("M2-04: the committed files", () => {
  it("are what the generator makes, byte for byte, on two runs", async () => {
    const again = await withAnalysedGames(collectExamples);
    for (const run of [fresh.examples, again]) {
      expect(dataText(run) === committedData).toBe(true);
      expect(renderReviewPage(run) === committedPage).toBe(true);
    }
  }, 60_000);
});
