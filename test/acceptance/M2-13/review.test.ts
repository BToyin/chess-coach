/**
 * M2-13 AC8: the page where the owner judges the opening ideas. Until the answers are in, it must be
 * what today's code makes and say today's sentences. After that, keep the files as they were read
 * and check their hash instead, as in `M2-04/review.test.ts`.
 */

import { readFileSync } from "node:fs";
import { makeSan } from "chessops/san";
import { parseUci } from "chessops/util";
import { beforeAll, describe, expect, it } from "vitest";
import { dataText, OPENINGS_DATA_FILE, OPENINGS_PAGE_FILE } from "../../../evals/build-review.ts";
import { withAnalysedGames } from "../../../evals/examples.ts";
import {
  collectOpeningExamples,
  MADE_UP_OPENINGS,
  type OpeningExample,
} from "../../../evals/openings.ts";
import { OPENINGS_PAGE, renderReviewPage } from "../../../evals/page.ts";
import { position } from "../../../evals/words.ts";
import { HABIT_COST_MIN } from "../../../src/core/index.ts";
import { checkFile } from "../../privacy/privacy.ts";

const data = readFileSync(OPENINGS_DATA_FILE, "utf8");
const page = readFileSync(OPENINGS_PAGE_FILE, "utf8");
const examples: OpeningExample[] = JSON.parse(data);

let fresh: OpeningExample[];
beforeAll(async () => {
  fresh = await withAnalysedGames(collectOpeningExamples);
}, 60_000);

/** By hand from spec 6.5: the game (null: made up), the move played, the better one, the words. */
const WANT: [game: string | null, played: string, best: string, says: string][] = [
  [
    "rapid-06",
    "a3",
    "Nd5",
    "You played the Italian. At move 9 the typical idea was Nd5: jump into the centre and attack their queen.",
  ],
  [
    "rapid-03",
    "Nfd7",
    "Ng4",
    "You played the Pirc. At move 5 the typical idea was ...Ng4: attack the pawn on e5.",
  ],
  [
    null,
    "h3",
    "d4",
    "You played the Italian. At move 5 the typical idea was d4: open the centre. You can do this before you castle.",
  ],
  [
    "rapid-09",
    "Ng4",
    "b5",
    "You played the Pirc. At move 10 the typical idea was ...b5: chase their bishop and gain space.",
  ],
  [
    null,
    "c3",
    "Ng5",
    "You played the Italian. At move 4 the typical idea was Ng5: aim at f7 together with your bishop.",
  ],
  [
    null,
    "Be6",
    "e5",
    "You played the Pirc. At move 6 the typical idea was ...e5: fight back in the centre with a pawn.",
  ],
  [
    null,
    "d4",
    "c3",
    "You played the Italian. At move 5 the typical idea was c3: prepare d4, so that a pawn can take back in the centre.",
  ],
  [
    null,
    "Re1",
    "e5",
    "You played the Italian. At move 6 the typical idea was e5: chase their knight away with the pawn.",
  ],
  [
    null,
    "e6",
    "Bg4",
    "You played the Pirc. At move 6 the typical idea was ...Bg4: pin the knight, which guards their centre.",
  ],
  ["rapid-08", "d4", "d4", "You played the Italian, with a typical idea at move 4: d4."],
];

/** What a reader can see, on one line. */
const visible = (html: string) =>
  html
    .replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\s+/g, " ");
const sections = page.split('<section class="card example"').slice(1);

describe("M2-13 AC8: the review of the opening ideas", () => {
  it("the page and its data are what the generator makes today", () => {
    expect(data).toBe(dataText(fresh));
    expect(page).toBe(renderReviewPage(fresh, OPENINGS_PAGE));
  });

  it("O01 to O10: the moves and the sentences worked out by hand", () => {
    expect(examples.map((e) => e.id)).toEqual(
      WANT.map((_, i) => `O${String(i + 1).padStart(2, "0")}`),
    );
    expect(examples.map((e) => [e.game, e.san, e.bestSan, e.says])).toEqual(WANT);
  });

  it("the moves can be played, and every made-up move cost enough to be named", () => {
    for (const e of examples) {
      const pos = position(e.fenBefore);
      expect(pos.turn).toBe(e.color);
      const san = (uci: string) => makeSan(pos, parseUci(uci) ?? { from: 0, to: 0 });
      expect([san(e.uci), san(e.bestUci)]).toEqual([e.san, e.bestSan]);
    }
    for (const { win } of Object.values(MADE_UP_OPENINGS))
      expect(win[0] - win[1]).toBeGreaterThanOrEqual(HABIT_COST_MIN);
  });

  it("shows the opening, exactly what the coach says, the question and three answers", () => {
    expect(visible(page)).toContain("Are these the ideas you want?");
    expect(visible(page)).not.toContain("general rule");
    expect(sections).toHaveLength(examples.length);
    examples.forEach((e, i) => {
      const section = sections[i] ?? "";
      const made = e.game === null ? "Made up, not from your games" : "From one of your games";
      expect(visible(section)).toContain(`${e.id} · ${made} Example ${i + 1} of 10`);
      expect(visible(section)).toContain(
        `The opening ${e.what} The coach would say: ${e.says} Is this useful and right for your opening? Yes No Not sure`,
      );
      expect(e.what).toContain(e.color === "white" ? "This is the Italian" : "This is the Pirc");
    });
  });

  it("two arrows, red for the move played, or one green arrow for a good move", () => {
    const arrows = sections.map((s) => s.match(/arrow-(played|best|opponent)(?=" points)/g));
    expect(arrows).toEqual([
      ...Array.from({ length: 9 }, () => ["arrow-best", "arrow-played"]),
      ["arrow-best"],
    ]);
    expect(visible(sections[9] ?? "")).not.toContain("Red:");
  });

  it("needs no network, keeps its own answers and holds no names or games", () => {
    expect(page).not.toMatch(/https?:|@import|url\(|<link|<img|\bsrc=|fetch\(|import\(/);
    expect(page).toContain('"chess-coach:opening-ideas-review"');
    expect(page).not.toMatch(/example-review-3|rapid-|%<|centipawn|engine/);
    expect(checkFile("evals/examples-openings.json", data)).toEqual([]);
    expect(checkFile("evals/review-openings.html", page)).toEqual([]);
  });
});
