# Milestone 0 plan: Foundations

> **Status:** proposed by the Planner, waiting for owner approval (Gate 1, spec section 8.3).
> **Spec:** `docs/SPEC.md` v1.2.1, sections 3, 5, 8 and 9 (M0).

## Goal

Everything Milestone 1 needs before two Implementer lanes can work in parallel: the language decision, a working project with CI, frozen contracts and schema, anonymised test fixtures, the agent setup and the merge gates.

## Tasks and order

The spec lists the M0 tasks without an order. Two dependencies set it:

- The scaffold (M0-01) and the contracts depend on the language, so the **library spike (M0-02) goes first**.
- The fixture loader (M0-04) and the fixtures (M0-05) share one format, defined in the contracts (M0-03), so they can run side by side after it.

| Order | Task | Role | Risk | Depends on | Owner input needed |
|---|---|---|---|---|---|
| 1 | [M0-02 Library spike](M0-02-library-spike.md) | Implementer | high | – | Approve the language and licence decisions in ADR 001 |
| 2 | [M0-01 Scaffold + CI](M0-01-scaffold-ci.md) | Planner | high | M0-02 | Approve the CI workflow (first CI PR) |
| 3 | [M0-03 Contracts](M0-03-contracts.md) | Planner | high | M0-01 | Approve |
| 4a | [M0-04 Schema](M0-04-schema.md) | Planner | high | M0-03 | Approve |
| 4b | [M0-05 Fixtures](M0-05-fixtures.md) | Tester | low | M0-03 | chess.com username; which game has the missed rook skewer |
| 5 | [M0-06 Agent setup](M0-06-agent-setup.md) | Planner | high | M0-01 to M0-05 | Approve |
| 6 | [M0-07 Merge gates](M0-07-merge-gates.md) | Planner + owner | high | M0-06 | Set branch protection; decide the agent GitHub identity |

Tasks 4a and 4b are the only ones that may run at the same time.

## How M0 runs

- **The owner orchestrates** (spec 8.5). Each task runs in a fresh Claude Code session with its task file. The role definitions in `.claude/agents/` don't exist until M0-06, so until then the session prompt names the role and points to spec section 8.1.
- **Every M0 PR is `risk:high` except M0-05**, so the owner approves and merges them. M0-05 is merged by the owner as well, because the merge gates (M0-07) don't exist yet.
- **Evidence packs before the template exists:** PRs for M0-02 to M0-05 put the evidence table from spec 8.6 in the PR body by hand. From M0-06 on, the PR template is used.
- **Branch names:** `task/M0-<nn>-<slug>`. A branch is deleted as soon as its PR merges; the repository's "Automatically delete head branches" setting does this (spec 8.9).

## Owner time

About 6–8 sessions of 25 minutes (spec 9.0): this plan, six `risk:high` approvals, the fixture input for M0-05, and branch protection in M0-07.

## Known blockers and decisions to make

1. **chess.com API access from cloud sessions.** `api.chess.com` is not on this cloud environment's allowed hosts. M0-05 needs it to fetch the owner's games. Either the M0-05 session runs on the owner's computer, or the host is added to the cloud environment when M0-05 starts.
2. **`chessops` is GPL-3.0-or-later** (npm registry, checked 2026-12-16). The repository is public and has no licence yet. M0-02 records the options in ADR 001 and the owner decides: licence the repository under the GPL, or use the BSD-licensed `chess.js` with our own attack maps (the spec's existing fallback).
3. **chess.com username** (spec section 15, question 1): needed by M0-05. It is used only in the Tester's local session and is never committed (spec section 4).
4. **Agent GitHub identity** (spec section 15, question 7): needed by M0-07.

## Definition of done for M0

- All seven tasks merged.
- `pnpm check` and the CI `check`, `evidence` and `risk` jobs pass on `master`.
- Branch protection on `master` matches spec 8.8, and a throwaway PR showed each gate blocking a merge.
- The M1 plan can be written against frozen contracts and schema.
