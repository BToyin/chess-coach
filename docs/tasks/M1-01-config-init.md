# M1-01: Config + `coach init`

| Field | Value |
|---|---|
| Milestone | M1 (lane A, 1 of 3) |
| Role | Implementer (effort medium) |
| Lane | A |
| Tester | no |
| Proposed risk | **low** |
| Depends on | M1-00 |
| Owned paths | `src/config/`, `src/data/chesscom/http.ts`, `src/data/chesscom/player.ts`, `src/cli/commands/init.ts` |

## Goal

The owner sets up the coach once with `coach init`, and every other command loads a validated config (spec S1, 5, 12).

## Acceptance criteria

- **AC1 Writes config.** Given no config, when `coach init --username <name>` runs and chess.com knows the user, then `~/.chess-coach/config.json` is written with `timeClasses = ["rapid"]`, the default engine path and database path, and the database is created and migrated.
- **AC2 Interactive.** Given no flags, when `coach init` runs in a terminal, then it asks for the username and the engine path (with defaults shown), and writes the same config as AC1.
- **AC3 Unknown user.** Given `/pub/player/{username}` answers 404, when `coach init` runs, then it prints a "not found" error with the fix, exits with a non-zero code, and writes no config.
- **AC4 Username handling.** Given the username `" MyName "`, then it is stored trimmed with its case kept, and every chess.com URL uses it lowercased (spec 5).
- **AC5 Invalid config.** Given a config file with an invalid field (for example `timeClasses: ["bullet2"]`), when it is loaded, then a `ConfigInvalidError` names the field and the fix. Given no config file, the config-missing error says to run `coach init`.
- **AC6 Existing config.** Given a config already exists, when `coach init` runs, then it asks before overwriting (or `--force` overwrites), and never loses fields it doesn't ask about.
- **AC7 Help.** `coach init --help` documents the flags.
- **AC8 chess.com HTTP client.** Every chess.com request goes through `src/data/chesscom/http.ts`, which M1-02 reuses: requests are serial with the M1-00 delay; a 429 waits and retries with back-off up to the M1-00 limit, then fails with the rate-limit error; a network error or 5xx gives the chess.com-unavailable error; the User-Agent names the tool and adds `userAgentContact` only when the config has it (spec 12). It takes request headers and returns the status, response headers and body, and hands a 304 back to the caller rather than treating it as an error, so M1-02's conditional requests need no change to it. The player lookup for AC1 and AC3 is in `player.ts`.

## Evidence expected

- Named tests for AC1 to AC6 with an injected `fetch` (no network).
- Generated transcript: `coach init --help`. The invalid-config and missing-config errors are proved by named tests, because the fixture home's config is valid.

## Out of scope

- LLM settings beyond the schema defaults (M4). `coach doctor` (unowned, spec 12).

## Rollback

Revert the squash commit; `init` goes back to its stub.
