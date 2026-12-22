# M1-18: Record the owner's answers; plan `coach analyze` downloading new games first

| Field | Value |
|---|---|
| Milestone | M1 (Planner follow-up, before the week of use at stop point A) |
| Role | Planner |
| Lane | – |
| Tester | no |
| Proposed risk | **high**: the spec and task files (spec 8.7) |
| Depends on | M1-16 (PR 34) |
| Owned paths | `docs/SPEC.md`, `docs/tasks/M1-plan.md`, `docs/tasks/M1-18-owner-answers-sync-first.md`, `docs/tasks/M1-19-analyze-syncs-first.md` |

## Goal

The owner answered the open questions in the project thread on 2026-12-22, and asked for `coach analyze` to download new games itself. This task records the answers in spec section 15 and the changelog, updates the spec where it describes `coach analyze`, `coach sync` and `coach today`, and plans M1-19.

## Acceptance criteria

- **AC1 Milestone 2 timing.** Given the owner's answer ("default is fine"), then spec 15 records that M2 is planned after the M1 follow-ups, and that M2 work still starts only when the owner approves the M2 plan.
- **AC2 Game names.** Given the owner's answer ("default is fine"), then question 24's game-name item says `coach analyze` names games the way `coach report --last` does, accepted by the owner on 2026-12-22.
- **AC3 The owner's Mac.** Given the owner's answer (MacBook Air (2020), M1, 8 GB, "Stockfish 19 by the Stockfish developers"), then question 2 and the 11.1 table record the machine and engine. Question 2 says the engine version matches 11.1, gives the likely cause of the slower speed as the fanless M1 running 4 engines and throttling under sustained load, marked as likely and not measured, and says the engine count stays at 4 until M5-02 measures on the owner's Mac.
- **AC4 Agent identity.** Given the owner's answer ("no separate account for agents"), then question 7 and spec 8.8 record that the agents use the owner's account.
- **AC5 Technical defaults.** Given the owner's answer ("accept all for technical questions"), then questions 5, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21, 22, 24 and 25 each say they were accepted by the owner on 2026-12-22, and questions 3, 4, 6, 8 and 19 say they are still open.
- **AC6 Analyze downloads first, in the spec.** Given the owner's request (2026-12-22, quoted in question 27), then S2, S3, S13, the network-calls principle in section 4, stop point A in 9.0 and the M5-01 row describe `coach analyze` downloading new games first, the warning when the download fails, `--no-sync`, `coach sync` staying, and `coach today` not calling sync separately. Question 27 lists every default the Planner added.
- **AC7 M1-19 planned.** Given the request, then `docs/tasks/M1-19-analyze-syncs-first.md` exists with goal, owned paths, lane, Tester, proposed risk, dependencies, Given/When/Then criteria, evidence expected, out of scope and rollback. It settles how evidence and tests stay deterministic with no network, what analyze prints for the download, how other download errors are handled, and how `coach today` uses it, and lists each new default for the owner.
- **AC8 Plan and changelog.** Given the change, then the spec changelog has a v1.2.10 entry, and `docs/tasks/M1-plan.md` has rows for M1-18 and M1-19.

## Evidence expected

- The diffs of the files above.
- `pnpm check` passes; the PR body passes `node scripts/check-evidence.ts <body> --labels risk:high`, and lists every assumed default where the owner reads it (output standard, rule 7).

## Out of scope

- Implementing M1-19, and any change to `src/`, `test/` or `scripts/`.
- The answers still open (questions 3, 4, 6, 8 and 19).
- The M1 retrospective and the owner-time re-estimate (after the week of use).

## Rollback

Revert the squash commit. Only documents change.
