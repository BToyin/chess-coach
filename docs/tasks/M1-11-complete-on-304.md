# M1-11: A 304 after the month ended completes the month

| Field | Value |
|---|---|
| Milestone | M1 (follow-up to M1-02, owner's decision) |
| Role | Planner |
| Lane | A |
| Tester | no |
| Proposed risk | **high**: the spec and task files (spec 8.7) |
| Depends on | M1-02 |
| Owned paths | `src/data/chesscom/archives.ts`, `test/acceptance/M1-02/sync.test.ts`, `docs/tasks/M1-02-chesscom-sync.md`, `docs/tasks/M1-11-complete-on-304.md`, `docs/SPEC.md` |

## Goal

M1-02 AC2 said a 304 changes nothing. A month last fetched before it ended then never becomes complete, because chess.com keeps answering 304, and it costs one request per sync for as long as chess.com keeps its ETag. With daily syncs, about one such month builds up each month. Found by the Reviewer in PR 22; the owner chose to mark the month complete.

This PR also records the open questions that the M1-01, M1-02 and M1-03 PRs raised, in spec 15, so the M2 plan can settle them.

## Acceptance criteria

- **AC1 Complete on a late 304.** Given a stored month that is not complete, when chess.com answers 304 at a time when the month has ended (spec 5, with the M1-02 margin), then the month is marked complete with that `fetched_at`, its ETag, Last-Modified and games are unchanged, and it is never requested again.
- **AC2 Unchanged before the month ends.** Given a 304 while the month can still gain games, then nothing is stored or changed (M1-02's AC2 test still passes).

## Evidence expected

- Named tests in `test/acceptance/M1-02/sync.test.ts`; the AC1 test fails without the code change.

## Rollback

Revert the squash commit.
