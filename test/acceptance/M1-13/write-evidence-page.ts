/**
 * Writes `docs/evidence/M1-13/last-game.html`: the board page `coach report --last --board` writes for
 * the fixture database. Run it after changing the page:
 *
 *   node test/acceptance/M1-13/write-evidence-page.ts
 *
 * The test "the committed evidence page is the page the CLI writes, byte for byte" fails if
 * the committed file differs from a fresh one, so it can't drift.
 */

import { writeFileSync } from "node:fs";
import { EVIDENCE_PAGE, fixturePage } from "./helpers.ts";

writeFileSync(EVIDENCE_PAGE, fixturePage().html);
process.stdout.write(`${EVIDENCE_PAGE}\n`);
