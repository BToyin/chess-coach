# ADR 002: Merge gates

- **Status:** accepted. **The owner chose on 2026-12-17 that the agents keep using the owner's GitHub account.**
- **Date:** 2026-12-17
- **Task:** `docs/tasks/M0-07-merge-gates.md`

## Why two extra CI jobs

Spec 8.7 lets `risk:low` and `risk:medium` PRs merge without the owner. That is only safe if the rules that decide it can't be skipped by an agent that is wrong or in a hurry. Two rules need a machine to enforce them, so CI has two more jobs (still one workflow, spec 8.8):

- **`evidence`** (`scripts/check-evidence.ts`): the PR body links its task file, has the sections of spec 8.6, gives every acceptance criterion a non-empty evidence cell, and every file it names exists at the head commit. Without it, "the evidence pack is complete" is the Implementer's own claim.
- **`risk`** (`scripts/risk-floor.ts`): computes the floor from the diff with the spec 8.7 table, and fails if the PR doesn't have exactly one risk label, the label is below the floor, the effective risk is high without the owner's approval, or it is medium without the Reviewer's `reviewer/risk-signoff` status. Without it, an agent could label a contract change `risk:low` and it would auto-merge.

Both jobs only read; neither changes the PR. They need no dependencies, so they run in seconds.

## Agent identity

**Decision:** the agents act on GitHub as the owner (spec section 15, question 7, the default).

**Consequences:**

- **Owner approval is the `owner-approved` label.** The owner can't approve a PR that GitHub thinks they opened, so a review can't be the approval. The `risk` job accepts the label only if the owner's login added it after the head commit, and a new push needs a new approval.
- **GitHub can't tell the owner from an agent.** An agent could add `owner-approved` or remove a label, and GitHub would record it as the owner. So this gate rests on the rules in `CLAUDE.md` and the agent files (agents never add `owner-approved`), and on the milestone audits (spec 8.9), which check each `risk:high` PR's approval against the owner's own record. The audits carry more weight because of this.
- **No `CODEOWNERS` file:** it would require a review from the owner, which the owner can't give on their own PRs.
- **`reviewer/approved` is a commit status** that the Reviewer sets with the owner's token. A new push clears it, because statuses belong to a commit.
- **Moving to a bot account later** needs: a second GitHub account connected to Claude, a `CODEOWNERS` file for the high-risk paths, "Require review from Code Owners" in branch protection, and the `risk` job counting the owner's approving review as approval. Record it in a new ADR.

## Details

- **The `risk` job re-runs** when labels change (`labeled`, `unlabeled`), and `evidence` when the body is edited (`edited`). A commit status doesn't start a workflow, so after setting `reviewer/risk-signoff` the Reviewer re-runs the `risk` job.
- **Owned paths** come from the task file's `Owned paths` row. Every task also owns `test/unit/`, `docs/evidence/<task>/` and `test/acceptance/<task>/`.
- **Drill item building and grading** (a medium path in 8.7) has no folder yet. Until the M3 plan names one, the job treats files under `src/drill/` whose name contains `item`, `build` or `grad`, and the folders `src/drill/items/`, `src/drill/build/` and `src/drill/grading/`, as medium. The M3 plan should confirm or change this.
- **Destructive SQL** is an added line containing `DROP TABLE|INDEX|VIEW|TRIGGER|COLUMN`, `DELETE FROM` or `TRUNCATE`, in a `.sql` file or in non-test source under `src/`. Docs and tests may mention these words. A quoted column called `"drop"` doesn't match.
- **Evidence links** should be repository paths, in backticks or as relative links. Full GitHub URLs are accepted only for branch names without a slash.

## Branch protection (the owner sets it)

Spec 8.8. Agents never change repository settings. In GitHub: Settings → Branches → Add branch ruleset (or classic rule) for `master`:

1. Require a pull request before merging (0 approvals, because the owner can't approve their own PRs). Allowed merge method: squash only.
2. Require status checks to pass, and require branches to be up to date. Checks: `check`, `evidence`, `risk`, and the status `reviewer/approved`.
3. Block force pushes and deletion.
4. Settings → General: allow auto-merge; allow squash merging only; automatically delete head branches (already on).

<!-- Throwaway change for the M0-07 gate demonstration; this PR is closed without merging. -->
