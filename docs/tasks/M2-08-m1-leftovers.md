# M2-08: Use the new limits and error texts

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Implementer (effort medium; Sonnet 5.5, spec 15 question 6) |
| Lane | – (one lane) |
| Tester | no |
| Proposed risk | **medium**: changes existing files |
| Depends on | M2-07 |
| Owned paths | `src/data/chesscom/`, `src/config/`, `src/cli/commands/init.ts`, `src/cli/commands/analyze.ts`, `src/cli/install-hint.ts`, `test/acceptance/M1-01/`, `test/acceptance/M1-02/`, `test/acceptance/M1-17/`, `docs/evidence/M1-01/`, `docs/evidence/M1-17/` |

## Goal

The behaviour the owner accepted in spec 15, questions 10, 12 and 25, using what M2-00 put in `src/core/`.

## Acceptance criteria

- **AC1 Long waits.** Given chess.com asks for a wait longer than `CHESSCOM_RETRY_AFTER_MAX_MS`, then the command stops with `ChessComRateLimitedError` and doesn't retry early; a shorter wait is kept to, as now.
- **AC2 Month end.** Then `src/data/chesscom/archives.ts` reads `MONTH_END_MARGIN_MS` from `src/core/`, with no change in behaviour.
- **AC3 Config fix.** Given an invalid config field, then the fix says to edit that field.
- **AC4 Name not found.** Given `coach init` with a username chess.com doesn't know, then the fix says to check the username.
- **AC5 Install hint.** Given macOS and no Stockfish, then the `brew install stockfish` hint comes from the error's own fix, and is printed once.

## Evidence expected

- Named tests per AC with an injected `fetch`, clock and platform.

## Out of scope

- Anything else in spec 15.

## Rollback

Revert the squash commit.
