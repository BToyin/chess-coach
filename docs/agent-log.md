# Agent log

One row per task (spec 10.6). The orchestrator adds a row when a task's PR merges; the milestone audit fills in evidence quality, and later defects are added when they're traced.

During M0 the owner orchestrated (spec 8.5) and there was no Reviewer yet, so review rounds are 0 and every PR was merged on the owner's approval. Wall-clock time and cost weren't recorded in M0; "–" means not recorded or not applicable.

| Task | Role, model, effort | Risk: proposed → final; merged by | Evidence quality (audit) | Wall-clock; cost | CI green on first push? | Review rounds | Human interventions | Acceptance tests edited by implementer | Defects found later |
|---|---|---|---|---|---|---|---|---|---|
| M0 plan ([#6](https://github.com/BToyin/chess-coach/pull/6)) | Planner, opus-5-5, high | high → high; owner | – | –; – | – (no CI yet) | 0 | 0 | 0 | – |
| M0-02 Library spike ([#7](https://github.com/BToyin/chess-coach/pull/7)) | Implementer, opus-5-5, high | high → high; owner | – | –; – | – (no CI yet) | 0 | 1: licence decision (GPL with chessops, ADR 001) | 0 | – |
| M0-01 Scaffold + CI ([#8](https://github.com/BToyin/chess-coach/pull/8)) | Planner, opus-5-5, high | high → high; owner | – | –; – | yes | 0 | 0 | 0 | 1: the `data/` ignore rules in `.gitignore` and `biome.json` also matched `src/data/`, so Biome skipped it (fixed by M1-10) |
| M0-03 Contracts ([#9](https://github.com/BToyin/chess-coach/pull/9)) | Planner, opus-5-5, high | high → high; owner | – | –; – | yes | 0 | 0 | 0 | – |
| M0-04 Schema ([#10](https://github.com/BToyin/chess-coach/pull/10)) | Planner, opus-5-5, high | high → high; owner | – | –; – | yes | 0 | 0 | 0 | – |
| M0-05 Fixtures ([#11](https://github.com/BToyin/chess-coach/pull/11)) | Tester, opus-5-5, high | low → low; owner | – | –; – | yes | 0 | 1: username, the skewer game, and allowing api.chess.com in the cloud environment | 0 | – |

## M1

Added by the Planner after the M1 audit (M1-16), from the PRs on GitHub. How to read the M1 rows:

- **Effort** is the one the M1 plan set for the task; the actual session settings weren't recorded.
- **Wall-clock** is the time the PR was open, from opening to merge. For `risk:high` PRs most of it is waiting for the owner. Agent session time and cost weren't visible.
- **CI green on first push** means the `check` job on the first commit CI ran. On `risk:high` PRs the `risk` job is red by design until the owner adds `owner-approved`, so it isn't counted.
- **Review rounds** count the Reviewer's verdicts on new work. Re-approvals after merging `master` into the branch aren't counted.
- **Evidence quality** comes from the M1 audit (`docs/audits/M1.md`). PRs the audit didn't sample have "–".

| Task | Role, model, effort | Risk: proposed → final; merged by | Evidence quality (audit) | Wall-clock; cost | CI green on first push? | Review rounds | Human interventions | Acceptance tests edited by implementer | Defects found later |
|---|---|---|---|---|---|---|---|---|---|
| M1 plan ([#15](https://github.com/BToyin/chess-coach/pull/15)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 27 h; – | yes | 3 | 1: round 2 still had changes requested, so it went to the owner | 0 | – |
| M1-09 Reviewer status workflow ([#16](https://github.com/BToyin/chess-coach/pull/16)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 18 h; – | yes | 0 (it builds the Reviewer's status step) | 0 | 0 | – |
| M1-00 Lane prep ([#17](https://github.com/BToyin/chess-coach/pull/17)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 20 min; – | yes | 2 | 0 | 0 | – |
| M1-01 Config + init ([#18](https://github.com/BToyin/chess-coach/pull/18)) | Implementer (lane A), opus-5-5, medium | low → medium (over 400 non-test lines); auto-merge | pass (M1 audit) | PR open 20 min; – | no | 2 | 0 | 0 | – |
| M1-08 Engine recordings + confirmed blunders ([#19](https://github.com/BToyin/chess-coach/pull/19)) | Tester, opus-5-5, medium | high → high; owner | – | PR open 30 h; – | yes | 3 | 2: the owner confirmed the blunder list, and chose the rule 2 reading (D20) and no hand-picked blunders | 0 | – |
| M1-04 UCI client + pool ([#20](https://github.com/BToyin/chess-coach/pull/20)) | Implementer (lane B), opus-5-5, high | medium → medium; auto-merge | pass (M1 audit) | PR open 7 min; – | yes | 1 | 0 | 0 | 1: a bound `info` line could cut the stored principal variation short (fixed by M1-12) |
| M1-10 Stop ignoring src/data/ ([#21](https://github.com/BToyin/chess-coach/pull/21)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 30 h; – | yes | 1 | 0 | 0 | – |
| M1-02 chess.com sync ([#22](https://github.com/BToyin/chess-coach/pull/22)) | Implementer (lane A), opus-5-5, medium | low → medium (over 400 non-test lines); auto-merge | pass (M1 audit) | PR open 3 min; – | yes | 1 | 0 | 0 | 1: spec gap, a 304 after the month ended didn't complete the month (owner's decision, M1-11) |
| M1-03 PGN ingest ([#23](https://github.com/BToyin/chess-coach/pull/23)) | Implementer (lane A), opus-5-5, medium | medium → medium; auto-merge | pass (M1 audit) | PR open 3.5 h; – | yes | 1 | 0 | 0 | – |
| M1-11 A 304 completes the month ([#24](https://github.com/BToyin/chess-coach/pull/24)) | Planner (lane A), opus-5-5, medium | high → high; owner | – | PR open 26 h; – | yes | 2 | 1: the owner decided how a 304 ends a month | 0 (one test added to M1-02's acceptance tests, none changed) | – |
| M1-13 plan ([#25](https://github.com/BToyin/chess-coach/pull/25)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 11 h; – | yes | 2 | 1: the owner asked to see the blunders on a board | 0 | – |
| M1-12 Keep the full PV after a bound ([#26](https://github.com/BToyin/chess-coach/pull/26)) | Planner (lane B), opus-5-5, medium | high → high; owner | – | PR open 55 min; – | yes | 1 | 0 | 1: two expected lines in M1-04's parsing test, after the fix (declared) | – |
| M1-05 Eval pipeline ([#27](https://github.com/BToyin/chess-coach/pull/27)) | Implementer (lane B), opus-5-5, high | medium → medium; auto-merge | pass (M1 audit) | PR open 7 min; – | yes | 1 | 0 | 0 | 1: spec gap, it analysed every game oldest first (found at the integration check, M1-14) |
| M1-06 Blunder detection + context tags ([#28](https://github.com/BToyin/chess-coach/pull/28)) | Tester, opus-5-5, medium; then Implementer (lane B), opus-5-5, high | medium → high (one line of M1-05's test is outside its owned paths); owner | pass (M1 audit) | PR open 11 min; – | yes (the first run was cancelled by the next push) | 1 | 1: the owner approved the out-of-path test edit | 1: one line of M1-05's acceptance test (declared); the Tester's M1-06 tests unchanged | 1: games named by internal id in `coach analyze` (owner, after the first real run; M1-17) |
| M1-14 Most recent games first, 20 by default ([#29](https://github.com/BToyin/chess-coach/pull/29)) | Planner (lane B), opus-5-5, medium | high → high; owner | – | PR open 1.7 h; – | yes | 2 | 1: the owner chose newest first and 20 games at the integration check | 0 | Wording: audit row 14 (M2 audit) |
| M1-15 Agent output easier to review ([#30](https://github.com/BToyin/chess-coach/pull/30)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 20 min; – | yes | 1 | 1: the owner found agent output hard to review | 0 | – |
| M1-07 `coach report --last` ([#31](https://github.com/BToyin/chess-coach/pull/31)) | Implementer, opus-5-5, medium | low → medium (over 400 non-test lines); auto-merge | pass (M1 audit) | PR open 3 min; – | yes | 1 | 0 | 0 | – |
| M1-13 Blunders on a board ([#32](https://github.com/BToyin/chess-coach/pull/32)) | Implementer, opus-5-5, medium | high → high; owner | – | PR open 2.5 h; – | yes | 2 | 2: the owner chose to show the game's date (AC8), and the Gate 2 check of the page before approving | 0 | – |
| M1-AUDIT ([#33](https://github.com/BToyin/chess-coach/pull/33)) | Reviewer, opus-5-5, medium | low → low; auto-merge | – | PR open 2 min; – | yes | 1 | 0 | 0 | – |

## After the M1 audit, and M2

Added by the Planner after the M2 audit (M2-12). Read these rows like the M1 rows. In addition:

- **Auto-merge** means merged without `owner-approved`, once CI and the Reviewer's statuses were green.
- **Effort** is the one in the task file; "–" when it names none.
- **#35 and #38 are covered by no audit.** Both merged as `risk:medium` after the M1 audit. The M2 audit re-ran their transcripts and tests cleanly, but nobody judged each criterion. Spec 8.9 now closes this gap.

| Task | Role, model, effort | Risk: proposed → final; merged by | Evidence quality (audit) | Wall-clock; cost | CI green on first push? | Review rounds | Human interventions | Acceptance tests edited by implementer | Defects found later |
|---|---|---|---|---|---|---|---|---|---|
| M1-16 Milestone 1 follow-ups ([#34](https://github.com/BToyin/chess-coach/pull/34)) | Planner, opus-5-5, – | high → high; owner | – | PR open 20 h; – | yes | 3 | 1: the owner asked that agents show every default they assume | 0 | – |
| M1-17 Game names, Homebrew Stockfish ([#35](https://github.com/BToyin/chess-coach/pull/35)) | Tester, then Implementer, opus-5-5, medium | medium → medium; auto-merge | – (no audit, see above) | PR open 8 min; – | yes | 1 | 0 | 0 | – |
| M1-18 The owner's answers ([#36](https://github.com/BToyin/chess-coach/pull/36)) | Planner, opus-5-5, – | high → high; owner | – | PR open 22 h; – | yes | 2 | 1: the owner answered the open questions | 0 | – |
| M2 plan ([#37](https://github.com/BToyin/chess-coach/pull/37)) | Planner, opus-5-5 and opus-5-6, – | high → high; owner | – | PR open 22 h; – | yes | 3 | 2: the owner replaced the pattern plan with habits, and added five changes from their own outline (D25) | 0 | – |
| M1-19 Analyze downloads new games first ([#38](https://github.com/BToyin/chess-coach/pull/38)) | Tester, then Implementer, opus-5-5, medium | medium → medium; auto-merge | – (no audit, see above) | PR open 9 min; – | yes | 1 | 1: the owner asked for it | 0 | – |
| M2-00 Contracts ([#39](https://github.com/BToyin/chess-coach/pull/39)) | Planner, opus-5-6, high | high → high; owner | – | PR open 17 h; – | yes | 2 | 0 | 0 | – |
| M2-01 Series of captures (SEE) ([#40](https://github.com/BToyin/chess-coach/pull/40)) | Tester, then Implementer, opus-5-6, high | medium → medium; auto-merge | pass (M2 audit) | PR open 7 min; – | yes | 1 | 0 | 0 | – |
| M2-02 Habit checks ([#41](https://github.com/BToyin/chess-coach/pull/41)) | Tester, then Implementer, opus-5-6, high | medium → medium; auto-merge | pass (M2 audit) | PR open 5 min; – | yes | 1 | 0 | 0 | 2 spec gaps: a piece moved twice counted when the engine wanted that piece too, and a traded piece was called free (Tester and Reviewer, fixed by M2-09) |
| M2-03 Choose the focus ([#42](https://github.com/BToyin/chess-coach/pull/42)) | Tester, then Implementer, opus-5-6, high | medium → medium; auto-merge | pass (M2 audit) | PR open 4 min; – | yes | 1 | 0 | 0 | – |
| M2-09 Fairer habit rules ([#43](https://github.com/BToyin/chess-coach/pull/43)) | Planner, Tester, Implementer, opus-5-6, medium | high → high; owner | – | PR open 31 h; – | yes | 1 | 0 | 0 | – |
| M2-10 The idea behind the better move ([#44](https://github.com/BToyin/chess-coach/pull/44)) | Planner, Tester, Implementer, opus-5-6, high | high → high; owner | – | PR open 47 min; – | yes | 2 | 1: the owner found the advice too generic after judging 27 examples (D26) | 0 | – |
| M2-04 Example review and habit eval ([#45](https://github.com/BToyin/chess-coach/pull/45)) | Tester, opus-5-6, – | high → high; owner | – | PR open 42 h; – | yes | 1 | 2: the owner judged 27 examples, then 13 more | 0 | – |
| M2-05 `coach report` ([#46](https://github.com/BToyin/chess-coach/pull/46)) | Implementer, opus-5-6, medium | medium → high (the task file changed too); owner | – | PR open 20 min; – | yes | 2 | 0 | 0 | Wording: audit rows 3, 5, 8, 12, 13 and 15 |
| M2-06 `coach report --last` ([#47](https://github.com/BToyin/chess-coach/pull/47)) | Tester, then Implementer, opus-5-6, medium | high → high; owner | – | PR open 4.5 h; – | yes | 2 | 0 | 1: a Tester's M2-04 test, undone in review and redone by a Tester | Wording: audit rows 1, 2, 4, 7 and 9 to 11 |
| M2-07 Opening notes ([#48](https://github.com/BToyin/chess-coach/pull/48)) | Implementer, opus-5-6, medium | medium → high; owner | – | PR open 21 h; – | yes | 1 | 0 | 0 | 1: the Italian tip counts a bishop that was attacked (audit row 6) |
| M2-08 Limits and error texts ([#49](https://github.com/BToyin/chess-coach/pull/49)) | Implementer, sonnet-5-5, medium | medium → medium; auto-merge | pass (M2 audit) | PR open 4 min; – | yes | 1 | 0 | 0 | 1: two help texts and the README became untrue (Reviewer, fixed by M2-12) |
| M2-AUDIT ([#50](https://github.com/BToyin/chess-coach/pull/50)) | Reviewer, opus-5-6, – | low → low; auto-merge | – | PR open 7 min; – | yes | 1 | 0 | 0 | – |
| M2-12 Milestone 2 follow-ups ([#51](https://github.com/BToyin/chess-coach/pull/51)) | Planner, Implementer, opus-5-6, low | high → high; owner | – | PR open 68 h; – | yes | 2 | 0 | 0 | – |
| M2-11 Say what was missed ([#52](https://github.com/BToyin/chess-coach/pull/52)) | Planner, Tester, Implementer, opus-5-6, high | high → high; owner | – | PR open 58 min; – | yes | 2 | 2: the owner chose to fix audit rows 1 to 8 first, then judged 11 examples, and two "no" answers became two new rules; the reworded ones were judged in chat | 0 | – |
| M2-13 Typical ideas of your openings ([#53](https://github.com/BToyin/chess-coach/pull/53)) | Planner, Tester, Implementer, opus-5-6, high | high → high; owner | – | PR open 41 h; – | yes | 2 | 2: the owner asked for advice that fits their openings, then judged 10 examples | not recorded: 2 earlier tests changed after the code to expect the new sentence, and a Tester confirmed both | – |

### What we learned in M2

- **The owner's answers changed the product most.** Judging 27 examples before the report was built dropped one habit and added the ideas (D26). Do an example review early in any later milestone that gives advice.
- **The audit passed, but the wording didn't keep up.** All 4 auto-merged PRs passed. Yet the audit found 15 unclear sentences, because each review checked its own task and nobody read the whole report as the owner would. Reading every sentence aloud belongs in the review of each report task, not only in the audit.
- **Tester first worked.** In all 6 tasks with a Tester, the tests came before the code. The one slip was an Implementer editing a Tester's test, and the Reviewer caught it.
- **Reviews earned their cost.** 4 of the 11 M2 pull requests before the audit needed a second round. In 2 of them the coach could have said something untrue.
- **Where agents got stuck.** Two agents shared one folder at the same time once, and one had to stop. Run them one after the other. The cap of one lane stays.
- **What changes:** from M2-11 on, each task that changes a report has "the Reviewer reads every sentence as the owner would" as an acceptance criterion. `CLAUDE.md` and the agent definitions stay as they are.
- **Reading every sentence paid off.** In M2-11 and M2-13 the Reviewer found a sentence that could be untrue, such as "You can do this before you castle" to a player who no longer could. Both were fixed before the merge.
