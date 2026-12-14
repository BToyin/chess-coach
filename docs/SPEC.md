# Chess Coach: MVP Specification

> **Audience:** the builder agents (Planner, Implementer, Tester, Reviewer) and the human owner.
> **Status:** v1.1, ready for Milestone 0. This spec builds on `README.md`. Where the two disagree, **this spec wins**, and updating the README is a Milestone 0 task.
> **Rule for builders:** if something you need is not settled here, do not guess. Add it to *Open questions* (section 15) and ask the human.

---

## 1. Goal and success criteria

**Product goal:** help one player (chess.com, about 836 rapid/blitz) **stop blundering**. The coach reads finished games, finds the blunders, works out which kinds of blunder recur, and sets a short daily drill on the most common one.

**How we will know it works.** These are product KPIs reported by `coach stats`, not CI gates:

| KPI | Definition | Target (hypothesis) |
|---|---|---|
| Blunder rate | Blunders per game over the last 20 analysed games | Down 25% from the baseline after 8 weeks of drilling |
| Repeat-drill accuracy | Share of repeated drill items answered correctly on the first try | At least 80% |
| Theme blunder rate | Blunders per game in the current drill theme | Trending down |
| Rating | chess.com rating per time class | Tracked only, because it is noisy |

The **baseline** is the blunder rate over the 20 most recent games at the time of the first full backfill. It is stored, so later progress is always measured against it.

---

## 2. MVP scope

### In scope

| # | Capability | Notes |
|---|---|---|
| S1 | `coach init`: set up config (chess.com username, time classes, engine path) | Interactive prompts or flags |
| S2 | `coach sync`: fetch finished games from the chess.com public API | Incremental, uses ETag/Last-Modified, standard chess only |
| S3 | `coach analyze`: Stockfish evaluation of every position in every unanalysed game | Two-pass (cheap scan, then deep check), cached by FEN |
| S4 | Blunder detection on **the user's moves only** | Win-percentage drop model (section 6.2) |
| S5 | Pattern classification into the README's five patterns, plus sub-tags | Deterministic rules (section 6.3) |
| S6 | Context tags: game phase, piece moved, piece lost, clock left, time spent on the move | From PGN `[%clk]` comments |
| S7 | `coach report`: worst blunders of the last game (**first milestone**) and a pattern summary over the last N games | Board diagram, the move played, the better move, the refutation |
| S8 | Theme selection: one theme per day, from recency-weighted pattern counts | Falls back to a board-safety theme when there is too little evidence |
| S9 | `coach drill`: about 5 positions, own games first, spaced repetition for misses, plus a one-line reminder | Interactive CLI, Unicode board |
| S10 | Puzzle bank: import a filtered subset of the Lichess puzzle database (CC0) | Fills drills when there are too few of the user's own positions, and serves the no-games fallback |
| S11 | Plain-English explanation of each blunder (LLM, optional) | Grounded in computed facts, checked by a validator, with a template fallback |
| S12 | `coach stats`: KPIs from section 1, with ASCII sparklines | |
| S13 | `coach today`: runs sync, analyze (new games only) and drill in one command | The daily habit command |
| S14 | Feedback capture: thumbs up/down on each explanation and drill item | Shows whether the LLM layer earns its cost |

### Out of scope for the MVP

| Item | Why |
|---|---|
| Any help during a live game | Fair-play rules. The coach reads finished games only (README) |
| Openings and endgame theory | README; does not serve the blunder goal |
| Playing against the user | README |
| Web or mobile UI | CLI first (README). Mobile access is planned for the next version, and the MVP is structured so it can be added without a rewrite (section 14) |
| Lichess or OTB game import | One source keeps the MVP small |
| Chess variants (960, bughouse...) and **daily** (correspondence) games | Different blunder dynamics; daily games have no meaningful clock |
| Conversational "ask the coach" agent | See section 7.4 on why the MVP is a workflow, not an agent |
| Weekly LLM narrative summary, notifications, scheduling | Post-MVP |
| Multiple users, hosting, accounts | Personal tool, local only |

---

## 3. Tech stack

### 3.1 Decision: TypeScript on Node.js

The README proposed Python. This spec changes that to **TypeScript (Node.js LTS)**. The reasons, in order of weight:

1. **Owner fluency matters more than library fit for a learning project.** The owner reviews and merges every PR the agents produce. Review quality is the main safeguard in an agent-built codebase, and the owner reviews TypeScript best. Python is familiar but secondary; Java is strong too, but see point 4.
2. **The chess-specific work is mostly deterministic code we write ourselves anyway.** Blunder classification needs attack maps, static exchange evaluation (SEE) and pin/fork detection. `python-chess` would give a head start on attack maps, but SEE and motif detection have to be written in either language. The TypeScript library `chessops` (written for Lichess) covers positions, legal moves, FEN, SAN, PGN parsing and attack tables.
3. **Types make agents more reliable.** A strict compiler plus Zod schemas at the boundaries (chess.com JSON, LLM output, config) catch a whole class of agent mistakes before review. Shared contracts as TypeScript types are also how parallel agents avoid colliding (section 8.4).
4. **Why not Java:** JVM startup and build ceremony add friction to a small CLI and to the agents' fast edit-test loop. The Java chess libraries (for example `chesslib`) are smaller than `chessops` and `python-chess`.
5. **The Anthropic TypeScript SDK (`@anthropic-ai/sdk`)** is first-class, so the LLM layer adds no second language.

**When to switch back to Python:** if the Milestone 0 spike (task M0-02) finds that `chessops` cannot parse PGN clock comments *and* does not expose attack tables or pinned-piece information, use Python with `python-chess`, keeping the rest of this spec as written. The architecture does not depend on the language.

### 3.2 Components

| Concern | Choice | Justification |
|---|---|---|
| Runtime | Node.js current LTS, TypeScript `strict`, ESM | Owner preference; type safety |
| Package manager | pnpm | Fast and deterministic lockfile |
| Chess rules, FEN, SAN, PGN | `chessops` | TypeScript, used in production by Lichess, has attack tables. **Verify in the M0 spike.** Fallback: `chess.js` plus our own attack maps |
| Engine | **Native Stockfish** (latest release, 17.1 or newer) over UCI, through **our own thin UCI client** | Native is about 5–10x faster than WASM. Our own client (about 150 lines) avoids unmaintained npm wrappers and makes determinism controllable |
| Storage | SQLite through `better-sqlite3`, with plain SQL migration files | Synchronous, simple, one file, no server. Fits a single-user CLI |
| Validation | `zod` | chess.com responses, config, LLM structured output |
| CLI | `commander`, `@inquirer/prompts`, `picocolors` | Small, well-maintained |
| HTTP | Built-in `fetch` | No extra dependency |
| Tests | `vitest` | Fast, TypeScript-native |
| Lint/format | `biome` | One tool, fast |
| LLM | `@anthropic-ai/sdk`, model `claude-opus-5-5` by default (section 7.3) | Only used for prose |
| CI | GitHub Actions: typecheck, lint, unit, acceptance; one integration job with real Stockfish (`apt install stockfish`) | |

### 3.3 Repository layout and module ownership

```
src/
  core/        shared types, constants (piece values), error types       — Planner
  config/      config load/validate (~/.chess-coach/config.json)
  db/          connection, migrations/*.sql (Planner), one repository file per table
  data/        chess.com client, archive sync, PGN ingest
  engine/      UCI client, engine pool, eval cache
  analysis/    win%, move-eval pipeline, blunder detector, SEE,
               motif detectors, classifier, context tagger
  patterns/    aggregation, theme selection
  puzzles/     Lichess puzzle import + mapping
  drill/       item builder, grading, SRS, session runner, board render,
               reminders
  coach/       fact bundles → explanation (LLM + templates), grounding
               validator, prompts/
  cli/         one file per command
test/
  unit/        next to the code or here; written by the Implementer
  acceptance/  one folder per task; written by the Tester on "Tester: yes" tasks,
               otherwise by the Implementer
  fixtures/    PGNs, chess.com JSON, recorded engine outputs             — Tester
evals/         golden sets, eval runners, reports                       — Tester
docs/          SPEC.md, tasks/, adr/, agent-log.md                      — Planner
.claude/agents/ role definitions for the builder agents                 — Planner (human approves)
CLAUDE.md      conventions all agents follow                            — Planner (human approves)
```

Folders without an owner above are written by Implementer sessions; each task file names the folders that task may change.

---

## 4. Architecture and data flow

```
            ┌────────────────────┐
            │ chess.com public   │  GET /pub/player/{u}/games/archives
            │ API (read-only)    │  GET /pub/player/{u}/games/{YYYY}/{MM}
            └─────────┬──────────┘
                      │ JSON (zod-validated), ETag/Last-Modified
                      ▼
   [data] sync ──► games (raw PGN + metadata) ──► ingest: parse PGN → plies
                                                   (FEN before/after, SAN, UCI, clock)
                                                             │
                                                             ▼
   [engine] pool of N Stockfish processes ◄── eval requests (FEN) ──┐
        │ eval_cache (FEN + engine config hash)                     │
        ▼                                                           │
   [analysis] move_evals (pass 1: cheap, all positions) ───────────►┤
        │ candidates (drop ≥ threshold − margin, or mate flags)     │
        ▼                                                           │
   pass 2: deep re-eval of candidates ──────────────────────────────┘
        │
        ▼
   blunder detector ──► classifier (SEE, motifs, mate checks) + context tagger
        │                        │
        │                        └──► facts bundle (JSON, deterministic)
        ▼                                     │
   blunders (+ tags, facts)                   ▼
        │                         [coach] explainer: LLM (optional) → grounding
        │                                 validator → explanations (or template)
        ▼
   [patterns] rolling window aggregation ──► theme of the day
        │
        ▼
   [drill] item builder: own blunder positions (acceptable-move sets via engine)
                         + SRS due items + puzzle bank top-up
        │
        ▼
   CLI drill session ──► drill_attempts ──► SRS update ──► stats/KPIs
```

**Principles**

- **Every step is idempotent and resumable.** Each table records which version of the engine config or classifier produced a row. Re-running only fills gaps. Bumping `CLASSIFIER_VERSION` re-classifies stored evaluations without re-running the engine.
- **Interactive commands never wait on the engine or the LLM.** `analyze` does the heavy work ahead of time. `drill` and `report` read from SQLite.
- **The only network calls are** chess.com (sync), the Anthropic API (explanations, when enabled) and the one-off Lichess puzzle download. Everything else works offline.
- **No terminal code outside `src/cli/`.** Every other module returns data and never prints or reads input, so a mobile front-end can reuse it later (section 14).
- **Privacy:** data stays local in `~/.chess-coach/` (configurable). LLM requests contain FEN, moves and computed facts only, never usernames, opponent names or game URLs.

---

## 5. Data model (SQLite)

Column lists are normative; the Planner writes the migration in M0. Types are SQLite affinities.

| Table | Key columns | Notes |
|---|---|---|
| `archives` | `url` PK, `etag`, `last_modified`, `fetched_at`, `is_complete` | A month is complete once it is in the past and fetched after the month ended |
| `games` | `id` (chess.com uuid) PK, `url`, `end_time`, `time_class`, `time_control`, `rules`, `my_color`, `my_rating`, `opp_rating`, `result`, `termination`, `pgn`, `fetched_at` | Only `rules = 'chess'` and time classes from config |
| `plies` | (`game_id`, `ply`) PK, `fen_before`, `fen_after`, `san`, `uci`, `side`, `clock_ms_after`, `time_spent_ms`, `is_mine` | `time_spent_ms` = own previous clock − clock after + increment |
| `engine_configs` | `id` PK, `binary_version`, `nodes`, `threads`, `hash_mb`, `pass` | Part of the cache key |
| `eval_cache` | (`fen_key`, `engine_config_id`) PK, `cp`, `mate`, `best_uci`, `pv_uci`, `depth`, `nodes` | `fen_key` = FEN without the move counters. Score is from the side to move |
| `move_evals` | (`game_id`, `ply`) PK, `win_before`, `win_after`, `drop`, `best_uci`, `best_san`, `pass` | Mover's perspective; user's moves only |
| `blunders` | `id` PK, `game_id`, `ply`, `drop`, `pattern`, `sub_pattern`, `secondary_patterns` (JSON), `phase`, `piece_moved`, `piece_lost`, `material_lost`, `clock_ms`, `time_spent_ms`, `time_bucket`, `facts` (JSON), `classifier_version` | One row per confirmed blunder |
| `explanations` | `id` PK, `blunder_id`, `facts_hash`, `prompt_version`, `source` (`llm` or `template`), `model`, `text`, `created_at`, `feedback` (−1, 0, 1) | Cached; never regenerated for the same `facts_hash` and `prompt_version` |
| `puzzles` | `id` PK, `fen`, `moves`, `rating`, `themes`, `popularity`, `nb_plays` | Filtered Lichess subset |
| `drill_items` | `id` PK, `source` (`own` or `puzzle`), `blunder_id` or `puzzle_id`, `fen`, `theme`, `prompt_kind` (`safe_move`, `punish`, `mate`), `acceptable_uci` (JSON), `best_uci`, `refutation` (JSON), `created_at` | |
| `srs_state` | `item_id` PK, `box` (1–5), `due_date`, `last_result`, `times_seen`, `times_correct` | Leitner boxes |
| `drill_sessions` | `id` PK, `date`, `theme`, `reminder`, `completed_at` | One per day |
| `drill_attempts` | `id` PK, `session_id`, `item_id`, `answer_uci`, `correct`, `first_try`, `ms_taken`, `used_hint`, `feedback` | |
| `kpi_snapshots` | `date` PK, `blunders_per_game_20`, `theme`, `repeat_accuracy`, `ratings` (JSON), `is_baseline` | Written after each analyze or drill |

---

## 6. Deterministic core: algorithms

All thresholds live in `src/core/constants.ts` and can be overridden in config. Defaults are tuned with the golden set (section 10).

### 6.1 Engine evaluation

- **Determinism:** `Threads=1`, fixed `Hash` (64 MB), `ucinewgame` before each position, and **fixed node counts rather than depth or time**. With the same binary, the same FEN gives the same result. The engine version is part of the cache key.
- **Two passes:**
  - **Pass 1:** every position in the game (N+1 positions for N plies) at `nodes = 300k`.
  - **Pass 2:** for candidate user moves (pass-1 drop ≥ `BLUNDER_DROP − 5`, or a mate flag), re-evaluate the before and after positions at `nodes = 3M`, with `MultiPV = 3` on the before position. Only pass-2 results confirm a blunder.
- **Pool:** `min(cores − 1, 4)` engine processes, each single-threaded. Positions are queued across games.
- **Win percentage** from the mover's perspective: `win = 50 + 50 · (2 / (1 + e^(−0.00368208 · cp)) − 1)` (the Lichess model). Mate for the mover = 100, mated = 0.
- `drop = max(0, win_before − win_after)`, where `win_before` uses the best line from the before position and `win_after` is the after position's score from the mover's view.

### 6.2 Blunder detection (user moves only)

A user move is a **blunder** if any of these holds (pass-2 numbers):

1. `drop ≥ BLUNDER_DROP` (default **15** win-percentage points). Because the curve flattens at both ends, moves in already lost or still clearly winning positions are mostly not flagged, which is what we want.
2. **Allowed mate:** after the move, the opponent has mate in at most 3, and before the move they did not.
3. **Missed mate:** before the move the user had mate in at most 2, and the move played does not keep a forced mate. This counts even when the drop is small, because failing to finish won games matters at this level. Config flag `COUNT_MISSED_MATE`, default on.

Moves with `10 ≤ drop < 15` are stored as **mistakes** in `move_evals`. They are not drilled and not counted in KPIs, but may be shown in reports.

### 6.3 Pattern classification

Inputs: before and after positions, the move, the pass-2 PVs, attack tables and SEE. Material values: P = 1, N = 3, B = 3, R = 5, Q = 9. "Wins material" means SEE ≥ +2.

The rules are evaluated **in this priority order**. The first match is the `pattern`; any other matches go to `secondary_patterns`.

| Priority | Pattern | Rule | Sub-patterns |
|---|---|---|---|
| 1 | `allowed_mate` | After the move, the opponent has mate in at most 3 | `mate_in_1`, `mate_in_2`, `mate_in_3` |
| 2 | `missed_mate` | Section 6.2 rule 3 | `mate_in_1`, `mate_in_2` |
| 3 | `missed_threat` | Before the move, a capture by the opponent on a user piece X already won material (null-move SEE test: "if I passed, could they win something?"). After the move, X is still lost, and the opponent's best reply or PV takes X | `piece_attacked`, `mate_threat` |
| 4 | `hanging_piece` | The opponent's best reply captures user piece X with SEE ≥ +2, and that capture was not available before the move | `moved_piece` (X is the piece just moved), `removed_defender` (the move took away X's only adequate defender), `left_behind` |
| 5 | `allowed_tactic` | The opponent's PV wins material (net ≥ +2 within 4 plies) but the first reply is not a simple winning capture. Motif detectors run on the opponent's first reply | `fork` (the reply attacks ≥ 2 user pieces worth ≥ 3 or the king, and at least two are under-defended), `pin`, `skewer`, `discovered_attack`, `other` |
| 6 | `missed_material` | Before the move, the user had a capture with SEE ≥ +2 that was the engine's best or within 3 win-percentage points of it, and the user did not play it or an equivalent | `free_piece`, `winning_exchange` |
| 7 | `unclassified` | None of the above | – |

Implementation notes:

- **SEE** is our own standard swap-list implementation over attack tables, with x-rays. It is heavily unit-tested (at least 30 hand-checked positions).
- **Pin and skewer** use ray scans from sliding pieces through the first piece to a more (pin) or less (skewer) valuable piece behind it.
- Unit tests for the classifier use **constructed FENs** with known answers. The golden set (section 10) measures accuracy on real games.

### 6.4 Context tags

| Tag | Rule |
|---|---|
| `phase` | `opening` if ply ≤ 20 and it is not an endgame; `endgame` if combined non-pawn material ≤ 26; otherwise `middlegame` |
| `piece_moved` / `piece_lost` | From the move, and from the first capture of a user piece in the refutation |
| `clock_ms` | User's clock after the move, from `[%clk]` |
| `time_bucket` | `time_trouble` if the clock is below 10% of base time or below 30 s; `low` if below 33%; else `comfortable` |
| `fast_move` | `time_spent_ms` < 3 s, or under 2% of base time for bullet |

The `facts` JSON on each blunder holds the explanation inputs: pattern, sub-pattern, phase, the move (SAN, from, to, piece), best move (SAN), refutation PV (SAN, up to 4 plies), material lost, the attacked piece and square, the attacker and its square, win before and after, clock, time spent, and the theme reminder. It is **the only input the LLM sees**.

### 6.5 Pattern aggregation and theme selection

- **Window:** the last 20 analysed games, each weighted by recency: `weight = 0.9^(games_ago)`.
- `score(pattern) = Σ weight` over blunders with that primary pattern. `allowed_tactic` sub-types are pooled into one theme for the MVP.
- **Evidence threshold:** the top pattern needs **≥ 3 occurrences across ≥ 2 games**, and at least 5 games must be analysed. Otherwise the theme is **`board_safety`** (the README's fallback), and the CLI says why ("Only 3 games so far; here's a general board-safety drill").
- **Rotation:** if the same theme has been chosen 7 days running and the theme's repeat accuracy is ≥ 80%, pick the next highest pattern that passes the threshold.
- `unclassified` is never chosen as a theme.

### 6.6 Drill building

- **Composition, 5 items by default:** up to 2 due SRS reviews, then new items from the user's own blunders in the theme (newest first), then puzzle-bank items in the theme until there are 5. If even that is short, fill with `board_safety` puzzles.
- **Own-game items:** the position before the blunder.
  - `prompt_kind = safe_move` for `hanging_piece`, `missed_threat` and `allowed_*` ("You were here. Find a safe move.").
  - `punish` for `missed_material` ("Your opponent just left something. What do you do?").
  - `mate` for `missed_mate`.
- **Acceptable moves,** computed when the item is built. Evaluate every legal move (MultiPV covering all moves, at `nodes = 1M`). A move is acceptable if `win ≥ win_best − 8` **and** it is not itself a blunder by section 6.2. For `mate` items, only moves that keep a forced mate are acceptable.
- **Quality filter:** drop an item if the gap between the blunder played and the worst acceptable move is less than 15, if there are more than 12 acceptable moves (too easy to guess), or if it is a near-duplicate (same `fen_key` as an existing item).
- **Puzzle items:** a Lichess puzzle's `FEN` is the position *before* the opponent's move, and its first move is a real human blunder. This gives two uses:
  - **Defensive (`safe_move`) items:** start at the puzzle FEN with the blunderer to move. Acceptable moves are computed as above.
  - **Offensive (`punish` or `mate`) items:** apply the first move, and the puzzle solution is the answer.
  - Theme mapping: `hangingPiece` → `hanging_piece`/`missed_material`; `fork`/`pin`/`skewer`/`discoveredAttack` → `allowed_tactic`; `mateIn1`/`mateIn2` → `allowed_mate`/`missed_mate`; low-rated mixed defensive themes → `board_safety`.
- **Import filter:** rating ≤ 1300, popularity ≥ 80, plays ≥ 200, and themes in the mapping. Cap at 3,000 per theme. The importer streams the compressed CSV and never holds it all in memory.

### 6.7 Spaced repetition (Leitner)

- Boxes 1–5 with intervals of 1, 3, 7, 14 and 30 days.
- Correct on the first try moves the item up one box. Wrong, or correct only after a hint, sends it back to box 1.
- After two correct answers in box 5, the item is retired.

### 6.8 Drill session (CLI)

- Unicode board drawn from the user's side, with the last move highlighted, side to move shown, and the time-control context ("You had 0:42 left").
- Input accepts SAN or UCI. Commands: `hint` (shows the theme reminder, then the attacked square), `skip`, `quit`.
- **Feedback when correct:** "Safe. The best was also Nf3." **When wrong:** the refutation line, then the explanation (LLM or template). After each item, an optional 👍/👎.
- The session ends with the **reminder of the day**, a fixed line per theme from `src/drill/reminders.ts`. For example, for `hanging_piece`: "Before you let go: can it be taken, and is it defended?"; for `missed_threat`: "What does their last move attack?"

---

## 7. LLM vs deterministic code

### 7.1 The rule

> **Anything that has a right answer is computed. The LLM only turns computed facts into friendly prose.**

An LLM cannot be trusted to evaluate positions, count attackers or pick moves, and it does not need to: an engine and our own rules do these exactly, for free, and the same way every time.

| Component | Who does it | Why |
|---|---|---|
| Fetching, parsing, clocks | Deterministic | Exact |
| Position evaluation, best moves | Stockfish | Far stronger than any LLM; deterministic with fixed nodes |
| Blunder flag, pattern, sub-tags, phase, time buckets | Deterministic rules | Testable, explainable, tunable with the golden set |
| Theme selection, drill composition, SRS | Deterministic | Simple maths; the user needs predictable behaviour |
| Answer grading | Deterministic (precomputed acceptable set) | Must be instant and correct |
| Daily reminder line | Deterministic (fixed per theme) | Short, reused, and must not drift |
| **Blunder explanation ("why was this bad?")** | **LLM, optional**, with a template fallback | Varied, natural phrasing tied to the specific position is where an LLM adds value |
| Weekly progress narrative | LLM (post-MVP) | – |

### 7.2 Explanation pipeline

1. **Facts bundle** (section 6.4) as JSON.
2. **Template first:** every pattern and sub-pattern has a deterministic template, for example: "Your {piece} on {to} could be taken by the {attacker} on {attackerSq} for free. {best} kept everything safe." This is always produced and is the fallback.
3. **LLM (when `llm.enabled`):**
   - The system prompt holds the coach persona, the reading level (beginner, avoid jargon, explain one idea), rules (second person; reference only squares, pieces and moves present in the facts; at most 60 words; end with one concrete habit) and 3 worked examples.
   - The user message is the facts JSON.
   - Use structured output (`output_config.format`) with fields `explanation` and `habit`.
4. **Grounding validator (deterministic):**
   - Extract every square (`[a-h][1-8]`), SAN token and piece name from the output. Each must appear in the facts.
   - Length ≤ 60 words, and the best move must be mentioned.
   - **On failure, use the template.** Record `source = template` and the reason, so the failure rate is measured.
5. **Cache:** keyed by `facts_hash + prompt_version + model`.
6. **When it runs:** generated during `analyze` for the top 3 blunders per game and for every blunder that becomes a drill item, with 4 requests at a time. Otherwise generated on demand, showing the template at once and the LLM text the next time.
7. **Errors:** any API error, refusal stop reason or timeout (10 s) falls back to the template. The CLI never fails because of the LLM.

### 7.3 Model and settings

- **Default model: `claude-opus-5-5`** with low effort (`output_config.effort: "low"`). Thinking cannot be turned off on this model; low effort keeps it short.
- **Cheaper option, for the owner to decide: `claude-haiku-5-5`.** It costs about 1/40 as much (section 11). Short, fully grounded explanations are a good fit for a small model. **Run the explanation eval (section 10.4) on both and choose by the result.** The model is a config value, so switching needs no code change.
- Enable the SDK's server-side fallbacks for refusals as the current SDK documentation describes, and treat any remaining `refusal` stop reason as "use the template".
- **Credentials:** `ant auth login` on the owner's machine, or the `ANTHROPIC_API_KEY` environment variable. Never stored in config or committed (`.env` is already in `.gitignore`).

### 7.4 Why the product is a workflow, not an agent

The coaching pipeline (fetch → evaluate → classify → select → drill) is fixed and fully specifiable, so an autonomous tool-calling agent would add cost, latency and nondeterminism without adding value. The "agentic" part of this project is **how it is built** (section 8).

A conversational coach agent is a good **post-MVP** step: "why do I keep losing knights?", answered with tools that query the database and run the engine. The deterministic core built here becomes that agent's tool layer.

---

## 8. Builder workflow (multi-agent)

### 8.1 Roles

There are four roles. The README listed six. Data, Analysis and Drill (plus Coach in v1.0 of this spec) were the same job aimed at different folders, so they are now one **Implementer** role. Each task file says which folders that task may change.

| Agent | Owns (may write) | May not | Model / effort | Runs when |
|---|---|---|---|---|
| **Planner** | `docs/`, `src/core/`, `src/db/migrations/`, `CLAUDE.md`, `.claude/agents/` | Write feature code | Opus 5.5, high | Start of each milestone; contract changes |
| **Implementer** | The folders its task file names, plus unit tests for them | Change contracts; edit another task's acceptance tests | Opus 5.5: high for engine and classification tasks, medium otherwise | Every task; at most two sessions at the same time (section 8.4) |
| **Tester** | `test/acceptance/`, `test/fixtures/`, `evals/` | Read or edit `src/` implementation (black-box only: contracts and spec) | Opus 5.5, medium | Only on tasks marked **Tester: yes**, plus its own fixture, golden-set and eval tasks |
| **Reviewer** | Nothing (read-only; comments on PRs) | Push commits | Opus 5.5, high | Each PR |
| **Human (owner)** | Approves plans, labels the golden set, merges | – | – | Gates in 8.3 |

**When the Tester is used.** A separate Tester pays off where a wrong implementation could pass tests written by the same agent, because the right answer needs chess judgement or careful maths. Those tasks are marked **Tester: yes**: M1-06 (blunder detection), M2-01 (SEE), M2-02 (motifs), M2-03 (classifier), M3-02 (acceptable-move sets) and M4-02 (grounding validator). The Tester does not read the implementation, so its tests check the spec rather than the code's own assumptions. On every other task, the Implementer writes the acceptance tests from the acceptance criteria itself, and the Reviewer checks that each criterion has a test.

Implementers always write **unit tests** for their own internals.

**Growing the team.** Add a specialist role only when `docs/agent-log.md` shows a repeated failure that a narrower prompt would fix (for example, the Implementer keeps getting chess logic subtly wrong). Record the change as an ADR.

The model column is a starting point. The owner may move the Implementer to `claude-sonnet-5-5` to compare cost and quality; record the result in `docs/agent-log.md`.

### 8.2 Artifacts that carry context between agents

Agents share state through the repository, not through chat:

| Artifact | Written by | Read by |
|---|---|---|
| `docs/SPEC.md` (this file) | Planner/human | Everyone |
| `CLAUDE.md`: conventions, commands (`pnpm check`), definition of done, rules on owned paths | Planner | Everyone (loaded automatically) |
| `.claude/agents/<role>.md`: four files (planner, implementer, tester, reviewer) with the role prompt and tool limits (Reviewer: no Edit/Write; Tester: writes only under `test/` and `evals/`) | Planner | That agent |
| `docs/tasks/M<x>-<nn>-<slug>.md`: goal, **owned paths**, **lane** (A or B, when the milestone has two), **Tester: yes/no**, dependencies, **acceptance criteria in Given/When/Then form**, out of scope | Planner | Tester, Implementer, Reviewer |
| `docs/adr/NNN-*.md`: decisions made during the build | Any agent (proposed), human (accepted) | Everyone |
| `docs/agent-log.md`: one row per task with process metrics (section 10.6) | Human/Planner | Human |
| GitHub PRs and review comments | Implementer/Reviewer | Human |

### 8.3 Per-task loop

```
Planner ──► docs/tasks/M1-06.md ──► [GATE 1: human approves task + AC]
                                         │
                       branch task/M1-06-<slug> created
                                         │
Tester: yes? ──► Tester commits failing acceptance tests to
                 test/acceptance/M1-06/   (commit 1)
Tester: no?  ──► skipped; the Implementer writes acceptance tests itself
                                         │
Implementer ──► makes them pass; adds unit tests; runs `pnpm check`;
                must NOT modify Tester-written tests (Reviewer verifies)
                ──► opens PR with AC checklist
                                         │
Reviewer ──► reviews vs AC, spec, CLAUDE.md, owned paths; runs code review
             ├─ changes requested → Implementer (max 2 rounds, then escalate to human)
             └─ approve
                                         │
CI green + Reviewer approve ──► [GATE 2: human merges (squash)]
                                         │
Planner updates task status; human logs metrics in agent-log.md
```

Rules:

- **One task, one branch, one PR, one fresh Implementer session.** A new session per task keeps its context small and focused on one task file. A PR should change fewer than about 400 lines of non-test code. Larger tasks get split by the Planner.
- **A Tester-written test is wrong?** The Implementer does not edit it. They comment on the PR, and the Tester fixes it in a separate commit, with Reviewer agreement.
- **Contracts are frozen within a milestone.** If an Implementer needs a change in `src/core/` or the schema, they stop and ask the Planner. The Planner amends the contract in its own PR, and in-flight branches rebase.
- **Definition of done:** all acceptance criteria are ticked in the PR body; `pnpm check` passes (typecheck, lint, unit, acceptance); new behaviour is documented in the README or CLI help; there is no TODO without a task reference.

### 8.4 Parallel Implementer sessions (lanes)

Two milestones split into two **lanes**: chains of tasks whose owned paths do not overlap. Each lane runs as its own sequence of Implementer sessions, one task at a time, on its own branches (git worktrees when run locally). The two lanes run at the same time. All other milestones have one lane, because their tasks depend on each other.

**M1 lanes**

| | Lane A: games | Lane B: engine |
|---|---|---|
| Tasks, in order | M1-01 config + init → M1-02 chess.com sync → M1-03 PGN ingest | M1-04 UCI client + pool → M1-05 eval pipeline → M1-06 blunder detection |
| Owned paths | `src/config/`, `src/data/`, repositories for `archives`, `games`, `plies`; `cli/init`, `cli/sync` | `src/engine/`, `src/analysis/`, repositories for `engine_configs`, `eval_cache`, `move_evals`, `blunders`; `cli/analyze` |
| Input it needs | The chess.com API (recorded JSON fixtures in tests) | Games and plies. It does **not** wait for lane A: tests load the M0-05 fixture PGNs through a fixture loader the Planner adds in M0 |
| Output | `games` and `plies` rows | `move_evals` and `blunders` rows |

**Join:** M1-07 (`coach report --last`) starts only after both lanes are merged, because it needs real games from lane A and blunders from lane B. Before M1-07, the human runs `coach init`, `sync` and `analyze` once on their real account as an integration check.

**M4 lanes:** lane A is explanations (M4-01 → M4-02 → M4-03, in `src/coach/`); lane B is stats and feedback (M4-05 → M4-06, in `src/drill/` stats code and `cli/stats`). M4-04 (explanation eval) is a Tester task after lane A.

**Avoiding conflicts between lanes**

- **Contracts first.** The shared types in `src/core/` and the schema are written in M0 and frozen during the milestone, so both lanes code against the same definitions.
- **Shared files are set up in M0.** The Planner adds the dependencies both lanes will need to `package.json`, and creates the CLI entry point with a stub for every command, so each lane only fills in its own command file. One repository file per table, so lanes never edit the same file.
- **If a conflict still happens,** the second PR to merge rebases onto `master` (and regenerates the lockfile if needed). The Reviewer checks that the rebase changed nothing outside the lane's owned paths.

**Why at most two lanes:** the human reviews and merges every PR. Two lanes keep a steady flow of work without more PRs than one person can follow.

### 8.5 How to run it

- **Milestones 0–1: the human orchestrates.** Start one Claude Code session per task (cloud or local) with that role's agent definition and task file. In M1 that means keeping one lane A session and one lane B session going at a time. Watching where agents struggle is the learning goal; do not automate it yet.
- **Milestone 2 onward: an orchestrator session** (Planner role) starts the per-task sessions, waits for PRs, starts Reviewer sessions on them and reports to the human. Merges stay with the human.
- Every session's prompt follows the same pattern: "You are the <role> agent. Read CLAUDE.md, docs/SPEC.md sections X–Y and docs/tasks/<task>.md. Work only in the task's owned paths. Finish when the definition of done is met, then open a PR."

---

## 9. Milestones and tasks

Each task below becomes a `docs/tasks/` file written by the Planner in the milestone's first step. The acceptance criteria listed here are the minimum; the Planner expands them.

### M0: Foundations (sequential, Planner + human)

| Task | Owner | Acceptance criteria (summary) |
|---|---|---|
| M0-01 Scaffold | Planner | pnpm project, strict TS, biome, vitest, `pnpm check` script; CI workflow runs on PRs; `coach --help` prints the commands |
| M0-02 Library spike | Implementer | A short report in `docs/adr/001-chess-library.md` confirming that `chessops` (a) parses PGN with `[%clk]` comments, (b) exposes attacks per square and pinned pieces, (c) converts SAN and UCI. **Decides TypeScript or the Python fallback (section 3.1)** |
| M0-03 Contracts | Planner | `src/core/` types for Game, Ply, Eval, MoveEval, Blunder, Pattern, Facts, DrillItem, SrsState, Config; constants; error types |
| M0-04 Schema | Planner | Migrations create every table in section 5; migration runner is idempotent; schema test passes |
| M0-05 Fixtures | Tester | At least 10 real PGNs (owner's games, with clocks), 2 recorded chess.com archive JSON responses, and 20 constructed FENs for SEE/motif tests with expected answers |
| M0-06 Agent setup | Planner | `CLAUDE.md`, `.claude/agents/*.md` for each role, `docs/agent-log.md` template, README updated to match this spec |

### M1: First milestone, "the three worst blunders of my last game" (two Implementer lanes in parallel, section 8.4)

| Task | Owner | Acceptance criteria (summary) |
|---|---|---|
| M1-01 Config + init | Implementer, lane A | `coach init` writes valid config; invalid config gives a clear error naming the field |
| M1-02 chess.com sync | Implementer, lane A | Fetches the archive list and months; skips unchanged months (ETag/304); stores only standard games in configured time classes; serial requests with a 429 back-off; a polite User-Agent naming the tool (no personal data hard-coded); a second run fetches nothing new |
| M1-03 PGN ingest | Implementer, lane A | `plies` rows with FENs, SAN, UCI, `is_mine`, clocks and time spent; correct for both colours; games without clocks are handled |
| M1-04 UCI client + pool | Implementer, lane B | Starts/stops Stockfish; parses `info` (cp, mate, pv) and `bestmove`; same FEN and config give the same result across 3 runs; times out and restarts a hung engine; recorded-output mock for unit tests |
| M1-05 Eval pipeline | Implementer, lane B | Two-pass evaluation per section 6.1; uses the cache (a re-run makes 0 engine calls); progress bar; works on any number of new games |
| M1-06 Blunder detection | Implementer, lane B; **Tester: yes** | Section 6.2 rules; on fixture games, matches the owner-confirmed list |
| M1-07 `coach report --last` | Implementer, after both lanes | **Prints the three worst blunders of the most recent game**: board, move played, better move, win% before→after, refutation line. If there are no games: the friendly message from the README |

**M1 exit:** `coach init && coach sync && coach analyze && coach report --last` works on the owner's account.

### M2: Patterns (one Implementer lane; Tester builds the golden set in parallel)

| Task | Owner | Acceptance criteria (summary) |
|---|---|---|
| M2-01 SEE + attack utilities | Implementer; **Tester: yes** | All fixture SEE positions correct, including x-rays and pins |
| M2-02 Motif detectors | Implementer; **Tester: yes** | Fork/pin/skewer/discovered fixtures correct |
| M2-03 Classifier + context tags | Implementer; **Tester: yes** | Section 6.3 priority order; section 6.4 tags; `facts` JSON matches the contract; meets the section 10.1 targets |
| M2-04 Aggregation + theme | Implementer | Section 6.5 with scenario tests (no games, 3 games, tie, rotation) |
| M2-05 `coach report --patterns` | Implementer | Table of patterns × phase and × time bucket over the last 20 games; the chosen theme and why |
| M2-06 Golden set + eval runner | Tester (+ human labels) | Section 10.1 golden set; `pnpm eval:classifier` prints precision, recall and a confusion matrix |

### M3: Drill (one Implementer lane)

| Task | Owner | Acceptance criteria (summary) |
|---|---|---|
| M3-01 Puzzle import | Implementer | `coach puzzles import <path-or-url>` streams, filters and maps per section 6.6; re-import is idempotent |
| M3-02 Item builder | Implementer; **Tester: yes** | Acceptable sets and quality filter per section 6.6; meets the section 10.3 target |
| M3-03 SRS | Implementer | Leitner rules per section 6.7, tested with an injected clock |
| M3-04 Session runner + board render | Implementer | Section 6.8; SAN and UCI input; hint/skip/quit; attempts recorded; daily session reused if re-run the same day |
| M3-05 Fallback | Implementer | No games or too little evidence gives a `board_safety` drill and the reason |

### M4: Coach and stats (two Implementer lanes in parallel, section 8.4)

| Task | Owner | Acceptance criteria (summary) |
|---|---|---|
| M4-01 Templates | Implementer, lane A | One template per pattern and sub-pattern; all pass the grounding validator |
| M4-02 Grounding validator | Implementer, lane A; **Tester: yes** | Rejects squares, moves or pieces not in the facts; length check; best-move check |
| M4-03 LLM explainer | Implementer, lane A | Section 7.2: cache, concurrency, timeout, fallback, `llm.enabled=false` works with no key; never sends identifying data |
| M4-04 Explanation eval | Tester, after lane A | Section 10.4 runner with cost printed |
| M4-05 `coach stats` + KPI snapshots | Implementer, lane B | Section 1 KPIs, baseline stored once, sparklines |
| M4-06 Feedback capture | Implementer, lane B | 👍/👎 stored on explanations and attempts; shown in `coach stats` |

### M5: Daily-use polish

| Task | Owner | Acceptance criteria (summary) |
|---|---|---|
| M5-01 `coach today` | Implementer | Sync, analyze new games, drill; under 2 minutes total on a normal day (section 11) |
| M5-02 Performance pass | Implementer | Backfill of 300 games within the section 11 budget; measured numbers recorded |
| M5-03 Docs + eval report | Planner | README usage; `evals/REPORT.md` with the latest numbers |

---

## 10. Evals

There are two kinds: **product evals** (does the coach behave correctly?) and **process evals** (how well did the agents build it?).

### 10.1 Blunder detection and classification

- **Golden set A (owner's games):** at least 40 blunders and 40 non-blunder "near misses" (drop 8–14) from the owner's games. Each is labelled with a pattern and sub-pattern by the Tester using a deep analysis (10M nodes), then **confirmed by the human**. Stored in `evals/golden/blunders.jsonl`.
- **Golden set B (Lichess puzzles, labelled automatically):** about 300 puzzles. The puzzle's first move is a known blunder, and its themes give the expected pattern (mapping in section 6.6). Run the classifier on that move.
- **Metrics and MVP targets:**

| Metric | Set | Target |
|---|---|---|
| Blunder precision (flagged moves that are real blunders at 10M nodes) | A | ≥ 95% |
| Blunder recall | A | ≥ 90% |
| Pattern top-1 accuracy | A | ≥ 80% |
| Pattern accuracy for `hanging_piece`, `fork`, `allowed_mate` | B | ≥ 85% |
| `unclassified` rate | A | ≤ 10% |

- **Determinism:** analysing the same game twice gives byte-identical `move_evals` and `blunders`.
- Run with `pnpm eval:classifier`. Required on any PR that touches `src/analysis/` (the Reviewer checks the numbers are in the PR body).

### 10.2 Theme selection

Scenario tests over synthetic blunder histories: no data, below the evidence threshold, a clear winner, ties (broken by most recent occurrence), and rotation. These are ordinary acceptance tests.

### 10.3 Drill grading

For 100 built items, re-analyse every move marked acceptable or not at 10M nodes. **Agreement ≥ 98%.** Items where the result flips are logged so the margins can be tuned.

### 10.4 LLM explanations

- **Set:** 30 facts bundles covering every pattern and sub-pattern (from golden set A), in `evals/golden/explanations.jsonl`.
- **Deterministic checks:** grounding pass rate (target: 100% after the validator; the *raw* pass rate before fallback is reported, target ≥ 95%); length; best move mentioned.
- **LLM judge** (`claude-opus-5-5`, high effort) with a rubric. The judge gets the facts and the explanation and scores pass or fail on:
  1. Factually consistent with the facts.
  2. Names the single key idea.
  3. Suitable for a beginner (no unexplained jargon).
  4. Gives one actionable habit.
  
  **Target: ≥ 90% pass on all four.**
- **Comparison run:** the template baseline, Opus 5.5 and Haiku 5.5 on the same set. Report the pass rates and the cost per 100 explanations. This is the evidence for the section 7.3 model choice.
- Run with `pnpm eval:explain`. It prints its cost before running and asks for confirmation. Required when a prompt, model or validator changes.

### 10.5 Product KPIs (in real use)

`coach stats` shows the section 1 KPIs. 👍/👎 rates on explanations (LLM vs template) show whether the LLM layer is worth keeping.

### 10.6 Process evals (the learning goal)

One row per task in `docs/agent-log.md`:

| Field | Example |
|---|---|
| Task, agent role, model, effort | M1-04, Implementer (lane B), opus-5-5, high |
| Wall-clock time; tokens or cost if visible | 38 min |
| CI green on first PR push? | no |
| Review rounds | 2 |
| Human interventions (count and reason) | 1: contract question |
| Acceptance tests edited by the implementer (should be 0) | 0 |
| Defects found later and traced to this task | – |

After each milestone, the Planner writes a short retrospective: which role boundaries worked, where agents got stuck, and what to change in `CLAUDE.md` or the agent definitions.

---

## 11. Cost and latency

### 11.1 Engine (local; time, not money)

Rough figures for a 4–8 core laptop. **M1-05 and M5-02 must replace them with measurements.**

| Step | Work | Estimate |
|---|---|---|
| Pass 1 | about 80 positions per game × 300k nodes (about 0.2–0.3 s each) | about 20 s per game on one engine; **about 6 s with 4 engines** |
| Pass 2 | about 3–6 candidates per game × 2 positions × 3M nodes (about 2–3 s each) | about 15–30 s per game on one engine; **about 5–8 s with 4 engines** |
| Drill item build | about 30 legal moves at 1M nodes (MultiPV), per item | about 3–5 s per item; only for new items |
| **New game, end to end** | | **about 10–20 s** |
| **Backfill of 300 games** | | **about 60–90 min**, once; resumable |
| Daily `coach today` (about 3–5 new games) | | **under 2 min**, mostly analysis |
| `coach report`, `coach drill` start, answer grading | SQLite reads only | **under 1 s** |

Knobs, in order: node counts (pass 1 matters most), pool size, and skipping pass 2 for moves in positions already decided (win before < 5 or > 95).

### 11.2 LLM (money)

Assumptions per explanation: about 1,000 input tokens (system prompt, examples and facts) and about 300 output tokens (text plus brief thinking at low effort). Volume: about 150 games a month × 3 top blunders, plus drill items, so **about 500 explanations a month**. Explanations are cached, so drills reuse them.

| Model | Price per 1M tokens (in / out) | Per explanation | Per month (about 500) | Backfill (300 games, about 900) |
|---|---|---|---|---|
| Template only | – | $0 | $0 | $0 |
| `claude-opus-5-5` (default) | $4 / $20 | about $0.010 | **about $5** | about $9 |
| `claude-haiku-5-5` | $0.10 / $0.50 | about $0.00025 | **about $0.13** | about $0.25 |

- **Explanation eval run** (30 items, plus about 30 judge calls at about $0.02): **about $1** per run.
- **Latency:** a few seconds per explanation. This is never on the interactive path, because explanations are pregenerated during `analyze` and the template is shown if the LLM text is not ready.
- **Further savings, not needed for the MVP:**
  - Run the backfill through the Message Batches API (50% cheaper; asynchronous).
  - Use prompt caching on the system prompt, but only if it grows past the model's minimum cacheable length. At the planned size it may not, so measure `cache_read_input_tokens` before relying on it.

### 11.3 Building it (agent cost)

This depends on the plan (a Claude subscription vs API billing) and on the models chosen, so it is **measured rather than estimated**: section 10.6 logs it per task. Expect the engine and classification tasks (M1-04 to M2-03) to be the most expensive, because of SEE and motif edge cases.

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Reliability | Every command can be re-run safely; an interrupted `analyze` resumes where it stopped |
| Errors | Clear messages with the fix ("Stockfish not found at /usr/bin/stockfish; set `engine.path` in ~/.chess-coach/config.json"); exit code ≠ 0 on failure |
| chess.com etiquette | Serial requests, back off on 429, conditional GETs; a User-Agent names the tool (contact details only if the owner adds them in config) |
| Determinism | Same inputs and versions give the same outputs (section 6.1) |
| Privacy | All data local; nothing identifying sent to the LLM; API key never written to disk by the tool |
| Portability | macOS and Linux; Windows best-effort. Stockfish installed by the user (`brew install stockfish` / `apt install stockfish`); path configurable |
| Observability | `--verbose` logs engine and HTTP calls; `coach doctor` checks config, engine, DB and API key presence |
| Licences | Stockfish (GPLv3) runs as a **separate process**, not bundled or linked. Lichess puzzle DB is CC0 |

---

## 13. Decision log

| # | Decision | Alternatives | Why |
|---|---|---|---|
| D1 | TypeScript on Node.js | Python (README), Java | Section 3.1 |
| D2 | `chessops` (pending the M0 spike) | `chess.js`, `python-chess` | Attack tables and PGN in TypeScript |
| D3 | Native Stockfish, own UCI client | WASM Stockfish, npm wrappers | Speed, determinism, no stale dependencies |
| D4 | Win-percentage drop with a threshold of 15 | Raw centipawn drop | Ignores swings in already decided positions; matches common practice |
| D5 | Deterministic classifier; LLM only for prose | LLM classifies blunders | Correctness, cost, testability |
| D6 | Leitner SRS | SM-2, FSRS | Simple and enough for 5 items a day |
| D7 | Lichess puzzle DB for top-up and fallback | Hand-curated positions | CC0, large, already themed, and its first moves are real human blunders |
| D8 | Workflow, not a runtime agent | Tool-using coach agent | Section 7.4 |
| D9 | Tester writes acceptance tests black-box before implementation, on logic-critical tasks only | Tester on every task; Implementer writes all tests | Tests check the spec, not the code's own assumptions, where that matters, without a Tester session on simple tasks |
| D10 | Human merges every PR | Reviewer auto-merge | Learning goal and safety; revisit after M2 |
| D11 | Four builder roles (Planner, Implementer, Tester, Reviewer); add specialists only on evidence | Seven roles, one per module | Module roles were the same job aimed at different folders; fewer prompts to maintain |

---

## 14. After the MVP

- **Conversational coach agent** using the deterministic core as tools (query blunders, run the engine, build a custom drill).
- **Mobile access (owner priority for the next version).** The owner wants to use the coach from their phone: mainly the daily drill, plus reports and stats. The likely route is a small web app built as a PWA (installable on the phone's home screen), with a touch board and the same TypeScript code behind it. The engine analysis and database would run on a home computer or a small server, because a phone can't run native Stockfish in the background. **What the MVP must do now to keep this cheap:** keep all logic in `src/` modules that know nothing about the terminal. `src/cli/` only parses input and prints output. Drill sessions are driven by a function that takes an answer and returns the next state, not by a loop that reads from the keyboard.
- Weekly LLM progress narrative; scheduled `coach today` with a notification.
- Lichess game import; opening-phase blunder hotspots by opening name.
- Adaptive thresholds as the rating rises.

---

## 15. Open questions for the owner

1. **chess.com username** and which **time classes** to include (default: rapid and blitz; bullet off).
2. **Machine:** OS and core count (affects the pool size and the section 11 figures).
3. **LLM:** keep Opus 5.5 as the default, or let the explanation eval (section 10.4) decide between Opus 5.5 and Haiku 5.5? Is there a monthly budget cap?
4. **Golden set labelling:** about 1–2 hours of the owner's time in M2 to confirm about 80 labels. Is that acceptable?
5. **Data location:** `~/.chess-coach/` (default) or inside the repository's `data/` folder (already git-ignored)?
6. **Implementer model:** run the Milestone 1 Implementer sessions on Opus 5.5 only, or try one task on Sonnet 5.5 for comparison?
