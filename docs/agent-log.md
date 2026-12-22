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
| M1-14 Most recent games first, 20 by default ([#29](https://github.com/BToyin/chess-coach/pull/29)) | Planner (lane B), opus-5-5, medium | high → high; owner | – | PR open 1.7 h; – | yes | 2 | 1: the owner chose newest first and 20 games at the integration check | 0 | – |
| M1-15 Agent output easier to review ([#30](https://github.com/BToyin/chess-coach/pull/30)) | Planner, opus-5-5, medium | high → high; owner | – | PR open 20 min; – | yes | 1 | 1: the owner found agent output hard to review | 0 | – |
| M1-07 `coach report --last` ([#31](https://github.com/BToyin/chess-coach/pull/31)) | Implementer, opus-5-5, medium | low → medium (over 400 non-test lines); auto-merge | pass (M1 audit) | PR open 3 min; – | yes | 1 | 0 | 0 | – |
| M1-13 Blunders on a board ([#32](https://github.com/BToyin/chess-coach/pull/32)) | Implementer, opus-5-5, medium | high → high; owner | – | PR open 2.5 h; – | yes | 2 | 2: the owner chose to show the game's date (AC8), and the Gate 2 check of the page before approving | 0 | – |
| M1-AUDIT ([#33](https://github.com/BToyin/chess-coach/pull/33)) | Reviewer, opus-5-5, medium | low → low; auto-merge | – | PR open 2 min; – | yes | 1 | 0 | 0 | – |
