/**
 * The `reviewer-status` workflow (ADR 003). Agent sessions can't write commit statuses, so the
 * Reviewer approves by posting a review with a verdict marker, and this script, run by the
 * workflow with its own `GITHUB_TOKEN`, sets `reviewer/approved` (and `reviewer/risk-signoff`
 * when the review carries one) on the reviewed commit.
 *
 * It acts only when every rule in `decide` holds. The review body is untrusted text: it is read
 * from the event file and only matched against fixed patterns, never run or interpolated.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const APPROVED_CONTEXT = "reviewer/approved";
export const SIGNOFF_CONTEXT = "reviewer/risk-signoff";

/** The fields of a `pull_request_review` event this script reads. */
export interface ReviewEvent {
  action: string;
  review: {
    state: string;
    body: string | null;
    commit_id: string;
    user: { login: string; type: string };
  };
  pull_request: {
    number: number;
    head: { sha: string; repo: { full_name: string } | null };
  };
  repository: { full_name: string; owner: { login: string } };
}

export interface StatusToSet {
  context: string;
  description: string;
}

export type Decision =
  { act: true; sha: string; statuses: StatusToSet[] } | { act: false; reason: string };

/** `<!-- reviewer-verdict: approved sha=<40 hex> -->` on a line of its own. */
const VERDICT = /^<!-- reviewer-verdict: approved sha=([0-9a-f]{40}) -->$/m;
/** `<!-- reviewer-risk-signoff: sha=<40 hex> -->` on a line of its own. */
const SIGNOFF = /^<!-- reviewer-risk-signoff: sha=([0-9a-f]{40}) -->$/m;
/** The sign-off text: the first non-empty line under `## Risk sign-off`. */
const SIGNOFF_SECTION = /^## Risk sign-off[ \t]*\n+([^\n#<][^\n]*)/m;

/** GitHub caps a status description at 140 characters. */
export function clip(text: string, max = 140): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
}

/** Every rule must hold, or nothing is set. */
export function decide(event: ReviewEvent): Decision {
  const { review, pull_request: pr, repository: repo } = event;
  const head = pr.head.sha;
  if (event.action !== "submitted") return { act: false, reason: `action is ${event.action}` };
  if (!["approved", "commented"].includes(review.state.toLowerCase())) {
    return { act: false, reason: `review state is ${review.state}` };
  }
  // ADR 002: the agents act as the owner, so a Reviewer's review is the owner's login.
  if (review.user.login !== repo.owner.login || review.user.type !== "User") {
    return { act: false, reason: `review by ${review.user.login}, not the repository owner` };
  }
  if (pr.head.repo?.full_name !== repo.full_name) {
    return { act: false, reason: "the PR comes from a fork" };
  }
  if (review.commit_id !== head) {
    return { act: false, reason: "the review is not on the PR's head commit" };
  }
  const body = review.body ?? "";
  const verdict = VERDICT.exec(body);
  if (!verdict) return { act: false, reason: "no reviewer-verdict marker" };
  if (verdict[1] !== head) {
    return { act: false, reason: "the verdict marker names another commit" };
  }

  const statuses: StatusToSet[] = [
    { context: APPROVED_CONTEXT, description: "Reviewer approved (spec 8.6 checklist)" },
  ];
  const signoff = SIGNOFF.exec(body);
  if (signoff) {
    if (signoff[1] !== head) {
      return { act: false, reason: "the risk sign-off marker names another commit" };
    }
    const text = SIGNOFF_SECTION.exec(body)?.[1]?.trim();
    if (!text) return { act: false, reason: "the risk sign-off has no text under its heading" };
    statuses.push({ context: SIGNOFF_CONTEXT, description: clip(text) });
  }
  return { act: true, sha: head, statuses };
}

async function github(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "content-type": "application/json",
    },
  });
  if (!response.ok) throw new Error(`GitHub API ${path}: ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/** The `risk` job reads `reviewer/risk-signoff`, and a status doesn't start a workflow. */
async function rerunRiskJob(repo: string, sha: string): Promise<void> {
  const runs = (await github(
    `/repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${sha}&event=pull_request&per_page=1`,
  )) as { workflow_runs: Array<{ id: number }> };
  const run = runs.workflow_runs[0];
  if (!run) return;
  const jobs = (await github(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`)) as {
    jobs: Array<{ id: number; name: string }>;
  };
  const risk = jobs.jobs.find((j) => j.name === "risk");
  if (risk) await github(`/repos/${repo}/actions/jobs/${risk.id}/rerun`, { method: "POST" });
}

async function main(): Promise<void> {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8"));
  const decision = decide(event as ReviewEvent);
  if (!decision.act) {
    console.log(`No status set: ${decision.reason}.`);
    return;
  }
  const repo = (event as ReviewEvent).repository.full_name;
  for (const status of decision.statuses) {
    await github(`/repos/${repo}/statuses/${decision.sha}`, {
      method: "POST",
      body: JSON.stringify({ state: "success", ...status }),
    });
    console.log(`Set ${status.context} on ${decision.sha}.`);
  }
  if (decision.statuses.some((s) => s.context === SIGNOFF_CONTEXT)) {
    await rerunRiskJob(repo, decision.sha);
    console.log("Re-ran the risk job.");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
