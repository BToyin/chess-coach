/**
 * Opening a file in the default browser (M1-13 AC1). The command is a pure function of the
 * platform and path; `openInBrowser` starts it and does not wait for the browser.
 */

import { type ChildProcess, type SpawnOptions, spawn } from "node:child_process";

export interface BrowserCommand {
  command: string;
  args: string[];
  /** Windows only: pass `args` to `cmd` as written, so the quotes stay as they are. */
  verbatim: boolean;
}

/**
 * The command that opens `path` in the default browser: `open` on macOS, `cmd /c start "" <path>`
 * on Windows (the empty title stops `start` reading a quoted path as the window title), and
 * `xdg-open` elsewhere.
 */
export function browserCommand(platform: NodeJS.Platform, path: string): BrowserCommand {
  if (platform === "darwin") return { command: "open", args: [path], verbatim: false };
  if (platform === "win32") {
    return { command: "cmd", args: ["/c", "start", '""', `"${path}"`], verbatim: true };
  }
  return { command: "xdg-open", args: [path], verbatim: false };
}

export type Spawn = (command: string, args: string[], options: SpawnOptions) => ChildProcess;

/**
 * Starts the browser on `path`. Resolves once the command has started; rejects if it can't
 * be started (for example `xdg-open` is not installed). The browser keeps running after the
 * CLI exits.
 */
export function openInBrowser(
  path: string,
  platform: NodeJS.Platform = process.platform,
  start: Spawn = spawn,
): Promise<void> {
  const { command, args, verbatim } = browserCommand(platform, path);
  return new Promise((resolve, reject) => {
    let child: ChildProcess;
    try {
      child = start(command, args, {
        detached: true,
        stdio: "ignore",
        windowsVerbatimArguments: verbatim,
      });
    } catch (error) {
      reject(error);
      return;
    }
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
