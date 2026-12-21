# Glossary

Terms agents may use without spelling them out (output standard, rule 3). Plain words are still better in a summary for the owner. The `evidence` CI job reads the bold term in the first column of this table, so keep one term per row.

| Term | Meaning |
|---|---|
| **AC** | Acceptance criterion: one numbered Given/When/Then line in a task file (AC1, AC2, …). |
| **ADR** | Architecture decision record, in `docs/adr/`. |
| **API** | The chess.com public interface the coach downloads games from. |
| **CI** | Continuous integration: the GitHub checks that run on every PR (`check`, `evidence`, `risk`). |
| **CLI** | The `coach` command-line program. |
| **FEN** | A one-line text description of a chess position. |
| **HTML** | The web page format of the board report (M1-13). |
| **JSON** | A text data format, used for config and recorded chess.com answers. |
| **LLM** | Large language model; used only for explanations (spec 7). |
| **MVP** | Minimum viable product: the scope in spec 2. |
| **PGN** | The standard text format of a chess game. |
| **PR** | Pull request. |
| **PV** | Principal variation: the engine's best line of moves from a position. |
| **SEE** | Static exchange evaluation: who wins a series of captures on one square (M2-01). |
| **SHA** | A commit's id. |
| **SQL** | The database query language. |
| **SRS** | Spaced repetition: drills come back after longer gaps as you get them right (spec 6.7). |
| **UCI** | The text protocol the coach uses to talk to Stockfish. |
| **UTC** | Coordinated universal time. |
| **Blocking** | A review comment that must be fixed before the PR can merge. |
| **Contract** | The shared types, constants and errors in `src/core/`, and the database schema. Frozen within a milestone. |
| **Evidence pack** | The PR section that names, for each AC, the test, transcript or eval that proves it (spec 8.6). |
| **Fixture** | Test data committed in `test/fixtures/`: anonymised games and recorded engine output. |
| **Lane** | A chain of tasks that can run alongside another chain without touching the same files (spec 8.4). |
| **Owned paths** | The files a task may change, listed in its task file. |
| **Replay engine** | A stand-in for Stockfish that answers from recorded output, so tests need no engine. |
| **Risk floor** | The lowest risk label a PR may carry, worked out from the files it changes (spec 8.7). |
| **Stop point** | A planned point where the owner decides whether to continue (spec 2.3). |
| **Transcript** | Generated CLI output committed as evidence, re-checked by CI. |
