/**
 * Evidence snapshots (spec 8.6, M0-06 AC5): re-runs every committed task's demo commands and
 * fails if the output no longer matches the committed transcript. The commit SHA line is
 * not compared, because the commit that adds a transcript can't contain its own SHA.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { evidenceDir, parse, ROOT, readCommands, runCommands } from "../../scripts/evidence.ts";

const tasks = readdirSync(join(ROOT, "docs/evidence")).filter((task) =>
  existsSync(join(ROOT, "docs/evidence", task, "commands.txt")),
);

describe.each(tasks)("evidence %s", (task) => {
  const committed = readdirSync(evidenceDir(task))
    .filter((f) => /^\d\d-.*\.txt$/.test(f))
    .sort();

  it("has one transcript per command, each naming its command and commit", () => {
    const commands = readCommands(task);
    expect(committed).toHaveLength(commands.length);
    committed.forEach((file, i) => {
      const parsed = parse(readFileSync(join(evidenceDir(task), file), "utf8"));
      expect(parsed.command).toBe(commands[i]);
      expect(parsed.sha).toMatch(/^[0-9a-f]{40}(-dirty)?$/);
    });
  });

  it("matches a fresh run of its commands", { timeout: 120_000 }, () => {
    const fresh = runCommands(task);
    expect(fresh.map((t) => t.file)).toEqual(committed);
    for (const transcript of fresh) {
      const saved = parse(readFileSync(join(evidenceDir(task), transcript.file), "utf8"));
      expect({ exitCode: transcript.exitCode, output: transcript.output }).toEqual({
        exitCode: saved.exitCode,
        output: saved.output,
      });
    }
  });
});
