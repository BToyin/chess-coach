# M2-03: Choose the focus and keep it for 10 games

| Field | Value |
|---|---|
| Milestone | M2 |
| Role | Tester (acceptance tests first), then Implementer (effort high) |
| Lane | – (one lane) |
| Tester | **yes** |
| Proposed risk | **medium**: `src/patterns/` and an existing command (spec 8.7) |
| Depends on | M2-02 |
| Owned paths | `src/patterns/`, `src/db/repos/focuses.ts`, `src/cli/commands/analyze.ts` |

## Goal

`coach analyze` chooses one habit to work on, by the rules of spec 6.5, and keeps it for 10 games.

## Acceptance criteria

- **AC1 Summary.** Given the last 20 analysed games, then `habitSummaries` gives, per habit, the games it applies to, the games with a slip, how many of those weren't won (a draw counts as not won) and whether it is eligible (spec 6.5). It can also be asked for the 20 analysed games before those.
- **AC2 First focus.** Given no focus, at least 5 analysed games and one with clocks, when analyze finishes, then the focus is `keep_time` with reason `first`. If no game has clocks, the evidence rule is used.
- **AC3 Kept for 10 games.** Given a focus with 9 analysed games since it was picked, then it stays; with 10, a new one is picked.
- **AC4 Evidence.** Given a new pick, then the eligible habit with the most slip games that weren't won, above 0, wins; ties go to the one with more slip games, then to list order; the same habit may be picked again.
- **AC5 Too few games.** Given 1 to 4 analysed games, then the focus is `look_at_reply` with reason `too_few_games`. When 5 are analysed it ends, and AC2 applies as if there were no focus. Given no analysed game, then no focus is stored.
- **AC6 Nothing stands out.** Given 5 or more analysed games and nothing eligible, then the focus is `look_at_reply` with reason `nothing_stands_out`, kept for 10 games.
- **AC7 Counting games.** Given older games analysed later with `--all`, then they don't count towards the 10; only games that ended after the focus was picked do.
- **AC8 Safe to repeat.** Given analyze runs twice with no new games, whatever the current focus's reason, then no second focus is stored.
- **AC9 Analysis comes first.** Given an error while choosing the focus, then the analysed games stay saved.

## Evidence expected

- The Tester's scenario tests in `test/acceptance/M2-03/` (spec 10.2).
- AC7 to AC9: named tests through `coach analyze` with the replay engine.

## Out of scope

- Printing the focus (M2-05, M2-06).

## Rollback

Revert the squash commit. Rows in `focuses` are then ignored.
