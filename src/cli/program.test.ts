import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STUB_COMMANDS, STUB_EXIT_CODE, stubMessage } from "./program.ts";

const entry = fileURLToPath(new URL("./index.ts", import.meta.url));

function runCoach(...args: string[]) {
  return spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
}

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

  it.each(STUB_COMMANDS)("stub $name says which task builds it and exits 2", (stub) => {
    const result = runCoach(stub.name);
    expect(result.status).toBe(STUB_EXIT_CODE);
    expect(result.stderr.trim()).toBe(stubMessage(stub));
    if (stub.task !== null) expect(result.stderr).toContain(stub.task);
  });
});
