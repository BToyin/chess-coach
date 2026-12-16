# M0-07: Merge gates

| Field | Value |
|---|---|
| Milestone | M0 (order 6) |
| Role | Planner + owner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: CI workflow and `scripts/**` (spec 8.7) |
| Depends on | M0-06 |
| Owned paths | `.github/workflows/ci.yml`, `scripts/check-evidence.ts`, `scripts/risk-floor.ts`, their tests, `docs/adr/002-merge-gates.md`, `.github/CODEOWNERS` (only if the agents get a separate identity) |

## Goal

Make auto-merge safe by mechanism, not goodwill (spec 8.7, 8.8): the `evidence` and `risk` jobs, the risk labels, and branch protection on `master`.

## Owner input needed

- **Agent GitHub identity** (spec section 15, question 7): a separate account for the agents, or the owner's account. This decides whether `CODEOWNERS` and owner-only approval can be enforced by GitHub.
- **Branch protection:** the owner sets it in GitHub settings, following the steps the Planner writes in the PR. Agents never change repository settings.

## Acceptance criteria

- **AC1 Evidence job.** `scripts/check-evidence.ts`, given a PR body and the task file, fails if any acceptance criterion lacks an evidence cell, a required section (spec 8.6) is missing, or a named file doesn't exist at the head commit. Unit tests cover each failure and a passing body.
- **AC2 Risk job.** `scripts/risk-floor.ts`, given a diff, the task's owned paths and the PR's labels, computes the floor from spec 8.7 and fails if: the label is missing or below the floor; the effective risk is high without the owner's approval; or the risk is medium without a `reviewer/risk-signoff` status. Unit tests cover every rule in the 8.7 floor table.
- **AC3 Workflow.** The `evidence` and `risk` jobs are added to the existing workflow; there is still one workflow (spec 8.8).
- **AC4 Labels.** The repository has the labels `risk:low`, `risk:medium` and `risk:high`.
- **AC5 ADR.** `docs/adr/002-merge-gates.md` records why the two extra jobs are needed, the agent-identity decision and its consequences.
- **AC6 Branch protection.** After the owner sets it, `master` requires: PRs, squash merges, up-to-date branches, the checks `check`, `evidence` and `risk`, and the status `reviewer/approved`; force pushes and deletion are blocked; auto-merge is allowed.
- **AC7 Demonstration.** A throwaway PR shows each gate blocking a merge in turn: missing evidence, a label below the path floor, and a missing `reviewer/approved` status. Then it is closed without merging.

## Evidence expected

- Unit test output for both scripts.
- Links to the throwaway PR's failed checks for AC7.
- The branch protection settings, as returned by the GitHub API, in the PR body.

## Out of scope

- The Stockfish integration job (added in M1 if needed).

## Rollback

Revert the squash commit and remove the required checks from branch protection.
