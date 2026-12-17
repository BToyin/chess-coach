/**
 * The `evidence` CI job (spec 8.6, 8.8; M0-07 AC1). Reads a PR body and the task file it
 * links, and fails if an acceptance criterion has no evidence, a required section is
 * missing, or a file the evidence names doesn't exist at the head commit.
 *
 *   node scripts/check-evidence.ts <pr-body-file> [--labels risk:high,...]
 *
 * Run from the repository root at the PR's head commit.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_SECTIONS = [
  "## Acceptance criteria → evidence",
  "## Test output",
  "## Risk and known limitations",
] as const;
export const HIGH_RISK_SECTION = "## Blast radius / Rollback plan";

/** Evidence cells that say nothing (spec 8.6: a named test is required). */
const EMPTY_EVIDENCE = /^(?:|…|\.\.\.|-|–|—|tbd|todo|n\/a|covered by (?:unit )?tests?\.?)$/i;

/** The task file the PR body links, e.g. `docs/tasks/M1-06-blunders.md`. */
export function taskPath(body: string): string | null {
  return /\*\*Task:\*\*\s*\[[^\]]*\]\(\/?(docs\/tasks\/[^)\s]+\.md)\)/.exec(body)?.[1] ?? null;
}

/** Acceptance criterion ids in a task file: lines like `- **AC1 Tables.** …`. */
export function criteria(taskFile: string): string[] {
  return [...taskFile.matchAll(/^\s*-\s+\*\*(AC\d+)\b/gm)].map((m) => m[1] ?? "");
}

function section(body: string, heading: string): string | null {
  const start = body.indexOf(heading);
  if (start === -1) return null;
  const rest = body.slice(start + heading.length);
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
}

function cells(row: string): string[] {
  return row
    .replace(/^\s*\||\|\s*$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());
}

/** Evidence cell per AC id, from the evidence table. */
export function evidenceRows(body: string): Map<string, string> {
  const rows = new Map<string, string>();
  const table = section(body, REQUIRED_SECTIONS[0]) ?? "";
  for (const line of table.split("\n")) {
    if (!line.trim().startsWith("|")) continue;
    const [first = "", second = ""] = cells(line);
    const id = /^(AC\d+)\b/.exec(first)?.[1];
    if (id) rows.set(id, second);
  }
  return rows;
}

/** Repository paths an evidence cell names: `code spans` and markdown links that look like paths. */
export function namedPaths(cell: string): string[] {
  const candidates = [
    ...[...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ""),
    ...[...cell.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? ""),
  ];
  return candidates
    .map((c) => c.split(/\s+›\s+|\s+>\s+/)[0]?.trim() ?? "")
    .map((c) => c.replace(/^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[^/]+\//, ""))
    .filter((c) => !/^[a-z]+:/i.test(c) && !c.includes(" "))
    .filter((c) => /^(?:\.?[\w-]+\/)+[\w.-]*$|^[\w-]+\.\w+$/.test(c))
    .map((c) => c.replace(/^\.\//, "").replace(/#.*$/, ""));
}

export interface CheckInput {
  body: string;
  labels: string[];
  /** Reads a repository file at the head commit; null if it doesn't exist. */
  readFile: (path: string) => string | null;
  exists: (path: string) => boolean;
}

/** Returns the problems found; empty means the job passes. */
export function checkEvidence({ body, labels, readFile, exists }: CheckInput): string[] {
  const problems: string[] = [];
  const task = taskPath(body);
  if (!task) return ["The PR body doesn't link its task file as **Task:** [..](docs/tasks/….md)"];
  const taskFile = readFile(task);
  if (taskFile === null) return [`The task file ${task} doesn't exist at the head commit`];

  for (const heading of REQUIRED_SECTIONS) {
    if (section(body, heading) === null) problems.push(`Missing section "${heading}"`);
  }
  if (labels.includes("risk:high") && section(body, HIGH_RISK_SECTION) === null) {
    problems.push(`risk:high PRs need the section "${HIGH_RISK_SECTION}"`);
  }

  const rows = evidenceRows(body);
  for (const id of criteria(taskFile)) {
    const cell = rows.get(id);
    if (cell === undefined) problems.push(`${id} has no row in the evidence table`);
    else if (EMPTY_EVIDENCE.test(cell)) problems.push(`${id} has no evidence ("${cell}")`);
  }
  for (const [id, cell] of rows) {
    for (const path of namedPaths(cell)) {
      if (!exists(path))
        problems.push(`${id} names ${path}, which doesn't exist at the head commit`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [bodyFile, flag, labelList] = process.argv.slice(2);
  if (!bodyFile) {
    console.error("Usage: node scripts/check-evidence.ts <pr-body-file> [--labels a,b]");
    process.exit(2);
  }
  const root = process.cwd();
  const problems = checkEvidence({
    body: readFileSync(bodyFile, "utf8"),
    labels: flag === "--labels" && labelList ? labelList.split(",") : [],
    readFile: (path) =>
      existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : null,
    exists: (path) => existsSync(join(root, path)),
  });
  for (const problem of problems) console.log(`::error::${problem}`);
  if (problems.length) process.exit(1);
  console.log("Evidence pack complete.");
}
// gate demo: touching a high-risk path (not for merge)
