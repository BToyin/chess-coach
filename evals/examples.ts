/**
 * Collects the examples of the review (M2-04 AC1, spec 10.1): the slips `gameHabits` finds in the
 * fixture games, made-up ones where a habit has too few, and look-alikes the rules don't count.
 * It uses the recorded engine output, so it needs no engine and no network and always gives the
 * same list.
 */

import { createHash } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import { makeFixtureHome } from "../scripts/evidence.ts";
import { runAnalyze } from "../src/cli/commands/analyze.ts";
import {
  BLUNDER_DROP,
  CLOCK_GOAL_SHARE,
  type Color,
  type Fen,
  HABITS,
  type Habit,
  type HabitSlip,
  type San,
  type Uci,
} from "../src/core/index.ts";
import { openDatabase } from "../src/db/index.ts";
import { gameHabits } from "../src/patterns/index.ts";
import { MADE_UP, type MadeUp } from "./made-up.ts";
import {
  clockSentence,
  coachSentence,
  costWords,
  type Moment,
  NO_REPLY_ARROW,
  play,
  position,
  whatHappened,
} from "./words.ts";

/** At most this many slips per habit, and at least this many with made-up ones (AC1). */
export const MAX_PER_HABIT = 8;
export const MIN_PER_HABIT = 5;

/** `slip`: the rules counted it. `look_alike`: they didn't. `made_up`: constructed, a slip. */
export type ExampleKind = "slip" | "look_alike" | "made_up";

export interface Example {
  id: string;
  habit: Habit;
  kind: ExampleKind;
  /** The fixture game's name; null for a made-up one. */
  game: string | null;
  ply: number;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  /** The engine's choice, where it differs from the move played and helps. */
  bestUci: Uci | null;
  bestSan: San | null;
  /** The opponent's best reply, where the sentence is about it. */
  replyUci: Uci | null;
  replySan: San | null;
  /** One plain line on what happened. */
  what: string;
  /** How much the move cost, in words; null for `keep_time`. */
  cost: string | null;
  /** What the coach would say. */
  coach: string;
}

/** A copy of rapid-01 without clocks: the same moves, so the same examples. */
const LEFT_OUT = "rapid-01-no-clocks";
const BASE_MS = 600_000;

/** Moves that look like slips but aren't counted, and why. */
const LOOK_ALIKES: readonly [Habit, string, number][] = [
  ["keep_time", "rapid-02", 68], // the lowest clock, 1:36, is over a minute
  ["look_at_reply", "missed-rook-skewer", 67], // a blunder, but the reply is quiet
  ["look_at_reply", "rapid-09", 22], // the same
  ["careful_when_winning", "rapid-05", 19], // a blunder from a win chance just below 80
  ["develop_first", "rapid-01", 7], // a good early pawn move
  ["develop_first", "rapid-05", 7], // moved again because it was attacked, and it cost nothing
  ["develop_first", "rapid-03", 10], // moved again; the engine wanted the same knight elsewhere
  ["slow_down", "rapid-01", 5], // fast, but a good move
];

interface Row {
  gameId: string;
  ply: number;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  clockMs: number | null;
  timeSpentMs: number | null;
  winBefore: number;
  drop: number;
  bestUci: Uci;
  bestSan: San;
  facts: string | null;
}

const idOf = (game: string) => `fixture:${game}`;

/**
 * Fills the owner's time spent from the clocks (spec 6.4): previous clock − this clock +
 * increment, from the base time on the first move; null when either clock is missing; a negative
 * value counts as 0 and approximate. The fixture loader leaves these columns empty. It runs before
 * the analysis, so the stored blunder tags agree with it.
 */
export function fillTimeSpent(db: Database): void {
  const update = db.prepare(
    "UPDATE plies SET time_spent_ms = ?, time_spent_approx = ? WHERE game_id = ? AND ply = ?",
  );
  const plies = db.prepare<[string], { ply: number; mine: number; clock: number | null }>(
    "SELECT ply, is_mine AS mine, clock_ms_after AS clock FROM plies WHERE game_id = ? ORDER BY ply",
  );
  const games = db
    .prepare<[], { id: string; base: number | null; increment: number | null }>(
      "SELECT id, base_ms AS base, increment_ms AS increment FROM games",
    )
    .all();
  for (const { id, base, increment } of games) {
    let previous = base;
    for (const { ply, mine, clock } of plies.all(id)) {
      if (!mine) {
        if (clock === null) previous = null;
        continue;
      }
      if (clock !== null && previous !== null) {
        const spent = previous - clock + (increment ?? 0);
        update.run(Math.max(0, spent), increment === null || spent < 0 ? 1 : 0, id, ply);
      }
      previous = clock;
    }
  }
}

/** Runs `use` on the fixture games, analysed with the recorded engine output and the clocks. */
export async function withAnalysedGames<T>(use: (db: Database) => T): Promise<T> {
  const home = makeFixtureHome();
  const path = join(home, ".chess-coach", "coach.db");
  try {
    const setUp = openDatabase(path);
    fillTimeSpent(setUp);
    setUp.close();
    await runAnalyze({ home, out: () => {}, err: () => {}, progress: () => {} });
    const db = openDatabase(path);
    try {
      return use(db);
    } finally {
      db.close();
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

export interface FoundSlip extends HabitSlip {
  game: string;
}

/** Every slip in the fixture games, by habit; games in name order. */
export function findSlips(db: Database): Record<Habit, FoundSlip[]> {
  const found = Object.fromEntries(HABITS.map((h) => [h, []])) as unknown as Record<
    Habit,
    FoundSlip[]
  >;
  const ids = db.prepare<[], string>("SELECT id FROM games ORDER BY id").pluck().all();
  for (const id of ids) {
    if (id === idOf(LEFT_OUT)) continue;
    const game = id.replace("fixture:", "");
    const results = gameHabits(db, id)?.results;
    if (!results) throw new Error(`${id} isn't analysed`);
    for (const h of HABITS) for (const slip of results[h].slips) found[h].push({ ...slip, game });
  }
  return found;
}

const keyOf = (slip: { game: string; ply: number }) => `${slip.game}:${slip.ply}`;

/**
 * At most `MAX_PER_HABIT` slips, spread over the games: one from each game in turn. Positions that
 * aren't shown for another habit go first, so the owner sees fewer repeats.
 */
export function spread(slips: readonly FoundSlip[], shown: ReadonlySet<string>): FoundSlip[] {
  if (slips.length <= MAX_PER_HABIT) return [...slips];
  const isNew = (slip: FoundSlip) => !shown.has(keyOf(slip));
  const left = [...slips];
  const picked: FoundSlip[] = [];
  while (picked.length < MAX_PER_HABIT) {
    const round = [...new Set(left.map((s) => s.game))].flatMap((game) => {
      const own = left.filter((s) => s.game === game);
      return own.find(isNew) ?? own[0] ?? [];
    });
    round.sort((a, b) => Number(isNew(b)) - Number(isNew(a)));
    for (const slip of round.slice(0, MAX_PER_HABIT - picked.length)) {
      picked.push(slip);
      left.splice(left.indexOf(slip), 1);
    }
  }
  return picked;
}

type Draft = Omit<Example, "id"> & { key: string };

function fromGame(db: Database, habit: Habit, slip: FoundSlip, kind: "slip" | "look_alike"): Draft {
  const rows = db
    .prepare<[string], Row>(
      `SELECT p.game_id AS gameId, p.ply, p.side AS color, p.fen_before AS fenBefore, p.uci, p.san,
         p.clock_ms_after AS clockMs, p.time_spent_ms AS timeSpentMs, m.win_before AS winBefore,
         m."drop" AS "drop", m.best_uci AS bestUci, m.best_san AS bestSan, b.facts
       FROM plies p JOIN move_evals m USING (game_id, ply) LEFT JOIN blunders b USING (game_id, ply)
       WHERE p.game_id = ? ORDER BY p.ply`,
    )
    .all(idOf(slip.game));
  const index = rows.findIndex((r) => r.ply === slip.ply);
  const row = rows[index];
  if (!row) throw new Error(`No move at ${keyOf(slip)}`);
  const base = {
    key: keyOf(slip),
    habit,
    kind,
    game: slip.game,
    ply: row.ply,
    color: row.color,
    fenBefore: row.fenBefore,
    uci: row.uci,
    san: row.san,
    coach: coachSentence(habit, BASE_MS * CLOCK_GOAL_SHARE, slip.freePiece),
  };

  if (habit === "keep_time") {
    const goalMs = rows[19]?.clockMs;
    const lowestMs = Math.min(...rows.flatMap((r) => r.clockMs ?? []));
    if (goalMs == null || row.clockMs === null) throw new Error(`No clock at ${keyOf(slip)}`);
    return {
      ...base,
      bestUci: null,
      bestSan: null,
      replyUci: null,
      replySan: null,
      what: clockSentence({ goalMs, move: index + 1, thenMs: row.clockMs, lowestMs }),
      cost: null,
    };
  }

  const replySan = row.facts === null ? null : (JSON.parse(row.facts).refutationSan[0] as San);
  const reply =
    replySan === null
      ? null
      : sanToUci(makeFen(play(position(row.fenBefore), row.uci).toSetup()), replySan);
  const from = row.uci.slice(0, 2);
  const moment: Moment = {
    ...row,
    key: base.key,
    habit,
    replyUci: reply,
    replySan,
    movedBefore:
      !/^[a-h]/.test(row.san) && rows.slice(0, index).some((r) => r.uci.slice(2, 4) === from),
  };
  const showReply = reply !== null && !NO_REPLY_ARROW.has(base.key) && showsReply(habit, base.key);
  const showBest = row.bestUci !== row.uci;
  return {
    ...base,
    bestUci: showBest ? row.bestUci : null,
    bestSan: showBest ? row.bestSan : null,
    replyUci: showReply ? reply : null,
    replySan: showReply ? replySan : null,
    what: whatHappened(moment),
    cost: costWords(row),
  };
}

/** A `develop_first` sentence is about the piece at home, except in rapid-07 (see its note). */
const showsReply = (habit: Habit, key: string) =>
  habit !== "develop_first" || key.startsWith("rapid-07:");

function sanToUci(fen: Fen, san: San): Uci {
  const move = parseSan(position(fen), san);
  if (!move) throw new Error(`Illegal move ${san} in ${fen}`);
  return makeUci(move);
}

/** A made-up line played out from the starting position. Illegal moves throw. */
function fromMadeUp(made: MadeUp): Draft {
  let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  let fenBefore = fen;
  let uci = "";
  for (const san of made.line) {
    fenBefore = fen;
    uci = sanToUci(fen, san);
    fen = makeFen(play(position(fen), uci).toSetup());
  }
  // chessops writes castling as the king taking its rook.
  if (made.line.at(-1) === "O-O") uci = `${uci.slice(0, 2)}g${uci[3]}`;
  const common = {
    key: made.name,
    habit: made.habit,
    color: made.myColor,
    fenBefore,
    uci,
    san: made.line.at(-1) ?? "",
    replyUci: sanToUci(fen, made.reply),
    replySan: made.reply,
  };
  // A made-up slip is a clear blunder in an even position.
  const numbers = { winBefore: 50, drop: BLUNDER_DROP };
  return {
    ...common,
    kind: "made_up",
    game: null,
    ply: made.line.length,
    bestUci: sanToUci(fenBefore, made.best),
    bestSan: made.best,
    what: whatHappened({
      ...common,
      ...numbers,
      timeSpentMs: made.timeSpentMs,
      movedBefore: false,
    }),
    cost: costWords(numbers),
    coach: coachSentence(made.habit, BASE_MS * CLOCK_GOAL_SHARE, null),
  };
}

/** A fixed shuffle, so look-alikes and made-up ones don't sit together. */
const shuffleKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Shuffles each habit and spreads it evenly over the list, then numbers the examples. */
function inOrder(drafts: readonly Draft[]): Example[] {
  return HABITS.flatMap((habit) => {
    const own = drafts
      .filter((d) => d.habit === habit)
      .sort((a, b) => (shuffleKey(a.key) < shuffleKey(b.key) ? -1 : 1));
    return own.map((draft, i) => ({ draft, at: (i + 0.5) / own.length }));
  })
    .sort((a, b) => a.at - b.at)
    .map(({ draft: { key: _, ...draft } }, i) => ({
      id: `E${String(i + 1).padStart(2, "0")}`,
      ...draft,
    }));
}

/** All the examples, in the order of the page. */
export function collectExamples(db: Database): Example[] {
  const found = findSlips(db);
  const small = HABITS.filter((h) => found[h].length <= MAX_PER_HABIT);
  const shown = new Set(small.flatMap((h) => found[h].map(keyOf)));
  const drafts: Draft[] = [];
  for (const habit of HABITS) {
    const slips = spread(found[habit], shown);
    for (const slip of slips) shown.add(keyOf(slip));
    drafts.push(...slips.map((slip) => fromGame(db, habit, slip, "slip")));
    const missing = Math.max(0, MIN_PER_HABIT - slips.length);
    const made = MADE_UP.filter((m) => m.habit === habit).slice(0, missing);
    if (made.length < missing) throw new Error(`${habit} needs ${missing} made-up examples`);
    drafts.push(...made.map(fromMadeUp));
  }
  for (const [habit, game, ply] of LOOK_ALIKES) {
    if (found[habit].some((s) => s.game === game && s.ply === ply)) {
      throw new Error(`${game} ply ${ply} is a slip in ${habit}, not a look-alike`);
    }
    drafts.push(fromGame(db, habit, { game, ply, freePiece: null }, "look_alike"));
  }
  return inOrder(drafts);
}
