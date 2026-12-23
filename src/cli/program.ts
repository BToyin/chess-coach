import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Command } from "commander";

/** A CLI command that exists in the help text but is not built yet. */
export interface StubCommand {
  name: string;
  description: string;
  /** The task that builds it, e.g. "M1-02", or null if no task owns it yet. */
  task: string | null;
}

/**
 * A built command lives in `src/cli/commands/<name>.ts` (M1-00) and exports `configure`, which
 * adds its options, help and action to the command the program has already named and
 * described. Each task adds only its own file, so parallel lanes never edit a shared one.
 */
export interface CommandModule {
  configure(command: Command): void;
}

export const STUB_EXIT_CODE = 2;

export const COMMANDS_DIR = fileURLToPath(new URL("./commands/", import.meta.url));

export const STUB_COMMANDS: readonly StubCommand[] = [
  { name: "init", description: "Set up local config and the database", task: "M1-01" },
  { name: "sync", description: "Download new games from chess.com", task: "M1-02" },
  {
    name: "analyze",
    description: "Download new games, then analyse them with Stockfish and find blunders",
    task: "M1-05",
  },
  { name: "report", description: "Show blunders and patterns", task: "M1-07" },
  { name: "drill", description: "Practise positions from your own blunders", task: "M3-04" },
  { name: "stats", description: "Show progress over time", task: "M4-05" },
  { name: "today", description: "Run the daily routine: sync, analyse, drill", task: "M5-01" },
  { name: "puzzles", description: "Manage the puzzle bank", task: "M3-01" },
  { name: "doctor", description: "Check the setup: Node, Stockfish, database, config", task: null },
];

export function stubMessage(stub: StubCommand): string {
  return stub.task === null
    ? `Not built yet: no task owns "${stub.name}" (spec section 12).`
    : `Not built yet: ${stub.task}`;
}

/** The module file for a command, or null if it is still a stub. */
export function commandModulePath(name: string, commandsDir = COMMANDS_DIR): string | null {
  const path = join(commandsDir, `${name}.ts`);
  return existsSync(path) ? path : null;
}

export async function buildProgram(commandsDir = COMMANDS_DIR): Promise<Command> {
  const program = new Command()
    .name("coach")
    .description("A personal chess coach that helps you stop blundering.")
    .showHelpAfterError();

  for (const stub of STUB_COMMANDS) {
    const command = program.command(stub.name).description(stub.description);
    const modulePath = commandModulePath(stub.name, commandsDir);
    if (modulePath) {
      const module = (await import(pathToFileURL(modulePath).href)) as Partial<CommandModule>;
      if (typeof module.configure !== "function") {
        throw new Error(`${modulePath} must export a configure(command) function (M1-00)`);
      }
      module.configure(command);
      continue;
    }
    command
      .allowUnknownOption()
      .allowExcessArguments()
      .action(() => {
        process.stderr.write(`${stubMessage(stub)}\n`);
        process.exitCode = STUB_EXIT_CODE;
      });
  }

  return program;
}
