/**
 * Writes the second example review (M2-04): `node evals/build-review.ts`. The same fixtures and
 * rules always give the same bytes, and a test fails if the committed files differ.
 */

import { writeFileSync } from "node:fs";
import { collectExamples, type Example, withAnalysedGames } from "./examples.ts";
import { renderReviewPage } from "./page.ts";

export const DATA_FILE = new URL("./examples-2.json", import.meta.url);
export const PAGE_FILE = new URL("../docs/evidence/M2-04/review-2.html", import.meta.url);

export const dataText = (examples: readonly Example[]) => `${JSON.stringify(examples, null, 2)}\n`;

if (import.meta.main) {
  const examples = await withAnalysedGames(collectExamples);
  writeFileSync(DATA_FILE, dataText(examples));
  writeFileSync(PAGE_FILE, renderReviewPage(examples));
  process.stdout.write(`${examples.length} examples written.\n`);
}
