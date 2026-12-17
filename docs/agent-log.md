# Agent log

One row per task (spec 10.6). The orchestrator adds a row when a task's PR merges; the milestone audit fills in evidence quality, and later defects are added when they're traced.

During M0 the owner orchestrated (spec 8.5) and there was no Reviewer yet, so review rounds are 0 and every PR was merged on the owner's approval. Wall-clock time and cost weren't recorded in M0; "–" means not recorded or not applicable.

| Task | Role, model, effort | Risk: proposed → final; merged by | Evidence quality (audit) | Wall-clock; cost | CI green on first push? | Review rounds | Human interventions | Acceptance tests edited by implementer | Defects found later |
|---|---|---|---|---|---|---|---|---|---|
| M0 plan ([#6](https://github.com/BToyin/chess-coach/pull/6)) | Planner, opus-5-5, high | high → high; owner | – | –; – | – (no CI yet) | 0 | 0 | 0 | – |
| M0-02 Library spike ([#7](https://github.com/BToyin/chess-coach/pull/7)) | Implementer, opus-5-5, high | high → high; owner | – | –; – | – (no CI yet) | 0 | 1: licence decision (GPL with chessops, ADR 001) | 0 | – |
| M0-01 Scaffold + CI ([#8](https://github.com/BToyin/chess-coach/pull/8)) | Planner, opus-5-5, high | high → high; owner | – | –; – | yes | 0 | 0 | 0 | – |
| M0-03 Contracts ([#9](https://github.com/BToyin/chess-coach/pull/9)) | Planner, opus-5-5, high | high → high; owner | – | –; – | yes | 0 | 0 | 0 | – |
| M0-04 Schema ([#10](https://github.com/BToyin/chess-coach/pull/10)) | Planner, opus-5-5, high | high → high; owner | – | –; – | yes | 0 | 0 | 0 | – |
| M0-05 Fixtures ([#11](https://github.com/BToyin/chess-coach/pull/11)) | Tester, opus-5-5, high | low → low; owner | – | –; – | yes | 0 | 1: username, the skewer game, and allowing api.chess.com in the cloud environment | 0 | – |
