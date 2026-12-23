/**
 * M1-19 AC6 to AC10: tests and evidence stay offline, the CLI downloads by default and skips it
 * with --no-sync, coach sync is unchanged, and the docs describe the download.
 */

import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { commandDeps, runAnalyze } from "../../../src/cli/commands/analyze.ts";
import { buildProgram } from "../../../src/cli/program.ts";
import { fakeChessCom, LIST_URL, tempHome } from "../M1-02/helpers.ts";
import { ROOT } from "../M1-13/helpers.ts";
import { analyzeDeps, archive } from "./helpers.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A global `fetch` that records each call and fails, so a test sees any request made. */
function noNetwork() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    calls.push(String(input));
    throw new TypeError("no network in tests");
  });
  return calls;
}

describe("M1-19 AC6: tests stay offline", () => {
  it("runAnalyze without the download makes no request and prints nothing about chess.com", async () => {
    const calls = noNetwork();
    const home = makeFixtureHome();
    try {
      const run = analyzeDeps(home, globalThis.fetch, { download: false });
      expect(run.deps.download).toBeUndefined();
      const counts = await runAnalyze(run.deps);
      expect(counts?.gamesDone).toBe(12);
      expect(calls).toEqual([]);
      expect(run.out()[0]).toBe("Analysed 12 games.");
      expect(run.printed.map((p) => p.line ?? "").join("\n")).not.toContain("chess.com");
      expect(run.err()).toEqual([]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

/** Every file under a folder, recursively. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const ANALYZE = /\bcoach analyze\b/;
const NAME = "analyze";
const OFFLINE = /--no-sync\b|--help\b/;

/** The `commands.txt` lines that run `coach analyze` without `--no-sync` or `--help`. */
function onlineCommandLines(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .filter((line) => ANALYZE.test(line) && !OFFLINE.test(line));
}

/** A command string: optional `X=y` settings, optional `coach`, `analyze`, then options only. */
const COMMAND_LITERAL = /^(?:[A-Z]+=\S+ )*(?:coach )?analyze(?: --?[\w-]+(?: (?!-)[\w.${}]+)?)*$/;

/**
 * The places in a test file that run the `coach analyze` command without `--no-sync` or
 * `--help`. Comments are left out. Two forms count:
 *
 * - a string that is the whole command: `coach analyze`, or `analyze --recent 3` as given to a
 *   helper that adds `coach` (the M1-17 `coach()` helper);
 * - a bare `"analyze"` argument, as to `coach(home, "analyze", tz)` or `spawnSync(node,
 *   [cli, "analyze"])`, checked up to the closing bracket. Two bare uses run nothing in a child
 *   process and are left out: after `=` (`c.name() === "analyze"`, `const name = "analyze"`),
 *   and as the first element of an argument list parsed in the test's own process
 *   (`parseAsync(["analyze", …])`).
 */
function onlineAnalyzeRuns(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const found: string[] = [];
  const literal = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
  for (const match of code.matchAll(literal)) {
    const text = match[1] ?? match[2] ?? match[3] ?? "";
    if (text !== "analyze" && COMMAND_LITERAL.test(text) && !OFFLINE.test(text)) found.push(text);
  }
  for (const match of code.matchAll(/["'`]analyze["'`]([^)\]]*)/g)) {
    const before = code.slice(Math.max(0, match.index - 20), match.index);
    if (/=\s*$/.test(before) || /\[\s*$/.test(before)) continue;
    if (!OFFLINE.test(match[1] ?? "")) found.push(match[0]);
  }
  return found;
}

describe("M1-19 AC7: --no-sync and offline evidence", () => {
  it("no evidence commands.txt runs coach analyze without --no-sync or --help", () => {
    const evidence = join(ROOT, "docs/evidence");
    const files = filesUnder(evidence).filter((f) => f.endsWith("commands.txt"));
    expect(files.length).toBeGreaterThan(10);
    const online = files.flatMap((f) =>
      onlineCommandLines(readFileSync(f, "utf8")).map((line) => `${relative(ROOT, f)}: ${line}`),
    );
    expect(online).toEqual([]);
  });

  it("no file under test/ runs coach analyze in a child process without --no-sync or --help", () => {
    const files = filesUnder(join(ROOT, "test")).filter((f) => f.endsWith(".ts"));
    const online = files.flatMap((f) =>
      onlineAnalyzeRuns(readFileSync(f, "utf8")).map((run) => `${relative(ROOT, f)}: ${run}`),
    );
    expect(online).toEqual([]);
  });

  it("the guard finds a run without --no-sync", () => {
    const cmd = `coach ${NAME}`;
    const q = '"';
    expect(
      onlineCommandLines(`# ${cmd}\n${cmd} --help\nTZ=UTC ${cmd} --no-sync\nTZ=UTC ${cmd}`),
    ).toEqual([`TZ=UTC ${cmd}`]);
    expect(onlineCommandLines(`TZ=UTC ${cmd} --recent 3`)).toEqual([`TZ=UTC ${cmd} --recent 3`]);
    expect(onlineAnalyzeRuns(`run(home, ${q}${cmd}${q});`)).toEqual([cmd]);
    expect(onlineAnalyzeRuns(`coach(home, ${q}analyze --recent 3${q}, ${q}UTC${q});`)).toEqual([
      "analyze --recent 3",
    ]);
    expect(onlineAnalyzeRuns(`run(home, ${q}${cmd} --no-sync${q});`)).toEqual([]);
    expect(onlineAnalyzeRuns(`it(${q}${cmd} reports the number of blunders${q});`)).toEqual([]);
    expect(onlineAnalyzeRuns(`/** ${q}${cmd}${q} */`)).toEqual([]);
    const a = `${q}analyze${q}`;
    expect(onlineAnalyzeRuns(`coach(home, ${a}, ${q}UTC${q});`)).toHaveLength(1);
    expect(onlineAnalyzeRuns(`spawnSync(node, [cli, ${a}]);`)).toHaveLength(1);
    expect(onlineAnalyzeRuns(`spawnSync(node, [cli, ${a}, ${q}--no-sync${q}]);`)).toEqual([]);
    expect(onlineAnalyzeRuns(`c.name() === ${a}`)).toEqual([]);
    expect(onlineAnalyzeRuns(`const name = ${a};`)).toEqual([]);
    expect(onlineAnalyzeRuns(`program.parseAsync([${a}, ${q}--all${q}])`)).toEqual([]);
  });
});

describe("M1-19 AC8: the CLI downloads by default", () => {
  it("without --no-sync the action's deps download with the global fetch", async () => {
    const t = tempHome();
    try {
      const server = fakeChessCom(archive({ list: { body: { archives: [] } } }));
      vi.stubGlobal("fetch", server.fetch);
      const deps = commandDeps({}, t.home);
      expect(deps.home).toBe(t.home);
      expect(await deps.download?.()).toEqual({ newGames: 0, unreadable: 0 });
      expect(server.requests.map((r) => r.url)).toEqual([LIST_URL]);
      expect(commandDeps({ sync: true }, t.home).download).toBeTypeOf("function");
    } finally {
      t.cleanup();
    }
  });

  it("with --no-sync the action's deps have no download", () => {
    const calls = noNetwork();
    expect(commandDeps({ sync: false }, "/nowhere").download).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("--no-sync sets the sync option to false, and it is true by default", async () => {
    const program = await buildProgram();
    const analyze = program.commands.find((c) => c.name() === "analyze");
    const option = analyze?.options.find((o) => o.long === "--no-sync");
    expect(option?.negate).toBe(true);
    expect(option?.attributeName()).toBe("sync");
  });

  it("the parsed options carry sync: true by default and sync: false with --no-sync", async () => {
    const parsed = async (args: string[]) => {
      const program = await buildProgram();
      const analyze = program.commands.find((c) => c.name() === "analyze");
      let seen: Record<string, unknown> = {};
      // Replaces the real action, so nothing is downloaded or analysed.
      analyze?.action((opts: Record<string, unknown>) => {
        seen = opts;
      });
      await program.parseAsync(args, { from: "user" });
      return seen;
    };
    expect(await parsed(["analyze"])).toEqual({ sync: true });
    expect(await parsed(["analyze", "--no-sync", "--recent", "3"])).toEqual({
      sync: false,
      recent: 3,
    });
  });
});

/** A command's help, as `coach <name> --help` prints it. */
async function help(name: string): Promise<string> {
  const program = await buildProgram();
  const command = program.commands.find((c) => c.name() === name);
  let text = "";
  command?.configureOutput({ writeOut: (s) => (text += s) });
  command?.outputHelp();
  return text.replace(/\s+/g, " ");
}

describe("M1-19 AC9: coach sync unchanged", () => {
  it("coach sync --help adds one sentence: coach analyze runs the same download first", async () => {
    expect(await help("sync")).toContain(
      '"coach analyze" runs this same download first, unless you give it --no-sync.',
    );
  });
});

describe("M1-19 AC10: docs", () => {
  it("coach analyze --help describes the download, the warning, the stop and --no-sync", async () => {
    const text = await help(NAME);
    expect(text).toContain("First downloads your new games from chess.com");
    expect(text).toContain('"Checked chess.com: 2 new games."');
    expect(text).toContain("prints a warning and analyses the games already saved");
    expect(text).toContain("doesn't know your username, it stops");
    expect(text).toMatch(/--no-sync\s+don't download new games from chess.com first/);
  });

  it("the README describes the download, the warning, the stop and --no-sync", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    const row = readme.split("\n").find((l) => l.startsWith("| `coach analyze` |")) ?? "";
    expect(row).toContain("Downloads your new games first");
    expect(readme).toContain("`Checked chess.com: 2 new games.`");
    expect(readme).toContain("it prints a warning and analyses the games already saved");
    expect(readme).toContain("doesn't know your username, it stops");
    expect(readme).toContain("`coach analyze --no-sync` skips the download");
  });

  it("the analyze line of coach --help mentions the download", async () => {
    const program = await buildProgram();
    const analyze = program.commands.find((c) => c.name() === "analyze");
    expect(analyze?.description()).toMatch(/^Download new games, then analyse them/);
  });
});
