/**
 * M2-04 AC1 and AC2, M2-11 AC9: the examples the owner judges and the pages that show them. The answers and
 * `pnpm eval:habits` (AC3 to AC5) are in `eval.test.ts`.
 *
 * The three sets (E01 to E40, N01 to N13, P01 to P11) are kept as the owner saw them: the rules and
 * sentences changed after the answers (D26, M2-11), so they can't be built again.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { makeSan } from "chessops/san";
import { parseUci } from "chessops/util";
import { beforeAll, describe, expect, it } from "vitest";
import { DATA_FILE, PAGE_FILE } from "../../../evals/build-review.ts";
import {
  collectExamples,
  type Example,
  type FoundSlip,
  findSlips,
  withAnalysedGames,
} from "../../../evals/examples.ts";
import { MADE_UP } from "../../../evals/made-up.ts";
import { DARK } from "../../../evals/page.ts";
import { play, position, square } from "../../../evals/words.ts";
import { HABITS, type Habit } from "../../../src/core/index.ts";
import { contrast, PALETTE } from "../../../src/report/board-page/index.ts";
import { readFixture } from "../../helpers/load-fixtures.ts";
import { checkFile } from "../../privacy/privacy.ts";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

/** An example of the first two sets, as far as these tests need it. */
interface OldExample {
  id: string;
  habit: string;
  kind: "slip" | "look_alike" | "made_up";
  game: string | null;
  ply: number;
  fenBefore: string;
  uci: string;
  bestUci: string | null;
}
const firstData = read("evals/examples.json");
const firstPage = read("docs/evidence/M2-04/review.html");
const first: OldExample[] = JSON.parse(firstData);
const secondData = read("evals/examples-2.json");
const secondPage = read("docs/evidence/M2-04/review-2.html");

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
    "Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home. If so, bring it out or castle.",
};

/** What the coach said when the owner read it, by hand. P01, P03, P08 and P10 changed after that. */
const SAID: Record<string, string> = {
  P01: "At move 17 you missed their knight check.",
  P02: "At move 8 the better move was to castle.",
  P03: "At move 9 you missed that their bishop could take your knight. The better move attacked their queen.",
  P04: "At move 6 you left a bishop they could win for a pawn. Your bishop was attacked. The better move took it out of danger.",
  P05: "At move 11 you allowed checkmate by their knight.",
  P06: "At move 12 the better move brought out a knight.",
  P07: "At move 22 you allowed checkmate by their queen. They were already threatening it. The better move stopped it.",
  P08: "At move 56 you missed their rook check.",
  P09: "At move 5 you left a knight that could be taken for free. Your knight was attacked. The better move protected it.",
  P10: "At move 28 you missed their bishop check. They were already threatening it. The better move stopped it.",
  P11: "At move 13 the better move brought out a knight.",
};

/** The `careful_when_winning` slips, whose sentences M2-11 didn't change. */
const CAREFUL = ["missed-rook-skewer:55", "rapid-08:35"];
/** The `develop_first` slips left after M2-11, by hand. rapid-01 is stored twice but shown once. */
const DEVELOP = ["rapid-01:15", "rapid-07:24", "rapid-07:26"];

const keyOf = (e: { game: string | null; ply: number }) => `${e.game}:${e.ply}`;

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

describe("M2-04 AC1, M2-11 AC9: the answered sets", () => {
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");

  it("the pages are kept as the owner saw them", () => {
    // `eval.test.ts` checks the data files the same way.
    expect(hash(firstPage)).toBe(
      "c706e8b7aef2a7f8003be369cb51120463971093533dd1b7ec57460e03b4b06e",
    );
    expect(hash(secondPage)).toBe(
      "110fcb2363349c3de3b3d6336836d95736da040370fc52552a26c9e5d30d04e9",
    );
    expect(hash(page)).toBe("318ef8f08a1088a91426eeedcc1d89f6ed0ab7f74baa1abbbfc975e0254ccf71");
  });
});

describe("M2-11 AC9: the third set", () => {
  it("has at most 15 examples, numbered P01, P02, ... without a gap", () => {
    expect(examples.length).toBeLessThanOrEqual(15);
    expect(examples.map((e) => e.id)).toEqual(Object.keys(SAID));
  });

  it("shows no careful_when_winning, whose answers still count, and every develop_first slip", () => {
    expect(fresh.slips.careful_when_winning.map(keyOf)).toEqual(CAREFUL);
    expect(examples.map((e) => e.habit)).not.toContain("careful_when_winning");
    expect(fresh.slips.develop_first.map(keyOf)).toEqual(DEVELOP);
    const shown = examples.filter((e) => e.habit === "develop_first").map(keyOf);
    expect(shown.sort()).toEqual(DEVELOP);
  });

  it("has every kind of sentence about their reply", () => {
    const said = examples.filter((e) => e.habit === "look_at_reply").map((e) => e.says ?? "");
    for (const part of [
      /missed their \w+ check\.$/,
      /missed their \w+ check\. They were already threatening it\./,
      /missed that their \w+ could take your \w+\./,
      /allowed checkmate by their \w+\.$/,
      /allowed checkmate by their \w+\. They were already threatening it\./,
      /could be taken for free\./,
      /they could win for a \w+\./,
    ])
      expect(said.filter((sentence) => part.test(sentence))).not.toEqual([]);
  });

  it("shows no position twice, and only made-up ones have no game", () => {
    expect(new Set(examples.map((e) => e.fenBefore)).size).toBe(examples.length);
    for (const e of examples) expect(e.game === null).toBe(e.kind === "made_up");
    expect(examples.filter((e) => e.kind === "made_up")).toHaveLength(MADE_UP.length);
  });

  it("the coach says the sentence worked out by hand, and the habit's rule", () => {
    for (const e of examples) {
      expect([e.id, e.says]).toEqual([e.id, SAID[e.id]]);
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
    expect(checked).toBeGreaterThanOrEqual(6);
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
  {
    name: "second page",
    html: secondPage,
    json: secondData,
    ids: (JSON.parse(secondData) as OldExample[]).map((e) => e.id),
  },
  { name: "third page", html: page, json: data, ids: examples.map((e) => e.id) },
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

describe("M2-11 AC9: the third page's own rules", () => {
  it("shows what is said about the move first and the rule under it, or the rule alone", () => {
    const sections = page.split('<section class="card example"').slice(1).map(visibleIn);
    sections.forEach((section, i) => {
      const { says, rule } = examples[i] as Example;
      const text = section.replace(/\s+/g, " ");
      const said = says ? `${says} The general rule: ${rule}` : rule;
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

  it("since the answers only the sentences of P01, P03, P08 and P10 changed", () => {
    const now: Record<string, string> = {
      P01: "At move 17 you missed their knight check. It could cost you your queen.",
      P03: "At move 9 the better move attacked their queen.",
      P08: "At move 56 you missed their rook check. It could cost you your rook.",
      P10: "At move 28 you missed their bishop check. It could cost you your rook. They were already threatening it. The better move stopped it.",
    };
    expect(fresh.examples).toEqual(examples.map((e) => ({ ...e, says: now[e.id] ?? e.says })));
  });
});
