import type { ChildProcess, SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { openInBrowser, type Spawn } from "../../../src/cli/open-file.ts";

/** A fake child process that emits `event` on the next tick. */
function fakeSpawn(event: "spawn" | "error", calls: unknown[]): Spawn {
  return (command: string, args: string[], options: SpawnOptions) => {
    calls.push({ command, args, options });
    const child = new EventEmitter() as ChildProcess & { unrefed?: boolean };
    child.unref = () => {
      child.unrefed = true;
    };
    process.nextTick(() =>
      event === "spawn" ? child.emit("spawn") : child.emit("error", new Error("ENOENT")),
    );
    return child;
  };
}

describe("openInBrowser", () => {
  it("starts the platform's command detached, without waiting for the browser", async () => {
    const calls: unknown[] = [];
    await openInBrowser("/p/page.html", "darwin", fakeSpawn("spawn", calls));
    expect(calls).toEqual([
      {
        command: "open",
        args: ["/p/page.html"],
        options: { detached: true, stdio: "ignore", windowsVerbatimArguments: false },
      },
    ]);
  });

  it("passes the Windows arguments to cmd as written", async () => {
    const calls: { options: SpawnOptions }[] = [];
    await openInBrowser("C:\\p\\page.html", "win32", fakeSpawn("spawn", calls as unknown[]));
    expect(calls[0]?.options.windowsVerbatimArguments).toBe(true);
  });

  it("rejects when the command can't be started", async () => {
    await expect(openInBrowser("/p/page.html", "linux", fakeSpawn("error", []))).rejects.toThrow(
      "ENOENT",
    );
    const throwing: Spawn = () => {
      throw new Error("spawn failed");
    };
    await expect(openInBrowser("/p/page.html", "linux", throwing)).rejects.toThrow("spawn failed");
  });
});
