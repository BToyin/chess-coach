/**
 * The `risk` CI job (spec 8.7, 8.8; M0-07 AC2). Computes the risk floor of a PR from its diff
 * and fails if the label is missing or below the floor, if the effective risk is high without
 * the owner's approval, or if it is medium without the Reviewer's `reviewer/risk-signoff`.
 *
 *   node scripts/risk-floor.ts   (in GitHub Actions, on a pull_request event)
 *
 * The owner approves a risk:high PR with the `owner-approved` label, added after the head
 * commit (ADR 002). A later push needs a fresh approval.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { taskPath } from "./check-evidence.ts";

export type Risk = "low" | "medium" | "high";
const ORDER: Record<Risk, number> = { low: 0, medium: 1, high: 2 };
export const maxRisk = (a: Risk, b: Risk): Risk => (ORDER[a] >= ORDER[b] ? a : b);

export interface ChangedFile {
  path: string;
  /** git's status letter: A added, M modified, D deleted, R renamed. */
  status: "A" | "M" | "D" | "R";
  additions: number;
  deletions: number;
  /** Added lines, for the SQL check. */
  addedLines: string[];
}

export interface FloorInput {
  files: ChangedFile[];
  /** Owned paths from the task file, e.g. `src/core/` or `scripts/evidence.ts`. */
  ownedPaths: string[];
  /** Task id, e.g. "M1-06"; its evidence and acceptance folders are always owned. */
  taskId: string | null;
  /** Whether the dependency fields of package.json changed. */
  dependenciesChanged: boolean;
}

export interface Reason {
  risk: Risk;
  why: string;
}

/** Spec 8.7, high floor: these paths. */
const HIGH_PATHS = [
  /^docs\/SPEC\.md$/,
  /^docs\/tasks\//,
  /^src\/core\//,
  /^src\/db\/migrations\//,
  /^CLAUDE\.md$/,
  /^\.claude\//,
  /^\.github\//,
  /^scripts\//,
  /^evals\/golden\//,
  /^src\/coach\/llm\//,
  /^pnpm-lock\.yaml$/,
];

/** Spec 8.7, medium floor: these folders, and drill item building and grading. */
const MEDIUM_PATHS = [
  /^src\/analysis\//,
  /^src\/engine\//,
  /^src\/patterns\//,
  /^src\/drill\/[^/]*(?:item|build|grad)[^/]*$/,
  /^src\/drill\/(?:items?|build|grading)\//,
];

const DESTRUCTIVE_SQL =
  /\b(?:DROP\s+(?:TABLE|INDEX|VIEW|TRIGGER|COLUMN)|DELETE\s+FROM|TRUNCATE)\b/i;

/** Where SQL lives: migration and other .sql files, and non-test source under src/. */
export function holdsSql(path: string): boolean {
  return path.endsWith(".sql") || (path.startsWith("src/") && !isTestPath(path));
}

export function isTestPath(path: string): boolean {
  return /^(?:test|evals)\//.test(path) || /\.test\.ts$/.test(path);
}

export function isOwned(path: string, input: Pick<FloorInput, "ownedPaths" | "taskId">): boolean {
  const owned = [...input.ownedPaths];
  if (input.taskId)
    owned.push(`docs/evidence/${input.taskId}/`, `test/acceptance/${input.taskId}/`);
  if (path.startsWith("test/unit/")) return true;
  return owned.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p));
}

/** Every reason the diff raises the floor; the floor is the highest. */
export function floorReasons(input: FloorInput): Reason[] {
  const reasons: Reason[] = [];
  let nonTestLines = 0;
  for (const file of input.files) {
    if (HIGH_PATHS.some((re) => re.test(file.path))) {
      reasons.push({ risk: "high", why: `${file.path} is a high-risk path` });
    }
    if (!isOwned(file.path, input)) {
      reasons.push({ risk: "high", why: `${file.path} is outside the task's owned paths` });
    }
    if (holdsSql(file.path) && file.addedLines.some((line) => DESTRUCTIVE_SQL.test(line))) {
      reasons.push({ risk: "high", why: `${file.path} adds SQL with DROP, DELETE or TRUNCATE` });
    }
    if (MEDIUM_PATHS.some((re) => re.test(file.path))) {
      reasons.push({ risk: "medium", why: `${file.path} is in a medium-risk area` });
    } else if (file.status !== "A" && file.path.startsWith("src/") && !isTestPath(file.path)) {
      reasons.push({ risk: "medium", why: `${file.path} changes an existing source file` });
    }
    if (!isTestPath(file.path)) nonTestLines += file.additions + file.deletions;
  }
  if (input.dependenciesChanged) {
    reasons.push({ risk: "high", why: "package.json dependency fields changed" });
  }
  if (nonTestLines > 400) {
    reasons.push({ risk: "medium", why: `${nonTestLines} non-test lines changed (over 400)` });
  }
  return reasons;
}

export function floorOf(reasons: Reason[]): Risk {
  return reasons.reduce<Risk>((floor, r) => maxRisk(floor, r.risk), "low");
}

export interface GateInput {
  labels: string[];
  floor: Risk;
  ownerApproved: boolean;
  riskSignoff: boolean;
}

/** Returns the problems; empty means the job passes. */
export function checkGates({ labels, floor, ownerApproved, riskSignoff }: GateInput): string[] {
  const riskLabels = labels.filter((l) => /^risk:(?:low|medium|high)$/.test(l));
  if (riskLabels.length !== 1) {
    return [
      `The PR needs exactly one of risk:low, risk:medium, risk:high (has ${riskLabels.length})`,
    ];
  }
  const label = riskLabels[0]?.slice(5) as Risk;
  const problems: string[] = [];
  if (ORDER[label] < ORDER[floor]) {
    problems.push(`Label risk:${label} is below the path floor risk:${floor}; raise it`);
  }
  const effective = maxRisk(label, floor);
  if (effective === "high" && !ownerApproved) {
    problems.push("Effective risk is high: waiting for the owner's owner-approved label");
  }
  if (effective === "medium" && !riskSignoff) {
    problems.push("Effective risk is medium: waiting for the reviewer/risk-signoff status");
  }
  return problems;
}

/** Owned paths from a task file's `| Owned paths | … |` row (backticked paths). */
export function ownedPaths(taskFile: string): string[] {
  const row = /^\|\s*Owned paths\s*\|(.*)\|\s*$/m.exec(taskFile)?.[1] ?? "";
  return [...row.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? "").filter((p) => !p.includes(" "));
}

/** Whether the dependency fields differ between two package.json texts. */
export function dependenciesDiffer(before: string, after: string): boolean {
  const fields = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
  const pick = (text: string) => {
    const json = JSON.parse(text) as Record<string, unknown>;
    return JSON.stringify(fields.map((f) => json[f] ?? null));
  };
  return pick(before) !== pick(after);
}

// ---- GitHub Actions entry point ---------------------------------------------------------

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

export function diffFiles(base: string, head: string): ChangedFile[] {
  const stats = new Map<string, [number, number]>();
  for (const line of git("diff", "--numstat", "--no-renames", `${base}...${head}`).split("\n")) {
    const [add, del, path] = line.split("\t");
    if (path) stats.set(path, [Number(add) || 0, Number(del) || 0]);
  }
  return git("diff", "--name-status", "--no-renames", `${base}...${head}`)
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [status = "M", path = ""] = line.split("\t");
      const added = git("diff", "--no-renames", `${base}...${head}`, "--", path)
        .split("\n")
        .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
        .map((l) => l.slice(1));
      const [additions, deletions] = stats.get(path) ?? [0, 0];
      return {
        path,
        status: status[0] as ChangedFile["status"],
        additions,
        deletions,
        addedLines: added,
      };
    });
}

async function github(path: string): Promise<unknown> {
  const response = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}${path}`, {
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
    },
  });
  if (!response.ok) throw new Error(`GitHub API ${path}: ${response.status}`);
  return response.json();
}

async function main(): Promise<void> {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8"));
  const pr = event.pull_request;
  const repo = process.env.GITHUB_REPOSITORY;
  const owner = event.repository?.owner?.login;
  const base: string = pr.base.sha;
  const head: string = pr.head.sha;

  const task = taskPath(pr.body ?? "");
  const taskFile = task ? git("show", `${head}:${task}`) : "";
  const taskId = /docs\/tasks\/(M\d+-\d+)/.exec(task ?? "")?.[1] ?? null;
  const files = diffFiles(base, head);
  const pkgChanged = files.some((f) => f.path === "package.json");
  const reasons = floorReasons({
    files,
    ownedPaths: ownedPaths(taskFile),
    taskId,
    dependenciesChanged:
      pkgChanged &&
      dependenciesDiffer(git("show", `${base}:package.json`), git("show", `${head}:package.json`)),
  });
  const floor = floorOf(reasons);

  // Owner approval: the owner-approved label, added by the owner after the head commit was pushed.
  const events = (await github(`/repos/${repo}/issues/${pr.number}/events?per_page=100`)) as Array<{
    event: string;
    label?: { name: string };
    actor?: { login: string };
    created_at: string;
  }>;
  const headCommit = (await github(`/repos/${repo}/commits/${head}`)) as {
    commit: { committer: { date: string } };
  };
  const approval = events
    .filter((e) => e.label?.name === "owner-approved" && e.actor?.login === owner)
    .at(-1);
  const ownerApproved =
    approval?.event === "labeled" &&
    new Date(approval.created_at) >= new Date(headCommit.commit.committer.date) &&
    (pr.labels as Array<{ name: string }>).some((l) => l.name === "owner-approved");

  const statuses = (await github(`/repos/${repo}/commits/${head}/statuses?per_page=100`)) as Array<{
    context: string;
    state: string;
  }>;
  const signoff = statuses.find((s) => s.context === "reviewer/risk-signoff");

  console.log(`Floor: risk:${floor}`);
  for (const r of reasons) console.log(`  ${r.risk}: ${r.why}`);
  const problems = checkGates({
    labels: (pr.labels as Array<{ name: string }>).map((l) => l.name),
    floor,
    ownerApproved,
    riskSignoff: signoff?.state === "success",
  });
  for (const problem of problems) console.log(`::error::${problem}`);
  if (problems.length) process.exit(1);
  console.log("Risk gates pass.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
