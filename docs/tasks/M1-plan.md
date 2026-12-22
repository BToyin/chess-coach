# Milestone 1 plan: the three worst blunders of my last game

> **Status:** approved as a breakdown by the owner on 2026-12-18; this PR is Gate 1 for the task files (spec 8.3).
> **Spec:** `docs/SPEC.md` v1.2.2, sections 5, 6.1–6.4, 8.4, 8.7 and 9 (M1).

## Goal

Stop point A (spec 2.3): `coach init && coach sync && coach analyze && coach report --last` works on the owner's real chess.com account. The owner then uses it for a week and decides whether to continue to M2.

## Acceptance criteria for this plan

- **AC1 Task files.** Every M1 task has a task file in `docs/tasks/` with owned paths, lane, Tester yes/no, proposed risk, dependencies, Given/When/Then acceptance criteria, evidence expected and out of scope.
- **AC2 Lanes don't overlap.** Lane A, lane B and the Tester's M1-08 own no file in common, so they can run at the same time. Within a lane, a file is shared only by tasks that run one after another.
- **AC3 Spec in step.** The spec's M1 table, lanes (8.4), risk rules (8.7), CI (3.2, 8.8) and M2-03 row match this plan, and the changelog says what changed (v1.2.2).

## Tasks and order

| Order | Task | Role · lane | Tester | Risk | Depends on | Owner input |
|---|---|---|---|---|---|---|
| – | [M1-09 Reviewer status workflow](M1-09-reviewer-status.md) | Planner | no | high | – | Approve (`.github/`, `scripts/`, `.claude/`) |
| – | [M1-10 Stop ignoring src/data/](M1-10-ignore-rules.md) | Planner | no | high | – | Approve |
| 0 | [M1-00 Lane prep](M1-00-lane-prep.md) | Planner | – | high | – | Approve (new dependency, `src/core/`, `scripts/`) |
| 1A | [M1-01 Config + init](M1-01-config-init.md) | Implementer · A | no | low | M1-00 | – |
| 2A | [M1-02 chess.com sync](M1-02-chesscom-sync.md) | Implementer · A | no | low | M1-01 | – |
| 3A | [M1-03 PGN ingest](M1-03-pgn-ingest.md) | Implementer · A | no | medium | M1-02 | – |
| 4A | [M1-11 A 304 after the month ended completes the month](M1-11-complete-on-304.md) | Planner · A | no | high | M1-02 | Decide how a 304 ends a month (done), then approve |
| 1B | [M1-04 UCI client + pool](M1-04-uci-client.md) | Implementer · B | no | medium | M1-00 | – |
| 1T | [M1-08 Engine recordings + confirmed blunders](M1-08-engine-recordings.md) | Tester + owner | – | high | M1-00 | Confirm the blunder list (about 1 session) |
| 2B | [M1-05 Eval pipeline](M1-05-eval-pipeline.md) | Implementer · B | no | medium | M1-04, M1-08, M1-01 | – |
| 3B | [M1-06 Blunder detection + context tags](M1-06-blunder-detection.md) | Implementer · B | **yes** | medium | M1-05, M1-08 | – |
| 3C | [M1-12 Keep the full PV after a bound](M1-12-bound-pv.md) | Planner · B | no | high | M1-04 | – |
| – | Integration check | Owner | – | – | Lanes A and B merged | Run init, sync, analyze on the real account (about 1 session) |
| 3D | [M1-14 Analyse the most recent games first, 20 by default](M1-14-analyze-recent.md) | Planner · B | no | high | M1-06 | Chose newest first and 20 games at the integration check, then approve |
| 4 | [M1-07 `coach report --last`](M1-07-report-last.md) | Implementer | no | low | Integration check | – |
| 4b | [M1-13 Blunders on a board](M1-13-visual-report.md) | Implementer | no | high | M1-07, M1-12 | Open the evidence page on a computer and a phone-sized window, then approve (about 1 session) |
| – | [M1-15 Make agent output easier to review](M1-15-review-output.md) | Planner | no | high | – | Approve, then try the formats on the next 3 or 4 PRs |
| 5 | [M1-AUDIT](M1-AUDIT.md) | Reviewer | – | low | M1-13 | Read the audit (about 1 session) |
| 6 | [M1-16 M1 follow-ups](M1-16-m1-followups.md) | Planner | no | high | M1-AUDIT | Approve; answer the open questions when convenient |
| 7 | [M1-17 Game names in `coach analyze`; find a Homebrew Stockfish](M1-17-analyze-dates-homebrew.md) | Tester (one test), then Implementer | yes (one test) | medium | M1-16 | – |
| 8 | [M1-18 Owner's answers; plan `coach analyze` downloading first](M1-18-owner-answers-sync-first.md) | Planner | no | high | M1-16 | Check the recorded answers and M1-19's defaults, then approve |
| 9 | [M1-19 `coach analyze` downloads new games first](M1-19-analyze-syncs-first.md) | Implementer | no | medium | M1-17, M1-18 | – |

```
M1-00 ─┬─ A: M1-01 → M1-02 → M1-03 ──────────────────┐
       │     │                                       │
       │     └──────────────┐ (config loader)        │
       ├─ B: M1-04 ─────────┼→ M1-05 → M1-06 ────────┼→ integration check → M1-07 → M1-13 → M1-AUDIT
       └─ T: M1-08 ─────────┘                        │
```

Lanes A and B run at the same time (cap 2, spec 8.4). The one link between them: `coach analyze` (M1-05) loads the config, so it waits for M1-01, the first and smallest lane A task. M1-08 is a Tester session alongside them. M1-06's Tester commits its failing acceptance tests first (spec 8.3).

Rows without an order number (M1-09, M1-10, M1-15) are process fixes outside the lanes. M1-11, M1-12 and M1-14 are fixes inside a lane; M1-16 to M1-19 are follow-ups after the audit, before the owner's week of use at stop point A.

## Changes from the spec's M1 table (spec v1.2.2)

1. **M1-00 added.** All CLI stubs live in `src/cli/program.ts`, so both lanes would edit one file outside their owned paths (a `risk:high` floor on every lane PR, and merge conflicts). M1-00 gives each command its own file, fixes `src/db/repos/` as the home of the repository files, adds `@inquirer/prompts` (spec 3.2 lists it; M0 didn't add it), and adds the errors and constants the lanes need, before contracts freeze.
2. **M1-08 added.** Recorded Stockfish output for the fixture games, and the owner-confirmed blunder list that M1-06 must match (the spec's M1-06 criterion needs that list, and no task made it).
3. **Context tags move from M2-03 to M1-06.** The `blunders` row requires phase, time bucket and facts (NOT NULL), and the M1 report shows the clock of each blunder. The tags need only plies. Blunders are stored as `unclassified` under `CLASSIFIER_VERSION` 1; M2-03 bumps the version and classifies them without re-running the engine (spec 4).
4. **No Stockfish job in CI.** A replay engine (M1-04) answers UCI from recorded output (M1-08), so tests and evidence transcripts run the real UCI client without Stockfish.
5. **Risk raised by the path floor (8.7):** M1-04 (everything under `src/engine/` is medium) and M1-03 (it changes `src/cli/commands/sync.ts`, an existing file from M1-02).
6. **Medium-risk evidence before the classifier eval exists:** the determinism test and, from M1-06, the match against the confirmed blunder list (spec 8.7).
7. **M1-08 is `risk:high`** although it only adds fixtures, so it can't auto-merge before the owner has confirmed the blunder list.
8. **M1-13 added (spec v1.2.6, D21).** The owner can't follow a game from move names, so `coach report --last` also writes a self-contained HTML page with each blunder on a board and opens it in the browser. Stop point A includes it.

## Shared formats fixed by this plan

**Repository files:** `src/db/repos/<table>.ts`, one per table, written with the task that first needs the table. A later task that needs a new query on a table it doesn't own puts the query in its own module.

**Evidence that a later task changes.** `pnpm check` re-runs every task's transcripts, so a task whose change alters an earlier task's transcript regenerates it with `pnpm evidence <earlier task>` and explains each changed line in its PR. That only happens inside one lane, so the later task lists the earlier task's evidence folder in its owned paths: M1-03 owns `docs/evidence/M1-02/`, and M1-06 owns `docs/evidence/M1-05/`. Transcripts that every task would change (the whole-CLI `--help`) are not used as evidence; M1-00 retires the M0-06 ones.

**Engine recordings** (written by M1-08, read by M1-04's replay engine):

- `test/fixtures/engine/meta.json`: `{ "idName": "<the engine's 'id name' line>", "recordedOn": "YYYY-MM-DD" }`.
- `test/fixtures/engine/recordings.jsonl`: one JSON object per engine request: `{ "fenKey", "fen", "nodes", "multipv", "lines": [...] }`, where `lines` is every line the engine printed after `go nodes <nodes>`, up to and including `bestmove`. The replay engine looks requests up by `fenKey`, `nodes` and `multipv`, and on a miss writes the request to stderr and exits with code 3, so a pipeline that asks for something unexpected fails loudly.

## How M1 runs

- From M1 the orchestrator (Planner role) runs the loop in spec 8.3 and 8.5: it starts each session with its task file, watches CI, turns on auto-merge for `risk:low` and `risk:medium` PRs that meet 8.7, escalates `risk:high` PRs, and writes the agent-log row per task.
- Branches: `task/M1-<nn>-<slug>`, deleted on merge.
- Models (spec 15, question 6): Opus 5.5 for every M1 session; effort high for M1-04, M1-05 and M1-06, medium otherwise.

## Owner time

About 4 sessions (spec 9.0 estimated 4–5): this plan PR and M1-00; confirming the blunder list (M1-08); the integration check; reading the audit.

## Environment notes

- `api.chess.com` is reachable from the cloud environment (allowed during M0-05), but tests and evidence never use the network.
- M1-04, M1-05 and M1-08 need a Stockfish binary in their session. The official release binaries are on GitHub (`github.com/official-stockfish/Stockfish/releases`), which the cloud environment can reach. The owner installs Stockfish locally before the integration check.

## Definition of done for M1

- All M1 tasks merged and the audit written.
- The owner's integration check passed, and `coach report --last` works on the real account (stop point A).
