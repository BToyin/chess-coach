# M2-01: Who wins a series of captures (SEE)

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Tester (acceptance tests first), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **medium**: `src/analysis/` (spec 8.7) |
| Depends on | M2-00 |
| Owned paths | `src/analysis/see.ts`, `src/analysis/index.ts` |

## Goal

Tell whether a piece can be taken for free, so the coach can say "you left a knight that could be taken for free" in plain words.

## Acceptance criteria

- **AC1 Fixture positions.** Given every `see` position in `test/fixtures/positions.json`, when `see(fen, uci)` runs, then it returns the expected value.
- **AC2 X-rays.** Given attackers lined up behind each other, then the ones behind join the exchange once the front one has captured.
- **AC3 Pins and the king.** Given a pinned piece, then it takes part only when its capture is legal; given a king, it never captures onto a square still attacked.
- **AC4 En passant and promotion.** Given an en-passant capture or a capturing promotion, then the pawn taken and the promoted piece are counted.
- **AC5 Not a capture.** Given a legal move that captures nothing, then the result is 0 or less, never above 0; given an illegal move, it throws.

## Evidence expected

- The Tester's tests in `test/acceptance/M2-01/`, with at least 30 hand-checked positions in all (spec 6.3).
- Medium-risk evidence: the determinism test and the confirmed-blunders match (spec 8.7).

## Out of scope

- Forks, pins and skewers as labels (paused, D22).

## Rollback

Revert the squash commit.
