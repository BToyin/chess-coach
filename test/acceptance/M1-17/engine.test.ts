/**
 * M1-17 AC5 to AC10 (Implementer-written; the Tester wrote AC1 to AC3): `coach init` finds a
 * Homebrew Stockfish on macOS, re-running it replaces an engine path that doesn't work, and
 * `coach analyze` prints how to install Stockfish on macOS. The operating system and the file
 * checks are passed in (AC9), so these give the same result on Linux CI and on a Mac.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fixtureConfig, makeFixtureHome } from "../../../scripts/evidence.ts";
import { analyzeCommand } from "../../../src/cli/commands/analyze.ts";
import { engineToOffer, runInit } from "../../../src/cli/commands/init.ts";
import { buildProgram } from "../../../src/cli/program.ts";
import { findEngine, HOMEBREW_ENGINE_PATHS } from "../../../src/config/file.ts";
import { configPath, FALLBACK_ENGINE_PATH, loadConfig } from "../../../src/config/index.ts";
import { EngineNotFoundError } from "../../../src/core/index.ts";
import { deps } from "../M1-01/helpers.ts";
import { ROOT } from "./helpers.ts";

const [APPLE_SILICON, INTEL] = HOMEBREW_ENGINE_PATHS;
const ON_PATH = "/home/me/bin/stockfish";

/** A file check that says yes only for `paths`. */
const only =
  (...paths: string[]) =>
  (path: string) =>
    paths.includes(path);

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "coach-m1-17-"));
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("M1-17: Homebrew's folders", () => {
  it("are /opt/homebrew/bin (Apple Silicon), then /usr/local/bin (Intel)", () => {
    expect(HOMEBREW_ENGINE_PATHS).toEqual([
      "/opt/homebrew/bin/stockfish",
      "/usr/local/bin/stockfish",
    ]);
  });
});

describe("M1-17 AC5: Stockfish on PATH first", () => {
  it("offers the executable stockfish on PATH, on Linux and on macOS", () => {
    const isExecutable = only(ON_PATH, APPLE_SILICON, INTEL);
    for (const platform of ["linux", "darwin"] as const) {
      expect(findEngine("/home/me/bin", { platform, isExecutable })).toBe(ON_PATH);
    }
  });

  it("coach init writes the stockfish on PATH (a real executable file)", async () => {
    const bin = join(home, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "stockfish"), "#!/bin/sh\n", { mode: 0o755 });
    const { deps: d } = deps(home, { pathEnv: bin, platform: "darwin" });
    await runInit({ username: "Me" }, d);
    expect(loadConfig(configPath(home)).engine.path).toBe(join(bin, "stockfish"));
  });
});

describe("M1-17 AC6: Homebrew on macOS", () => {
  it("offers /opt/homebrew/bin/stockfish first, when it is executable", () => {
    expect(findEngine("", { platform: "darwin", isExecutable: only(APPLE_SILICON, INTEL) })).toBe(
      APPLE_SILICON,
    );
  });

  it("else /usr/local/bin/stockfish", () => {
    expect(findEngine("", { platform: "darwin", isExecutable: only(INTEL) })).toBe(INTEL);
  });

  it("else FALLBACK_ENGINE_PATH, as before", async () => {
    const { deps: d } = deps(home, { platform: "darwin", isExecutable: only() });
    await runInit({ username: "Me" }, d);
    expect(loadConfig(configPath(home)).engine.path).toBe(FALLBACK_ENGINE_PATH);
  });

  it("coach init writes the Homebrew path on macOS", async () => {
    const { deps: d } = deps(home, { platform: "darwin", isExecutable: only(APPLE_SILICON) });
    await runInit({ username: "Me" }, d);
    expect(loadConfig(configPath(home)).engine.path).toBe(APPLE_SILICON);
  });

  it("doesn't look in Homebrew's folders on other systems", () => {
    const seen: string[] = [];
    const isExecutable = (path: string) => {
      seen.push(path);
      return true;
    };
    for (const platform of ["linux", "win32"] as const) {
      expect(findEngine("", { platform, isExecutable })).toBeUndefined();
    }
    expect(seen).toEqual([]);
  });
});

describe("M1-17 AC7: re-running init finds a newly installed engine", () => {
  const writeOld = (enginePath: string) => {
    const path = configPath(home);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(
      path,
      JSON.stringify({ ...fixtureConfig(home), engine: { path: enginePath, extra: 1 } }),
    );
  };

  it("--force replaces an engine path that isn't executable with the one found", async () => {
    writeOld(FALLBACK_ENGINE_PATH);
    const { deps: d } = deps(home, { platform: "darwin", isExecutable: only(APPLE_SILICON) });
    await runInit({ username: "Me", force: true }, d);
    const written = JSON.parse(readFileSync(configPath(home), "utf8"));
    expect(written.engine).toEqual({ path: APPLE_SILICON, extra: 1 });
  });

  it("offers the one found, when asked in a terminal", async () => {
    writeOld(FALLBACK_ENGINE_PATH);
    const { deps: d, asked } = deps(home, {
      interactive: true,
      confirm: async () => true,
      pathEnv: "/home/me/bin",
      platform: "linux",
      isExecutable: only(ON_PATH),
    });
    await runInit({}, d);
    expect(asked).toContainEqual({ message: "Path to Stockfish", defaultValue: ON_PATH });
  });

  it("keeps an engine path that is executable", async () => {
    writeOld("/my/own/stockfish");
    const { deps: d } = deps(home, {
      platform: "darwin",
      isExecutable: only("/my/own/stockfish", APPLE_SILICON),
    });
    await runInit({ username: "Me", force: true }, d);
    expect(loadConfig(configPath(home)).engine.path).toBe("/my/own/stockfish");
  });

  it("keeps the config's path when none is executable and nothing is found", () => {
    const d = deps(home, { platform: "darwin", isExecutable: only() }).deps;
    expect(engineToOffer("/my/own/stockfish", d)).toBe("/my/own/stockfish");
    expect(engineToOffer(undefined, d)).toBe(FALLBACK_ENGINE_PATH);
  });
});

describe("M1-17 AC8: install hint on macOS", () => {
  const run = async (platform: NodeJS.Platform) => {
    const fixtureHome = makeFixtureHome();
    try {
      const err: string[] = [];
      const code = await analyzeCommand({
        home: fixtureHome,
        out: () => {},
        err: (line) => err.push(line),
        openEngine: () => Promise.reject(new EngineNotFoundError("/usr/bin/stockfish")),
        platform,
      });
      return { code, err };
    } finally {
      rmSync(fixtureHome, { recursive: true, force: true });
    }
  };

  it("says to brew install inside the Fix: line on macOS (M2-08 AC5)", async () => {
    const { code, err } = await run("darwin");
    expect(code).toBe(1);
    expect(err).toEqual([
      "Error: Stockfish not found at /usr/bin/stockfish",
      'Fix: Install Stockfish and set engine.path in ~/.chess-coach/config.json. On macOS: run "brew install stockfish", then "coach init --force".',
    ]);
  });

  it("prints only Error: and Fix: on other systems", async () => {
    const { err } = await run("linux");
    expect(err).toEqual([
      "Error: Stockfish not found at /usr/bin/stockfish",
      "Fix: Install Stockfish and set engine.path in ~/.chess-coach/config.json.",
    ]);
  });
});

describe("M1-17 AC10: docs", () => {
  it("coach init --help says where it looks for Stockfish", async () => {
    const program = await buildProgram();
    const init = program.commands.find((c) => c.name() === "init");
    let help = "";
    init?.configureOutput({ writeOut: (s) => (help += s) });
    init?.outputHelp();
    for (const text of ["PATH", ...HOMEBREW_ENGINE_PATHS, "brew install stockfish"]) {
      expect(help).toContain(text);
    }
  });

  it("the README says where coach init looks and that coach analyze names games by date", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    for (const path of HOMEBREW_ENGINE_PATHS) expect(readme).toContain(path);
    const analyzeRow = readme.split("\n").find((l) => l.startsWith("| `coach analyze` |")) ?? "";
    expect(analyzeRow).toMatch(/date/);
  });
});
