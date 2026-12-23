# M1-19: `coach analyze` downloads new games first

| Field | Value |
|---|---|
| Milestone | M1 (follow-up to the owner's first real runs, before the week of use at stop point A) |
| Role | Tester (one line in an M1-17 test, committed first), then Implementer (effort medium) |
| Lane | – (after M1-17) |
| Tester | **yes**, only to add `--no-sync` where `test/acceptance/M1-17/names.test.ts` (Tester-written) runs `coach analyze`, which only a Tester may change (spec 8.3). The rest is plumbing between two built commands, not chess judgement (spec 8.1) |
| Proposed risk | **medium**: it changes existing files under `src/` (spec 8.7). No change to `src/core/`, `src/analysis/`, `src/engine/`, `src/data/` or `scripts/` |
| Depends on | M1-17 (it also changes `src/cli/commands/analyze.ts` and the same `commands.txt` files; start from `master` after it merges), M1-18 |
| Owned paths | `src/cli/commands/analyze.ts`, `src/cli/commands/sync.ts` (to share the download step, and one help sentence), `src/cli/program.ts` (the `analyze` description line only), `README.md`, `test/acceptance/M1-19/` (new), `test/acceptance/M1-17/names.test.ts` (Tester's commit only, `--no-sync`), `test/acceptance/M1-13/helpers.ts` (`--no-sync` in `fixturePage()` only), `test/unit/cli/analyze.test.ts`, `test/unit/cli/sync.test.ts` (new, if needed), `docs/evidence/M1-02/`, `docs/evidence/M1-03/`, `docs/evidence/M1-05/`, `docs/evidence/M1-06/`, `docs/evidence/M1-07/`, `docs/evidence/M1-13/`, `docs/evidence/M1-14/`, `docs/evidence/M1-17/`, `docs/evidence/M1-19/` (new) |

## Goal

The owner asked on 2026-12-22: "Yes, I think so. Running Coach Analyze without first running Coach Sync is pretty much useless if Coach Analyze doesn't automatically pull the latest games." So `coach analyze` first downloads new games from chess.com, exactly as `coach sync` does, then analyses. `coach sync` stays as its own command, for downloading without analysing (spec S2, S3, question 27).

`runSync` in `src/cli/commands/sync.ts` already does the whole download and stores each game's moves, with `fetch`, `sleep` and `now` injectable. Reuse it; don't write a second download. It reports each month through `out`; analyze gives it its own `out` and prints one line from the result instead (AC2).

## Design settled here

**No network in tests or evidence.** Two rules keep every test and transcript deterministic and offline:

1. **The download is a dependency the CLI passes in.** `runAnalyze` and `analyzeCommand` download only when their deps carry the download step (for example `deps.download?: () => Promise<…>`, or `deps.fetch` together with an explicit `sync: true`; the Implementer picks the shape). Left out, they don't download. The commander action in `configure()` passes the real download unless `--no-sync` is given. So tests that call `runAnalyze` without it (M1-05, M1-06, M1-14) make no request and pass unchanged (AC6). Two tests run the real `coach analyze` command in a child process and would download: `fixturePage()` in `test/acceptance/M1-13/helpers.ts` and `test/acceptance/M1-17/names.test.ts`. Each gets `--no-sync` on its `coach analyze` line and nothing else; the M1-17 one is changed by the Tester in a first commit (AC6).
2. **Every evidence command uses `--no-sync`.** The fixture home (`scripts/evidence.ts`) has a real network, and its player `Me` could be a real chess.com account. So each `coach analyze` line in the `commands.txt` of M1-05, M1-06, M1-07, M1-13, M1-14 and M1-17 becomes `coach analyze --no-sync` (keeping M1-17's `TZ=UTC`), and their transcripts are regenerated. A named test in `test/acceptance/M1-19/` fails if any `docs/evidence/*/commands.txt` runs `coach analyze` without `--no-sync` or `--help` (AC7). `scripts/evidence.ts` is not changed.

The download itself is proved by named tests with a fake chess.com: an injected `fetch` answering from the recorded archives in `test/fixtures/chesscom/` (reuse `test/acceptance/M1-02/helpers.ts`), and a fake engine through `openEngine`. The recorded archive games are not the fixture games of `test/fixtures/games/`, so the replay engine has no recordings for them.

**Errors during the download.**

| Error | What analyze does | Exit code |
|---|---|---|
| `ChessComUnavailableError` (offline, timeout, 5xx, unreadable answer) | Warns, then analyses the games already saved, including any stored before the error | 0 if the analysis works |
| `ChessComRateLimitedError` (keeps answering 429) | Same as above | 0 if the analysis works |
| `ChessComNotFoundError` (chess.com doesn't know the username) | Stops: `Error:` and `Fix:` lines as `coach sync` prints, then one line pointing to `--no-sync`. No engine started | 1 |
| Config missing or invalid | Stops as now, before any request | 1 |
| Database errors | Stop as now | 1 |

**`coach today` (S13, M5-01)** runs analyze, which downloads; it doesn't call sync separately.

## New defaults for the owner

Each is built as listed unless the owner says otherwise before this task's PR merges. They are also in spec 15, question 27, and in M1-18's PR.

- Rate-limiting is treated like being offline: a warning, then the games already saved.
- A username chess.com doesn't know stops analyze (exit code 1, nothing analysed), and points to `--no-sync`.
- Exit code 0 when only the download failed.
- One line for the download, not one per month; unreadable games counted, never named by id.
- A `Checking chess.com for new games…` progress line in a terminal while it waits.
- `--no-sync` to skip the download; evidence uses it.

## Acceptance criteria

- **AC1 Downloads, then analyses.** Given a config, a fake chess.com with games not yet in the database, and a fake engine, when `coach analyze` runs with the download (the default), then it stores the new games and their moves exactly as `coach sync` would (the same requests, conditional headers and skipped complete months), before it chooses which games to analyse. So the new games are analysed in the same run, newest first, within the 20-game window or `--recent`/`--all`.
- **AC2 One line for the download.** Given the download worked, then before any analysis output analyze prints exactly one line on stdout: `Checked chess.com: no new games.`, `Checked chess.com: 1 new game.` or `Checked chess.com: <n> new games.`. When games were skipped because they can't be read (bad game data or a PGN that can't be read), the line ends ` (<k> unreadable game skipped).` or ` (<k> unreadable games skipped).` in place of the full stop. There are no per-month lines, and no line contains a game id, username, rating or link (spec 4, M1-17 AC2). When nothing is left to analyse, the existing "Nothing to analyse" message follows it.
- **AC3 Progress while downloading.** Given a progress callback (a terminal), when the download runs, then the progress line shows `Checking chess.com for new games…`, and it is cleared before the next output. Without one, nothing extra is printed.
- **AC4 Offline or rate-limited: warn and carry on.** Given the fake chess.com fails with a network error, a timeout or a 5xx, or keeps answering 429, when analyze runs, then it prints one line on stderr, `Warning: <the error's message>; new games may be missing. Analysing the games already saved.` (for example `Warning: Could not reach chess.com; new games may be missing. Analysing the games already saved.`), with no `Fix:` line. It then analyses the games already saved, including any stored before the failure, prints its usual output, and exits 0 when the analysis works.
- **AC5 Unknown username: stop.** Given chess.com has no archives for the configured username, when analyze runs, then it prints the `Error:` and `Fix:` lines of `ChessComNotFoundError`, then `To analyse the games already saved, run "coach analyze --no-sync".`, starts no engine, and exits 1. Given a missing or invalid config, then it stops as now, before any request.
- **AC6 Tests stay offline.** Given code that calls `runAnalyze` or `analyzeCommand` without the download dependency, then it makes no request and behaves exactly as before; the acceptance tests of M1-05, M1-06 and M1-14 pass unchanged. Given the two tests that run the `coach analyze` command in a child process (`test/acceptance/M1-13/helpers.ts` and `test/acceptance/M1-17/names.test.ts`), then each runs it with `--no-sync`, that is their only change, and they pass.
- **AC7 `--no-sync` and offline evidence.** Given `coach analyze --no-sync` (alone, or with `--recent <n>` or `--all`), then it makes no request, prints nothing about chess.com, and its output is the same as before this task. Given the evidence commands of M1-05, M1-06, M1-07, M1-13, M1-14 and M1-17, then every `coach analyze` line except `--help` has `--no-sync`, and their regenerated transcripts differ from the old ones only in the command line and file name. A named test fails if any `docs/evidence/*/commands.txt`, or any file under `test/` that runs the `coach analyze` command in a child process, runs it without `--no-sync` or `--help`.
- **AC8 The CLI downloads by default.** Given the `coach analyze` command as the owner types it, without `--no-sync`, then its action passes the real download (the global `fetch`) to `runAnalyze`; with `--no-sync` it passes none. A named test shows both, without network (for example by stubbing the global `fetch`, or by testing an exported function that builds the action's deps from the options).
- **AC9 `coach sync` unchanged.** Given `coach sync`, then it behaves and prints as before, and the M1-02 and M1-03 tests pass unchanged. Its help adds one sentence saying that `coach analyze` runs the same download first.
- **AC10 Docs.** Given the change, then `coach analyze --help` and the README describe the download, the warning when it fails, the stop on an unknown username, and `--no-sync`. The `analyze` description in `coach --help` mentions the download.

## Evidence expected

- **AC1 to AC5, AC8:** named tests in `test/acceptance/M1-19/` with the injected `fetch` (recorded archives), `sleep` and `now`, and a fake engine through `openEngine`.
- **AC6:** the Tester's one-line commit to `test/acceptance/M1-17/names.test.ts` and the one-line change to `test/acceptance/M1-13/helpers.ts`, with the M1-13 and M1-17 tests passing.
- **AC7:** the guard test in `test/acceptance/M1-19/`, covering `commands.txt` files and child-process runs under `test/`; the regenerated transcripts in `docs/evidence/M1-05/`, `M1-06/`, `M1-07/`, `M1-13/`, `M1-14/` and `M1-17/`, with the changed lines explained in the PR.
- **AC9:** the M1-02 and M1-03 tests unchanged; the regenerated `coach sync --help` transcripts in `docs/evidence/M1-02/` and `M1-03/`.
- **AC10:** transcripts in `docs/evidence/M1-19/` from `coach analyze --help`, `coach sync --help` and `TZ=UTC coach analyze --no-sync` on the fixture database; the README diff.
- `pnpm check` passes. Since the PR changes existing `src/` files outside `src/analysis/` and `src/engine/`, the Reviewer's risk sign-off is enough (spec 8.7).

## Out of scope

- Any change to `src/data/` (the client, sync or ingest), `src/core/` or `scripts/evidence.ts`.
- A limit on how long a `Retry-After` wait may last (question 12, at M2).
- `coach today` itself (M5-01), and extending the AC7 guard to it.
- Changing `coach report`'s messages, which still point to `coach sync` when there are no games.
- A `--verbose` option for analyze.

## Rollback

Revert the squash commit: `coach analyze` stops downloading, and the evidence commands lose `--no-sync`. Nothing in the database changes shape: the download stores the same rows as `coach sync`.
