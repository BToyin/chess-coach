# ADR 003: The Reviewer's statuses are set by a workflow

- **Status:** proposed. The owner chose this option on 2026-12-18 (option 2 of three); accepted when its PR merges.
- **Spec:** 8.3, 8.6, 8.7, 8.8. Builds on ADR 002.

## Context

Branch protection requires the commit status `reviewer/approved`, and the `risk` job reads `reviewer/risk-signoff` on `risk:medium` PRs (ADR 002). The Reviewer was meant to set both with the owner's token. On PR 15 the cloud session's GitHub proxy refused the write (HTTP 403, "Write access to this GitHub API path is not permitted through this proxy"), so no agent can set them, and every PR would need the owner to run a command. Spec 8.8 allows another workflow only with a measured need and an ADR: this is both.

Options the owner was offered:

1. The owner sets the status by hand after each approval. No change, but a manual step on every PR.
2. **A workflow sets it when the Reviewer posts an approving review**, using the workflow's own `GITHUB_TOKEN`. Chosen.
3. A stronger token for the agents. Rejected: more access than they need.

## Decision

`.github/workflows/reviewer-status.yml` runs on `pull_request_review` (`submitted`) and runs `scripts/reviewer-status.ts` **from the default branch**, never from the PR's code. It sets `reviewer/approved` (and `reviewer/risk-signoff`) on the PR's head commit only when **all** of these hold:

- the review is `APPROVED` or `COMMENTED` (agents can't approve PRs their own account opened, so the Reviewer comments);
- it was written by the repository owner's login, as a user, not a bot (ADR 002: the agents act as the owner);
- the PR's branch is in this repository, not a fork;
- the review is on the PR's current head commit;
- the body has the line `<!-- reviewer-verdict: approved sha=<head sha> -->`, naming that same commit in full.

For `risk:medium`, the review also has a `## Risk sign-off` heading with the sign-off text on its first line, and the line `<!-- reviewer-risk-signoff: sha=<head sha> -->`. The script then sets `reviewer/risk-signoff` with that text, and re-runs the `risk` job, because a status doesn't start a workflow.

The review body is untrusted: the script reads it from the event file and only matches fixed patterns. The job's token can write statuses and re-run jobs, nothing else.

## Consequences

- **The Reviewer approves by posting its review**, with the marker, instead of calling the statuses API. A changes-requested review simply has no marker. `.claude/agents/reviewer.md` says this.
- **"Genuine Reviewer approval" means a marked review from the owner's account.** GitHub can't tell an agent from the owner (ADR 002), so this is the same trust as before: any session with the owner's token could already have written the status. The marker makes approval deliberate and tied to one commit; a stray "LGTM" or a review on an older commit sets nothing; other users and forks can't trigger it. The milestone audits (spec 8.9) still check approvals.
- **A new push still clears approval**, because the status belongs to the old commit, and the Reviewer reviews again.
- **A PR that changes this workflow** runs its own version on its own reviews, as GitHub runs `pull_request_review` workflows from the PR's merge ref. Such a PR touches `.github/`, so it is `risk:high` and can't merge without the owner's `owner-approved` label.
- **This PR itself** can't use the workflow (the script isn't on the default branch yet), so the owner sets `reviewer/approved` on it by hand once.
- **Moving to a bot account later** (ADR 002) would let the Reviewer approve with a real GitHub review; this workflow could then check for the bot's `APPROVED` review instead of the marker. Record that in a new ADR.
