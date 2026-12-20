# M1-AUDIT: Milestone 1 audit

| Field | Value |
|---|---|
| Milestone | M1 (last) |
| Role | Reviewer |
| Lane | – |
| Tester | no |
| Proposed risk | **low** |
| Depends on | Every other M1 task merged (including M1-13) |
| Owned paths | `docs/audits/M1.md` |

## Goal

Check that auto-merged M1 work still proves what it claimed (spec 8.9).

## Acceptance criteria

- **AC1 Sample.** The audit covers a random sample of at least 3 or 25% of M1's auto-merged PRs, whichever is larger, plus every `risk:medium` PR (M1-03, M1-04, M1-05, M1-06, M1-13), and says how the sample was drawn.
- **AC2 Re-run.** For each sampled PR, the evidence commands are re-run on its merge commit, and the audit records whether the output matched and whether the evidence proves each criterion.
- **AC3 Report.** `docs/audits/M1.md` gives pass or fail per PR with reasons, and the follow-ups a failure triggers (spec 8.9).

## Evidence expected

- `docs/audits/M1.md`.

## Out of scope

- Fixing what the audit finds (new tasks).
