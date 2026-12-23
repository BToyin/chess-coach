-- 002: the focus, one habit to work on for a number of games (spec sections 5 and 6.5, v1.3).
--
-- One row per focus; the current focus is the newest row. Its games are the analysed games
-- that ended after after_end_time. Habit results are not stored: they are worked out from
-- plies, move_evals and blunders. Conventions are those of 001; habit and reason are enums
-- that may grow, so they are not checked here.

CREATE TABLE focuses (
  id             INTEGER PRIMARY KEY,
  habit          TEXT    NOT NULL,
  reason         TEXT    NOT NULL,
  after_game_id  TEXT    NOT NULL REFERENCES games (id),
  after_end_time INTEGER NOT NULL,
  slip_games     INTEGER NOT NULL,
  slip_not_won   INTEGER NOT NULL,
  window_games   INTEGER NOT NULL,
  created_at     INTEGER NOT NULL
) STRICT;
