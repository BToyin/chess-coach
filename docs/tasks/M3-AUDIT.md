# M3-AUDIT: Milestone 3 audit

| Field | Value |
|---|---|
| Milestone | M3 (last) |
| Role | Reviewer |
| Lane | – |
| Tester | no |
| Proposed risk | **low** |
| Depends on | Every other M3 task merged |
| Owned paths | `docs/audits/M3.md` |

## Goal

Check that auto-merged M3 work still proves what it claimed (spec 8.9).

## Acceptance criteria

- **AC1 Sample.** The audit covers a random sample of at least 3 or 25% of M3's auto-merged PRs, whichever is larger, plus every PR whose final label is `risk:medium` merged since the M2 audit, and says how the sample was drawn.
- **AC2 Re-run.** For each sampled PR, the evidence commands are re-run on its merge commit, and the audit records whether the output matched and whether the evidence proves each criterion.
- **AC3 Plain words.** The audit reads every sentence `coach report` and the board page can print and lists any that a player below 1000 couldn't act on in the next game.
- **AC4 Report.** `docs/audits/M3.md` gives pass or fail per PR with reasons, and the follow-ups a failure triggers.

## Evidence expected

- `docs/audits/M3.md`.

## Out of scope

- Fixing what the audit finds (new tasks).

## Rollback

Revert the squash commit.
