# M1-09: Reviewer status workflow

| Field | Value |
|---|---|
| Milestone | M1 (process fix, before the first lane PR; not part of either lane) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: `.github/`, `scripts/`, `.claude/`, `docs/tasks/` (spec 8.7) |
| Depends on | – |
| Owned paths | `.github/workflows/reviewer-status.yml`, `scripts/reviewer-status.ts`, `.claude/agents/reviewer.md`, `docs/adr/002-merge-gates.md`, `docs/adr/003-reviewer-status-action.md`, `docs/tasks/M1-09-reviewer-status.md` |

## Goal

The Reviewer's approval sets `reviewer/approved` (and `reviewer/risk-signoff`) without anyone running a command, because agent sessions can't write commit statuses (ADR 003). The owner chose this on 2026-12-18.

## Acceptance criteria

- **AC1 Approval sets the status.** Given a review submitted by the owner's login on a same-repository PR's head commit, with the line `<!-- reviewer-verdict: approved sha=<head sha> -->`, when the workflow runs, then `reviewer/approved` is set to success on that commit.
- **AC2 Nothing else sets it.** Given a review without the marker, with a marker inside a line, for another or a shortened commit, requesting changes, by another user or a bot, on an older commit, from a fork, or an edited review, then no status is set.
- **AC3 Risk sign-off.** Given the approving review also has `## Risk sign-off` with text and the line `<!-- reviewer-risk-signoff: sha=<head sha> -->`, then `reviewer/risk-signoff` is set with that text (at most 140 characters) and the `risk` job is re-run. A sign-off marker for another commit, or without text, sets nothing.
- **AC4 Safe by construction.** The workflow has no permissions by default; the job gets `statuses: write`, `actions: write` and `contents: read` only; the script runs from the default branch, not the PR's code; the review body is never interpolated into the shell.
- **AC5 Rules written down.** ADR 003 records the decision, the options and the consequences; ADR 002 and `.claude/agents/reviewer.md` say how the Reviewer approves now.

## Evidence expected

- Unit tests in `test/unit/scripts/reviewer-status.test.ts` for AC1 to AC3.
- The workflow file for AC4; ADR 003 and the diffs for AC5.
- After merge: the first Reviewer approval on a later PR shows the statuses set by the workflow (checked by the orchestrator).

## Out of scope

- A separate bot account (ADR 002).
- Changing branch protection: the required status keeps its name.

## Rollback

Revert the squash commit; the owner then sets the statuses by hand, as before.
