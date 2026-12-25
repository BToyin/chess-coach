/**
 * Shared set-up for the M1-13 acceptance tests: the board page as the CLI writes it for the
 * fixture database, and the page data read back from the JSON the page embeds.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import type { BoardPageData } from "../../../src/report/index.ts";

export const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const EVIDENCE_PAGE = join(ROOT, "docs/evidence/M1-13/last-game.html");

/** Runs a shell command in a fixture home, with `coach` on PATH, as `pnpm evidence` does. */
function run(home: string, command: string): { status: number | null; output: string } {
  const result = spawnSync("sh", ["-c", `${command} 2>&1`], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: home,
      PATH: `${join(home, "bin")}:${process.env.PATH ?? ""}`,
      NO_COLOR: "1",
      TZ: "UTC",
    },
    timeout: 120_000,
  });
  return { status: result.status, output: result.stdout };
}

/**
 * The page `coach report --last --board --no-open` writes for the fixture database after
 * `coach analyze`, run as the owner runs it (a Node process, not the test runner), with the
 * report's printed output.
 */
export function fixturePage(): { html: string; output: string; status: number | null } {
  const home = makeFixtureHome();
  try {
    const analyse = run(home, "coach analyze --no-sync");
    if (analyse.status !== 0) throw new Error(`coach analyze failed:\n${analyse.output}`);
    const report = run(home, "coach report --last --board --no-open");
    const page = join(home, ".chess-coach", "reports", "last-game.html");
    if (!existsSync(page)) throw new Error(`No page written:\n${report.output}`);
    return { html: readFileSync(page, "utf8"), ...report };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

/** The data the page embeds as JSON (`<script type="application/json" id="page-data">`). */
export function embeddedData(html: string): BoardPageData {
  const match = /<script type="application\/json" id="page-data">([^<]*)<\/script>/.exec(html);
  if (!match?.[1]) throw new Error("The page embeds no data");
  return JSON.parse(match[1]) as BoardPageData;
}

/** A FEN's piece placement as the page's 64-character board: a1 to h8, "." for empty. */
export function placement(fen: string): string {
  const ranks = (fen.split(" ")[0] ?? "").split("/").reverse();
  return ranks.map((rank) => rank.replace(/\d/g, (n) => ".".repeat(Number(n)))).join("");
}

/** A square name as the page numbers squares: a1 = 0, h8 = 63. */
export function square(name: string): number {
  return name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;
}
