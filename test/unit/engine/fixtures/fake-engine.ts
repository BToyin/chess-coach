/**
 * A scripted UCI engine for the failure tests (M1-04 AC1, AC4–AC6).
 *
 *   node fake-engine.ts <state-dir> <mode>
 *
 * Every start and every command received is appended to `<state-dir>/events.log` as
 * `<pid> start` / `<pid> < <command>`. Modes:
 * - `ok`: answers every search with one fixed line and `bestmove e2e4`.
 * - `hang`: never answers `go`.
 * - `hang-once`: the first process started in the state dir never answers `go`; later ones are `ok`.
 * - `silent`: never answers anything (hangs at start-up).
 * - `exit-on-go`: exits with code 1 when it receives `go`.
 */

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

const [stateDir = ".", mode = "ok"] = process.argv.slice(2);
const log = join(stateDir, "events.log");
const earlierStarts = existsSync(log)
  ? readFileSync(log, "utf8")
      .split("\n")
      .filter((l) => l.endsWith(" start")).length
  : 0;
appendFileSync(log, `${process.pid} start\n`);
const hangs = mode === "hang" || (mode === "hang-once" && earlierStarts === 0);

const input = createInterface({ input: process.stdin });
input.on("line", (command) => {
  appendFileSync(log, `${process.pid} < ${command}\n`);
  if (mode === "silent") return;
  const [name] = command.trim().split(/\s+/);
  if (name === "uci") process.stdout.write("id name Fake Engine 1\nuciok\n");
  else if (name === "isready") process.stdout.write("readyok\n");
  else if (name === "quit") input.close();
  else if (name === "go") {
    if (mode === "exit-on-go") process.exit(1);
    if (hangs) return;
    const nodes = /nodes (\d+)/.exec(command)?.[1] ?? "0";
    process.stdout.write(
      `info depth 1 multipv 1 score cp 13 nodes ${nodes} pv e2e4 e7e5\nbestmove e2e4 ponder e7e5\n`,
    );
  }
});
input.on("close", () => process.stdin.destroy());
