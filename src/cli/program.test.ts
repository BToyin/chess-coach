import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildProgram,
  commandModulePath,
  STUB_COMMANDS,
  STUB_EXIT_CODE,
  stubMessage,
} from "./program.ts";

const entry = fileURLToPath(new URL("./index.ts", import.meta.url));

function runCoach(...args: string[]) {
  return spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
}

/** Commands still built as stubs: their behaviour is checked here until a task replaces them. */
const stubs = STUB_COMMANDS.filter((stub) => commandModulePath(stub.name) === null);

describe("coach CLI", () => {
  it("lists every command in --help", () => {
    const result = runCoach("--help");
    expect(result.status).toBe(0);
    for (const stub of STUB_COMMANDS) {
      expect(result.stdout).toMatch(new RegExp(`^\\s+${stub.name}\\b`, "m"));
    }
  });

  it("has the nine MVP commands", () => {
    expect(STUB_COMMANDS.map((s) => s.name)).toEqual([
      "init",
      "sync",
      "analyze",
      "report",
      "drill",
      "stats",
      "today",
      "puzzles",
      "doctor",
    ]);
  });

  it.runIf(stubs.length > 0).each(stubs)(
    "stub $name says which task builds it and exits 2",
    (stub) => {
      const result = runCoach(stub.name);
      expect(result.status).toBe(STUB_EXIT_CODE);
      expect(result.stderr.trim()).toBe(stubMessage(stub));
      if (stub.task !== null) expect(result.stderr).toContain(stub.task);
    },
  );
});

describe("M1-00 AC1: one file per command", () => {
  let dir: string | null = null;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = null;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("uses a command module in place of its stub", async () => {
    dir = mkdtempSync(join(tmpdir(), "coach-commands-"));
    writeFileSync(
      join(dir, "init.ts"),
      `export function configure(command) {
        command.option("--username <name>").action((opts) => { globalThis.__initRan = opts.username; });
      }\n`,
    );
    const program = await buildProgram(dir);
    await program.parseAsync(["node", "coach", "init", "--username", "Me"]);
    expect((globalThis as { __initRan?: string }).__initRan).toBe("Me");
    expect(process.exitCode).toBeUndefined();
    expect(program.commands.find((c) => c.name() === "init")?.description()).toBe(
      "Set up local config and the database",
    );
  });

  it("names the file when a command module has no configure function", async () => {
    dir = mkdtempSync(join(tmpdir(), "coach-commands-"));
    writeFileSync(join(dir, "sync.ts"), "export const nothing = 1;\n");
    await expect(buildProgram(dir)).rejects.toThrow(/sync\.ts must export a configure/);
  });

  it("keeps the stub when a command has no module", async () => {
    dir = mkdtempSync(join(tmpdir(), "coach-commands-"));
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const program = await buildProgram(dir);
    await program.parseAsync(["node", "coach", "init"]);
    expect(process.exitCode).toBe(STUB_EXIT_CODE);
    expect(stderr).toHaveBeenCalledWith("Not built yet: M1-01\n");
  });
});
