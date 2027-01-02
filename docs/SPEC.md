# Chess Coach: MVP Specification

> **Audience:** the builder agents (Planner, Implementer, Tester, Reviewer) and the human owner.
> **Status:** v1.4, Milestones 1 and 2 done, Milestone 3 (the coach's move) planned (changelog in section 16). This spec builds on `README.md`. Where the two disagree, **this spec wins**. Keep the README in sync when this spec changes.
> **Rule for builders:** if something you need is not settled here, do not guess. Add it to *Open questions* (section 15) and ask the human.

---

## 1. Goal and success criteria

**Product goal:** help one player (chess.com rapid, below 1000) **build better habits and stop blundering**. The coach reads finished games, checks every move and clock time against a short list of beginner habits, and gives **one focus at a time**: one plain rule to take into the next games. After each game it says whether the owner kept to it. Single positions are examples, not the lesson (D22). When it shows a better move, it teaches the **theme** first, with a move a player at this level could find, not the computer's favourite (D28).

**How we will know it works.** These are product KPIs reported by `coach stats`, not CI gates:

| KPI | Definition | Target (hypothesis) |
|---|---|---|
| **Focus slips (the headline)** | Games with a slip in the current focus, out of the last 20 analysed games, next to the 20 before (section 6.5) | Down |
| Focus kept | Share of games in which the owner met the current focus's goal (section 6.5) | Rising over the 10 games of a focus |
| Blunder rate | Blunders per game over the last 20 analysed games | Down 25% from the baseline after 8 weeks of drilling |
| Time-trouble blunder share | Share of blunders (in games with clock data) made in `time_trouble` (section 6.4), last 20 games | Down from the baseline |
| Time-trouble games | Share of the last 20 games in which the user's clock reached `time_trouble` | Down from the baseline |
| Fast-move blunder rate | Blunders per 100 fast moves, next to blunders per 100 other moves | Gap narrowing |
| New-item accuracy | Share of drill items answered correctly the **first time they are ever shown** | Tracked, to see whether the drill transfers to unseen positions |
| Repeat-drill accuracy | Share of **repeated** items (the user's own positions coming back) answered correctly on the first try that session | At least 80% |
| Habit slips | For each habit, games with a slip out of the last 20 (section 6.5) | Down from the baseline |
| Rating | chess.com rating per time class | Tracked only, because it is noisy |

Focus slips come first because they measure what the owner is practising; the blunder rate comes after the focus measures (D25).

The **baseline** is the blunder rate and the three clock measures over the 20 most recent games at the time of the first full backfill. It is stored, so later progress is always measured against it.

---

## 2. MVP scope

### 2.1 In scope

| # | Capability | Notes |
|---|---|---|
| S1 | `coach init`: set up config (chess.com username, time classes, engine path) | Interactive prompts or flags. Default time class: **rapid only** (blitz can be added in config later) |
| S2 | `coach sync`: fetch finished games from the chess.com public API | Incremental, uses ETag/Last-Modified, standard chess only. `coach analyze` runs the same download first (S3, M1-19); `coach sync` stays as its own command, to download without analysing |
| S3 | `coach analyze`: first downloads new games from chess.com, as `coach sync` does (M1-19), then runs a Stockfish evaluation of every position in the owner's 20 most recent games not analysed yet, newest first (`--recent <n>` for more, `--all` for every game; M1-14) | Two-pass (cheap scan, then deep check), cached by FEN. If the download fails (offline, chess.com down or rate-limiting), it warns and analyses the games already saved; `--no-sync` skips the download (M1-19) |
| S4 | Blunder detection on **the user's moves only** | Win-percentage drop model (section 6.2) |
| S5 | **Habit checks:** every one of the owner's moves and clock times in a game is checked against four habits | Deterministic rules (section 6.5). The five board patterns of section 6.3 are **paused** (D22) |
| S6 | Context tags: game phase, piece moved, piece lost, clock left, time spent on the move | From PGN `[%clk]` comments |
| S7 | `coach report`: the current focus, its rule and why, over the last 20 games; whether it is better or worse than in the 20 games before; `--details` adds every habit and the clock report; `--board` shows one example of the focus on a board; `--last` says whether the last game kept to the focus; `--last --board` shows that game's three worst blunders on a board | No move codes, engine lines or win percentages outside `--board` (section 6.5) |
| S8 | **Focus selection:** one habit at a time, kept for 10 games | Section 6.5. Falls back to "look at their checks and captures" when there is too little evidence |
| S9 | `coach drill`: about 5 positions, own games first, spaced repetition for misses, plus a one-line reminder | Interactive CLI, Unicode board |
| S10 | Puzzle bank: import a filtered subset of the Lichess puzzle database (CC0) | A free public download of positions, not a game source: the owner's games come only from chess.com. Fills drills when there are too few of the user's own positions, and serves the no-games fallback. **Cuttable** (section 2.3) |
| S11 | Plain-English explanation of each blunder (LLM, optional) | Grounded in computed facts, checked by a validator, with a template fallback. **Cuttable** (section 2.3) |
| S12 | `coach stats`: KPIs from section 1, with ASCII sparklines | Sparklines **cuttable** (section 2.3) |
| S13 | `coach today`: runs analyze (new games only; it downloads them first, M1-19) and drill in one command | The daily habit command. It doesn't call sync separately, because analyze already downloads |
| S14 | Feedback capture: thumbs up/down on each explanation and drill item | Shows whether the LLM layer earns its cost. **Cuttable** (section 2.3) |
| S15 | **Blunders on a board:** `coach report --last --board` (from M2-06; plain `--last` before that) writes one self-contained HTML page and opens it in the browser. Each blunder is shown on a board with arrows: the move played and how the opponent punishes it, then the better move and the engine's line, each stepped through move by move. The page names the game by when it ended, the only date on it (M1-13, D21) | The owner can't follow a game from move names alone. No server, no new dependency, works offline. A static page, not a web app. From M2-06, `coach report --board` uses the same page for one example of the current focus (section 6.5). From M3-05 the order is: the principle, the coach's move, then the move played and its punishment (section 6.9) |
| S16 | **The coach's move** (M3): for a costly move, a sound move with the simplest theme, instead of the engine's first choice | Section 6.9. The engine only says which moves are sound; fixed rules pick among them |
| S17 | **A short game review** (M3): `coach report --last` tells the opening, the turning point, one good moment and one thing to take along | Section 6.10. Fixed sentences, no LLM |

### 2.2 Out of scope for the MVP

| Item | Why |
|---|---|
| Any help during a live game | Fair-play rules. The coach reads finished games only (README) |
| Opening and endgame **theory** (named openings, move orders to memorise) | README; does not serve the goal. Opening **principles** (develop your pieces, castle) are in scope as a habit, and since v1.3.6 so are the typical ideas of the owner's two openings (section 6.5, D27) |
| Playing against the user | README |
| A web app, local server or mobile UI | CLI first (README). The one exception is the static board page of S15, which the CLI writes and the browser only displays. Mobile access is planned for the next version, and the MVP is structured so it can be added without a rewrite (section 14) |
| Other game sources (Lichess, over-the-board) | All of the owner's games are on chess.com |
| Chess variants (960, bughouse...) and **daily** (correspondence) games | Different blunder dynamics; daily games have no meaningful clock |
| Conversational "ask the coach" agent | See section 7.4 on why the MVP is a workflow, not an agent |
| Weekly LLM narrative summary, notifications, scheduling | Post-MVP |
| Multiple users, hosting, accounts | Personal tool, local only |

### 2.3 Stop points and cuttable capabilities

The owner builds this with about one 25-minute session a day (approving plans and acceptance criteria, labelling, audits) while agents implement and merge routine work (section 8). Scope is cut to fit that, with two points where the product is already useful and work can stop. Section 9.0 has the task counts and owner time per milestone.

| Stop point | After | What works | Then |
|---|---|---|---|
| **A** | M1 | `coach report --last` on the owner's real account, end to end | The owner uses it daily for a week, then decides whether to continue |
| **B** | M2 | The habit report: one focus, its rule, and whether each game kept to it | After about 10 games with it, the owner takes one test: name the focus and its rule without looking back at the report. If they can't, the report is made simpler before anything else is built. If they can, the next milestone is built. Whether to build a drill is decided at stop point C (v1.4) |
| **C** | M3 | The coach's move and the game review | The owner uses them for about 10 games, then decides whether to build the drill (M4), and of what kind |

The owner chose on 2027-01-02 to plan M3 before taking the test of stop point B (D28). The test still counts: if the owner can't name the focus and its rule, M3-04 makes those lines simpler before it adds anything.

**Cuttable without breaking the product:**

| Capability | If deferred |
|---|---|
| S10 Puzzle bank | The drill uses the user's own positions and SRS reviews only. A short session (fewer than 5 items) is preferred to padding. If the theme has no own items, the next theme with items is used. The no-games and too-little-evidence fallback uses a built-in **starter set** of 20 engine-checked board-safety positions (section 6.6, M4-05). Golden set B (10.1) downloads its own sample, so it does not need the importer |
| S11 LLM explanations | Template explanations (M4-06) everywhere; no API key and no cost |
| S12 Sparklines | `coach stats` prints the same KPIs as a plain table |
| S14 Feedback capture | Nothing else changes; the LLM-vs-template comparison relies on the 10.4 eval alone |

---

## 3. Tech stack

### 3.1 Decision: TypeScript on Node.js

The README proposed Python. This spec changes that to **TypeScript (Node.js LTS)**. The reasons, in order of weight:

1. **Owner fluency matters more than library fit for a learning project.** The owner approves plans, acceptance criteria and `risk:high` changes, and audits merged work (section 8). All of that means reading the code, and the owner reads TypeScript best. Python is familiar but secondary; Java is strong too, but see point 4.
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
| Engine | **Native Stockfish**, the current release at implementation time, over UCI, through **our own thin UCI client**. 17.1 was the newest known when this spec was written; M0-02 checks the current release on the official Stockfish site and records it, and the version is part of the eval cache key | Native is about 5–10x faster than WASM. Our own client (about 150 lines) avoids unmaintained npm wrappers and makes determinism controllable |
| Storage | SQLite through `better-sqlite3`, with plain SQL migration files | Synchronous, simple, one file, no server. Fits a single-user CLI |
| Validation | `zod` | chess.com responses, config, LLM structured output |
| CLI | `commander`, `@inquirer/prompts`, `picocolors` | Small, well-maintained |
| HTTP | Built-in `fetch` | No extra dependency |
| Tests | `vitest` | Fast, TypeScript-native |
| Lint/format | `biome` | One tool, fast |
| LLM | `@anthropic-ai/sdk`; the model ID, request fields and prices live in **config only** and are verified against the vendor's current documentation in M5-01 (section 7.3) | Only used for prose |
| CI | **One** GitHub Actions workflow with `check`, `evidence` and `risk` jobs (section 8.8). No Stockfish job: CI answers engine requests with a replay engine built from recorded Stockfish output (M1-04, M1-08) | Auto-merge depends on it; anything more needs a measured need |

### 3.3 Repository layout and module ownership

```
src/
  core/        shared types, constants (piece values), error types       — Planner
  config/      config load/validate (~/.chess-coach/config.json)
  chess/       notation helpers both lanes share: fen_key, standard UCI (M1-00)
  db/          connection, migrations/*.sql (Planner), one repository file per table
  data/        chess.com client, archive sync, PGN ingest
  engine/      UCI client, engine pool, eval cache
  analysis/    win%, move-eval pipeline, blunder detector, SEE,
               context tagger (motif detectors and classifier: paused, D22)
  patterns/    habit checks, focus selection
  puzzles/     Lichess puzzle import + mapping
  drill/       item builder, grading, SRS, session runner, board render,
               reminders
  coach/       fact bundles → explanation (LLM + templates), grounding
               validator, prompts/
  report/      report data for `coach report` (no printing)
  cli/         one file per command
test/
  unit/        next to the code or here; written by the Implementer
  acceptance/  one folder per task; written by the Tester on "Tester: yes" tasks,
               otherwise by the Implementer
  fixtures/    PGNs, chess.com JSON, recorded engine outputs             — Tester
evals/         golden sets, eval runners, reports                       — Tester
docs/          SPEC.md, tasks/, adr/, agent-log.md, audits/             — Planner
  evidence/    generated transcripts and eval output, one folder per task — Implementer
scripts/       CI gate scripts (check-evidence, risk-floor)             — Planner
.github/       the CI workflow and the PR template                      — Planner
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
   blunder detector ──► context tagger   (classifier paused, D22)
        │                        │
        │                        └──► facts bundle (JSON, deterministic)
        ▼                                     │
   blunders (+ tags, facts)                   ▼
        │                         [coach] explainer: LLM (optional) → grounding
        │                                 validator → explanations (or template)
        ▼
   [patterns] habit checks (all moves + clocks) ──► focus for 10 games ──► report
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
- **Interactive commands never wait on the engine or the LLM.** `analyze` does the heavy work ahead of time. `drill` and `report` read from SQLite. One exception: a drill answer outside the precomputed candidate moves is evaluated on the spot (section 6.6, under 1 s).
- **The only network calls are** chess.com (`coach sync`, and the download `coach analyze` runs first), the Anthropic API (explanations, when enabled) and the one-off Lichess puzzle download. Everything else works offline.
- **No terminal code outside `src/cli/`.** Every other module returns data and never prints or reads input, so a mobile front-end can reuse it later (section 14).
- **Privacy:** data stays local in `~/.chess-coach/` (configurable). LLM requests contain FEN, moves and computed facts only, never usernames, opponent names or game URLs.
- **The repository is public.** Nothing committed may identify the owner's opponents or link to specific games. The rules:
  - **Real games are anonymised before they are committed** (test fixtures, golden sets, recorded chess.com responses). PGNs keep only the moves, `[%clk]` comments and the `TimeControl`, `Result` and `Termination` tags; the players become `Me` and `Opponent`. Recorded chess.com JSON gets the same treatment: usernames replaced, and game URLs, IDs and ratings removed or replaced with fixed dummy values. The Tester's anonymising tool lives in `test/tools/`.
  - **Evidence comes from fixture data only.** Transcripts from the owner's real account are never committed (section 8.6).
  - **The owner's chess.com username lives only in the local config**, never in the repository.
  - **A CI test enforces it** (part of the `check` job): it fails if a committed PGN or golden-set file has a tag outside the allowed list or a player other than `Me` or `Opponent`, or if any committed file contains a chess.com game or player URL.

---

## 5. Data model (SQLite)

Column lists are normative; the Planner writes the migration in M0. Types are SQLite affinities.

| Table | Key columns | Notes |
|---|---|---|
| `archives` | `url` PK, `etag`, `last_modified`, `fetched_at`, `is_complete` | A month is complete once it is in the past and was fetched, or answered 304, after the month ended (M1-11; when a month ends: question 10) |
| `games` | `id` (chess.com uuid) PK, `url`, `end_time`, `time_class`, `time_control`, `base_ms`, `increment_ms`, `rules`, `my_color`, `my_rating`, `opp_rating`, `result`, `termination`, `pgn`, `fetched_at` | Only `rules = 'chess'` and time classes from config. `base_ms` and `increment_ms` are parsed from `time_control` (for example `600+5`) and are null when it can't be parsed |
| `plies` | (`game_id`, `ply`) PK, `fen_before`, `fen_after`, `fen_key_before`, `san`, `uci`, `side`, `clock_ms_after`, `clock_known`, `time_spent_ms`, `time_spent_approx`, `is_mine` | Clock fields follow the rules in section 6.4 |
| `engine_configs` | `id` PK, `binary_version`, `nodes`, `threads`, `hash_mb`, `pass` | Part of the cache key |
| `eval_cache` | (`fen_key`, `engine_config_id`) PK, `cp`, `mate`, `best_uci`, `pv_uci`, `depth`, `nodes` | `fen_key` is defined below the table. Score is from the side to move |
| `move_evals` | (`game_id`, `ply`) PK, `win_before`, `win_after`, `drop`, `best_uci`, `best_san`, `pass` | Mover's perspective; user's moves only |
| `blunders` | `id` PK, `game_id`, `ply`, `drop`, `pattern`, `sub_pattern`, `secondary_patterns` (JSON), `phase`, `piece_moved`, `piece_lost`, `material_lost`, `clock_ms`, `time_spent_ms`, `time_bucket` (`time_trouble`, `low`, `comfortable` or `unknown`), `fast_move` (null when unknown), `facts` (JSON), `classifier_version` | One row per confirmed blunder |
| `focuses` (M2-00) | `id` PK, `habit`, `reason` (`first`, `evidence`, `too_few_games` or `nothing_stands_out`), `after_game_id`, `after_end_time`, `slip_games`, `slip_not_won`, `window_games`, `created_at` | One row per focus. The current focus is the newest row. Its games are the analysed games that ended after `after_end_time`. Habit results themselves are not stored: they are worked out from `plies`, `move_evals` and `blunders`, so changing a rule needs no migration |
| `sound_moves` (M3-00) | (`game_id`, `ply`, `rank`) PK, `uci`, `win`, `engine_config_id` | The best moves of the coach's search at one costly move of the owner (section 6.9), best first; `win` is the win chance after the move, for the owner. The coach's move itself is not stored: it is worked out from these rows, so changing a theme needs no new engine run |
| `explanations` | `id` PK, `blunder_id`, `facts_hash`, `prompt_version`, `source` (`llm` or `template`), `model`, `text`, `created_at`, `feedback` (−1, 0, 1) | Cached; never regenerated for the same `facts_hash` and `prompt_version` |
| `puzzles` | `id` PK, `fen`, `moves`, `rating`, `themes`, `popularity`, `nb_plays` | Filtered Lichess subset |
| `drill_items` | `id` PK, `source` (`own` or `puzzle`), `blunder_id` or `puzzle_id`, `fen`, `theme`, `prompt_kind` (`safe_move`, `punish`, `mate`), `acceptable_uci` (JSON), `candidates_evaluated` (JSON), `best_uci`, `refutation` (JSON), `validation` (JSON: checks passed, for puzzle items), `created_at` | |
| `srs_state` | `item_id` PK, `box` (1–5), `due_date`, `last_result`, `times_seen`, `times_correct` | Leitner boxes |
| `drill_sessions` | `id` PK, `date`, `theme`, `timing_mode` (`none`, `countdown` or `min_look`), `reminder`, `completed_at` | One per day |
| `drill_attempts` | `id` PK, `session_id`, `item_id`, `answer_uci`, `correct`, `first_try`, `seen_before`, `timed_out`, `ms_taken`, `used_hint`, `feedback` | `seen_before = 0` on an item's first ever showing; this separates new-item from repeat accuracy |
| `kpi_snapshots` | `date` PK, `blunders_per_game_20`, `tt_blunder_share`, `tt_games_share`, `fast_blunder_rate`, `other_blunder_rate`, `theme`, `new_item_accuracy`, `repeat_accuracy`, `ratings` (JSON), `is_baseline` | Written after each analyze or drill |

**`fen_key`** is the first four FEN fields: piece placement, side to move, castling rights and en-passant square, separated by spaces. The halfmove clock and fullmove number are dropped. Two normalisations keep equal positions equal: castling rights are written in `KQkq` order (`-` if none), and the en-passant square is kept only when an en-passant capture is actually legal in the position, otherwise `-`.

**Usernames.** The username is stored as typed, for display. It is trimmed and lowercased in every chess.com API URL, and compared case-insensitively with `white.username` and `black.username` to set `my_color`.

---

## 6. Deterministic core: algorithms

All thresholds live in `src/core/constants.ts` and can be overridden in config. Habit defaults are checked in the example review (section 10.1).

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
2. **Allowed mate:** after the move, the opponent has mate in at most 3, and before the move they had no forced mate of any length (owner's decision, D20).
3. **Missed mate:** before the move the user had mate in at most 2, and the move played does not keep a forced mate. This counts even when the drop is small, because failing to finish won games matters at this level. Config flag `COUNT_MISSED_MATE`, default on.

Moves with `10 ≤ drop < 15` are stored as **mistakes** in `move_evals`. They are not drilled and not counted in KPIs, but may be shown in reports.

### 6.3 Pattern classification

> **Paused (v1.3, D22).** No milestone builds this now. The labels say what a move lost, not which habit would have prevented it, and in a rough test of these rules on the owner's games more than half the blunders got no label. Kept for reference: M4 may use parts of it. Blunders stay `unclassified` under `CLASSIFIER_VERSION` 1. SEE is still built (M2-01).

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
- **The priority order is provisional.** It must be revisited using the golden-set confusion matrix (10.1), not only by tuning thresholds. The known weak spot is `missed_threat` sitting above `hanging_piece` and `allowed_tactic`. For example, a skewer on the user's rook: if the opponent's previous move set it up, should it count as a missed threat or an allowed tactic? Whichever label teaches the better habit wins, and the decision is recorded in an ADR. Every match is kept in `secondary_patterns`, so changing the order re-labels stored blunders without losing information. A priority-order change bumps `CLASSIFIER_VERSION` and is `risk:medium` with classifier eval evidence.

### 6.4 Context tags

| Tag | Rule |
|---|---|
| `phase` | `opening` if ply ≤ 20 and it is not an endgame; `endgame` if combined non-pawn material ≤ 26; otherwise `middlegame` |
| `piece_moved` / `piece_lost` | From the move, and from the first capture of a user piece in the refutation |
| `clock_ms` | User's clock after the move, from `[%clk]` |
| `time_bucket` | `time_trouble` if the clock is below 10% of base time or below 30 s; `low` if below 33%; else `comfortable`; `unknown` if the clock is not known |
| `fast_move` | `time_spent_ms` < 3 s; null if time spent is unknown or approximate |

**Clock handling**

- **No `[%clk]` comments in a game:** `clock_known = 0` on every ply; clock and time-spent fields are null; `time_bucket = unknown`. The game still counts for patterns, but not for any clock measure (numerators or denominators).
- **A missing comment on some moves:** that ply's clock is null, and time spent is null for that ply and for the user's next move.
- **Time spent** = the user's previous clock − clock after this move + increment. For the user's first move, the previous clock is the base time.
- **Increment unknown** (`time_control` can't be parsed): time spent is computed with an increment of 0 and marked `time_spent_approx = 1`. Approximate values are excluded from `fast_move` and from the fast-move measures.
- **Base time unknown:** `time_bucket` uses only the absolute rules (below 30 s is `time_trouble`, below 2 minutes is `low`).
- **Negative time spent** (clock artefacts): clamped to 0 and marked approximate.

**Clock measures** (used by `coach report --details`, `coach stats` and the section 1 KPIs; clock-known moves only, last 20 games):

| Measure | Definition |
|---|---|
| Blunder rate by time bucket | Blunders per 100 user moves in each bucket. Per move, not per game, because games spend very different numbers of moves in each bucket |
| Fast-move blunder rate | Blunders per 100 fast moves, next to blunders per 100 other moves |
| Time-trouble blunder share | Blunders in `time_trouble` ÷ all clock-known blunders |
| Time-trouble games | Games in which the user's clock reached `time_trouble` ÷ games with clock data |
| Clock at move 15 | Median share of base time left after the user's 15th move; shows whether time trouble starts with slow openings |

The `facts` JSON on each blunder holds the explanation inputs: pattern, sub-pattern, phase, the move (SAN, from, to, piece), best move (SAN), refutation PV (SAN, up to 4 plies), material lost, the attacked piece and square, the attacker and its square, win before and after, clock, time bucket, time spent, fast move, and the theme reminder. It is **the only input the LLM sees**.

### 6.5 Habits and the focus

A **habit** is something the owner can do in any game. Each is checked on **all** the owner's moves and clock times in a game, not only on blunders. The checks use stored data (`plies`, `move_evals`, `blunders`) and never run the engine.

**The four habits, in list order** (a fifth, `slow_down`, was dropped in v1.3.3, D26)

| Habit | Applies to a game when | A **slip** is | The game's **goal** |
|---|---|---|---|
| `keep_time` | The clock is known | The owner's clock reached `time_trouble` (6.4). At most one per game | At least `CLOCK_GOAL_SHARE` (50%) of the base time left after the owner's move `CLOCK_GOAL_MOVE` (20): 5 minutes in a 10-minute game. Not judged if the game ended sooner |
| `look_at_reply` | Always | A blunder (6.2) whose best reply, the first move of the stored refutation, is a check or a capture | No slip |
| `careful_when_winning` | Before one of their moves, the owner was **ahead**: a win chance of at least `WINNING_MIN` (80) and at least `AHEAD_MIN` (2) pawns' worth more pieces than the opponent (6.3 values, pawns included) | A blunder played while ahead, when the coach can name the idea behind the better move (below) | No slip |
| `develop_first` | Always | One of the owner's first `DEVELOP_MAX_MOVE` (15) moves that cost at least `HABIT_COST_MIN` (5) win-percentage points while a knight or bishop was still on its own starting square, the engine's best move developed a piece, and the move played didn't. **Developing** means castling, or moving a knight or bishop off its own starting square | No slip |

- **A slip must have cost something.** Most early pawn moves are good moves, so a rule that only counted pawn moves would nag about them. `develop_first` therefore needs the cost as well. Moving a piece twice counts only when the better move was to develop: "bring a piece out" is wrong advice when the engine wanted something else (M2-11).
- One move can be a slip in more than one habit.
- **`free_piece`:** a `look_at_reply` slip is marked `free_piece` when the reply captures a piece and wins at least `WINS_MATERIAL_SEE` by SEE (6.3 notes). If the reply takes back a piece that had just captured something, the value it captured is taken off first: a bishop that took a rook and is then taken wasn't free (M2-09). The report then says "you left a knight that could be taken for free", but only if the capture costs them nothing. If they give up one piece for it, it says "you left a rook they could win for a bishop", and otherwise "you left a rook they could win" (M2-11).
- **The overlooked reply** (M2-11): the coach names the reply of a `look_at_reply` slip, with the first of these that fits: checkmate, a capture that wins at least 1 pawn by SEE, a check. As for `free_piece`, what a piece had just captured is taken off when the reply takes that piece back. A capture without check that wins less isn't named: an even trade, or taking back, wasn't the mistake (the owner's answer to P03). The piece named is the one that gives the check, also when another piece moved out of its way. When two pieces give check at once, it is the one that moved. For a check, the coach also names the piece that the opponent takes with their next move in the stored line, if that wins at least `WINS_MATERIAL_SEE` after taking off what the owner captured in between (the owner's answer to P08).

| Reply | Said about one move |
|---|---|
| Checkmate | At move 11 you allowed checkmate by their knight. |
| A capture | At move 9 you missed that their bishop could take your knight. |
| A check | At move 17 you missed their knight check. |
| A check that wins a piece | At move 17 you missed their knight check. It could cost you your queen. |
| A piece they win (`free_piece`) | The sentence above, instead of the capture |
- Costs between 5 and 15 points come from pass 1, so they are less exact than a confirmed blunder.

**The focus**

- `coach analyze` picks a focus when there is none, or when the current one has had `FOCUS_GAMES` (10) analysed games since it was picked. `coach report` only reads it.
- **The first focus is `keep_time`** (accepted by the owner on 2026-12-23, D23), once at least `MIN_ANALYSED_GAMES` (5) games are analysed and one has clock data. Reason: `first`. If none has clock data, the evidence rule picks.
- **After that, by evidence,** over the last `WINDOW_GAMES` (20) analysed games. A habit is eligible with slips in at least `HABIT_MIN_SLIP_GAMES` (3) games. Habits are ranked by one count: **games with a slip that the owner didn't win** (a draw counts as not won). The highest count above 0 wins; ties go to the habit with more slip games, then to list order. The report shows both counts, so the owner can see why a habit was picked. The same habit can be picked again, and the report says so.
- **Fewer than 5 analysed games:** the focus is `look_at_reply`, reason `too_few_games`. It ends as soon as 5 games are analysed, without waiting for 10, and the first-focus rule above then applies. With no analysed game at all, no focus is stored.
- **5 games or more, but no eligible habit with a count above 0** (also when slips came only in games the owner won): the focus is `look_at_reply`, reason `nothing_stands_out`. It lasts 10 games like any other focus.
- The count only ranks habits. Slips and losses go together, but the numbers don't prove one caused the other, so the report never says a habit "cost" a number of games.

**Words.** Fixed sentences per habit, no LLM:

| Habit | Name | Rule for the next game |
|---|---|---|
| `keep_time` | Keep time for the end. | Have {goal} left at move 20. |
| `look_at_reply` | Look at their checks and captures. | Before you move, look at every check and capture they would have, even from across the board. |
| `careful_when_winning` | Stay careful when you're winning. | When you're ahead in pieces, first check if one of yours is attacked. Move it away or protect it. If none is, offer a trade. |
| `develop_first` | Bring your pieces out first. | Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home. If so, bring it out or castle. |

**Why sentences.** For `first` and `evidence`, the two counts over the last `WINDOW_GAMES` analysed games: "Why: {what happened} in {slip games} of your last {n} games, and you didn't win {not won} of them." The part after the comma is left out when {not won} is 0. When {slip games} is 0, which can only happen with `first`: "Why: you haven't run very low on time lately, but good moves at the end of a game need time." If none of those games has clock times, it is: "Why: running out of time is a common way to lose."

| Habit | What happened |
|---|---|
| `keep_time` | you ran very low on time |
| `look_at_reply` | you overlooked their check or capture |
| `careful_when_winning` | you blundered when you were ahead in pieces |
| `develop_first` | an early move cost you while a knight or bishop was still at home |

The other two reasons have fixed sentences:

| Reason | Sentence |
|---|---|
| `too_few_games` | Why: there are too few games to tell yet, and this is the best place to start. |
| `nothing_stands_out` | Why: nothing stands out in your last {n} games, and this habit helps in every game. |

**The idea behind the better move** (M2-10, D26). A rule alone doesn't help the owner find a move they didn't see. So for a slip, the coach also says what the engine's best move was *for*, when one of these ideas is true on the board. The first match in this order is used. If none is, the coach says nothing about the idea, rather than guess.

| Idea | True when | Said about one move | Said about a pattern |
|---|---|---|---|
| `mate` | The best move is checkmate | You had checkmate. | look for checkmate first |
| `stop_mate` | The opponent's best reply to the move played is checkmate, they were already threatening it before that move, and the best move stops it | They were threatening checkmate. The better move stopped it. | check if they threaten checkmate, and stop it |
| `win_piece` | The best move is a capture that wins at least 1 pawn by SEE | You could win a {piece}. | see if you can take something safely |
| `move_away` | An owner piece was attacked, the best move takes it to a safe square, and the move played leaves it attacked | Your {piece} was attacked. The better move took it out of danger. | move an attacked piece out of danger |
| `protect` | An owner piece or pawn was attacked, the best move makes it safe without moving it, and the move played leaves it attacked | Your {piece} was attacked. The better move protected it. | protect a piece or pawn that is attacked |
| `stop_check` | The opponent's best reply to the move played is a safe check that they could already have given before it, and the best move stops it | They had a dangerous check coming. The better move stopped it. | ask what check they could give next, and stop it |
| `trade` | The owner is at least `AHEAD_MIN` pawns' worth ahead, and the best move takes a piece, or lets the opponent take one, for a piece of the same value (never a pawn) | You were ahead. The better move was to trade pieces. | when you're ahead, offer a trade |
| `attack` | The best move newly attacks an opponent's knight, bishop, rook or queen | The better move attacked their {piece}. | look for a move that attacks one of their pieces |
| `develop` | The best move castles, or takes a knight or bishop off its starting square | The better move brought out a {piece}. / The better move was to castle. | bring out a knight or bishop, or castle |

- **Attacked** means the other side, if it were their move, has a capture there that wins at least 1 pawn by SEE. **Safe** is the opposite. When the question can't be asked because the side to skip its move is in check, nothing counts as attacked.
- When the best move gives check, `move_away`, `protect`, `stop_mate`, `stop_check` and `attack` aren't said: the other side must answer the check first, and their threat may still be there afterwards. A check that takes a piece still counts for `win_piece`.
- A **safe** check is one that doesn't lose the checking piece by SEE. It "stops" when the same move is no longer legal, no longer check, or no longer safe. A checkmate is stopped when the same move is no longer checkmate.
- `attack` isn't said when the owner was in check: they may have been attacking that piece already.
- An idea is said only if the move played didn't do the same: it isn't said when the move played also wins the same value or more, trades, attacks a piece of the same or higher value, or develops.
- With several pieces that fit, the most valuable one is named (a bishop before a knight).
- `keep_time` has no idea: its slips are about the clock.
- `careful_when_winning` counts only slips with an idea. Without one, its rule ("move it away, protect it or trade") didn't fit the position in any of the three fixture examples.
- **The idea missed most:** over the focus habit's slips in the last `WINDOW_GAMES` analysed games, the idea found most often, if it was found at least `IDEA_MIN_COUNT` (2) times (ties: table order).
- Ideas are worked out from stored moves and never run the engine.

**Better or worse.** The focus's slip games in the last `WINDOW_GAMES` analysed games are compared with the `WINDOW_GAMES` before them, and the report shows the older count. It says "better" or "worse" only when the two differ by at least `TREND_MIN_CHANGE` (5) games, else "about the same", because smaller changes are often luck. With fewer than 40 analysed games, or when the habit applied to fewer than `TREND_MIN_CHECKED` (10) games in one of the two groups (M2-11), `coach report` leaves the line out and `--details` says why.

**One example** (`coach report --board`). The slip of the focus habit that cost most in the last `WINDOW_GAMES` analysed games (ties: the newest), on the board page of S15, under the habit's name and rule. It uses the stored engine lines and never runs the engine. `keep_time` has no position, so the command says so and writes no page; the same when the focus has no slip.

**What each report shows**

- **`coach report`:** the focus, its rule, why, the idea missed most ("What you miss most: move an attacked piece out of danger (4 times)."), better or worse than before, how many of its 10 games are done and kept, one **also watch** (the next highest eligible habit, left out if none), and one **going well** (the habit with the fewest slip games among those that apply to at least `GOING_WELL_MIN_GAMES` (5) games, only if that is at most `GOING_WELL_MAX_SHARE` (10%) of them; never the focus; left out if none).
- **`coach report --last`:** first, whether the goal was met, with the one number behind it. Then one thing to take into the next game: the focus's rule if the goal was missed or the game has a slip of the focus, else the rule of the first other habit in list order with a slip, else "keep doing this" with the focus's rule if the goal was met, or that rule alone if the goal couldn't be judged. With a rule comes the idea behind the better move at the costliest of that habit's slips in the game that has one ("At move 12 your bishop was attacked. The better move took it out of danger."). When `keep_time` is that rule but its goal was met and the owner first ran very low after move 20, the rule is instead: "Good until move 20, but then you ran down to {lowest clock}. In your next game: have {late goal} left at move 30." The late goal is `CLOCK_LATE_SHARE` (20%) of the base time at move `CLOCK_LATE_MOVE` (30): 2 minutes in a 10-minute game (M2-11). If the owner still had the late goal at move 30 and first ran very low after that move, it is instead: "Good until move 30, but then you ran down to {lowest clock}. In your next game: after move 30, spend less time on each move." When the clock at move 30 is unknown, or the game ended before it, the late goal is given. For `look_at_reply`, the overlooked reply is named at the costliest slip that has one, and the idea comes from that same move if it has one, without repeating the move number, else from the costliest other slip with an idea. After a named check, `stop_check` reads "They were already threatening it. The better move stopped it." If the check costs a piece, it reads "The better move stopped that check.", because the piece may not have been in danger before. The first sentence is also that of `stop_mate` after a named checkmate. After a named checkmate, `stop_check` isn't said: they hadn't threatened mate. Slips are placed by move number ("at moves 8 and 10"), never by move codes.
- **`coach report --board`:** one example of the focus, as above, with the idea behind the better move.
- **`coach report --last --board`:** the M1 report and board page.
- **`coach report --details`:** games with a slip, how many of those weren't won, and games that apply, per habit; the clock measures of section 6.4; and the opening notes below.

**Opening notes** (M2-07). Two openings the owner plays are recognised, over the last `WINDOW_GAMES` analysed games. Each shows how many games, the results, and one tip, shown only if its mistake happened in at least `OPENING_TIP_MIN_GAMES` (2) of them.

| Opening | Recognised when | Mistake counted (first 15 moves, cost at least `HABIT_COST_MIN`) | Tip |
|---|---|---|---|
| Italian, as White | The game starts 1.e4 e5, and Nf3 and Bc4 come within the owner's first 5 moves, in either order | The bishop on c4 moves again without capturing, it wasn't attacked (as defined above), and the engine's best move wasn't with that bishop | "If nothing attacks your bishop on c4, leave it there and castle." |
| Pirc, as Black | The game starts 1.e4 d6. Other move orders don't count | ...Bg4 before ...Bg7 and castling are both done | "Put your bishop on g7 and castle before you play Bg4." |

Opening notes are never the focus: they are details of `develop_first`. They hold no opening theory (named lines or move orders to memorise).

**Opening ideas** (M2-13, D27). For the same two openings, the coach knows a few typical ideas. Over the owner's first `DEVELOP_MAX_MOVE` (15) moves, an idea is **missed** when the engine's best move is that idea, the move played isn't the same idea, and it cost at least `HABIT_COST_MIN` (5). It is **played** when the owner's move is the idea and cost less than that. So the coach never recommends a typical move that is wrong in the position.

| Opening | Idea | True of a move when | Said after "the typical idea was" |
|---|---|---|---|
| Italian | `d4` | A pawn goes from d2 or d3 to d4 | d4: open the centre. You can do this before you castle. (The last sentence only if the owner still has the right to castle, on either side.) |
| Italian | `c3` | A pawn goes from c2 to c3, no white pawn has reached d4 yet, d4 is empty, and a white pawn stands on d2 or d3 | c3: prepare d4, so that a pawn can take back in the centre. |
| Italian | `nd5` | A knight goes from c3 to d5 and attacks a queen, rook, bishop or knight (the most valuable is named) | Nd5: jump into the centre and attack their {piece}. |
| Italian | `e5` | A pawn goes from e4 to e5 and attacks a knight | e5: chase their knight away with the pawn. |
| Italian | `f7` | A knight goes to g5, or the queen to b3, with the owner's bishop on c4 or b3, a black pawn on f7, and nothing between them after the move | {move}: aim at f7 together with your bishop. |
| Pirc | `break` | A pawn goes to e5 or c5 without capturing | {move}: fight back in the centre with a pawn. |
| Pirc | `ng4` | A knight goes from f6 to g4 and attacks a white pawn on e5 | ...Ng4: attack the pawn on e5. |
| Pirc | `nfd7` | A knight attacked by a white pawn on e5 goes from f6 to d7 | ...Nfd7: step back and attack the pawn on e5. |
| Pirc | `b5` | A pawn goes to b5 without capturing, and attacks a bishop or knight, or stands protected | ...b5: chase their {piece} and gain space. / ...b5: gain space on that side. |
| Pirc | `pin` | A bishop goes to g4 with a white knight on f3, the queen on d1 and nothing on e2, so that the knight is pinned, once ...Bg7 and castling have been done | ...Bg4: pin the knight, which guards their centre. |

- A capture is never one of these ideas: taking back isn't "jumping into the centre".
- Moves are named as in the table, without "+" and without extra letters ("Nd5", never "Ncd5"). When the games of a count differ (the attacked piece, Ng5 or Qb3, ...e5 or ...c5), the version seen in most games is named; ties go to the newest game. d4 with and without the right to castle are two versions as well. A game that missed two versions of one idea counts for the costlier one.
- Two missed ideas in one game that cost the same: the first one is named.
- When the takeaway of `--last` has just said that the better move of the same turn attacked the same piece, the opening sentence ends at "jump into the centre."
- Castling and bringing pieces out are ideas of `develop_first`, so they aren't repeated here.
- Black's moves are written with "..." in front. These sentences name moves, although the reports otherwise avoid move codes: a typical move can't be recognised without its name.
- `coach report --last`: "You played the Italian. At move 9 the typical idea was Nd5: jump into the centre and attack their queen." If several were missed, the costliest is named. If none was, the last idea played: "You played the Italian, with a typical idea at move 5: d4." With neither, nothing.
- `coach report`: "In your Italian games, look for Nd5: jump into the centre and attack their queen." for the idea missed in most games, if in at least `OPENING_TIP_MIN_GAMES` (2).
- `coach report --details` lists the ideas missed and played per opening, with the number of games. An idea is explained only if it was missed; a played one just has its count.

Reports stay at a beginner's reading level: no move codes, engine lines, win percentages or terms such as "refutation", outside `--board`.

### 6.6 Drill building

> **On hold (v1.3, D22).** Written for the pattern themes that section 6.5 used to define. The owner decides after stop point C whether to build a drill; if so, the M4 plan rewrites this section for habits and themes, and the coach's move (6.9) counts as a right answer.

- **Composition, 5 items by default:** up to 2 due SRS reviews, then new items from the user's own blunders in the theme (newest first), then puzzle-bank items in the theme until there are 5. If even that is short, fill with `board_safety` puzzles.
  - **On a time-management day,** the "own blunders in the theme" are the user's blunders made under that clock condition, whatever their pattern. Puzzle fill-ins are used in the same timing mode (6.8).
  - **Without the puzzle bank (S10 deferred):** no puzzle fill-ins. A shorter session is used instead, and the fallback comes from the **starter set**: 20 board-safety positions in `src/drill/starter-positions.json`, each with acceptable moves computed and checked by the engine when it is built (M4-05).
- **Own-game items:** the position before the blunder.
  - `prompt_kind = safe_move` for `hanging_piece`, `missed_threat` and `allowed_*` ("You were here. Find a safe move.").
  - `punish` for `missed_material` ("Your opponent just left something. What do you do?").
  - `mate` for `missed_mate`.
- **Acceptable moves,** computed when the item is built. Node budgets are **per candidate move**, not per position:
  1. **Candidates:** every legal move if there are 24 or fewer. Otherwise, at most 24, chosen in this order: the top 12 from one `MultiPV = 12` search at 1M nodes in total; then every capture and every check; then, for `safe_move` items, every move of a piece that is attacked.
  2. **Evaluate** the position after each candidate at **300k nodes per move**.
  3. **Re-check** every candidate within 4 points of the acceptance line at **1M nodes per move**.
  - Worst case per item: 1M + 24 × 300k + about 6 × 1M ≈ 14M nodes. The usual case is much less.
  - A move is acceptable if `win ≥ win_best − 8` **and** it is not itself a blunder by section 6.2. For `mate` items, only moves that keep a forced mate are acceptable.
  - The candidates evaluated are stored with the item. If the user answers with a move that was not evaluated, it is evaluated on the spot at 300k nodes (under 1 s), graded by the same rule, and added to the item. If no engine is available, the answer is counted as neither right nor wrong, and the item comes back next session.
- **Quality filter:** drop an item if the gap between the blunder played and the worst acceptable move is less than 15, if there are more than 12 acceptable moves (too easy to guess), or if it is a near-duplicate (same `fen_key` as an existing item).
- **Puzzle items:** a Lichess puzzle's `FEN` is the position *before* the opponent's move, and its first move is a real human blunder. This gives two uses:
  - **Defensive (`safe_move`) items:** start at the puzzle FEN with the blunderer to move. Acceptable moves are computed as above. A defensive item is kept only if it passes **validation**, so that it trains the theme it is labelled with:
    1. the puzzle's first move (the human's actual move) is a blunder by our section 6.2 rules at 3M nodes;
    2. **our classifier**, run on that move, gives a primary pattern that matches the Lichess theme mapping below; the item's theme is our classifier's pattern; and
    3. the item passes the quality filter above.
    The checks passed are stored in `validation`, and the import reports how many puzzles failed each check.
  - **Offensive (`punish` or `mate`) items:** apply the first move; the solver's answer is the next move.
    - Only puzzles whose solution has **at most 3 solver moves** are used, so each item is one idea.
    - **Grading uses the first solver move only.** It is correct if it is the puzzle's first solution move, or if the engine rates it within 3 win-percentage points of that move and it wins at least as much material (or also mates).
    - After the answer, the full solution line is shown as feedback. Playing out the full line is not in the MVP.
  - Theme mapping: `hangingPiece` → `hanging_piece`/`missed_material`; `fork`/`pin`/`skewer`/`discoveredAttack` → `allowed_tactic`; `mateIn1`/`mateIn2` → `allowed_mate`/`missed_mate`; low-rated mixed defensive themes → `board_safety`.
- **Import filter:** rating ≤ 1300, popularity ≥ 80, plays ≥ 200, and themes in the mapping. Cap at 3,000 per theme. The importer streams the compressed CSV and never holds it all in memory.

### 6.7 Spaced repetition (Leitner)

- Boxes 1–5 with intervals of 1, 3, 7, 14 and 30 days.
- Correct on the first try moves the item up one box. Wrong, or correct only after a hint, sends it back to box 1.
- After two correct answers in box 5, the item is retired.

### 6.8 Drill session (CLI)

> **On hold (v1.3, D22).** Written for the pattern themes that section 6.5 used to define. The owner decides after stop point C whether to build a drill; if so, the M4 plan rewrites this section for habits and themes, and the coach's move (6.9) counts as a right answer.

- Unicode board drawn from the user's side, with the last move highlighted, side to move shown, and the time-control context ("You had 0:42 left").
- Input accepts SAN or UCI. Commands: `hint` (shows the theme reminder, then the attacked square), `skip`, `quit`.
- **Feedback when correct:** "Safe. The best was also Nf3." **When wrong:** the refutation line, then the explanation (LLM or template). After each item, an optional 👍/👎.
- The session ends with the **reminder of the day**, a fixed line per theme from `src/drill/reminders.ts`. For example, for `hanging_piece`: "Before you let go: can it be taken, and is it defended?"; for `missed_threat`: "What does their last move attack?". The time themes' lines are in section 6.5.
- **Timing modes on time-management days** (stored as `timing_mode` on the session):
  - `time_trouble` uses **`countdown`**: each item shows a countdown of the clock the user had in the game, capped at 30 s. An answer after it runs out is counted as wrong ("flag fell") and marked `timed_out`. This trains a quick safety check under pressure.
  - `rushing` uses **`min_look`**: the board is shown for 10 s before an answer is accepted, with the prompt "Sit on your hands: what does their last move attack?". Answers are graded normally, and the time taken is recorded.
  - On all other days the mode is `none`.

### 6.9 The coach's move

The engine's best move can be too hard for a player below 1000, or have no idea they can reuse. So for a costly move the coach looks at every move that is nearly as good, and shows the one with the simplest theme (D28).

**1. Which moves get one.** Each of the owner's moves that cost at least `HABIT_COST_MIN` (5) in an analysed game.

**2. Which moves are sound.** `coach analyze` runs one more search on the position before the move: `COACH_MULTIPV` (12) moves at `COACH_NODES` (1M) nodes in total, with its own `engine_configs` row, and stores them (`sound_moves`). It also does this for the last `WINDOW_GAMES` (20) games that were analysed before M3. A move is **sound** when its win chance is within `COACH_MARGIN` (5) points of the best one in that search, it doesn't allow a mate the best move avoids, and it isn't the move played.

**3. Which one the coach picks.** Each sound move is tested against the themes below, in this order. The first theme that is true of any sound move wins. Nine are the ideas of section 6.5, with the same conditions, asked about that move instead of the engine's best. Four are new.

| Theme | True when | The principle, said first (for the nine: "Said about a pattern" in section 6.5) |
|---|---|---|
| `mate`, `stop_mate`, `win_piece` | Section 6.5 | As in section 6.5 |
| `fork` (new) | The piece moved is safe where it lands, and attacks two of the opponent's pieces that it can win, or gives check and attacks one | Look for one move that attacks two things. |
| `move_away`, `protect` | Section 6.5 | As in section 6.5 |
| `keep_guard` (new) | The piece the owner moved was protecting another owner piece or pawn, which wasn't attacked before, is attacked after the move played, and isn't after this move | Before you move a piece, ask what it was protecting. |
| `stop_check`, `trade`, `attack`, `develop` | Section 6.5 | As in section 6.5 |
| `king_active` (new) | In an endgame (6.4), the king steps closer to the centre | With few pieces left, bring your king to the centre. |
| `improve` (new) | A knight or bishop moves, safely and without capturing, to a square from which it has at least 2 more moves; and no owner piece or pawn was attacked before the move, or after the move played and the reply to it | Put your knights and bishops where they can reach more squares. |

- **Attacked** and **safe** are as in section 6.5. A new theme isn't given when the move played did the same. As there, nothing is asked about a side that is in check.
- **The reply** to the move played is the first move of the stored engine line for the position after it: from pass 2 if it is there, else from pass 1 (`eval_cache`). So it is known for every costly move, not only for blunders.
- **Ties.** Several moves with the same theme: first the one where the piece in danger moves itself (for `stop_check`, the king), then the one the engine ranks higher.
- **No theme fits.** If only one move was sound: "This one was hard: only one move worked. Don't worry about missing it." If several were: "Several moves were fine here. One was {the best sound move, in words}." If the move is a slip of a habit, that habit's rule follows. The coach never guesses a theme.
- **Never a bad move.** A move that isn't sound is never shown, however well it fits a theme.
- **In words.** Outside the board page a move is said in words ("king to b2", "knight takes the pawn on e5", "castle"), after the principle.
- **The engine's own choice** means the stored best move (`move_evals.best_uci`); the coach's search can rank moves slightly differently. It appears only on the board page, as a small note, when it differs from the coach's move: "The computer's choice was a4. You don't need to find that."
- The habits of section 6.5 (what counts as a slip, the focus) don't change. From M3-04, where section 6.5 says "the idea behind the better move", the reports use the coach's move and its theme. "The idea missed most" counts these themes.
- The opening ideas (6.5) keep their own rule: the engine's best move.
- `careful_when_winning` still counts only slips with a section 6.5 idea of the engine's best move, so the focus is picked as before.

**Tried on the sample games** (2027-01-02, throwaway scripts, a small Stockfish 19 build at 1M nodes). Of 34 different moves that cost 10 points or more, 19 had more than one sound move. A theme could be named for 14 with the engine's best move, for 18 with any sound move, and for about 21 with the four new themes. The conditions were tried roughly, so M3-02's tests decide.

### 6.10 The game review

`coach report --last` becomes a short review, as a coach would give it after the game. Fixed sentences filled from stored facts, no LLM, at most `REVIEW_MAX_LINES` (16) lines of text. Parts with nothing true to say are left out.

1. **Your focus.** As in section 6.5: kept or not, with the one number behind it.
2. **The opening.** The opening idea of section 6.5 if there is one, else how far the owner had got by move 10: castled or not, and how many knights and bishops were out.
3. **The turning point.** The owner's move that cost most, if it cost at least `MISTAKE_DROP` (10): how they stood before it, the principle, the coach's move in words, and what the move played allowed, when the reply is one that section 6.5 has words for (checkmate, a capture that wins something, a check). A quiet reply isn't mentioned. It needn't be a slip of any habit. If no move cost that much: "No big mistakes in this game."
4. **A good moment.** One move of the owner's that was the engine's best and did one of these, in this order (ties: the earliest): gave checkmate; stopped one (the opponent had a checkmate if the owner had skipped the move, and has none after it); captured something worth at least 1 pawn by SEE; was a `fork`; or took an attacked piece to a safe square. These are asked of the move alone, not compared with another move.
5. **Take this into your next game.** One rule, chosen as in section 6.5.

How they stood, by win chance before the move: winning (80 or more), better (60), level (40), behind (20), losing (below 20).

The tone is warm and direct, in the second person. It is inspired by popular chess teachers, but it never copies a real person's words, name or catchphrases.

---

## 7. LLM vs deterministic code

### 7.1 The rule

> **Anything that has a right answer is computed. The LLM only turns computed facts into friendly prose.**

An LLM cannot be trusted to evaluate positions, count attackers or pick moves, and it does not need to: an engine and our own rules do these exactly, for free, and the same way every time.

| Component | Who does it | Why |
|---|---|---|
| Fetching, parsing, clocks | Deterministic | Exact |
| The coach's move and its theme (6.9) | Deterministic rules over Stockfish's sound moves | Never a bad move; the same answer every time |
| Position evaluation, best moves | Stockfish | Far stronger than any LLM; deterministic with fixed nodes |
| Blunder flag, pattern, sub-tags, phase, time buckets | Deterministic rules | Testable, explainable, tunable with the habit eval (10.1) |
| Theme selection, drill composition, SRS | Deterministic | Simple maths; the user needs predictable behaviour |
| Answer grading | Deterministic (precomputed acceptable set) | Must be instant and correct |
| Daily reminder line | Deterministic (fixed per theme) | Short, reused, and must not drift |
| **Blunder explanation ("why was this bad?")** | **LLM, optional**, with a template fallback | Varied, natural phrasing tied to the specific position is where an LLM adds value |
| Weekly progress narrative | LLM (post-MVP) | – |

### 7.2 Explanation pipeline

1. **Facts bundle** (section 6.4) as JSON.
2. **Template first:** every pattern, sub-pattern and time theme has a deterministic template (built in M4-06, so the drill has explanations even if the LLM is cut), for example: "Your {piece} on {to} could be taken by the {attacker} on {attackerSq} for free. {best} kept everything safe." This is always produced and is the fallback.
3. **LLM (when `llm.enabled`):**
   - The system prompt holds the coach persona, the reading level (beginner, avoid jargon, explain one idea), rules (second person; reference only squares, pieces and moves present in the facts; at most 60 words; end with one concrete habit) and 3 worked examples.
   - The user message is the facts JSON.
   - Use structured output with fields `explanation` and `habit`. The exact request field is verified in M5-01 (section 7.3).
4. **Grounding validator (deterministic):**
   - Extract every square (`[a-h][1-8]`), SAN token and piece name from the output. Each must appear in the facts.
   - Length ≤ 60 words, and the best move must be mentioned.
   - **On failure, use the template.** Record `source = template` and the reason, so the failure rate is measured.
5. **Cache:** keyed by `facts_hash + prompt_version + model`.
6. **When it runs:** generated during `analyze` for the top 3 blunders per game and for every blunder that becomes a drill item, with 4 requests at a time. Otherwise generated on demand, showing the template at once and the LLM text the next time.
7. **Errors:** any API error, refusal stop reason or timeout (10 s) falls back to the template. The CLI never fails because of the LLM.

### 7.3 Model and settings

**Verify, don't hard-code.** Model names, request fields, SDK behaviour and prices change faster than this spec. Everything in this section reflects the vendor documentation as of December 2026 and is an **estimate to re-verify** in M5-01, against the vendor's current documentation, before any LLM code is written. Model ID, effort level and prices live in **config only** (`llm.model`, `llm.effort`, `llm.pricing`); no model ID or price appears anywhere else in `src/`.

- **Default model (to verify): `claude-opus-5-5`** at low effort. As of writing, thinking cannot be turned off on this model and effort is set with an `output_config.effort` request field; low effort keeps the reply short.
- **Cheaper option, for the owner to decide (to verify): `claude-haiku-5-5`.** As of writing it costs about 1/40 as much (section 11). Short, fully grounded explanations are a good fit for a small model. **Run the explanation eval (section 10.4) on both and choose by the result.** The model is a config value, so switching needs no code change.
- **Refusals (to verify):** as of writing, the SDK offers server-side fallbacks for refusals. M5-01 checks the current behaviour and configures it. Whatever it is, any remaining `refusal` stop reason means "use the template".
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
| **Planner** | `docs/`, `src/core/`, `src/db/migrations/`, `scripts/`, `.github/`, `CLAUDE.md`, `.claude/agents/` | Write feature code | Opus 5.5, high | Start of each milestone; contract changes. From M1 it also runs as the **orchestrator** (section 8.5) |
| **Implementer** | The folders its task file names, plus unit tests and `docs/evidence/<task>/` | Change contracts; edit Tester-written tests | Opus 5.5: high for engine and classification tasks, medium otherwise | Every task; how many run at once is set by section 8.4 |
| **Tester** | `test/acceptance/`, `test/fixtures/`, `evals/` | Read or edit `src/` implementation (black-box only: contracts and spec) | Opus 5.5, medium | Only on tasks marked **Tester: yes**, plus its own fixture, golden-set and eval tasks |
| **Reviewer** | Nothing in the repository. Posts reviews and sets its commit statuses (section 8.8) | Push commits; merge | Opus 5.5, high | Each PR, and the milestone audits (section 8.9) |
| **Human (owner)** | Approves the spec, milestone plans and acceptance criteria, golden-set labels and `risk:high` PRs; audits merged work | Gate routine merges: those are automatic (section 8.7) | – | Gates in 8.3; one 25-minute session a day |

**When the Tester is used.** A separate Tester pays off where a wrong implementation could pass tests written by the same agent, because the right answer needs chess judgement or careful maths. Those tasks are marked **Tester: yes**: M1-06 (blunder detection), M2-01 (SEE), M2-02 (habit checks), M2-03 (focus selection), M2-09 and M2-10 (habit rules and ideas), M3-01 (sound moves), M3-02 (the coach's move), M3-04 (the game review), M4-02 (acceptable-move sets) and M5-02 (grounding validator). The Tester does not read the implementation, so its tests check the spec rather than the code's own assumptions. On every other task, the Implementer writes the acceptance tests from the acceptance criteria itself, and the Reviewer checks that each criterion has a test.

Implementers always write **unit tests** for their own internals.

**Growing the team.** Add a specialist role only when `docs/agent-log.md` shows a repeated failure that a narrower prompt would fix (for example, the Implementer keeps getting chess logic subtly wrong). Record the change as an ADR.

The model column is a starting point. The owner may move the Implementer to `claude-sonnet-5-5` to compare cost and quality; record the result in `docs/agent-log.md`.

### 8.2 Artifacts that carry context between agents

Agents share state through the repository, not through chat:

| Artifact | Written by | Read by |
|---|---|---|
| `docs/SPEC.md` (this file) | Planner/human | Everyone |
| `CLAUDE.md`: conventions, commands (`pnpm check`, `pnpm evidence`), definition of done, rules on owned paths, evidence and risk labels | Planner | Everyone (loaded automatically) |
| `.claude/agents/<role>.md`: four files (planner, implementer, tester, reviewer) with the role prompt and tool limits (Reviewer: no Edit/Write; Tester: writes only under `test/` and `evals/`) | Planner | That agent |
| `docs/tasks/M<x>-<nn>-<slug>.md`: goal, **owned paths**, **lane** (A or B, when the milestone has two), **Tester: yes/no**, **proposed risk label**, dependencies, **acceptance criteria in Given/When/Then form**, out of scope | Planner | Tester, Implementer, Reviewer |
| `.github/pull_request_template.md`: the plain-language summary and the evidence pack layout (section 8.6) | Planner | Implementer, Reviewer |
| `docs/output-standard.md` and `docs/glossary.md`: how agents write for the owner (PRs, reviews, test reports, escalations) and the terms they may use without spelling out | Planner | Everyone |
| `docs/evidence/<task>/`: generated transcripts and eval output that the PR's evidence pack points to | Implementer | Reviewer, auditor, human |
| `docs/audits/M<x>.md`: the milestone audit of merged PRs (section 8.9) | Reviewer | Human |
| `docs/adr/NNN-*.md`: decisions made during the build | Any agent (proposed), human (accepted) | Everyone |
| `docs/agent-log.md`: one row per task with process metrics (section 10.6) | Orchestrator | Human |
| GitHub PRs, risk labels, review comments, commit statuses | Implementer, Reviewer, orchestrator | Human (escalations and audits) |

### 8.3 Per-task loop

```
Planner ──► milestone plan PR: docs/tasks/M1-*.md (AC + proposed risk labels)
            [GATE 1: human approves the plan PR — docs/tasks/ is a risk:high path]
                                         │
            per task: branch task/M1-06-<slug>
                                         │
Tester: yes? ──► Tester commits failing acceptance tests (commit 1)
Tester: no?  ──► skipped; the Implementer writes acceptance tests itself
                                         │
Implementer ──► makes them pass; adds unit tests; runs `pnpm check`;
                generates the evidence pack (8.6); confirms or raises the risk label
                ──► opens PR
                                         │
CI ──► `check`, `evidence` and `risk` jobs (8.8)
                                         │
Reviewer ──► verifies the evidence pack (8.6 checklist); confirms or raises the risk label
             ├─ changes requested → Implementer (max 2 rounds, then escalate to human)
             └─ approve → sets `reviewer/approved` (+ `reviewer/risk-signoff` for medium)
                                         │
      risk:low or risk:medium ──────────────┬────────────── risk:high
                    ▼                       │                    ▼
   GitHub auto-merge (squash) as soon as    │    [GATE 2: human approves the PR;
   every required check passes (8.7, 8.8)   │     it then merges the same way]
                                         │
Orchestrator logs the task in agent-log.md; the milestone audit samples it later (8.9)
```

Rules:

- **One task, one branch, one PR, one fresh Implementer session.** A new session per task keeps its context small and focused on one task file. A PR should change fewer than about 400 lines of non-test code. Larger tasks get split by the Planner.
- **A Tester-written test is wrong?** The Implementer does not edit it. They comment on the PR, and the Tester fixes it in a separate commit, with Reviewer agreement.
- **Contracts are frozen within a milestone.** If an Implementer needs a change in `src/core/` or the schema, they stop and ask the Planner. The Planner amends the contract in its own PR (`risk:high`), and in-flight branches rebase.
- **Definition of done:** all acceptance criteria have evidence in the PR's evidence pack (8.6); `pnpm check` passes (typecheck, lint, unit, acceptance, evidence snapshots); the risk label is set; new behaviour is documented in the README or CLI help; there is no TODO without a task reference.

### 8.4 Parallel Implementer sessions (lanes)

Two milestones split into two **lanes**: chains of tasks whose owned paths do not overlap. Each lane runs as its own sequence of Implementer sessions, one task at a time, on its own branches (git worktrees when run locally). The two lanes run at the same time. All other milestones have one lane, because their tasks depend on each other.

**M1 lanes**

| | Lane A: games | Lane B: engine |
|---|---|---|
| Tasks, in order | M1-01 config + init → M1-02 chess.com sync → M1-03 PGN ingest | M1-04 UCI client + pool → M1-05 eval pipeline → M1-06 blunder detection and context tags. The Tester's M1-08 (engine recordings, confirmed blunder list) runs alongside and must merge before M1-05 |
| Owned paths | `src/config/`, `src/data/`, `src/db/repos/` files for `archives`, `games`, `plies`; `src/cli/commands/init.ts`, `sync.ts` | `src/engine/`, `src/analysis/`, `src/db/repos/` files for `engine_configs`, `eval_cache`, `move_evals`, `blunders`; `src/cli/commands/analyze.ts` |
| Input it needs | The chess.com API (recorded JSON fixtures in tests) | Games and plies. It does **not** wait for lane A's sync or ingest: tests load the M0-05 fixture PGNs through a fixture loader the Planner adds in M0. M1-05 waits for M1-01 only, for the config loader |
| Output | `games` and `plies` rows | `move_evals` and `blunders` rows |

**Before the lanes:** M1-00 (Planner) gives each command its own file under `src/cli/commands/`, so the lanes never edit a shared CLI file, and adds the dependency, errors and constants both lanes need.

**Join:** M1-07 (`coach report --last`) starts only after both lanes are merged, because it needs real games from lane A and blunders from lane B. Before M1-07, the human runs `coach init`, `sync` and `analyze` once on their real account as an integration check.

**M5 lanes:** lane A is explanations (M5-01 external-details check and SDK, then M5-02 → M5-03 in `src/coach/`); lane B is stats and feedback (M5-05 → M5-06, in `src/drill/` stats code and `cli/stats`). M5-04 (explanation eval) is a Tester task after lane A.

**Avoiding conflicts between lanes**

- **Contracts first.** The shared types in `src/core/` and the schema are written in M0 and frozen during the milestone, so both lanes code against the same definitions.
- **Shared files are set up in M0.** The Planner adds the dependencies both lanes will need to `package.json`, and creates the CLI entry point with a stub for every command, so each lane only fills in its own command file. One repository file per table, so lanes never edit the same file.
- **If a conflict still happens,** the second PR to merge rebases onto `master` (and regenerates the lockfile if needed). The Reviewer checks that the rebase changed nothing outside the lane's owned paths.

**How many sessions run at once.** The human is no longer the merge bottleneck, so concurrency is capped by quality, measured in `docs/agent-log.md`, not by the human's time:

- The number of Implementer sessions running is the lower of the lanes the Planner has planned and the current **cap**. A Tester or Reviewer session may run alongside them.
- The cap starts at **2**.
- The Planner may plan a **third lane** in a milestone (for example, M4 puzzle import next to SRS) only if, over the last 10 merged PRs: the audit pass rate is at least 90%, no PR was reverted, at least 70% were green on the first CI run, and review rounds average 1.5 or fewer.
- After a failed audit (8.9) or a reverted PR, the cap drops to **1** until 5 PRs in a row merge cleanly.

### 8.5 How to run it

- **M0: the human orchestrates.** Most M0 tasks are `risk:high`, so the human is involved anyway. Start one Claude Code session per task (cloud or local) with that role's agent definition and task file.
- **From M1: an orchestrator session** (Planner role) runs the loop in 8.3:
  - starts Tester, Implementer and Reviewer sessions per task, within the cap in 8.4;
  - watches CI and turns on GitHub auto-merge for `risk:low` and `risk:medium` PRs;
  - escalates `risk:high` PRs to the human with a one-paragraph summary (what changes, blast radius, rollback);
  - writes the agent-log row for each task;
  - leaves a short daily summary for the human: what merged, what is waiting on the human, and audit findings.
- **The human's daily 25 minutes,** in this order: anything waiting on a gate (plan PRs, `risk:high` PRs, labels), then the current audit, then using the coach.
- Every session's prompt follows the same pattern: "You are the <role> agent. Read CLAUDE.md, docs/SPEC.md sections X–Y and docs/tasks/<task>.md. Work only in the task's owned paths. Finish when the definition of done is met, then open a PR."

### 8.6 Evidence pack

Every PR body follows `.github/pull_request_template.md`. It starts with a summary for a non-specialist (`docs/output-standard.md`): at most 100 words over four lines, plus a decision line of at most 40 words on `risk:high`. The evidence pack follows it:

```
## Summary
**What changed:** … **Why:** … **What could go wrong:** … **How to check it works:** …
**What you need to decide:** …        (risk:high only)

## Acceptance criteria → evidence
| AC | Evidence | Kind |
|---|---|---|
| AC1: Given … when … then … | test/acceptance/M1-06/detect.test.ts › "flags the hanging knight" | test |
| AC2: … | docs/evidence/M1-07/report-last.txt | CLI transcript |
| AC3: … | docs/evidence/M2-05/eval-habits.txt (before → after) | eval |

## Test output
`pnpm check` summary at <head SHA>: unit N passed, acceptance N passed, snapshots N passed

## Risk and known limitations
Label: risk:low|medium|high, and why. Known limitations: … (or "none known")

## Blast radius / Rollback plan        (risk:high only)
```

**What counts as evidence**

- **Backend logic:** deterministic test or eval output only. A screenshot or transcript does not prove logic.
- **User-visible behaviour** (`coach report` board, drill session, stats): a CLI transcript, plus the test that checks it. The CLI is text, so the transcript is the rendered output. Add a screenshot only when colour or layout is part of the criterion.
- **Classifier, drill grading and explanation changes:** the relevant eval output from section 10, with before and after numbers.
- Every AC row must name its evidence. "Covered by unit tests" without a named test does not count.
- **Transcripts are generated, not typed.** Each task lists its demo commands in `docs/evidence/<task>/commands.txt`. `pnpm evidence <task>` runs them against the fixture database and writes `docs/evidence/<task>/*.txt`. Each file starts with the command and the commit SHA. The same files are snapshot-tested in the `check` job, so a transcript that no longer matches the code fails CI. Transcripts from the owner's real account are **never committed**, because the repository is public (section 4).
- **Eval output** is generated by `pnpm eval:*` from recorded engine evaluations (no live engine in CI) and saved the same way.

**Reviewer checklist** (all must hold before `reviewer/approved` is set):

1. Every acceptance criterion has evidence, and the evidence demonstrates **that** criterion: the right inputs, the edge cases the criterion names, not a cherry-picked easy case.
2. The evidence matches the PR's head commit (SHA in transcripts and eval files; CI ran on that commit).
3. The Reviewer re-ran at least one evidence command and got the same output.
4. Owned paths are respected, and Tester-written tests are unchanged since the Tester's commit.
5. CI is green.
6. No contract, schema, security, privacy or dependency change outside the task's scope.
7. The risk label is confirmed or raised (never lowered), with a one-line reason.

### 8.7 Risk labels

Every task and PR carries exactly one of `risk:low`, `risk:medium` or `risk:high`.

| Label | Typical changes | Merge rule |
|---|---|---|
| `risk:low` | Additive or small, easily reverted changes inside owned paths: a new module or command, tests, docs, an isolated bug fix | **Auto-merge** when CI passes, the Reviewer approves and the evidence pack is complete |
| `risk:medium` | Behaviour changes in existing logic, classifier or threshold tuning, engine pipeline changes, larger diffs | **Auto-merge** only with a full evidence pack **including the relevant eval output**, and the Reviewer's written risk sign-off (what could break, and why the evidence says it doesn't) set as `reviewer/risk-signoff`. Missing either: escalate to the human |
| `risk:high` | Anything that could break everything or can't easily be undone: spec, contract, schema or migration changes; data deletion or destructive migrations; agent definitions or `CLAUDE.md`; CI and workflow files; new dependencies; credentials or privacy; owned-path violations; anything the Reviewer cannot verify | **Human approval required** before merge. The PR must state its blast radius and rollback plan |

**Who sets it.** The Planner proposes the label in the task file. The Implementer confirms or raises it in the PR. The Reviewer independently confirms or raises it. **Only the human can lower a `risk:high` label.**

**Path rules override agent judgement.** The `risk` CI job (8.8) computes a floor from the diff. The effective risk is the higher of the label and the floor.

| Floor | Paths or changes |
|---|---|
| high | `docs/SPEC.md`, `docs/tasks/**`, `src/core/**`, `src/db/migrations/**`, `CLAUDE.md`, `.claude/**`, `.github/**`, `scripts/**`, `evals/golden/**`, `src/coach/llm/**` (builds requests that leave the machine), dependency fields in `package.json`, `pnpm-lock.yaml`; any file changed or deleted outside the task's owned paths; SQL containing `DROP`, `DELETE` or `TRUNCATE` |
| medium | Changes to existing (not newly added) non-test files under `src/`; anything under `src/analysis/`, `src/engine/`, `src/patterns/` or drill item building and grading; any PR over 400 non-test lines |
| low | Everything else inside owned paths |

**Which evals a medium PR needs:** changes under `src/analysis/`, `src/engine/` or `src/patterns/` → habit eval (10.1); drill item building or grading → drill grading eval (10.3); `src/coach/` prompts or templates → explanation eval (10.4). The explanation eval costs money, so the orchestrator runs it at most once per PR. **Before the habit eval exists (until M2-04 merges):** `src/engine/`, `src/analysis/` and `src/patterns/` PRs instead show the determinism test (10.1) and, from M1-06 on, the match against the owner-confirmed blunder list of the fixture games (M1-08). Other `risk:medium` PRs outside those paths need the Reviewer's sign-off only.

### 8.8 Merge enforcement and CI

**One workflow,** `.github/workflows/ci.yml`, runs on pull requests and on pushes to `master`, with three jobs:

| Job | What it does | Why it is needed |
|---|---|---|
| `check` | Install, typecheck, lint, unit, acceptance and evidence-snapshot tests | Every merge gate depends on it |
| `evidence` | `scripts/check-evidence.ts` reads the PR body and the task file: every acceptance criterion has a non-empty evidence cell, the required sections are present, every file it names exists at the head commit, and the summary has its lines within the word limits (M1-15). Acronyms that are neither in the glossary nor spelled out are warnings only | Auto-merge must not depend on agent goodwill |
| `risk` | `scripts/risk-floor.ts` computes the path floor (8.7) from the diff. It fails if the label is below the floor; if the effective risk is high and the owner has not approved; or if the risk is medium and `reviewer/risk-signoff` is missing | Same |

The `evidence` and `risk` jobs exist only to enforce amendment-level rules mechanically; M0-07 records that need in an ADR. **Nothing else** (build matrices, caching layers beyond the package manager's built-in cache, more workflows, release automation) without a measured need in `docs/agent-log.md` and an ADR. There is no Stockfish job: tests and evidence transcripts reach the engine through the replay engine (M1-04), which answers from recorded Stockfish output (M1-08). The real engine is tested locally and by the owner's M1 integration check. The PR that creates the workflow is `risk:high` (the human approves it once), and so is every later change to it.

**Branch protection on `master`.** The owner sets this in GitHub settings during M0-07; agents never change repository settings.

- Pull requests required; squash merges only; branches must be up to date.
- Required checks: `check`, `evidence`, `risk`, and the commit status `reviewer/approved`.
- Force pushes and branch deletion blocked; GitHub auto-merge enabled.
- Commit statuses belong to a commit, so a new push clears `reviewer/approved` and the Reviewer must check again.

**Agent identity.** Mechanical enforcement of the owner-only gates needs the agents to act on GitHub as a **different identity from the owner**, such as a separate bot account connected to Claude. Then "owner approval" is a review from the owner's own login, a `CODEOWNERS` file can require it on the high-risk paths, and the `risk` job can tell who removed a label. If the agents use the owner's account, every check still runs, but GitHub cannot tell an agent's approval or label change from the owner's, so the owner-only gates rest on convention plus audits. The owner decided on 2026-12-22: no separate account, so the agents use the owner's account (question 7, ADR 002).

### 8.9 Revertability and audits

- **Small PRs and squash merges** make every task one commit on `master`, so `git revert <sha>` is the rollback. `risk:high` PRs state their own rollback plan (for example, a migration ships with a backup step).
- **Merged branches are deleted.** The squash commit on `master` holds the work, so a task branch is deleted as soon as its PR merges. The owner turns on GitHub's "Automatically delete head branches" setting; agents never change repository settings (8.8).
- **The agent log** records, for every PR: proposed and final risk label, whether it was auto-merged or human-approved, review rounds, evidence quality from the audit, and defects found later.
- **Milestone audit (`Mx-AUDIT` task).** A fresh Reviewer session takes a random sample of the milestone's auto-merged PRs: at least 3 or 25%, whichever is larger, and every `risk:medium` PR. It re-runs their evidence commands on the merge commit, checks that the evidence still proves each criterion, and writes `docs/audits/M<x>.md` with a pass or fail per PR. The audit task file picks the sample by each PR's **final** label on GitHub ("every PR whose final label is `risk:medium`"), never by naming tasks, because labels can be raised after the plan (M1 audit). It also covers every `risk:medium` PR merged after the previous audit, whatever milestone it belongs to (M2 audit). The human reads it and checks one PR end to end (about one 25-minute session).
- **A failed audit** means the PR is reverted or fixed by a new task, the concurrency cap drops to 1 (8.4), and the cause goes into `CLAUDE.md` or the agent definitions.

---

## 9. Milestones and tasks

Each task below becomes a `docs/tasks/` file written by the Planner in the milestone's first step. The acceptance criteria listed here are the minimum; the Planner expands them. The **Risk** column is the Planner's proposed label; the path rules in section 8.7 can raise it.

### 9.0 Overview, stop points and owner time

**Owner time** is counted in 25-minute sessions (one a day). It covers approving the milestone plan and acceptance criteria, approving `risk:high` PRs, golden-set labelling, the integration check and the audit. Agent time is not included; it is measured in `docs/agent-log.md`. These are rough estimates; the Planner re-estimates after M1 from the agent log.

| Milestone | Tasks | Owner time (25-min sessions) | Ends with |
|---|---|---|---|
| M0 Foundations | 7 | 6–8 (most tasks are `risk:high`) | Repository, contracts, CI and merge gates ready |
| M1 Last-game report | 9 + audit | 4–5 | **Stop point A** |
| M2 Habits | 9 + audit | 4–5 (1 of them judging examples) | **Stop point B** |
| M3 The coach's move | 6 + audit | 4–5 (1 of them judging examples) | **Stop point C** |
| M4 Drill | 6 + audit (5 without the puzzle bank) | 2–4 | The daily drill: the core product |
| M5 Explanations and stats | 6 + audit | 4–5 (1–2 if S11 is cut) | |
| M6 Daily-use polish | 3 + audit | 2–3 | MVP complete |
| **Total** | **46 + 6 audits** | **about 26–35** | About 6–8 weeks of owner time at one session a day, plus the week of use at stop point A |

Calendar time is whichever is slower: the owner's sessions or the agents' throughput.

**Stop points** (also in section 2.3):

- **Stop point A, end of M1:** `coach sync && coach analyze && coach report --last` works on the owner's account (since M1-19, `coach analyze && coach report --last` is enough, because analyze downloads new games first), with the blunders shown on a board (M1-13). The owner uses it after their games for a week, then decides to continue to M2, change the plan, or stop. Nothing later starts before that decision.
- **Stop point B, end of M2:** `coach report` names one focus with its rule, and `coach report --last` says whether the last game kept to it. The owner uses them for about 10 games, then takes the test of section 2.3 (name the focus and its rule without looking), and if they pass, the next milestone is built. The drill is decided at stop point C (v1.4).
- **Stop point C, end of M3:** `coach report --last` reviews the game with the coach's move and its theme. The owner uses it for about 10 games, then decides whether to build the drill, and of what kind.

### M0: Foundations (sequential; the human orchestrates)

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M0-01 Scaffold + CI | Planner | high | pnpm project, strict TS, biome, vitest, `pnpm check`; the single CI workflow with the `check` job (8.8); `coach --help` lists every command as a stub |
| M0-02 Library spike | Implementer | high | `docs/adr/001-chess-library.md` confirms that `chessops` (a) parses PGN with `[%clk]` comments, (b) exposes attacks per square and pinned pieces, (c) converts SAN and UCI. **Decides TypeScript or the Python fallback (3.1)**; the owner approves the decision. Also records the current Stockfish release, checked against its official site (3.2) |
| M0-03 Contracts | Planner | high | `src/core/` types for Game, Ply, Eval, MoveEval, Blunder, Pattern, TimeTheme, Facts, DrillItem, SrsState, Config; constants; error types |
| M0-04 Schema | Planner | high | Migrations create every table in section 5; the runner is idempotent; schema test passes; a fixture loader puts fixture games and plies into a test database (used by M1 lane B) |
| M0-05 Fixtures | Tester | low | At least 10 real **rapid** PGNs from the owner's games with clocks, **anonymised per section 4**, **including recent games lost under time pressure**, plus at least one game without clock comments; 2 recorded chess.com archive JSON responses (anonymised the same way); the anonymising tool and the CI privacy test; 20 constructed FENs for SEE and motif tests with expected answers |
| M0-06 Agent setup | Planner | high | `CLAUDE.md`; `.claude/agents/*.md` for each role; `docs/agent-log.md` template (10.6); `.github/pull_request_template.md` (8.6); `pnpm evidence` command skeleton; README checked against this spec |
| M0-07 Merge gates | Planner + owner | high | `evidence` and `risk` jobs and their scripts, with unit tests; `docs/adr/002-merge-gates.md`; the owner sets branch protection (8.8) and decides the agent identity question; a throwaway test PR shows each gate blocking a merge: missing evidence, a label below the path floor, a missing `reviewer/approved` status |

### M1: First milestone, "the three worst blunders of my last game" (two Implementer lanes in parallel, section 8.4)

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M1-00 Lane prep | Planner | high | One file per command under `src/cli/commands/`, loaded in place of its stub; `src/db/repos/` as the home of the per-table repository files; the `@inquirer/prompts` dependency; the errors and constants the lanes need; `pnpm evidence` writes a config whose engine is the replay engine. Runs before both lanes |
| M1-01 Config + init | Implementer, lane A | low | `coach init` writes valid config, with time classes defaulting to `["rapid"]`; the username is checked against `/pub/player/{username}` (not found → a clear error) and handled per section 5; invalid config gives a clear error naming the field |
| M1-02 chess.com sync | Implementer, lane A | low | Fetches the archive list and months; skips unchanged months (ETag/304); stores only standard games in the configured time classes; serial requests with a 429 back-off; a polite User-Agent naming the tool (no personal data hard-coded); a second run fetches nothing new |
| M1-03 PGN ingest | Implementer, lane A | medium (it changes M1-02's `sync` command) | `plies` rows with FENs, `fen_key`, SAN, UCI, `is_mine`, clocks and time spent; correct for both colours; the clock rules in section 6.4, including games without clocks and an unknown increment; equal to the M0-05 fixture plies |
| M1-04 UCI client + pool | Implementer, lane B | medium (`src/engine/` floor) | Starts/stops Stockfish; parses `info` (cp, mate, pv) and `bestmove`; same FEN and config give the same result across 3 runs; times out and restarts a hung engine; the **replay engine**: an executable that answers UCI from recorded output, used by unit tests, later tasks and evidence. No Stockfish job in CI |
| M1-08 Engine recordings + confirmed blunders | Tester + owner | high (so it cannot merge before the owner confirms the list) | Real Stockfish output for every fixture position at the pass-1 settings and for pass-2 candidates, in the replay format; a candidate blunder list worked out from the recorded numbers by the spec 6.2 rules, which the owner confirms or corrects. Runs alongside lane B; M1-05 needs it |
| M1-05 Eval pipeline | Implementer, lane B | medium | Two-pass evaluation per section 6.1; uses the cache (a re-run makes 0 engine calls); progress bar; works on any number of new games; replaces the section 11.1 timing estimates with measurements |
| M1-06 Blunder detection + context tags | Implementer, lane B; **Tester: yes** | medium | Section 6.2 rules; on fixture games, matches the owner-confirmed list (M1-08); the section 6.4 context tags on every blunder (moved here from M2-03, because the `blunders` row needs them and the M1 report shows the clock); pattern `unclassified` under `CLASSIFIER_VERSION` 1 until M2-03 bumps it |
| M1-07 `coach report --last` | Implementer, after both lanes | low | **Prints the three worst blunders of the most recent game**: board, move played, better move, win% before→after, refutation line, and the clock when each blunder was made. If there are no games: the friendly message from the README. Evidence: generated transcript on fixture data |
| M1-13 Blunders on a board | Implementer, after M1-07 and M1-12 | high (the owner opens the page before approving; how it looks can't be fully verified by a Reviewer) | `coach report --last` also writes `~/.chess-coach/reports/last-game.html` and opens it: each blunder on a board from the owner's side, the played move and refutation, and the better move and engine line, stepped with buttons, arrow keys or the move list; win %, clock and time bucket beside the board. Self-contained, offline, byte-identical for the same database and time zone (the only date on the page is when the game ended), no new dependency (S15, D21) |
| M1-AUDIT | Reviewer | low | Section 8.9 |

**M1 exit = stop point A:** `coach init && coach sync && coach analyze && coach report --last` works on the owner's account and opens the board page (M1-13).

### M2: Habits (one Implementer lane)

Re-planned in v1.3 (D22). Details and order: `docs/tasks/M2-plan.md`.

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M2-00 Contracts | Planner | high | Habit and focus types, constants, the `focuses` table, and the M1 leftovers in `src/core/` (questions 10, 12, 25) |
| M2-01 SEE | Implementer; **Tester: yes** | medium | All fixture SEE positions correct, including x-rays and pins |
| M2-02 Habit checks | Implementer; **Tester: yes** | medium | The habits of section 6.5 for one game: applies, slips, goal |
| M2-03 Focus selection | Implementer; **Tester: yes** | medium | Section 6.5: first focus, 10 games, evidence rule, too little evidence; `coach analyze` picks and stores it |
| M2-09 Fairer habit rules | Planner, Implementer; **Tester: yes** | high (spec) | Two rule fixes in section 6.5, before the example review |
| M2-10 The idea behind the better move | Planner, Implementer; **Tester: yes** | high (spec, contracts) | Names what the better move was for; drops `slow_down`; "winning" means ahead in pieces |
| M2-04 Example review + habit eval | Tester + owner | high | The owner judges whether each flagged example is fair advice; `pnpm eval:habits` (section 10.1) |
| M2-05 `coach report` | Implementer | medium | The focus view, better or worse than before, and `--details` |
| M2-06 `coach report --last` and `coach analyze` | Implementer | high (the owner reads the wording before approving) | Focus first, boards behind `--board`; one example of the focus with `coach report --board`; `coach analyze` ends with the focus |
| M2-07 Opening notes | Implementer | medium | Italian and Pirc notes in `coach report --details` (section 6.5) |
| M2-08 M1 leftovers | Implementer | medium | Uses the M2-00 constants and error texts of questions 10, 12 and 25 |
| M2-AUDIT | Reviewer | low | Section 8.9 |
| M2-11 Say what was missed | Planner, Implementer; **Tester: yes**; owner | high (spec, contracts, golden set) | Rows 1 to 8 of the M2 audit: names the overlooked check or capture. The owner judges new examples |
| M2-13 Opening ideas | Planner, Implementer; **Tester: yes**; owner | high (spec, golden set) | Names the typical ideas missed and played in the Italian and the Pirc (section 6.5, D27) |
| M2-12 Follow-ups | Planner, Implementer (help texts) | high (spec) | Help texts, defaults on record, the agent log, and the audit gap |

**M2 exit = stop point B.**

### M3: The coach's move (one Implementer lane)

Planned in v1.4 (D28). Details and order: `docs/tasks/M3-plan.md`.

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M3-00 Contracts | Planner | high | Themes, constants and the `sound_moves` table |
| M3-01 Sound moves | Tester, Implementer; **Tester: yes** | medium | `coach analyze` stores up to 12 good moves for each costly move, also for the last 20 games |
| M3-02 The coach's move | Tester, Implementer; **Tester: yes** | high (spec) | Picks the sound move with the simplest theme, with four new themes |
| M3-03 Example review | Tester + owner | high | The owner judges 12 examples; `pnpm eval:coach` |
| M3-04 The game review | Tester, Implementer; **Tester: yes** | high (the owner reads the wording before approving) | `coach report --last` as in section 6.10; the other reports use the coach's move |
| M3-05 The board page | Tester (updated tests), Implementer | high (the owner opens the page before approving) | Theme first, then the coach's move with arrows; the computer's choice as a small note |
| M3-AUDIT | Reviewer | low | Section 8.9 |

**M3 exit = stop point C.**

### M4: Drill (one Implementer lane)

> **On hold (v1.3, D22).** Not planned until the owner decides at stop point C. The tasks below were written for pattern themes.

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M4-01 Puzzle import (**cuttable, S10**) | Implementer | low | `coach puzzles import <path-or-url>` streams, filters and maps per section 6.6, including the validation of defensive items; reports how many puzzles were kept and dropped, and why; re-import is idempotent |
| M4-02 Item builder | Implementer; **Tester: yes** | medium | Acceptable sets and quality filter per section 6.6; meets the section 10.3 target. **Measurement:** on 30 items from fixture games, records candidate count, nodes used and build time per item; median ≤ 10 s and 95th percentile ≤ 20 s per item with a 3-engine pool, on the machine named in the evidence |
| M4-03 SRS | Implementer | low | Leitner rules per section 6.7, tested with an injected clock; `seen_before` set correctly |
| M4-04 Session runner + board render | Implementer | low | Section 6.8, including the two time-theme modes; SAN and UCI input; hint/skip/quit; attempts recorded; daily session reused if re-run the same day; the session is a function from answer to next state, with no terminal code outside `src/cli/` |
| M4-05 Fallback + starter set | Implementer | low | No games or too little evidence gives a `board_safety` drill and the reason; works with the puzzle bank absent, using the starter set (6.6) |
| M4-06 Explanation templates | Implementer | low | One template per pattern, sub-pattern and time sub-theme (7.2), used in drill feedback; unit tests show templates only fill fields from the facts |
| M4-AUDIT | Reviewer | low | Section 8.9 |

### M5: Explanations and stats (two Implementer lanes in parallel, section 8.4)

> **On hold with M4 (v1.3, D22),** except M5-05 (stats), which then measures the section 1 habit KPIs. Fixed sentences are enough for four habits.

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M5-01 Verify external details + SDK | Implementer, lane A | high | `docs/adr/003-external-details.md` lists, each with a source link and the date checked: model IDs, the request fields for effort and structured output, refusal and fallback behaviour, prices, and the current Stockfish release. Config defaults are updated from it. Adds the `@anthropic-ai/sdk` dependency. A test fails if a model ID or price appears in `src/` outside the config defaults file |
| M5-02 Grounding validator | Implementer, lane A; **Tester: yes** | low | Rejects squares, moves or pieces not in the facts; length check; best-move check |
| M5-03 LLM explainer (**cuttable, S11**) | Implementer, lane A | high | Section 7.2: cache, concurrency, timeout, fallback to the M4-06 templates; `llm.enabled=false` works with no key; never sends identifying data (tested on the request body) |
| M5-04 Explanation eval | Tester, after lane A | high | Section 10.4 runner; prints the estimated cost from the configured prices and asks before running; the owner picks the model from its output |
| M5-05 `coach stats` + KPI snapshots | Implementer, lane B | low | Section 1 KPIs, including the clock KPIs and new-item vs repeat accuracy; baseline stored once; sparklines (**cuttable, S12**: a plain table is enough) |
| M5-06 Feedback capture (**cuttable, S14**) | Implementer, lane B | low | 👍/👎 stored on explanations and attempts; shown in `coach stats` |
| M5-AUDIT | Reviewer | low | Section 8.9 |

If S11 is cut, M5-01 keeps only the Stockfish check, and M5-02 to M5-04 are skipped.

### M6: Daily-use polish

| Task | Owner | Risk | Acceptance criteria (summary) |
|---|---|---|---|
| M6-01 `coach today` | Implementer | low | Analyze new games (which downloads them first, M1-19; no separate sync call), then show the focus and, if M4 is built, the drill; under 2 minutes total on a normal day (section 11) |
| M6-02 Performance pass | Implementer | medium | Backfill of 300 games within the section 11 budget; measured numbers recorded |
| M6-03 Docs + eval report | Planner | low | README usage; `evals/REPORT.md` with the latest numbers |
| M6-AUDIT | Reviewer | low | Section 8.9 |

---

## 10. Evals

There are two kinds: **product evals** (does the coach behave correctly?) and **process evals** (how well did the agents build it?).

### 10.1 Habit checks

Replaces the golden sets and the classifier targets (v1.3, D22).

- **Example review (M2-04).** The Tester lists the slips the habit checks find in the fixture games, at most 8 per habit, and adds 8 moves that look like slips but aren't counted (for example, a good early pawn move). For each, the owner sees the board, the move played and the sentence the coach would say, and answers one question: **"Is this fair advice?"** Stored in `evals/golden/habits.jsonl` as positions, moves and answers only, anonymised per section 4.
- **Target:** at least 80% "fair" per habit with 5 or more examples. A habit below that is fixed or left out of the report until it passes. A habit with fewer than 5 examples is reported, not judged.
- **Run with `pnpm eval:habits`:** it re-runs the checks over the recorded engine output and prints, per habit, the slips found, how many the owner called fair, and any slip that appeared or disappeared since the review. Required on any PR that touches `src/analysis/`, `src/engine/` or `src/patterns/`.
- **Determinism:** analysing the same game twice gives byte-identical `move_evals`, `blunders` and habit results.

### 10.2 Focus selection

Scenario tests over synthetic histories: no games, 4 games, first focus with and without clocks, a focus at 9 and at 10 games, a clear winner, a tie in games not won, a tie in both counts, the same habit picked again, nothing eligible, and a habit with slips only in won games. These are ordinary acceptance tests.

### 10.3 Drill grading

For 100 built items, re-analyse every move marked acceptable or not at 10M nodes. **Agreement ≥ 98%.** Items where the result flips are logged so the margins can be tuned.

### 10.4 LLM explanations

- **Set:** 30 facts bundles covering every pattern and sub-pattern (chosen at the M5 plan), in `evals/golden/explanations.jsonl`.
- **Deterministic checks:** grounding pass rate (target: 100% after the validator; the *raw* pass rate before fallback is reported, target ≥ 95%); length; best move mentioned.
- **LLM judge** (the configured judge model, `claude-opus-5-5` at high effort as of writing; verified in M5-01) with a rubric. The judge gets the facts and the explanation and scores pass or fail on:
  1. Factually consistent with the facts.
  2. Names the single key idea.
  3. Suitable for a beginner (no unexplained jargon).
  4. Gives one actionable habit.
  
  **Target: ≥ 90% pass on all four.**
- **Comparison run:** the template baseline, Opus 5.5 and Haiku 5.5 on the same set. Report the pass rates and the cost per 100 explanations. This is the evidence for the section 7.3 model choice.
- Run with `pnpm eval:explain`. It prints its cost before running and asks for confirmation. Required when a prompt, model or validator changes.

### 10.5 Product KPIs (in real use)

`coach stats` shows the section 1 KPIs, including the clock measures. **New-item accuracy and repeat accuracy are always reported separately**, and split by source (own positions vs puzzles): improving on positions you have already seen is not the same as getting better at unseen ones. 👍/👎 rates on explanations (LLM vs template) show whether the LLM layer is worth keeping.

### 10.6 Process evals (the learning goal)

One row per task in `docs/agent-log.md`:

| Field | Example |
|---|---|
| Task, agent role, model, effort | M1-04, Implementer (lane B), opus-5-5, high |
| Risk label: proposed → final; merged by | low → medium; auto-merge |
| Evidence quality (from the milestone audit) | pass |
| Wall-clock time; tokens or cost if visible | 38 min |
| CI green on first PR push? | no |
| Review rounds | 2 |
| Human interventions (count and reason) | 1: contract question |
| Acceptance tests edited by the implementer (should be 0) | 0 |
| Defects found later and traced to this task | – |

After each milestone, the Planner writes a short retrospective: which role boundaries worked, where agents got stuck, how often auto-merged work passed the audit, and what to change in `CLAUDE.md`, the agent definitions or the concurrency cap (8.4).

### 10.7 The coach's move

- **Example review (M3-03).** The owner sees 12 costly moves, from the sample games and made-up positions: the board, the principle and the coach's move. Two questions each: **"Is this good advice?"** and **"Could you have found this move with that principle?"** Stored in `evals/golden/coach-moves.jsonl`.
- **Target:** at least 80% "yes" on each question. Below that, the themes or their order are fixed first.
- **Safety:** every coach's move on the sample games is checked again at 10M nodes. At least 98% must cost less than `MISTAKE_DROP` (10) points there.
- **Coverage, reported:** the share of moves costing 10 points or more for which a theme is named. Expected about 60%.
- **Run with `pnpm eval:coach`.** Required on any PR that touches `src/analysis/`, `src/engine/` or `src/patterns/`, next to `pnpm eval:habits`.

---

## 11. Cost and latency

### 11.1 Engine (local; time, not money)

Measured by M1-16 on 2026-12-22 with Stockfish 19, replacing the first estimates. M6-02 measures again on the owner's machine.

**Method.** `coach analyze` with the default config (single-threaded engines, 64 MB hash, 300k nodes in pass 1, 3M in pass 2, a pool of `min(cores − 1, 4)` engines) on a fresh copy of the fixture database: the 12 fixture games. The engine was the real Stockfish 19 (`id name Stockfish 19`), not the replay engine. The machine was a cloud container with 4 CPUs (Intel Xeon @ 2.30 GHz), so the pool had 3 engines. A small proxy between the pipeline and each engine process timed every search from `go` to `bestmove`. Two runs; the figures give both. Both runs found the 27 owner-confirmed blunders. (M1-05 measured about 19 s per game with Stockfish 16 on the same kind of machine.)

| Step | Work (12 fixture games) | Measured |
|---|---|---|
| Pass 1 | 694 searches at 300k nodes, about 58 per game | **0.30–0.31 s** per search; about 17–18 s per game on one engine, **about 6 s with 3 engines** |
| Pass 2 | 132 searches at 3M nodes: 66 moves, each with the position before (MultiPV 3) and after (MultiPV 1) | **2.1–2.2 s** (MultiPV 3) and **1.8–1.9 s** (MultiPV 1) per search; about 22–23 s per game on one engine, **about 7–8 s with 3 engines** |
| **New game, end to end** | wall clock, 3 engines | **13–14 s per game** (159 s and 164 s for the 12 games) |
| **Owner's first real run** (2026-12-21) | 20 of the owner's games on a MacBook Air (2020): Apple M1 (4 performance and 4 efficiency cores, no fan), 8 GB memory, Stockfish 19 (as the owner reported on 2026-12-22), so likely a pool of 4 engines | **about 10–15 min**, so 30–45 s per game: about 2 to 3.5 times the container's figure (question 2) |

From these, for planning:

| Step | Work | Expected |
|---|---|---|
| Drill item build | up to 24 candidates × 300k nodes, plus 1M-node re-checks (section 6.6) | about 5–10 s per item (estimate; only for new items). M4-02 measures it |
| The coach's search (6.9) | one 1M-node search for each move that cost 5 points or more | about 1 s each, so a few seconds per game (estimate; M3-01 measures it) |
| **Backfill of 300 games** (`coach analyze --recent 300`) | | about 65–70 min at the container's rate; **about 2.5–4 hours** at the owner's first-run rate. Once; resumable |
| Daily `coach today` (about 3–5 new games) | | about 1 min at the container's rate; **1.5–4 min** at the owner's rate, so M6-01's "under 2 minutes" may not hold (question 2) |
| `coach report`, `coach drill` start, answer grading | SQLite reads only | **under 1 s** (estimate) |

Knobs, in order: node counts (pass 1 matters most), pool size, and skipping pass 2 for moves in positions already decided (win before < 5 or > 95).

### 11.2 LLM (money)

**All figures in this section are estimates as of December 2026.** Prices and model IDs are re-verified in M5-01 and kept in config (`llm.pricing`), which `pnpm eval:explain` uses for its cost estimate. Stockfish timings are replaced by measurements in M1-05 and M6-02.

Assumptions per explanation: about 1,000 input tokens (system prompt, examples and facts) and about 300 output tokens (text plus brief thinking at low effort). Volume: about 150 games a month × 3 top blunders, plus drill items, so **about 500 explanations a month**. Explanations are cached, so drills reuse them.

| Model (as of writing) | Price per 1M tokens (in / out), to re-verify | Per explanation | Per month (about 500) | Backfill (300 games, about 900) |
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

This depends on the plan (a Claude subscription vs API billing) and on the models chosen, so it is **measured rather than estimated**: section 10.6 logs it per task. Expect the engine and classification tasks (M1-04 to M2-03) to be the most expensive, because of SEE and habit edge cases.

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Reliability | Every command can be re-run safely; an interrupted `analyze` resumes where it stopped |
| Errors | Clear messages with the fix ("Stockfish not found at /usr/bin/stockfish; set `engine.path` in ~/.chess-coach/config.json"); exit code ≠ 0 on failure |
| chess.com etiquette | Serial requests, back off on 429, conditional GETs; a User-Agent names the tool (contact details only if the owner adds them in config) |
| Determinism | Same inputs and versions give the same outputs (section 6.1) |
| Privacy | All data local; nothing identifying sent to the LLM; API key never written to disk by the tool; nothing committed to the public repository identifies opponents or games (section 4) |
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
| D10 | **Evidence-based auto-merge with risk labels** (v1.2): low and medium merge automatically on CI, Reviewer approval and a complete evidence pack; high needs the human | Human merges every PR (v1.1) | The learning goal is the agentic workflow; reviewing routine code adds little for the owner. Safety comes from evidence, path-based risk rules, mechanical gates and audits |
| D11 | Four builder roles (Planner, Implementer, Tester, Reviewer); add specialists only on evidence | Seven roles, one per module | Module roles were the same job aimed at different folders; fewer prompts to maintain |
| D12 | Time management as a first-class theme (`time_trouble`, `rushing`), with a 40%-share rule against pattern themes | Clock as tags only | The owner's main issue; clock problems cut across patterns |
| D13 | Stop points A (M1) and B (M2); S10, S11, S12 sparklines and S14 cuttable | Build the full MVP in one go | Fits about 25 owner minutes a day; useful product early |
| D14 | Model IDs, request fields, prices and Stockfish version verified at implementation time and kept in config | Hard-code current values | They change faster than the spec |
| D15 | Evidence transcripts generated by a command and snapshot-tested in CI | Hand-written transcripts or screenshots | Evidence that can't drift from the code or be typed up |
| D16 | Per-candidate node budgets (max 24 candidates); offensive puzzles graded on the first solver move | Whole-position MultiPV budget; grading full lines | Predictable cost; one idea per item |
| D17 | Explanation templates built in M4, before the LLM | Templates with the LLM in M5 | The drill has explanations even if S11 is cut |
| D18 | Rapid games only by default | Rapid and blitz | Rapid is the habit being coached; blitz can be added in config |
| D19 | Public repository with anonymised fixtures and a CI privacy test | Private repository (needs GitHub Pro for branch protection) | Branch protection is free on public repositories; anonymising keeps opponents' names out of a second public place |
| D20 | Rule 2 (allowed mate) does not fire when the opponent already had a forced mate of any length before the move (M1-08) | Only a mate in at most 3 before the move blocks rule 2 | A move from an already lost position (0% to 0%) teaches nothing; the owner chose this reading |
| D21 | Blunders are shown on a board in a static HTML page that the CLI writes and opens in the browser (S15, M1-13) | A Unicode board in the terminal only; a local web server; a web app or PWA now | The owner needs to see the board, and a Unicode board in the terminal isn't enough. A static file needs no server, port or new dependency, works offline and can't leak data. The board and page code carry over to the PWA of section 14 |
| D22 | **Habits, not board patterns** (v1.3): five habits checked over all moves and clocks, one focus for 10 games; the classifier, motif detectors and golden-set labelling are paused | Keep the pattern plan; keep it and add habits; only simplify the wording | Owner's decision, 2026-12-22: the M1 reports showed positions, not themes to take into the next game. Checked on the owner's games: a pattern label names what was lost, not what to do differently, and the old clock theme could not fire, although running out of time is the owner's most common way to lose |
| D23 | The first focus is the clock (`keep_time`). **Accepted by the owner on 2026-12-23** (question 29) | Let the evidence rule pick the first focus | Running out of time is how the owner loses most often, over all stored games, and far more often than is usual at this level. On the last 20 games alone, the first version of the evidence rule picked `look_at_reply`; the simpler count (D25) hasn't been tried on them. The figures are from the owner's account, so they are in the project's private report, not here (section 4) |
| D24 | Habits chosen from published advice and data for players below 1000, then kept only if the owner's games show them | Advice alone; the owner's games alone | Owner's request, 2026-12-22: "do a generic analysis and search for the most beginner mistakes people at my level (below 1000) makes", including the Italian and the Pirc. Keeping only what the owner's games show is the Planner's choice. Sources and the habits left out are in `docs/tasks/M2-plan.md` |
| D25 | **Five changes from the owner's outline of 2026-12-23:** rank habits by games with a slip that weren't won; compare with the 20 games before; one example of the focus on a board; focus slips as the headline number; the "name it without looking" test at stop point B. The opening notes stay | The whole outline: up to three themes at once; fork, pin, skewer and discovered attack as separate themes; counting undeveloped pieces, early queens and late castling whatever they cost | Owner's decision, 2026-12-23. In the 11 different fixture games, no single tactic came up 3 times across 2 games, and in 4 of the 5 cases the opponent's move was a check, which `look_at_reply` covers. The early-queen count would flag 6 of those games, 5 of them won |

| D26 | **Name the idea behind the better move** (v1.3.3); drop `slow_down`; count "winning" only when ahead in pieces and the coach can name the idea | Keep fixed rules only; keep `slow_down` and reword it | Owner's feedback on 27 examples, 2026-12-24: "Instead of saying to make the safe move, it should tell me the theme or idea behind a safe move so I can replicate that thinking." They called 0 of 4 `slow_down` examples and 1 of 6 `careful_when_winning` examples fair, against 6 of 6 for `look_at_reply`, 3 of 3 for `keep_time` and 3 of 4 for `develop_first`. In 3 of the 5 "winning" examples they rejected, the pieces were level. Dropping `slow_down` also rests on the Planner's reading of "one of my issues is not playing too fast" (question 31) |
| D27 | **Name the typical ideas of the owner's openings** (v1.3.6), only when the engine agrees | Keep opening theory out completely; an opening book | Owner's request, 2026-12-29: "some of the advice actually needs to be very specific towards the opening i am playing". The engine check keeps a book move from being recommended where it is wrong |
| D28 | **Teach the theme, with a move a human would find** (v1.4, sections 6.9 and 6.10), before the drill | The engine's best move, explained; a model that predicts human moves ([Maia-3](https://github.com/CSSLab/maia3)); an LLM that picks or explains moves | Owner's request, 2027-01-02: "rather than always instructing or informing me about making the next best move - I should instead make the next logical move that sticks to good chess principles and themes". They chose to plan it before the drill. Maia-3 needs Python and a model download, and says what players *do* play, not what teaches them; it stays an option if the owner finds the coach's moves too hard (M3-03). An LLM can't be trusted to pick moves (section 7.1) |

---

## 14. After the MVP

- **Conversational coach agent** using the deterministic core as tools (query blunders, run the engine, build a custom drill).
- **Mobile access (owner priority for the next version).** The S15 board page (M1-13) is a first step: its board drawing and line stepping can be reused by the PWA. The owner wants to use the coach from their phone: mainly the daily drill, plus reports and stats. The likely route is a small web app built as a PWA (installable on the phone's home screen), with a touch board and the same TypeScript code behind it. The engine analysis and database would run on a home computer or a small server, because a phone can't run native Stockfish in the background. **What the MVP must do now to keep this cheap:** keep all logic in `src/` modules that know nothing about the terminal. `src/cli/` only parses input and prints output. Drill sessions are driven by a function that takes an answer and returns the next state, not by a loop that reads from the keyboard.
- Weekly LLM progress narrative; scheduled `coach today` with a notification.
- Opening-phase blunder hotspots by opening name.
- Adaptive thresholds as the rating rises.

---

## 15. Open questions for the owner

Each question has an **assumed default**, used if the owner does not answer before it is needed.

1. **chess.com username.** No default is possible: `coach init` asks for it. (Time classes are decided: rapid only; blitz can be added in config later.)
2. **Machine: OS and core count.** **Answered by the owner on 2026-12-22:** a MacBook Air (2020) with an Apple M1 chip and 8 GB of memory, running Stockfish 19 (owner: "Stockfish 19 by the Stockfish developers"). The M1 has 8 cores (4 performance and 4 efficiency) and no fan, so the pool is `min(cores − 1, ENGINE_POOL_MAX)` = 4 engines. The owner's first real run took 30–45 s per game, about 2 to 3.5 times the 11.1 measurement. The engine version is the same as in 11.1, so it isn't the cause. **Likely cause, not measured:** 4 engines at full load for minutes on a fanless laptop, which slows its chip down when it gets hot (throttling), with some engines possibly on the slower efficiency cores. Longer games with more pass-2 moves may add to it. Memory isn't the limit (4 engines × 64 MB hash). The engine count stays at 4 until M6-02 measures on the owner's Mac (for example 3 engines against 4); until then, plan with the owner's figures in 11.1.
3. **LLM:** keep Opus 5.5 as the default, or let the explanation eval (10.4) decide between Opus 5.5 and Haiku 5.5? Is there a monthly budget cap? Default: the eval decides; cap $5 a month. **Still open on 2026-12-22;** needed at the M5 plan.
4. **Golden-set labelling time:** no longer needed (v1.3): replaced by one session judging examples (section 10.1).
5. **Data location:** `~/.chess-coach/` or the repository's git-ignored `data/` folder? Default: `~/.chess-coach/`. **Accepted by the owner on 2026-12-22.**
6. **Implementer model:** Default: Opus 5.5 for all M1 sessions, then one small M2 task on Sonnet 5.5 for comparison. **Used in the M2 plan:** M2-08 runs on Sonnet 5.5 unless the owner says otherwise before it starts.
7. **Agent GitHub identity (new, needed in M0-07):** should the agents use a separate GitHub account, so the owner-only gates are enforced by GitHub rather than by convention (section 8.8)? **Answered by the owner on 2026-12-22:** no separate account (owner: "no separate account for agents"). The agents use the owner's account, so the owner-only gates rest on convention and the audits (section 8.8, ADR 002).
8. **Puzzle bank (new, needed at the M4 plan):** build S10 in M4 or defer it? Default: decide at stop point C; if undecided, build it. **Still open on 2026-12-22.**
9. **Stored PVs for re-classification (new, needed at the M2 plan):** `eval_cache` keeps one PV per position, but `missed_material` (6.3) compares the user's options against MultiPV lines. Should M2-03 re-run pass 2 for those, or should M1-05 keep all MultiPV lines? Default: the M2 plan decides; re-classifying the other patterns needs no engine run. **Accepted by the owner on 2026-12-22.** **v1.3:** not needed while the classifier is paused (D22).
10. **When a chess.com month ends (from M1-02):** chess.com files games by a US time zone, so M1-02 treats a month as ended 12 hours after midnight UTC on the 1st (`MONTH_END_MARGIN_MS` in `src/data/chesscom/archives.ts`). Should it move to `src/core/constants.ts`? Default: yes, when contracts next open (M2). **Accepted by the owner on 2026-12-22.**
11. **Unreadable chess.com games (from M1-02):** a game with a missing field, a PGN result other than `1-0`, `0-1` or `1/2-1/2`, or without the owner as a player is skipped and reported, and its month can still become complete, so it is never fetched again. Is a way to re-sync one month needed? Default: no, unless the audit finds skipped games. **Accepted by the owner on 2026-12-22.**
12. **chess.com client limits (from M1-01):** the client waits as long as `Retry-After` says, with no limit; `coach init --force` can't repair an invalid config field; and during `coach init` the not-found fix points to a config file that doesn't exist yet. Default, when contracts next open: if `Retry-After` is longer than a new constant `CHESSCOM_RETRY_AFTER_MAX_MS`, stop with `ChessComRateLimitedError` (never retry early); the invalid-field fix says "edit the field"; and the not-found fix during init says "check the username". **Accepted by the owner on 2026-12-22.**
13. **Clock gaps (from M1-03):** a missing clock comment on the opponent's move makes the owner's next time spent null, and when the base time is unknown the owner's first move has null time spent. Default: keep both; M2's clock measures skip nulls. **Accepted by the owner on 2026-12-22.**
14. **Ply numbering (from M1-03):** plies count from the first move in the PGN, so a game set up with Black to move would break "ply 1 is White's first move". Default: ignore, since chess.com rapid games start from the standard position. **Accepted by the owner on 2026-12-22.**
15. **Default engine path (from M1-01):** `coach init` uses `stockfish` on PATH, else `/usr/bin/stockfish`; the spec names none. Default: keep it. **Accepted by the owner on 2026-12-22** (M1-17 adds the Homebrew folders on macOS).
16. **Opponent's time spent (from M1-03):** time spent is null on the opponent's plies, since the spec defines it only for the owner. Default: keep it. **Accepted by the owner on 2026-12-22.**
17. **PGN with no moves (from M1-03):** a game whose PGN has a result but no moves stores no plies, isn't reported, and is read again on every sync. Default: keep it; revisit if the audit finds such games. **Accepted by the owner on 2026-12-22.**

18. **Truncated PVs (from the M1-13 preview):** the UCI client keeps the last scored `info` line, bound or not (M1-04). When that line is a `lowerbound` or `upperbound`, its PV is often only two plies. In the fixture recording of the position after 28. Rd1 in the missed-rook-skewer game, the last line's PV is `Ba4+ Kc3`, so the stored refutation stops before `Bxd1`, the move that wins the rook. That affects the report (M1-07, M1-13) and `piece_lost` and `material_lost` (M1-06). Decided: the score still comes from the last line; the PV comes from the last line **without** a bound for that MultiPV index, but only when that PV starts with the same move and is longer (otherwise the bound PV is kept, since the engine changed its mind). Fixed in `src/engine/uci.ts` by M1-12 (PR 26).

19. **Games the 20-game window skips (from M1-14).** `coach analyze` looks only at the owner's `ANALYZE_RECENT_GAMES` (20) most recent games. The window counts games already analysed, so analysis never reaches further back on its own: once those 20 are done, a run analyses only games played since. If more than 20 games are played between two runs, the oldest of the new ones are skipped unless `--recent <n>` or `--all` is used. S13 `coach today` (M6-01) runs "analyze (new games only)": should it analyse every game since the last run, keep the window, or keep it and say how many games it skipped? **No default yet: the owner decides at the M6 plan. Still open on 2026-12-22.** Until then, `coach analyze --recent <n>` covers a busy week. Since M1-19, `coach analyze` downloads new games first, so the window counts them too.
20. **Pass-2 MultiPV and the cache key (from M1-05, question A).** `eval_cache` is keyed by `fen_key` and an `engine_configs` row, which has no MultiPV. A position needed both as a pass-2 "before" position (MultiPV 3) and as a pass-2 "after" position (MultiPV 1) is searched once, and the first result serves both. That can only happen across games where the owner had different colours. Only line 1 is stored and M1 reads only line 1, so M1's numbers are right. But on a fresh database, which search comes first, and so that position's line 1, can depend on engine timing. Question 9 needs a key that includes MultiPV. Proposed by M1-05 and its Reviewer: decide together with question 9 when contracts open for M2 (MultiPV in `engine_configs`, or always MultiPV 3 in pass 2). **Accepted by the owner on 2026-12-22:** decided with question 9 when contracts open for M2. **v1.3, accepted by the owner on 2026-12-23 (question 29):** left as it is. On a fresh database, a position that comes up in two games can still get a slightly different line 1 depending on engine timing, so a habit result in one of those games could differ. Stored games don't change.
21. **Games in flight (from M1-05, question B).** As many games are analysed at once as there are engine processes; the spec says only that positions are queued across games. Built this way, and the Reviewer agreed. Default: keep it. **Accepted by the owner on 2026-12-22.**
22. **Engine version and stored results (from M1-05, question C).** Spec 4 says each table records the engine config that produced a row, but `move_evals` (section 5) has no such column. So a new Stockfish version doesn't re-analyse games already done; only new positions use it. Default: no re-analysis; revisit when contracts open for M2. **Accepted by the owner on 2026-12-22.** **v1.3, accepted by the owner on 2026-12-23 (question 29):** still no re-analysis.
23. **Timings with Stockfish 19 (from M1-05, question D).** M1-05 measured with Stockfish 16. Answered: M1-16 measured with Stockfish 19 (section 11.1).
24. **Implementation choices in M1-06 (PR 28).** Built as listed; each stays unless the owner says otherwise. **All accepted by the owner on 2026-12-22:**
    - The phase of a capture move is measured on the position before the move, the one the owner decided in.
    - `coach analyze` named each game by its internal id. After the first real run the owner said the ids "aren't super useful". M1-17 names each game as `coach report --last` does (date, time control, colour and result). **The owner accepted this on 2026-12-22** (owner: "default is fine").
    - `facts.attacked` and `facts.attacker` are null for unclassified blunders. They stay null while the classifier is paused (v1.3).
    - `piece_moved` on a promotion is `pawn`, the piece on the from-square.
    - `analyzeGames` stores the blunders in the same transaction as the game's `move_evals`, so analysis and detection resume together and row ids stay the same between runs.
    - `contextTags(input)` matches the contract; an optional second argument carries the config's clock-tag overrides (`TIME_TROUBLE_*`, `LOW_TIME_*`, `FAST_MOVE_MS`).
25. **Engine-not-found fix on macOS (from planning M1-17).** The fix text ("Install Stockfish and set engine.path …") is part of `EngineNotFoundError` in `src/core/errors.ts`, a contract. M1-17 adds a macOS line (`brew install stockfish`) where the CLI prints the error, without changing `src/core/`. Default: move the hint into the error's fix when contracts open for M2. **Accepted by the owner on 2026-12-22.**
26. **When to plan Milestone 2 (from M1-16).** **Answered by the owner on 2026-12-22** (owner: "default is fine"): the Planner plans M2 after the M1 follow-ups (M1-17 to M1-19). Planning isn't starting: M2 work starts only when the owner approves the M2 plan PR (gate 1, section 8.3).
27. **`coach analyze` downloads new games first (M1-19).** **Asked by the owner on 2026-12-22:** "Yes, I think so. Running Coach Analyze without first running Coach Sync is pretty much useless if Coach Analyze doesn't automatically pull the latest games." Shown to the owner the same day: if the download fails (offline, chess.com down), analyze warns and carries on with the games already saved; `coach sync` stays as its own command. Defaults the Planner added in M1-19, each built as listed unless the owner says otherwise before M1-19's PR merges:
    - Rate-limiting (chess.com keeps answering "too many requests") is treated like being offline: a warning, then the games already saved.
    - A username chess.com doesn't know stops analyze with the error and its fix, exit code 1, and nothing analysed; the message points to `--no-sync` for the games already saved. Config and database errors stop it as now.
    - When only the download failed and the analysis worked, the exit code is 0.
    - The download prints one line (`Checked chess.com: 2 new games.`), not `coach sync`'s line per month; unreadable games are counted, never named by id. In a terminal, the progress line says `Checking chess.com for new games…` while it waits.
    - `--no-sync` skips the download. Evidence transcripts use it, so they stay offline and deterministic; the download is proved by named tests with a fake chess.com.
    - `coach today` (M6-01) runs analyze, which downloads, and doesn't call sync separately.
28. **Choices built in M1-17 (PR 35).** Listed for the owner in PR 35; each stays unless the owner says otherwise:
    - If `engine.path` doesn't work and no Stockfish is found, `coach init --force` keeps the owner's path rather than replacing it with `/usr/bin/stockfish`.
    - An engine path "works" if it is an executable file; a link to one counts (Homebrew's `/opt/homebrew/bin/stockfish` is a link).
    - Each `coach analyze` game line is the game's name, then ":", then the blunder count and moves; a game with no blunders says "0 blunders".
    - The output is checked for leaks of "Me", "Opponent", `fixture:`, game ids, ratings, "chess.com" and web links.
    - The macOS install hint (`brew install stockfish`) appears only when Stockfish isn't found, not when it crashes or times out, and only from `coach analyze`.
    - Homebrew on Linux (`/home/linuxbrew/.linuxbrew`) isn't checked.

29. **Habit defaults (from the M2 plan, v1.3).** **Accepted by the owner on 2026-12-23** (owner: "yes approved", to the M2 plan in PR 37, after being pointed to its list of 15 defaults, with the clock as first focus named as the main one). The owner can still change any of them:
    - A focus lasts 10 games. The first is the clock, with half the starting time left at move 20 as the goal (5 minutes in a 10-minute game).
    - `develop_first` counts a move only if it cost at least 5 points of winning chance. `look_at_reply`, `careful_when_winning` and `slow_down` count blunders only.
    - "Winning" means a win chance of 80% or more.
    - Castling early isn't checked on its own: it made no difference to the owner's results. It is part of "bring your pieces out".
    - Opening notes cover the Italian as White and the Pirc as Black, one tip each, as details and not as the focus.
    - Better or worse than the 20 games before is said only when the count changes by 5 games or more, and the line needs 40 analysed games.
    - `coach report --board` shows the focus slip that cost most. The clock has no example.
    - "Going well" names a habit only if it applies to at least 5 games and slipped in at most 1 in 10 of them.
    - If chess.com asks for a wait longer than 10 minutes, the command stops and says so (`CHESSCOM_RETRY_AFTER_MAX_MS`, question 12).
    - Question 20 closes with no change: the engine cache key stays as it is, with the small effect described there.
    - Question 22 closes with no change: a new Stockfish version doesn't re-analyse games already done.
    - Milestones 3 (drill) and 4 (explanations, except stats) stay on hold until stop point B. Since v1.4 these are M4 and M5, on hold until stop point C.
    - `coach analyze` stops listing moves; `--verbose` prints the list.
    - `coach report --last` stops opening the browser; `--last --board` does.
    - **Added by M2-00, not yet answered by the owner:** with no analysed game at all, no focus is stored. Shown in PR 39; built this way in M2-03 unless the owner says otherwise.

30. **Choices made while building M2-01 to M2-03, and in M2-09.** Each was shown to the owner in its PR (40, 41, 42 and the M2-09 PR). Not yet answered; each stays as built unless the owner says otherwise:
    - **Free pieces (M2-01):** a pawn that promotes without capturing and is then taken counts as one pawn lost. En passant against a pawn that moved two squares isn't counted. An illegal move stops the code with a programming error. The cheapest piece always captures first, so in rare positions a guarded piece can be called free.
    - **Habit checks (M2-02):** estimated thinking time doesn't count as known. A knight or bishop that went back to its starting square counts as still at home. Castling counts as moving the rook. The time goal isn't judged when the clock at move 20 or the base time is missing. A blunder with no stored reply isn't a `look_at_reply` slip.
    - **Focus (M2-03):** slips only in won games count as "nothing stands out". `keep_time` comes first as soon as any analysed game has clock times. `coach analyze` also picks a focus, if one is due, when there are no new games.
    - **Fairer rules (M2-09):** moving the same piece again isn't a slip when the engine also wanted to move that piece. A piece that had just captured something is called free only if the reply still wins at least 2 pawns' worth overall. The "why" sentence for a first focus with no slips.

31. **Ideas behind the better move (M2-10).** Not yet answered; each is built as listed unless the owner says otherwise:
    - `slow_down` is dropped, because the Planner read the owner's "one of my issues is not playing too fast" as "I don't play too fast".
    - "Ahead" means at least 2 pawns' worth more pieces, as well as a win chance of 80% or more.
    - The nine ideas, their order and their sentences are those of section 6.5. When none fits, the coach says nothing about the idea.
    - A mistake while ahead counts for `careful_when_winning` only when the coach can name the idea behind the better move.
    - The report names an idea as "what you miss most" only if it was missed at least twice.

32. **The habits reports (M2-05, M2-06).** Not yet answered; each was shown in its PR and stays as built unless the owner says otherwise:
    - **Sentences the spec didn't have:** the "going well" lines of three habits, "(The same as last time.)", "YOUR FOCUS FOR NOW" with fewer than 5 analysed games, games that couldn't be checked, no focus yet, and a "why" about the day of the pick once games have followed it.
    - **"Going well" never names the focus.**
    - **`coach report --last`** also judges a game played before the focus was picked, and says so. After a clock goal that was met, it warns when the clock ran very low later.
    - **When a game can't be judged** (too short, clock times or starting time missing, never ahead), `--last` says which, and gives the focus's rule without "keep doing this".
    - **Several free pieces** are all named. Between two slips that cost the same, the newest is used. A slip too small to be a blunder is shown with the engine's quick look.
    - **`--details` and `--board`** can't be used together.
    - **`coach report --board`** writes its own page, so it doesn't replace the page of the last game.
    - "Better or worse" needs at least 10 games in each group that could be checked (M2-11, the owner's choice of 2026-12-28 to fix the audit's rows 1 to 8).

33. **Opening notes (M2-07).** Not yet answered; shown in its PR, and built as listed unless the owner says otherwise:
    - The Italian mistake isn't counted when the engine also wanted to move that bishop.
    - An early ...Bg4 in the Pirc counts until ...Bg7 and castling are both done.
    - An opening that wasn't played isn't shown. The same mistake twice in one game counts as one game.
    - The tips name squares (c4, g7), although reports otherwise avoid move codes.
    - A capture by the Italian bishop doesn't count as the mistake. A bishop move after castling does.
    - A bishop that takes on c4 or g4 doesn't count as Bc4 (Italian) or Bg4 (Pirc).

34. **Limits and error texts (M2-08).** Not yet answered; each was listed in PR 49 and stays as built unless the owner says otherwise:
    - "Edit the field" is the fix for every named setting, also the username and the Stockfish path, which `coach init --force` could rewrite.
    - A config file that can't be read at all keeps the old fix, "or run coach init". **Open:** for a file that isn't valid JSON, only `coach init --force` works. Correcting that text needs `src/core/`.
    - An empty username or Stockfish path given to `coach init` keeps the old fix, as there may be no file yet.
    - When chess.com asks for more than 10 minutes, `coach sync` and `coach init` stop. `coach analyze` warns and uses the saved games.
    - A wait of exactly 10 minutes is kept to.
    - The advice then is still "Wait a few minutes", even if chess.com asked for an hour. Changing it needs `src/core/`.
    - Long waits are explained in the help of `coach init`, `coach sync` and `coach analyze`, and in the README.

35. **Clearer sentences (M2-11).** The owner chose on 2026-12-28 to fix rows 1 to 8 of the M2 audit. These details are the Planner's, not yet answered; each is built as listed unless the owner says otherwise:
    - The late clock goal is 2 minutes at move 30 in a 10-minute game (20% of the base time).
    - "Better or worse" needs 10 games in each group that could be checked.
    - If the owner still had 2 minutes at move 30 and ran low later, the advice is to spend less time on each move after move 30.
    - Checkmate is named before a capture, and a capture before a check. With several slips in one game, the costliest is named.
    - A capture that wins less than a pawn, such as an even trade or taking back, isn't named unless it gives check. A check that wins a piece names that piece. Both follow from the owner's answers of 2026-12-29.
    - `develop_first` counts a mistake only when the better move was to bring a piece out or castle, so it is found less often.
    - Rows 9 to 15 of the audit stay as they are.

36. **Opening ideas (M2-13).** Asked for by the owner on 2026-12-29. These details are the Planner's, not yet answered; each is built as listed unless the owner says otherwise:
    - Only the Italian as White (after 1...e5) and the Pirc as Black.
    - The ten ideas of the table in section 6.5, and no others.
    - An idea is named as missed only when the engine agrees that it was best and the move played cost at least 5 points.
    - Opening ideas never become the focus.

37. **The coach's move and the game review (M3 plan).** Asked for by the owner on 2027-01-02. These details are the Planner's, not yet answered; each is built as listed unless the owner says otherwise when approving the plan:
    - "Nearly as good" means within 5 points of win chance of the best move.
    - The order of themes in section 6.9: safety and free pieces first, improving a piece last.
    - When no theme fits, the coach says so instead of guessing.
    - The computer's own choice appears only as a small note on the board page.
    - The review replaces the text of `coach report --last`. There is no new command.
    - Moves are said in words outside the board page.
    - Fixed sentences, no AI-written text. That stays possible in M5.
    - Maia isn't used unless the owner finds the coach's moves too hard to find.
    - The focus, the four habits and the opening ideas stay as they are.
    - After the update, `coach analyze` looks once more at the costly moves of the last 20 games. A new game may take up to 25% longer to analyse; if it takes more, the owner is asked first.
    - At least 80% of the owner's answers must be "yes" on both questions of the example review.
    - Whether to build the drill is decided at stop point C, not B.
    - The drill is now M4, explanations and stats M5, and daily-use polish M6.

---

## 16. Changelog

**v1.4** (M3 plan)

- **The coach's move and the game review** (sections 2, 5, 6.9, 6.10, 9, 10.7, D28, question 37), at the owner's request. Stop point C is new.
- **Milestones renumbered:** the old M3 (drill), M4 (explanations and stats) and M5 (polish) are now M4, M5 and M6, with their tasks. Older changelog entries, task files and ADR 002 keep the old numbers.

**v1.3.6** (M2-13)

- **Typical ideas of the owner's two openings** (sections 2.2 and 6.5, D27, question 36), at the owner's request.

**v1.3.5** (M2-11)

- **The coach names the check or capture the owner overlooked** (section 6.5), and says "for free" only when it is.
- **Fairer rules** (section 6.5): `develop_first` needs a better move that develops; the Italian mistake doesn't count when the bishop was attacked; "better or worse" needs 10 checked games in each group.
- **A clock goal after move 20** (section 6.5): 2 minutes at move 30.
- **Question 35** lists the new defaults.

**v1.3.4** (M2-07, M2-08, M2-12)

- **Italian opening note** (section 6.5, question 33): a bishop move isn't the mistake when the engine also wanted to move that bishop. Built in M2-07.
- **Audits leave no gap** (section 8.9): `risk:medium` PRs merged after an audit are covered by the next one.
- **Questions 33 and 34** list the defaults of M2-07 and M2-08.

**v1.3.3** (M2-10)

- **The idea behind the better move** (section 6.5, D26): the owner's request after judging 27 examples. New constants `AHEAD_MIN` and `IDEA_MIN_COUNT`.
- **`slow_down` dropped, `careful_when_winning` narrowed** (section 6.5, D26): the owner found their advice unfair.
- **Wording** (section 6.5): the "why" sentence when no recent game has clock times.
- **Reports** (section 6.5, question 32, M2-06): "going well" is never the focus, and running very low after move 20 gets its own sentence.
- **Open question 31** lists the new defaults.

**v1.3.2** (M2-09)

- **Two fairer habit rules** (section 6.5), found by the Tester and the Reviewer before the owner judges examples: `develop_first` (b) skips moves where the engine wanted the same piece, and `free_piece` takes off what the lost piece had just captured.
- **Wording** (section 6.5): when nothing stands out, and the "why" sentence for a first focus with no slips.
- **Open question 30** lists the choices made in M2-01 to M2-03 and M2-09.

**v1.3.1** (M2-00)

- **Habit defaults accepted** (section 6.5, D23, questions 20, 22 and 29): the owner approved the M2 plan and its defaults on 2026-12-23, including the clock as first focus.
- **No analysed game, no focus** (section 6.5): the `focuses` table needs a game to count from.
- **Wording** (section 1): the blunder rate comes after the two focus measures, as the table shows.

**v1.3** (M2 plan)

- **Habits replace patterns** (sections 1, 2, 5, 6.5, 9, 10; D22 to D24): five habits checked over every move and clock time, one focus for 10 games, and reports without move codes. The classifier (6.3) is paused and golden sets are replaced by one example review. Owner's decision on 2026-12-22, for Milestone 2.
- **Five changes from the owner's outline** (sections 1, 2.1, 2.3, 5, 6.5, 10.2; D25), chosen on 2026-12-23: a simpler ranking, better or worse than before, one example of the focus, a new headline number and a test at stop point B. Section 6.5 also has the missing "why" sentences.
- **Milestones 3 and 4 on hold** (sections 6.6, 6.8, 9) until stop point B: an assumed default (question 29), because both were written for the pattern themes.
- **Opening principles are in scope** (section 2.2); opening theory stays out.
- **New table** `focuses` (section 5). **Open question 29** lists the defaults.

**v1.2.10** (M1-18, the owner's answers on 2026-12-22)

- **`coach analyze` downloads new games first** (S2, S3, S13, sections 4, 9.0, 9 M5-01; question 27; task M1-19): owner's request, since analysing without syncing first missed the latest games. If the download fails it warns and analyses the games already saved; `--no-sync` skips it; `coach sync` stays; `coach today` no longer calls sync separately.
- **Owner's answers** (section 15): question 2 (MacBook Air M1, 8 GB, Stockfish 19; the slower speed is likely the fanless chip running 4 engines, not measured; the engine count stays at 4 until M5-02), question 7 (no separate account for agents; section 8.8), question 24's game names (as `coach report --last`), question 26 (M2 is planned after the M1 follow-ups), and every technical default accepted: questions 5, 9 to 17, 20 to 22, 24 and 25. Still open: 3, 4, 6, 8 and 19.
- **Section 11.1:** the owner's machine for the first real run.
- **M1-17's choices** (question 28): the defaults PR 35 listed for the owner.

**v1.2.9** (M1-16, after the M1 audit)

- **Date on the board page** (S15, section 9 M1-13): the page names the game by when it ended, and that is the only date on it; it is byte-identical for the same database and time zone. Owner's choice on 2026-12-21, recorded in PR 32.
- **Engine timings measured** (section 11.1): Stockfish 19 on the fixture games in a 4-CPU container, 13–14 s per game end to end with 3 engines, replacing the estimates; the owner's first real run took 30–45 s per game on their Mac.
- **Audit sampling** (section 8.9): audit task files pick the sample by each PR's final label, not by task name (M1 audit, follow-up 3).
- **Open questions 19 to 25** (section 15), and question 2 updated: the 20-game window and `coach today`, M1-05's questions A to D, M1-06's implementation choices, and the engine-not-found hint on macOS. M1-17 is planned (game names in `coach analyze`, finding a Homebrew Stockfish).

**v1.2.8** (M1-15)

- **Agent output for the owner** (sections 8.2, 8.6, 8.8): a new output standard and glossary. Every PR starts with a plain-language summary that the `evidence` job checks; reviews start with a verdict and at most three reasons, and comments are marked Blocking or Non-blocking; Tester and fix reports map each criterion or blocker to its evidence and end with "Ready to advance" or "Not ready, because …". Owner's request: agent output was hard to review.

**v1.2.7** (M1-14)

- **`coach analyze` scope** (S3, section 11): newest first, and only the owner's `ANALYZE_RECENT_GAMES` (20) most recent games by default, with `--recent <n>` and `--all`. Owner's decision at the integration check, where a first sync found 926 games (about 4 to 5 hours to analyse oldest first).

**v1.2.6** (visual report)

- **Blunders on a board** (S15, sections 2.2, 9, 14; D21; task M1-13): `coach report --last` also writes a self-contained HTML page with the blunders on a board and opens it in the browser. Owner's request: the board can't be followed from move names alone. Stop point A now includes the page.
- **Open question 18** on truncated PVs from bound `info` lines.

**v1.2.5** (M1-08)

- **No hand-picked blunders** (sections 1, 6.3, 6.5, 9, 10.1; M1-06, M1-08): the owner chose to let spec 6.2 and the engine decide what is a blunder. The spec no longer singles out the "missed rook skewer" game: the fixture list, the M2-02 fixtures and golden set A don't have to include any particular game or move. The fixture game keeps its file name.
- **Rule 2 reading** (section 6.2, D20): "before the move they did not" means the opponent had no forced mate of any length before the move. Owner's decision in the M1-08 PR; M1-06 builds the detector to it.

**v1.2.4** (M1-11)

- **Archives** (section 5): a 304 after the month ended marks the month complete. Owner's decision after PR 22.
- **Open questions 10 to 17** from the M1-01, M1-02 and M1-03 PRs (section 15).

**v1.2.2** (M1 plan)

- **M1 tasks** (sections 8.4, 9): M1-00 lane prep added before the lanes, so they never edit a shared CLI file; M1-08 added for recorded Stockfish output and the owner-confirmed blunder list of the fixture games; M1-03 and M1-04 raised to `risk:medium` by the path floor; M1-08 is `risk:high` so it waits for the owner to confirm the blunder list. A task that changes an earlier task's transcripts regenerates them (M1 plan). `src/report/` added to the layout (3.3); open question 9 on stored PVs.
- **Context tags** (section 6.4) move from M2-03 to M1-06. M1 stores blunders as `unclassified` under `CLASSIFIER_VERSION` 1; M2-03 bumps the version and classifies them.
- **No Stockfish job in CI** (sections 3.2, 8.8): a replay engine answers from recorded output.
- **Medium-risk evidence before the classifier eval exists** (section 8.7).

**v1.2.1**

- **Public repository privacy** (sections 4, 8.6, 10.1, 12, M0-05; D19): the repository is now public. Real games are anonymised before they are committed, evidence comes from fixture data only, the owner's username stays in local config, and a CI test enforces it. The repository being public also makes branch protection (M0-07) available without a paid plan.

**v1.2**

- **Time management is a first-class theme** (sections 1, 6.4, 6.5, 6.8, 9): clock measures and KPIs, `time_trouble` and `rushing` themes with an eligibility rule and a 40%-share rule against pattern themes, countdown and minimum-look drill modes, and a clock report in M2-05.
- **Stop points and owner time** (sections 2.3, 9.0): stop point A after M1, stop point B after M2; S10, S11, S12 sparklines and S14 marked cuttable, with what the drill uses without the puzzle bank; task counts and owner time per milestone.
- **Evidence-based auto-merge** (sections 8, 13 D10): owner gates moved up to spec, plans, acceptance criteria, labels and `risk:high`; evidence packs; risk labels with path-rule floors; one CI workflow with `check`, `evidence` and `risk` jobs; branch protection; milestone audits; concurrency capped by quality metrics; orchestrator from M1.
- **Verify external details** (sections 3.2, 7.3, 11; new task M4-01): model, request fields, fallbacks, prices and Stockfish version verified at implementation time and kept in config.
- **Drill grading** (section 6.6, M3-02): per-candidate node budgets with a 24-move cap, on-the-spot evaluation of unexpected answers, first-move grading of puzzle lines, validation of defensive puzzle items, and a build-time measurement criterion.
- **Classifier and eval rigour** (sections 6.3, 10.1, 10.5): priority order revisited from the confusion matrix; blind labelling; set B as a smoke test; new-item vs repeat accuracy tracked separately.
- **Data details** (sections 5, 6.4): `fen_key` defined; missing clocks and unknown increments handled; username case handling.
- **Defaults** (section 15): rapid only; assumed defaults for every open question.
- **Game source:** chess.com only. The Lichess game import idea was removed; Lichess is used only for its public puzzle download, the `chessops` library and the win-percentage formula.
- **Re-planned tasks:** M0-07 merge gates added; explanation templates moved from M4 to M3-06; M4-01 is now the external-details check; a starter set of board-safety positions in M3-05; an audit task per milestone.

**v1.1:** four builder roles and two parallel lanes; mobile access noted for the next version.

**v1.0:** first version.
