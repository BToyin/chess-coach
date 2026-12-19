import { buildProgram } from "./program.ts";

await (await buildProgram()).parseAsync(process.argv);
