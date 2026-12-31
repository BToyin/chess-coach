/**
 * Every threshold from spec section 6, with its default. Defaults are tuned with the golden set
 * (spec 10). Values in `DEFAULT_THRESHOLDS` can be overridden in config.
 */

import type { PieceRole, TimeClass } from "./chess.ts";
import type { Pattern } from "./patterns.ts";

// ── Versions ────────────────────────────────────────────────────────────────

/** Bumped whenever classifier rules or priority change (spec 6.3, 4). */
export const CLASSIFIER_VERSION = 1;

// ── Material (spec 6.3) ─────────────────────────────────────────────────────

/** Piece values in pawns. The king has no exchange value. */
export const PIECE_VALUES: Readonly<Record<PieceRole, number>> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

/** "Wins material" means SEE of at least this many pawns (spec 6.3). */
export const WINS_MATERIAL_SEE = 2;

// ── Engine (spec 6.1) ───────────────────────────────────────────────────────

/** Threads per engine process. */
export const ENGINE_THREADS = 1;
/** Hash table size per engine process, in MB. */
export const ENGINE_HASH_MB = 64;
/** Pass 1: nodes per position. */
export const PASS1_NODES = 300_000;
/** Pass 2: nodes per before/after position of a candidate move. */
export const PASS2_NODES = 3_000_000;
/** Pass 2: MultiPV on the before position. */
export const PASS2_MULTIPV = 3;
/** A move goes to pass 2 if its pass-1 drop is at least `BLUNDER_DROP − PASS2_MARGIN`. */
export const PASS2_MARGIN = 5;
/** Engine pool size is `min(cores − ENGINE_POOL_RESERVED_CORES, ENGINE_POOL_MAX)`. */
export const ENGINE_POOL_MAX = 4;
/** Cores left free for the rest of the system. */
export const ENGINE_POOL_RESERVED_CORES = 1;
/** Coefficient of the Lichess win% model: `50 + 50·(2/(1+e^(−k·cp)) − 1)`. */
export const WIN_PERCENT_K = 0.00368208;
/** Win % when the mover can force mate. */
export const WIN_PERCENT_MATE = 100;
/** Win % when the mover is getting mated. */
export const WIN_PERCENT_MATED = 0;

// ── Blunder detection (spec 6.2) ────────────────────────────────────────────

/** A drop of at least this many win-percentage points is a blunder. */
export const BLUNDER_DROP = 15;
/** A drop of at least this (and below `BLUNDER_DROP`) is a mistake. */
export const MISTAKE_DROP = 10;
/** Allowing the opponent mate in at most this many moves is a blunder. */
export const ALLOWED_MATE_MAX = 3;
/** Missing your own mate in at most this many moves is a blunder. */
export const MISSED_MATE_MAX = 2;
/** Whether rule 3 (missed mate) counts. Overridable in config as `countMissedMate`. */
export const COUNT_MISSED_MATE = true;

// ── Classification (spec 6.3) ───────────────────────────────────────────────

/** Rules run in this order; the first match is the primary pattern. Provisional (spec 6.3). */
export const PATTERN_PRIORITY: readonly Pattern[] = [
  "allowed_mate",
  "missed_mate",
  "missed_threat",
  "hanging_piece",
  "allowed_tactic",
  "missed_material",
  "unclassified",
];
/** `allowed_tactic`: the opponent's PV must win material within this many plies. */
export const ALLOWED_TACTIC_PLIES = 4;
/** `allowed_tactic` fork: attacked pieces must be worth at least this (or be the king). */
export const FORK_MIN_PIECE_VALUE = 3;
/** `missed_material`: the capture must be within this many win% points of the engine's best. */
export const MISSED_MATERIAL_MARGIN = 3;

// ── Context tags (spec 6.4) ─────────────────────────────────────────────────

/** `opening` covers plies up to this one (if not an endgame). */
export const OPENING_MAX_PLY = 20;
/** `endgame` when combined non-pawn material is at most this many pawns. */
export const ENDGAME_MAX_NON_PAWN_MATERIAL = 26;
/** `time_trouble` below this share of base time... */
export const TIME_TROUBLE_BASE_SHARE = 0.1;
/** ...or below this many milliseconds. */
export const TIME_TROUBLE_MS = 30_000;
/** `low` below this share of base time. */
export const LOW_TIME_BASE_SHARE = 0.33;
/** `low` below this when the base time is unknown. */
export const LOW_TIME_MS_NO_BASE = 120_000;
/** A move is fast when time spent is below this. */
export const FAST_MOVE_MS = 3_000;
/** "Clock at move N" measure uses the owner's Nth move. */
export const CLOCK_MEASURE_MOVE = 15;
/** The refutation in the facts bundle has at most this many plies. */
export const REFUTATION_MAX_PLIES = 4;

/** `coach analyze` looks at the owner's most recent games only, this many by default (M1-14). */
export const ANALYZE_RECENT_GAMES = 20;

// ── Aggregation and theme selection (spec 6.5) ──────────────────────────────

/** Window: the last N analysed games. */
export const WINDOW_GAMES = 20;
/** Recency weight per game: `RECENCY_DECAY ^ games_ago`. */
export const RECENCY_DECAY = 0.9;
/** A pattern theme needs this many occurrences... */
export const PATTERN_MIN_OCCURRENCES = 3;
/** ...across this many games... */
export const PATTERN_MIN_GAMES = 2;
/** ...with at least this many games analysed; otherwise `board_safety`. */
export const MIN_ANALYSED_GAMES = 5;
/** Rotate after the same theme this many days running... */
export const ROTATION_DAYS = 7;
/** ...if its repeat accuracy is at least this. */
export const ROTATION_REPEAT_ACCURACY = 0.8;
/** A time theme needs this many blunders... */
export const TIME_THEME_MIN_BLUNDERS = 4;
/** ...across this many games... */
export const TIME_THEME_MIN_GAMES = 3;
/** ...and this many owner moves under the condition... */
export const TIME_THEME_MIN_MOVES = 30;
/** ...and at least this relative risk. */
export const TIME_THEME_MIN_RELATIVE_RISK = 2;
/** An eligible time theme wins with at least this share of weighted clock-known blunders. */
export const TIME_THEME_MIN_SHARE = 0.4;

// ── Habits and the focus (spec 6.5) ─────────────────────────────────────────

/** `keep_time`: the goal is judged on the clock after the owner's move with this number... */
export const CLOCK_GOAL_MOVE = 20;
/** ...which must be at least this share of the base time (spec 6.5). */
export const CLOCK_GOAL_SHARE = 0.5;
/** `keep_time`: the later target, said when that goal was met but the clock then ran very low... */
export const CLOCK_LATE_MOVE = 30;
/** ...is at least this share of the base time (spec 6.5). */
export const CLOCK_LATE_SHARE = 0.2;
/** `careful_when_winning`: the owner is winning from this win chance up (spec 6.5). */
export const WINNING_MIN = 80;
/** ...and is ahead with at least this many pawns' worth more pieces (spec 6.5). */
export const AHEAD_MIN = 2;
/** An idea is "what you miss most" when it was missed at least this many times (spec 6.5). */
export const IDEA_MIN_COUNT = 2;
/** `develop_first` looks at the owner's moves up to this number (spec 6.5). */
export const DEVELOP_MAX_MOVE = 15;
/** `develop_first`: a slip cost at least this many win% points (spec 6.5). */
export const HABIT_COST_MIN = 5;
/** A focus lasts this many analysed games (spec 6.5). */
export const FOCUS_GAMES = 10;
/** A habit can become the focus with slips in at least this many games (spec 6.5). */
export const HABIT_MIN_SLIP_GAMES = 3;
/** An opening tip is shown if its mistake happened in at least this many games (spec 6.5). */
export const OPENING_TIP_MIN_GAMES = 2;
/** "Going well" needs a habit that applies to at least this many games... */
export const GOING_WELL_MIN_GAMES = 5;
/** ...with slips in at most this share of them (spec 6.5). */
export const GOING_WELL_MAX_SHARE = 0.1;
/** "Better" or "worse" needs slip games to change by at least this many (spec 6.5). */
export const TREND_MIN_CHANGE = 5;
/** ...and the habit to apply to at least this many games in each group (spec 6.5). */
export const TREND_MIN_CHECKED = 10;

// ── Drill building (spec 6.6) ───────────────────────────────────────────────

/** Items per session. */
export const DRILL_SIZE = 5;
/** At most this many due SRS reviews per session. */
export const DRILL_MAX_REVIEWS = 2;
/** At most this many candidate moves are evaluated per item. */
export const CANDIDATE_CAP = 24;
/** MultiPV of the candidate search. */
export const CANDIDATE_MULTIPV = 12;
/** Total nodes for the candidate search. */
export const CANDIDATE_SEARCH_NODES = 1_000_000;
/** Nodes per candidate move. */
export const CANDIDATE_NODES = 300_000;
/** Candidates within this many points of the acceptance line are re-checked... */
export const RECHECK_MARGIN = 4;
/** ...at this many nodes per move. */
export const RECHECK_NODES = 1_000_000;
/** A move is acceptable if `win ≥ win_best − ACCEPT_MARGIN` and it is not a blunder. */
export const ACCEPT_MARGIN = 8;
/** Drop an item if the blunder and the worst acceptable move differ by less than this. */
export const QUALITY_MIN_GAP = 15;
/** Drop an item with more acceptable moves than this. */
export const QUALITY_MAX_ACCEPTABLE = 12;
/** Board-safety starter positions used without the puzzle bank. */
export const STARTER_SET_SIZE = 20;

// ── Puzzles (spec 6.6) ──────────────────────────────────────────────────────

/** Offensive puzzles have at most this many solver moves. */
export const PUZZLE_MAX_SOLVER_MOVES = 3;
/** An alternative first move is correct within this many win% points. */
export const PUZZLE_GRADE_MARGIN = 3;
/** Import filter: maximum rating. */
export const PUZZLE_MAX_RATING = 1300;
/** Import filter: minimum popularity. */
export const PUZZLE_MIN_POPULARITY = 80;
/** Import filter: minimum number of plays. */
export const PUZZLE_MIN_PLAYS = 200;
/** Import cap per theme. */
export const PUZZLE_CAP_PER_THEME = 3_000;

// ── Spaced repetition (spec 6.7) ────────────────────────────────────────────

/** Days until the next review, for boxes 1 to 5. */
export const LEITNER_INTERVALS_DAYS: readonly [number, number, number, number, number] = [
  1, 3, 7, 14, 30,
];
/** Correct answers in box 5 before an item is retired. */
export const LEITNER_RETIRE_AFTER = 2;

// ── Drill session (spec 6.8) ────────────────────────────────────────────────

/** `countdown` mode: the game clock, capped at this. */
export const COUNTDOWN_CAP_MS = 30_000;
/** `min_look` mode: the board is shown this long before an answer is accepted. */
export const MIN_LOOK_MS = 10_000;

// ── Explanations (spec 7.2) ─────────────────────────────────────────────────

/** Maximum words in an explanation. */
export const EXPLANATION_MAX_WORDS = 60;
/** LLM request timeout. */
export const LLM_TIMEOUT_MS = 10_000;
/** LLM requests in flight at once. */
export const LLM_CONCURRENCY = 4;
/** Explanations generated during `analyze` for this many top blunders per game. */
export const EXPLAIN_TOP_PER_GAME = 3;

// ── chess.com etiquette (spec 12) ───────────────────────────────────────────

/** Pause between two chess.com requests; requests are always serial. */
export const CHESSCOM_REQUEST_DELAY_MS = 500;
/** First wait after a 429 when chess.com sends no Retry-After; doubled on each retry. */
export const CHESSCOM_BACKOFF_FIRST_MS = 5_000;
/** Retries after a 429 before giving up with the rate-limit error. */
export const CHESSCOM_MAX_RETRIES = 4;
/** The longest Retry-After to wait for; a longer one ends the command (spec 15, question 12). */
export const CHESSCOM_RETRY_AFTER_MAX_MS = 10 * 60 * 1000;
/** Per-request timeout for chess.com. */
export const CHESSCOM_TIMEOUT_MS = 30_000;
/**
 * A monthly archive counts as ended this long after midnight UTC on the 1st, when the month is
 * over in every time zone (spec 15, question 10).
 */
export const MONTH_END_MARGIN_MS = 12 * 60 * 60 * 1000;

// ── Engine process (spec 6.1, 12) ───────────────────────────────────────────

/**
 * How long one engine request may run before the engine counts as hung and is restarted.
 * A pass-2 search (3M nodes, MultiPV 3) takes a few seconds; this leaves a wide margin.
 */
export const ENGINE_REQUEST_TIMEOUT_MS = 60_000;
/** How long the engine may take to answer `uci` and `isready` at start-up. */
export const ENGINE_STARTUP_TIMEOUT_MS = 10_000;

// ── Config defaults (spec 2.1, D18) ─────────────────────────────────────────

/** Rapid only by default. */
export const DEFAULT_TIME_CLASSES: readonly TimeClass[] = ["rapid"];

/** The numeric thresholds config may override (spec 6: "can be overridden in config"). */
export const DEFAULT_THRESHOLDS = {
  BLUNDER_DROP,
  MISTAKE_DROP,
  ALLOWED_MATE_MAX,
  MISSED_MATE_MAX,
  PASS1_NODES,
  PASS2_NODES,
  PASS2_MARGIN,
  ENGINE_POOL_MAX,
  TIME_TROUBLE_BASE_SHARE,
  TIME_TROUBLE_MS,
  LOW_TIME_BASE_SHARE,
  LOW_TIME_MS_NO_BASE,
  FAST_MOVE_MS,
  WINDOW_GAMES,
  RECENCY_DECAY,
  PATTERN_MIN_OCCURRENCES,
  PATTERN_MIN_GAMES,
  MIN_ANALYSED_GAMES,
  TIME_THEME_MIN_BLUNDERS,
  TIME_THEME_MIN_GAMES,
  TIME_THEME_MIN_MOVES,
  TIME_THEME_MIN_RELATIVE_RISK,
  TIME_THEME_MIN_SHARE,
  DRILL_SIZE,
  ACCEPT_MARGIN,
  COUNTDOWN_CAP_MS,
  MIN_LOOK_MS,
} as const;

export type ThresholdName = keyof typeof DEFAULT_THRESHOLDS;
export type Thresholds = Record<ThresholdName, number>;
