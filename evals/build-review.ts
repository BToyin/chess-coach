/**
 * Writes the review of the opening ideas (M2-13): `node evals/build-review.ts`. It never overwrites
 * a file. While the owner hasn't answered, delete the two files first to build them again; after
 * that they are kept as they were read, like those of the third review (M2-11).
 */

import { writeFileSync } from "node:fs";
import { withAnalysedGames } from "./examples.ts";
import { collectOpeningExamples } from "./openings.ts";
import { OPENINGS_PAGE, type PageExample, renderReviewPage } from "./page.ts";

/** The third review, answered. */
export const DATA_FILE = new URL("./examples-3.json", import.meta.url);
export const PAGE_FILE = new URL("./review-3.html", import.meta.url);
export const OPENINGS_DATA_FILE = new URL("./examples-openings.json", import.meta.url);
export const OPENINGS_PAGE_FILE = new URL("./review-openings.html", import.meta.url);

export const dataText = (examples: readonly PageExample[]) =>
  `${JSON.stringify(examples, null, 2)}\n`;

if (import.meta.main) {
  const examples = await withAnalysedGames(collectOpeningExamples);
  writeFileSync(OPENINGS_DATA_FILE, dataText(examples), { flag: "wx" });
  writeFileSync(OPENINGS_PAGE_FILE, renderReviewPage(examples, OPENINGS_PAGE), { flag: "wx" });
  process.stdout.write(`${examples.length} examples written.\n`);
}
