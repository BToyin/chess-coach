# M1-02: chess.com sync

| Field | Value |
|---|---|
| Milestone | M1 (lane A, 2 of 3) |
| Role | Implementer (effort medium) |
| Lane | A |
| Tester | no |
| Proposed risk | **low** |
| Depends on | M1-01 (config, and the HTTP client in `src/data/chesscom/http.ts`) |
| Owned paths | `src/data/chesscom/archives.ts`, `src/data/chesscom/games.ts`, `src/data/chesscom/schemas.ts`, `src/db/repos/archives.ts`, `src/db/repos/games.ts`, `src/cli/commands/sync.ts` |

## Goal

`coach sync` downloads the owner's finished games from the chess.com public API, politely and incrementally (spec S2, 4, 5, 12).

## Acceptance criteria

- **AC1 Archives.** Given the archive list, when `coach sync` runs, then it fetches each month not yet complete, stores an `archives` row with `etag`, `last_modified` and `fetched_at`, and marks a month complete once it is in the past and was fetched after it ended.
- **AC2 Conditional requests.** Given a stored ETag or Last-Modified, then the request sends `If-None-Match` / `If-Modified-Since`; given a 304, no games are stored and nothing else changes for that month, except that a 304 after the month ended marks it complete (M1-11, owner's decision). Complete months are never requested again.
- **AC3 Filtering.** Given a month with rapid, blitz, daily and variant games, then only `rules = "chess"` games in the configured time classes are stored.
- **AC4 Game fields.** Given a stored game, then `my_color` is set by comparing the config username case-insensitively with `white.username` and `black.username`; `base_ms` and `increment_ms` are parsed from `time_control` (`600+5` gives 600000 and 5000) and are null when it can't be parsed; `result` is the PGN result (`1-0`, `0-1` or `1/2-1/2`, the `Game` contract and schema), and `termination` is the PGN `Termination` tag.
- **AC5 Etiquette.** Every request goes through M1-01's HTTP client (serial, 429 back-off, User-Agent); a test shows a 429 during a month fetch is retried and the run continues.
- **AC6 Idempotent.** Given a second run against the same responses, then no new rows are written and no complete month is fetched.
- **AC7 Errors.** A network error or 5xx gives the chess.com-unavailable error with its fix, and games already stored are kept.
- **AC8 Output.** `coach sync` prints how many new games it stored per month and in total; `--verbose` logs each HTTP request.

## Evidence expected

- Named tests for AC1 to AC7 through an injected `fetch`; no network. The M0-05 recorded archive JSON (`test/fixtures/chesscom/`) holds only rapid standard games and no headers, so filtering, ETag/304 and error cases use responses built in the tests from it.
- Generated transcript: `coach sync --help`.

## Out of scope

- Parsing the PGN into plies (M1-03). Any game source other than chess.com.

## Rollback

Revert the squash commit; `sync` goes back to its stub. Stored rows in a local database are unaffected.
