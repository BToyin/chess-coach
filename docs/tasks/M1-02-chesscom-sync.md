# M1-02: chess.com sync

| Field | Value |
|---|---|
| Milestone | M1 (lane A, 2 of 3) |
| Role | Implementer (effort medium) |
| Lane | A |
| Tester | no |
| Proposed risk | **low** |
| Depends on | M1-01 |
| Owned paths | `src/data/chesscom/`, `src/db/repos/archives.ts`, `src/db/repos/games.ts`, `src/cli/commands/sync.ts` |

## Goal

`coach sync` downloads the owner's finished games from the chess.com public API, politely and incrementally (spec S2, 4, 5, 12).

## Acceptance criteria

- **AC1 Archives.** Given the archive list, when `coach sync` runs, then it fetches each month not yet complete, stores an `archives` row with `etag`, `last_modified` and `fetched_at`, and marks a month complete once it is in the past and was fetched after it ended.
- **AC2 Conditional requests.** Given a stored ETag or Last-Modified, then the request sends `If-None-Match` / `If-Modified-Since`; given a 304, nothing is stored or changed for that month. Complete months are never requested again.
- **AC3 Filtering.** Given a month with rapid, blitz, daily and variant games, then only `rules = "chess"` games in the configured time classes are stored.
- **AC4 Game fields.** Given a stored game, then `my_color` is set by comparing the config username case-insensitively with `white.username` and `black.username`; `base_ms` and `increment_ms` are parsed from `time_control` (`600+5` gives 600000 and 5000) and are null when it can't be parsed; result and termination are from the owner's side.
- **AC5 Etiquette.** Requests are serial with the M1-00 delay; a 429 waits and retries with back-off up to the M1-00 limit, then fails with the rate-limit error; the User-Agent names the tool and adds `userAgentContact` only when the config has it.
- **AC6 Idempotent.** Given a second run against the same responses, then no new rows are written and no complete month is fetched.
- **AC7 Errors.** A network error or 5xx gives the chess.com-unavailable error with its fix, and games already stored are kept.
- **AC8 Output.** `coach sync` prints how many new games it stored per month and in total; `--verbose` logs each HTTP request.

## Evidence expected

- Named tests for AC1 to AC7 against the M0-05 recorded archive JSON (`test/fixtures/chesscom/`) through an injected `fetch`; no network.
- Generated transcript: `coach sync --help`.

## Out of scope

- Parsing the PGN into plies (M1-03). Any game source other than chess.com.

## Rollback

Revert the squash commit; `sync` goes back to its stub. Stored rows in a local database are unaffected.
