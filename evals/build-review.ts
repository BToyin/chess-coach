/**
 * Wrote the third example review (M2-11): `node evals/build-review.ts`. The owner has answered it,
 * so its files are kept as they were read, and this never overwrites a file. A next set needs new
 * file names here.
 */

import { writeFileSync } from "node:fs";
import { collectExamples, type Example, withAnalysedGames } from "./examples.ts";
import { renderReviewPage } from "./page.ts";

export const DATA_FILE = new URL("./examples-3.json", import.meta.url);
export const PAGE_FILE = new URL("./review-3.html", import.meta.url);

export const dataText = (examples: readonly Example[]) => `${JSON.stringify(examples, null, 2)}\n`;

if (import.meta.main) {
  const examples = await withAnalysedGames(collectExamples);
  writeFileSync(DATA_FILE, dataText(examples), { flag: "wx" });
  writeFileSync(PAGE_FILE, renderReviewPage(examples), { flag: "wx" });
  process.stdout.write(`${examples.length} examples written.\n`);
}
