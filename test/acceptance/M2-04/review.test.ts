/**
 * M2-04 AC1 to AC3: the examples the owner judges, the pages that show them, and the answers to
 * the first set. `pnpm eval:habits` (AC4, AC5) comes after the answers to the second set.
 *
 * The first set (E01 to E40) is kept as the owner saw it: the rules changed after the answers
 * (D26), so it can't be built again. The second set (N01 to N15) is built from the fixture games.
 */

import { readFileSync } from "node:fs";
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { makeSan } from "chessops/san";
import { parseUci } from "chessops/util";
import { beforeAll, describe, expect, it } from "vitest";
import { DATA_FILE, dataText, PAGE_FILE } from "../../../evals/build-review.ts";
import {
  collectExamples,
  type Example,
  type FoundSlip,
  findSlips,
  withAnalysedGames,
} from "../../../evals/examples.ts";
import { MADE_UP } from "../../../evals/made-up.ts";
import { DARK, renderReviewPage } from "../../../evals/page.ts";
import { play, position, square } from "../../../evals/words.ts";
import {
  AHEAD_MIN,
  type Color,
  HABITS,
  type Habit,
  IDEAS,
  PIECE_VALUES,
} from "../../../src/core/index.ts";
import { missedIdea } from "../../../src/patterns/index.ts";
import { contrast, PALETTE } from "../../../src/report/board-page/index.ts";
import { readFixture } from "../../helpers/load-fixtures.ts";
import { checkFile } from "../../privacy/privacy.ts";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

/** An example of the first set, as far as these tests need it. */
interface OldExample {
  id: string;
  habit: string;
  kind: "slip" | "look_alike" | "made_up";
  game: string | null;
  ply: number;
  fenBefore: string;
  uci: string;
  bestUci: string | null;
  coach: string;
}
const firstData = read("evals/examples.json");
const firstPage = read("docs/evidence/M2-04/review.html");
const first: OldExample[] = JSON.parse(firstData);

const data = readFileSync(DATA_FILE, "utf8");
const page = readFileSync(PAGE_FILE, "utf8");
const examples: Example[] = JSON.parse(data);

/** Spec 6.5, "Words", copied by hand. The games are 10 minutes, so the goal is 5. */
const RULES: Record<Habit, string> = {
  keep_time: "Have 5 minutes left at move 20.",
  look_at_reply:
    "Before you move, look at every check and capture they would have, even from across the board.",
  careful_when_winning:
    "When you're ahead in pieces, first check if one of yours is attacked. Move it away or protect it. If none is, offer a trade.",
  develop_first:
    "Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home.",
};

/** What the coach should say, by hand: spec 6.5, "Said about one move", after "At move N". */
const SAID: Record<string, string | null> = {
  N01: "At move 9 the better move attacked their queen.",
  N02: "At move 6 your bishop was attacked. The better move took it out of danger.",
  N03: null,
  N04: "At move 22 your pawn was attacked. The better move protected it.",
  N05: "At move 24 you were ahead. The better move offered a trade.",
  N06: "At move 12 the better move brought out a knight.",
  N07: "At move 28 they had a dangerous check coming. The better move stopped it.",
  N08: "At move 5 your knight was attacked. The better move protected it.",
  N09: "At move 18 the better move attacked their bishop.",
  N10: "At move 8 the better move castled.",
  N11: "At move 4 you could win a knight.",
  N12: null,
  N13: "At move 27 they had a dangerous check coming. The better move stopped it.",
  N14: null,
  N15: "At move 32 you were ahead. The better move offered a trade.",
};

/** The `careful_when_winning` slips left after M2-10, by hand. */
const CAREFUL = [
  ...["missed-rook-skewer:55", "rapid-03:52"],
  ...["rapid-08:33", "rapid-08:35", "rapid-08:37"],
];

const keyOf = (e: { game: string | null; ply: number }) => `${e.game}:${e.ply}`;

/** The SAN of a legal move; throws on an illegal one. */
function sanOf(pos: Chess, uci: string): string {
  const move = parseUci(uci);
  if (!move || !pos.isLegal(move)) throw new Error(`Illegal ${uci} in ${makeFen(pos.toSetup())}`);
  return makeSan(pos, move);
}

function material(pos: Chess, color: Color): number {
  let total = 0;
  for (const [, p] of pos.board) total += p.color === color ? PIECE_VALUES[p.role] : 0;
  return total;
}

let fresh: { examples: Example[]; slips: Record<Habit, FoundSlip[]> };
beforeAll(async () => {
  fresh = await withAnalysedGames((db) => ({
    examples: collectExamples(db),
    slips: findSlips(db),
  }));
}, 60_000);

describe("M2-04 AC1: the second set", () => {
  it("has at most 15 examples, numbered N01, N02, ... without a gap", () => {
    expect(examples.length).toBeLessThanOrEqual(15);
    expect(examples.map((e) => e.id)).toEqual(Object.keys(SAID));
  });

  it("has every careful_when_winning slip and every idea the fixture games have", () => {
    const real = examples.filter((e) => e.kind === "slip");
    const careful = real.filter((e) => e.habit === "careful_when_winning").map(keyOf);
    expect(careful.sort()).toEqual(CAREFUL);
    expect(fresh.slips.careful_when_winning.map(keyOf)).toEqual(CAREFUL);
    const all = HABITS.flatMap((h) => fresh.slips[h]).flatMap((s) => s.idea?.idea ?? []);
    expect(new Set(real.flatMap((e) => e.idea ?? []))).toEqual(new Set(all));
  });

  it("has every idea but mate, which speaks for itself", () => {
    expect(IDEAS.filter((idea) => !examples.some((e) => e.idea === idea))).toEqual(["mate"]);
  });

  it("shows no position twice, and only made-up ones have no game", () => {
    expect(new Set(examples.map((e) => e.fenBefore)).size).toBe(examples.length);
    for (const e of examples) expect(e.game === null).toBe(e.kind === "made_up");
    expect(examples.filter((e) => e.kind === "made_up")).toHaveLength(MADE_UP.length);
  });

  it("the coach says the sentence of spec 6.5, and the habit's rule", () => {
    for (const e of examples) {
      expect([e.id, e.ideaSentence]).toEqual([e.id, SAID[e.id]]);
      expect(e.rule).toBe(RULES[e.habit]);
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

  it("every move can be played", () => {
    for (const e of examples) {
      const pos = position(e.fenBefore);
      expect(pos.turn).toBe(e.color);
      expect(sanOf(pos, e.uci)).toBe(e.san);
      expect(sanOf(pos, e.bestUci)).toBe(e.bestSan);
      expect(e.bestUci).not.toBe(e.uci);
      if (e.replyUci) expect(sanOf(play(pos, e.uci), e.replyUci)).toBe(e.replySan);
    }
  });

  it("made-up examples have the idea they say, and are slips as far as the board shows", () => {
    const made = examples.filter((e) => e.kind === "made_up");
    for (const e of made) {
      expect(missedIdea(e.fenBefore, e.uci, e.bestUci, e.replyUci)?.idea).toBe(e.idea);
      expect(e.replySan).toMatch(/[x+#]/);
      const pos = position(e.fenBefore);
      const lead = material(pos, e.color) - material(pos, e.color === "white" ? "black" : "white");
      if (e.habit === "careful_when_winning") expect(lead).toBeGreaterThanOrEqual(AHEAD_MIN);
      else expect(e.habit).toBe("look_at_reply");
    }
  });

  it("a sentence that names a piece on a square, or checkmate, is true on the board", () => {
    let checked = 0;
    for (const e of examples) {
      const pos = play(position(e.fenBefore), e.uci);
      for (const [, role, name = ""] of e.what.matchAll(/take your (\w+) on ([a-h][1-8])/g)) {
        expect(pos.board.get(square(name))).toMatchObject({ role, color: e.color });
        checked++;
      }
      if (e.replySan?.endsWith("#")) {
        expect(e.what).toContain("checkmate");
        expect(play(pos, e.replyUci ?? "").isCheckmate()).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(8);
  });

  it("in the rook trade example, every answer to the check is met by mate", () => {
    const e = examples.find((x) => x.id === "N05");
    const inCheck = play(play(position(e?.fenBefore ?? ""), e?.uci ?? ""), e?.replyUci ?? "");
    const answers = [...inCheck.allDests()].flatMap(([from, to]) => [...to].map((t) => [from, t]));
    expect(answers).toEqual([[square("f3"), square("e1")]]);
    expect(play(play(inCheck, "f3e1"), "d1e1").isCheckmate()).toBe(true);
  });
});

/** What a reader can see: no styles, script, drawings or tags. */
const visibleIn = (html: string) =>
  html
    .replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"');
const count = (text: string, part: string | RegExp) => text.split(part).length - 1;

describe.each([
  { name: "first page", html: firstPage, json: firstData, ids: first.map((e) => e.id) },
  { name: "second page", html: page, json: data, ids: examples.map((e) => e.id) },
])("M2-04 AC2: the $name", ({ html, json, ids }) => {
  const visible = visibleIn(html);

  it("asks one question per example, with three answers", () => {
    expect(count(visible, "Is this fair advice?")).toBe(ids.length + 1); // and the title
    expect(count(visible.replace("Would this help you?", ""), "?")).toBe(ids.length + 1);
    const sections = html.split('<section class="card example"').slice(1);
    expect(sections).toHaveLength(ids.length);
    sections.forEach((section, i) => {
      const answers = [...section.matchAll(/<button type="button" class="answer" [^>]*>([^<]+)/g)];
      expect(answers.map((a) => a[1])).toEqual(["Yes", "No", "Not sure"]);
      expect(section).toContain(`data-id="${ids[i]}"`);
      expect(section).toContain(`Example ${i + 1} of ${ids.length}`);
      expect(section).toMatch(
        /<svg class="board"[^>]* role="img" aria-label="Chess board[^"]{80,}"/,
      );
    });
  });

  it("needs no network: nothing is loaded and nothing is sent", () => {
    expect(html).not.toMatch(/https?:|\/\/[a-z]|@import|url\(|<link|<img|<iframe/i);
    expect(html).not.toMatch(/\bsrc=|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|import\(/);
    for (const [, target] of html.matchAll(/href="([^"]*)"/g)) {
      expect(target).toMatch(/^#/);
      expect(html).toContain(`id="${target?.slice(1)}"`);
    }
    expect(html).not.toMatch(/\b(alert|confirm|prompt)\(/);
  });

  it("shows no percentages, habit ids, engine words or games", () => {
    expect(visible).not.toContain("%");
    expect(visible).not.toMatch(/refutation|centipawn|engine|blunder|win chance/i);
    for (const id of [...HABITS, "slow_down"]) expect(html).not.toContain(id);
    expect(html).not.toMatch(/rapid-|missed-rook|made-up-|look.?alike/);
  });

  it("holds no names, ratings or links (spec 4)", () => {
    for (const text of [json, html]) {
      expect(text).not.toMatch(/chess\.com|lichess\.org|username|rating|\bfixture:/i);
    }
    expect(checkFile("evals/examples.json", json)).toEqual([]);
  });
});

describe("M2-04 AC2: the second page's own rules", () => {
  it("shows the idea first and the rule under it, or the rule alone", () => {
    const sections = page.split('<section class="card example"').slice(1).map(visibleIn);
    sections.forEach((section, i) => {
      const { ideaSentence, rule } = examples[i] as Example;
      const text = section.replace(/\s+/g, " ");
      const said = ideaSentence ? `${ideaSentence} The general rule: ${rule}` : rule;
      expect(text).toContain(`The coach would say: ${said} Is this fair advice?`);
    });
  });

  it("says which examples are made up", () => {
    const made = examples.filter((e) => e.kind === "made_up").length;
    expect(count(visibleIn(page), "Made up, not from your games")).toBe(made);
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

  it("is what the generator makes, byte for byte, on two runs", async () => {
    const again = await withAnalysedGames(collectExamples);
    for (const run of [fresh.examples, again]) {
      expect(dataText(run) === data).toBe(true);
      expect(renderReviewPage(run) === page).toBe(true);
    }
  }, 60_000);
});

describe("M2-04 AC3: the answers to the first set", () => {
  const text = read("evals/golden/habits.jsonl");
  const answers = text
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));

  it("has the owner's 27 answers: E01 to E27, 15 yes and 12 no", () => {
    expect(answers.map((a) => a.id)).toEqual(first.slice(0, 27).map((e) => e.id));
    const no = answers.filter((a) => a.answer === "no").map((a) => Number(a.id.slice(1)));
    expect(no).toEqual([5, 7, 11, 12, 14, 15, 18, 20, 21, 24, 25, 26]);
    expect(answers.filter((a) => a.answer === "yes")).toHaveLength(27 - no.length);
  });

  it("holds positions, moves and answers only, the same as on the page", () => {
    answers.forEach((a, i) => {
      const e = first[i] as OldExample;
      const { answer, counts, ...rest } = a;
      const { id, habit, kind, fenBefore: fen, uci: move, bestUci: best } = e;
      expect(rest).toEqual({ id, habit, kind, fen, move, best });
      expect([answer, counts]).toEqual([expect.stringMatching(/^(yes|no)$/), expect.any(Boolean)]);
    });
    expect(checkFile("evals/golden/habits.jsonl", text)).toEqual([]);
  });

  it("an answer counts only while its slip and what the coach says are unchanged", () => {
    answers.forEach((a, i) => {
      const e = first[i] as OldExample;
      const habit = HABITS.find((h) => h === e.habit);
      const slip = habit && fresh.slips[habit].find((s) => keyOf(s) === keyOf(e));
      const same = habit && slip?.idea === null && e.coach === RULES[habit];
      expect([a.id, a.counts]).toEqual([a.id, same === true && e.kind === "slip"]);
    });
    // By hand: three clocks, four replies and one early move whose better move has no idea.
    const counted = answers.filter((a) => a.counts).map((a) => a.id);
    expect(counted).toEqual(["E03", "E04", "E06", "E09", "E10", "E19", "E23", "E27"]);
  });
});
