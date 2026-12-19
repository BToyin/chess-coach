/**
 * `pnpm evidence <task>` (spec 8.6, M0-06 AC5). Runs each line of
 * `docs/evidence/<task>/commands.txt` against the fixture database and writes the output to
 * `docs/evidence/<task>/NN-<slug>.txt`. Each file starts with the command and the commit SHA.
 *
 * The fixture database: a temporary HOME with `.chess-coach/coach.db` (the default database
 * path), migrated and loaded with every game in `test/fixtures/games/`. So commands see the
 * fixture games, never the owner's real data.
 *
 * A `coach` command on PATH runs the CLI from source, so commands are written as the owner
 * types them (`coach report --last`). In commands.txt, blank lines and lines starting with
 * `#` are skipped.
 *
 * The home also holds a valid `config.json` (M1-00 AC5) for the fixture player `Me`, whose
 * engine is `bin/stockfish`: a shim that runs the replay engine (M1-04) over the recorded
 * Stockfish output in `test/fixtures/engine/` (M1-08). So `coach analyze` runs end to end
 * through the real UCI client without Stockfish or network.
 */

import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Config, DEFAULT_TIME_CLASSES } from "../src/core/index.ts";
import { migrate, openDatabase } from "../src/db/index.ts";
import { loadFixtures } from "../test/helpers/load-fixtures.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
const GAMES = join(ROOT, "test/fixtures/games");
const REPLAY_ENGINE = join(ROOT, "test/tools/replay-engine.ts");
const RECORDINGS = join(ROOT, "test/fixtures/engine");

/** The fixture home's config (`Config`, spec 5): the fixture player, rapid, no LLM. */
export function fixtureConfig(home: string): Config {
  return {
    username: "Me",
    timeClasses: [...DEFAULT_TIME_CLASSES],
    engine: { path: join(home, "bin", "stockfish") },
    dbPath: join(home, ".chess-coach", "coach.db"),
    llm: { enabled: false, model: "", effort: "", pricing: { inputPerMTok: 0, outputPerMTok: 0 } },
  };
}

function writeShim(path: string, script: string, args: readonly string[]): void {
  const quoted = [script, ...args].map((a) => `"${a}"`).join(" ");
  writeFileSync(path, `#!/bin/sh\nexec "${process.execPath}" ${quoted} "$@"\n`);
  chmodSync(path, 0o755);
}

export interface Transcript {
  /** File name, e.g. "01-pnpm-s-coach-help.txt". */
  file: string;
  command: string;
  exitCode: number;
  /** Combined stdout and stderr. */
  output: string;
}

export function evidenceDir(task: string): string {
  if (!/^M\d+-[A-Z0-9-]+$/i.test(task)) throw new Error(`Not a task id: ${task}`);
  return join(ROOT, "docs/evidence", task);
}

export function readCommands(task: string): string[] {
  return readFileSync(join(evidenceDir(task), "commands.txt"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

function slug(command: string): string {
  return command
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
}

/**
 * A HOME whose default database holds the fixture games, with `bin/coach` running the CLI
 * from source. The caller removes it.
 */
export function makeFixtureHome(): string {
  const home = mkdtempSync(join(tmpdir(), "coach-evidence-"));
  mkdirSync(join(home, ".chess-coach"));
  mkdirSync(join(home, "bin"));
  writeShim(join(home, "bin", "coach"), join(ROOT, "src/cli/index.ts"), []);
  writeShim(join(home, "bin", "stockfish"), REPLAY_ENGINE, [RECORDINGS]);
  writeFileSync(
    join(home, ".chess-coach", "config.json"),
    `${JSON.stringify(fixtureConfig(home), null, 2)}\n`,
  );
  const db = openDatabase(join(home, ".chess-coach", "coach.db"));
  try {
    migrate(db);
    const files = readdirSync(GAMES)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => join(GAMES, f));
    loadFixtures(db, files);
  } finally {
    db.close();
  }
  return home;
}

/** Runs the task's commands in a fresh fixture home and returns their transcripts. */
export function runCommands(task: string): Transcript[] {
  const home = makeFixtureHome();
  try {
    return readCommands(task).map((command, index) => {
      const result = spawnSync("sh", ["-c", `${command} 2>&1`], {
        cwd: ROOT,
        encoding: "utf8",
        env: {
          ...process.env,
          HOME: home,
          PATH: `${join(home, "bin")}:${process.env.PATH ?? ""}`,
          NO_COLOR: "1",
          FORCE_COLOR: "0",
        },
        timeout: 120_000,
      });
      return {
        file: `${String(index + 1).padStart(2, "0")}-${slug(command)}.txt`,
        command,
        exitCode: result.status ?? -1,
        output: result.stdout ?? "",
      };
    });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

/** The commit the evidence was generated from; `-dirty` when the working tree had changes. */
export function currentSha(): string {
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const dirty = execFileSync("git", ["status", "--porcelain", "--", ".", ":!docs/evidence"], {
    cwd: ROOT,
    encoding: "utf8",
  }).trim();
  return dirty ? `${sha}-dirty` : sha;
}

export const HEADER_LINES = 3;

export function render(transcript: Transcript, sha: string): string {
  return `$ ${transcript.command}\n# commit: ${sha}\n# exit code: ${transcript.exitCode}\n\n${transcript.output}`;
}

/** Splits a written file into its header fields and body, for the snapshot test. */
export function parse(text: string): {
  command: string;
  sha: string;
  exitCode: number;
  output: string;
} {
  const [commandLine = "", shaLine = "", exitLine = "", blank, ...rest] = text.split("\n");
  if (!commandLine.startsWith("$ ") || blank !== "") throw new Error("Not an evidence file");
  return {
    command: commandLine.slice(2),
    sha: shaLine.replace("# commit: ", ""),
    exitCode: Number(exitLine.replace("# exit code: ", "")),
    output: rest.join("\n"),
  };
}

export function writeEvidence(task: string): string[] {
  const dir = evidenceDir(task);
  const sha = currentSha();
  for (const old of readdirSync(dir).filter((f) => /^\d\d-.*\.txt$/.test(f))) {
    rmSync(join(dir, old));
  }
  return runCommands(task).map((transcript) => {
    writeFileSync(join(dir, transcript.file), render(transcript, sha));
    return join(dir, transcript.file);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const task = process.argv[2];
  if (!task) {
    console.error("Usage: pnpm evidence <task>, e.g. pnpm evidence M1-07");
    process.exit(2);
  }
  for (const path of writeEvidence(task)) console.log(path);
}
