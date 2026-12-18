# M1-04: UCI client + engine pool

| Field | Value |
|---|---|
| Milestone | M1 (lane B, 1 of 3) |
| Role | Implementer (effort high) |
| Lane | B |
| Tester | no |
| Proposed risk | **medium**: everything under `src/engine/` (spec 8.7) |
| Depends on | M1-00 |
| Owned paths | `src/engine/`, `test/tools/replay-engine.ts` |

## Goal

Our own thin UCI client and a pool of single-threaded Stockfish processes with deterministic settings (spec 3.2, 6.1), plus a replay engine so that tests, evals and evidence never need Stockfish (spec 8.8).

## Acceptance criteria

- **AC1 Settings.** Given a request, then the client sends `Threads=1`, `Hash=64`, the request's `MultiPV`, `ucinewgame`, `position fen …` and `go nodes <n>`, using the constants in `src/core/constants.ts`.
- **AC2 Parsing.** Given recorded output, then `info` lines are parsed into cp or mate (from the side to move), depth, nodes, MultiPV index and PV, and `bestmove` into the best move; the final line per MultiPV index wins. Covers mate for and against, `bestmove (none)` in mate and stalemate, and lines with `upperbound`/`lowerbound`.
- **AC3 Determinism.** Given the same FEN and settings, when evaluated 3 times, then the results are identical (with the replay engine in CI; with real Stockfish in a local test that is skipped when no binary is found).
- **AC4 Hung engine.** Given an engine that stops answering, then after the M1-00 timeout it is killed and restarted, and the request is retried once before the engine-timeout error.
- **AC5 Missing or crashing engine.** A missing binary gives "Stockfish not found at <path>" with the fix; an engine that exits mid-request gives the engine-crashed error, and the pool replaces it.
- **AC6 Pool.** The pool runs `max(1, min(cores − 1, 4))` processes (constants), each single-threaded, takes requests from one queue, and shuts all processes down on close.
- **AC7 Version.** The client reads the binary's `id name` for the eval cache key. The PR says which Stockfish release is current on the official site, and when it was checked (M0-02 found 19).
- **AC8 Replay engine.** `test/tools/replay-engine.ts` answers the UCI commands above from the recordings format in the M1 plan, and on a request with no recording writes it to stderr and exits with code 3. Unit tests use it with a small hand-made recording.

## Evidence expected

- Named tests for AC1 to AC8; the local real-engine test's output pasted in the PR (it is skipped in CI).
- Medium-risk evidence (spec 8.7, M1): the AC3 determinism test.

## Out of scope

- What gets evaluated and caching (M1-05). Recording the fixture games (M1-08).

## Rollback

Revert the squash commit. Nothing outside `src/engine/` uses it until M1-05.
