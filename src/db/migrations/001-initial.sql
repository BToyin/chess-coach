-- 001: the schema from spec section 5 (v1.2.1).
--
-- Conventions
-- * Tables are STRICT: a value of the wrong type is an error, not a silent conversion.
-- * Booleans are INTEGER 0/1. Times ending in _at, and games.end_time, are epoch
--   milliseconds. Dates are 'YYYY-MM-DD' TEXT. JSON columns are TEXT checked with json_valid.
-- * Arrays of moves (pv_uci, puzzles.moves, acceptable_uci, refutation) are JSON arrays of
--   UCI strings.
-- * CHECK constraints cover only values the spec fixes for good (booleans, colours, ranges,
--   which drill_items source column is set). Enums that may grow, such as pattern or theme,
--   are not checked here, because changing a CHECK in SQLite means rebuilding the table.
-- * "drop" is an SQL keyword, so that column name is always quoted.
-- * Additive changes only. Every later migration is a new numbered file.

CREATE TABLE archives (
  url           TEXT    PRIMARY KEY,
  etag          TEXT,
  last_modified TEXT,
  fetched_at    INTEGER NOT NULL,
  is_complete   INTEGER NOT NULL CHECK (is_complete IN (0, 1))
) STRICT;

CREATE TABLE games (
  id           TEXT    PRIMARY KEY,
  url          TEXT    NOT NULL,
  end_time     INTEGER NOT NULL,
  time_class   TEXT    NOT NULL,
  time_control TEXT    NOT NULL,
  base_ms      INTEGER,
  increment_ms INTEGER,
  rules        TEXT    NOT NULL,
  my_color     TEXT    NOT NULL CHECK (my_color IN ('white', 'black')),
  my_rating    INTEGER,
  opp_rating   INTEGER,
  result       TEXT    NOT NULL CHECK (result IN ('1-0', '0-1', '1/2-1/2')),
  termination  TEXT    NOT NULL,
  pgn          TEXT    NOT NULL,
  fetched_at   INTEGER NOT NULL
) STRICT;

CREATE INDEX games_end_time ON games (end_time);

CREATE TABLE plies (
  game_id           TEXT    NOT NULL REFERENCES games (id),
  ply               INTEGER NOT NULL CHECK (ply >= 1),
  fen_before        TEXT    NOT NULL,
  fen_after         TEXT    NOT NULL,
  fen_key_before    TEXT    NOT NULL,
  san               TEXT    NOT NULL,
  uci               TEXT    NOT NULL,
  side              TEXT    NOT NULL CHECK (side IN ('white', 'black')),
  clock_ms_after    INTEGER,
  clock_known       INTEGER NOT NULL CHECK (clock_known IN (0, 1)),
  time_spent_ms     INTEGER,
  time_spent_approx INTEGER NOT NULL CHECK (time_spent_approx IN (0, 1)),
  is_mine           INTEGER NOT NULL CHECK (is_mine IN (0, 1)),
  PRIMARY KEY (game_id, ply)
) STRICT;

CREATE INDEX plies_fen_key_before ON plies (fen_key_before);

CREATE TABLE engine_configs (
  id             INTEGER PRIMARY KEY,
  binary_version TEXT    NOT NULL,
  nodes          INTEGER NOT NULL,
  threads        INTEGER NOT NULL,
  hash_mb        INTEGER NOT NULL,
  pass           INTEGER NOT NULL CHECK (pass IN (1, 2)),
  UNIQUE (binary_version, nodes, threads, hash_mb, pass)
) STRICT;

CREATE TABLE eval_cache (
  fen_key          TEXT    NOT NULL,
  engine_config_id INTEGER NOT NULL REFERENCES engine_configs (id),
  cp               INTEGER,
  mate             INTEGER,
  best_uci         TEXT,
  pv_uci           TEXT    NOT NULL CHECK (json_valid(pv_uci)),
  depth            INTEGER NOT NULL,
  nodes            INTEGER NOT NULL,
  PRIMARY KEY (fen_key, engine_config_id),
  CHECK (cp IS NULL OR mate IS NULL)
) STRICT;

CREATE TABLE move_evals (
  game_id    TEXT    NOT NULL,
  ply        INTEGER NOT NULL,
  win_before REAL    NOT NULL,
  win_after  REAL    NOT NULL,
  "drop"     REAL    NOT NULL,
  best_uci   TEXT    NOT NULL,
  best_san   TEXT    NOT NULL,
  pass       INTEGER NOT NULL CHECK (pass IN (1, 2)),
  PRIMARY KEY (game_id, ply),
  FOREIGN KEY (game_id, ply) REFERENCES plies (game_id, ply)
) STRICT;

CREATE TABLE blunders (
  id                 INTEGER PRIMARY KEY,
  game_id            TEXT    NOT NULL,
  ply                INTEGER NOT NULL,
  "drop"             REAL    NOT NULL,
  pattern            TEXT    NOT NULL,
  sub_pattern        TEXT,
  secondary_patterns TEXT    NOT NULL CHECK (json_valid(secondary_patterns)),
  phase              TEXT    NOT NULL,
  piece_moved        TEXT    NOT NULL,
  piece_lost         TEXT,
  material_lost      INTEGER NOT NULL,
  clock_ms           INTEGER,
  time_spent_ms      INTEGER,
  time_bucket        TEXT    NOT NULL,
  fast_move          INTEGER CHECK (fast_move IN (0, 1)),
  facts              TEXT    NOT NULL CHECK (json_valid(facts)),
  classifier_version INTEGER NOT NULL,
  UNIQUE (game_id, ply),
  FOREIGN KEY (game_id, ply) REFERENCES plies (game_id, ply)
) STRICT;

CREATE INDEX blunders_pattern ON blunders (pattern);

CREATE TABLE explanations (
  id             INTEGER PRIMARY KEY,
  blunder_id     INTEGER NOT NULL REFERENCES blunders (id),
  facts_hash     TEXT    NOT NULL,
  prompt_version INTEGER NOT NULL,
  source         TEXT    NOT NULL,
  model          TEXT,
  text           TEXT    NOT NULL,
  created_at     INTEGER NOT NULL,
  feedback       INTEGER NOT NULL DEFAULT 0 CHECK (feedback IN (-1, 0, 1)),
  UNIQUE (blunder_id, facts_hash, prompt_version)
) STRICT;

CREATE TABLE puzzles (
  id         TEXT    PRIMARY KEY,
  fen        TEXT    NOT NULL,
  moves      TEXT    NOT NULL CHECK (json_valid(moves)),
  rating     INTEGER NOT NULL,
  themes     TEXT    NOT NULL CHECK (json_valid(themes)),
  popularity INTEGER NOT NULL,
  nb_plays   INTEGER NOT NULL
) STRICT;

CREATE INDEX puzzles_rating ON puzzles (rating);

CREATE TABLE drill_items (
  id                   INTEGER PRIMARY KEY,
  source               TEXT    NOT NULL CHECK (source IN ('own', 'puzzle')),
  blunder_id           INTEGER REFERENCES blunders (id),
  puzzle_id            TEXT    REFERENCES puzzles (id),
  fen                  TEXT    NOT NULL,
  theme                TEXT    NOT NULL,
  prompt_kind          TEXT    NOT NULL,
  acceptable_uci       TEXT    NOT NULL CHECK (json_valid(acceptable_uci)),
  candidates_evaluated TEXT    NOT NULL CHECK (json_valid(candidates_evaluated)),
  best_uci             TEXT    NOT NULL,
  refutation           TEXT    NOT NULL CHECK (json_valid(refutation)),
  validation           TEXT    CHECK (validation IS NULL OR json_valid(validation)),
  created_at           INTEGER NOT NULL,
  CHECK (
    (source = 'own' AND blunder_id IS NOT NULL AND puzzle_id IS NULL)
    OR (source = 'puzzle' AND puzzle_id IS NOT NULL AND blunder_id IS NULL)
  )
) STRICT;

CREATE INDEX drill_items_theme ON drill_items (theme);

-- box5_correct is not in the spec 5 column list. Spec 6.7 retires an item after two correct
-- answers in box 5, and nothing else records that count (gap noted in M0-03, PR #9).
CREATE TABLE srs_state (
  item_id       INTEGER PRIMARY KEY REFERENCES drill_items (id),
  box           INTEGER NOT NULL CHECK (box BETWEEN 1 AND 5),
  due_date      TEXT    NOT NULL,
  last_result   TEXT,
  times_seen    INTEGER NOT NULL DEFAULT 0,
  times_correct INTEGER NOT NULL DEFAULT 0,
  box5_correct  INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE INDEX srs_state_due_date ON srs_state (due_date);

CREATE TABLE drill_sessions (
  id           INTEGER PRIMARY KEY,
  date         TEXT    NOT NULL UNIQUE,
  theme        TEXT    NOT NULL,
  timing_mode  TEXT    NOT NULL,
  reminder     TEXT    NOT NULL,
  completed_at INTEGER
) STRICT;

CREATE TABLE drill_attempts (
  id          INTEGER PRIMARY KEY,
  session_id  INTEGER NOT NULL REFERENCES drill_sessions (id),
  item_id     INTEGER NOT NULL REFERENCES drill_items (id),
  answer_uci  TEXT,
  correct     INTEGER CHECK (correct IN (0, 1)),
  first_try   INTEGER NOT NULL CHECK (first_try IN (0, 1)),
  seen_before INTEGER NOT NULL CHECK (seen_before IN (0, 1)),
  timed_out   INTEGER NOT NULL CHECK (timed_out IN (0, 1)),
  ms_taken    INTEGER NOT NULL,
  used_hint   INTEGER NOT NULL CHECK (used_hint IN (0, 1)),
  feedback    INTEGER NOT NULL DEFAULT 0 CHECK (feedback IN (-1, 0, 1))
) STRICT;

CREATE INDEX drill_attempts_item_id ON drill_attempts (item_id);

CREATE TABLE kpi_snapshots (
  date                 TEXT    PRIMARY KEY,
  blunders_per_game_20 REAL,
  tt_blunder_share     REAL,
  tt_games_share       REAL,
  fast_blunder_rate    REAL,
  other_blunder_rate   REAL,
  theme                TEXT,
  new_item_accuracy    REAL,
  repeat_accuracy      REAL,
  ratings              TEXT    NOT NULL CHECK (json_valid(ratings)),
  is_baseline          INTEGER NOT NULL CHECK (is_baseline IN (0, 1))
) STRICT;
