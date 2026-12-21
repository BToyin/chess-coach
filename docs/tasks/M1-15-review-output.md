# M1-15: Make agent output easier to review

| Field | Value |
|---|---|
| Milestone | M1 (process fix, owner's request, before M1-AUDIT) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: the spec, a task file, `CLAUDE.md`, `.claude/`, `.github/` and `scripts/` (spec 8.7) |
| Depends on | – |
| Owned paths | `README.md` (one sentence), `docs/output-standard.md`, `docs/glossary.md`, `docs/tasks/M1-15-review-output.md`, `docs/tasks/M1-plan.md`, `docs/SPEC.md`, `CLAUDE.md`, `.claude/agents/`, `.github/pull_request_template.md`, `scripts/check-evidence.ts`, `test/unit/scripts/check-evidence.test.ts` |

## Goal

The owner finds PRs, reviews and test results hard to review: long, full of acronyms, with the decision buried. This task sets one output standard for every agent, a fixed plain-language summary at the top of each PR, fixed formats for review comments and test reports, and a CI check on the PR summary.

## Acceptance criteria

- **AC1 Standard and formats.** Given `docs/output-standard.md` and `docs/glossary.md`, then each of the Implementer, Reviewer and Tester definitions gives its output format, one good and one bad example, and a final "rewrite for a human" step; the PR template starts with the four-line summary.
- **AC2 Summary checked.** Given a PR body, when the `evidence` job runs, then it fails if `## Summary` is missing, if any of What changed, Why, What could go wrong or How to check it works is missing or empty, or if those four lines total more than 100 words.
- **AC3 Decision line.** Given a `risk:high` PR, then the job fails without a "What you need to decide" line, and on any PR it fails if that line is over 40 words.
- **AC4 Acronyms flagged.** Given an acronym in the summary that is neither in the glossary nor spelled out in brackets, then the job prints a warning naming it and does not fail.

## Evidence expected

- Named tests in `test/unit/scripts/check-evidence.test.ts` for AC2 to AC4; the files themselves for AC1. This PR's own body passes the new check.

## Out of scope

- A summarizer agent: spec 8.1 adds a role only when the agent log shows a repeated failure. Revisit after the owner tries the formats on a few PRs.
- CI checks on reviews and test reports: they are PR comments, not the PR body. The `reviewer-status` workflow is unchanged, so the approval marker works as before.

## Rollback

Revert the squash commit.
