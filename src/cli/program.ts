import { Command } from "commander";

/** A CLI command that exists in the help text but is not built yet. */
export interface StubCommand {
  name: string;
  description: string;
  /** The task that builds it, e.g. "M1-02", or null if no task owns it yet. */
  task: string | null;
}

export const STUB_EXIT_CODE = 2;

export const STUB_COMMANDS: readonly StubCommand[] = [
  { name: "init", description: "Set up local config and the database", task: "M1-01" },
  { name: "sync", description: "Download new games from chess.com", task: "M1-02" },
  { name: "analyze", description: "Analyse games with Stockfish and find blunders", task: "M1-05" },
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

export function buildProgram(): Command {
  const program = new Command()
    .name("coach")
    .description("A personal chess coach that helps you stop blundering.")
    .showHelpAfterError();

  for (const stub of STUB_COMMANDS) {
    program
      .command(stub.name)
      .description(stub.description)
      .allowUnknownOption()
      .allowExcessArguments()
      .action(() => {
        process.stderr.write(`${stubMessage(stub)}\n`);
        process.exitCode = STUB_EXIT_CODE;
      });
  }

  return program;
}
