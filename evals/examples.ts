/**
 * Collects the examples of the second review (M2-04, spec 10.1): slips of the fixture games whose
 * advice M2-10 changed, and made-up ones for the ideas those games have few of. It uses the
 * recorded engine output, so it needs no engine and no network and always gives the same list.
 *
 * The first set (`examples.json`, `review.html`) is kept as the owner saw it. Its rules changed
 * after the answers (D26), so it can't be built again.
 */

import { rmSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import { makeFixtureHome } from "../scripts/evidence.ts";
import { runAnalyze } from "../src/cli/commands/analyze.ts";
import {
  type Color,
  type Fen,
  HABITS,
  type Habit,
  type HabitSlip,
  type Idea,
  type MissedIdea,
  type San,
  type Uci,
} from "../src/core/index.ts";
import { openDatabase } from "../src/db/index.ts";
import { gameHabits, missedIdea, slipIdea } from "../src/patterns/index.ts";
import { MADE_UP, type MadeUp } from "./made-up.ts";
import { ideaSentence, type Moment, play, position, RULES, whatHappened } from "./words.ts";

export interface Example {
  id: string;
  habit: Habit;
  kind: "slip" | "made_up";
  /** The fixture game's name; null for a made-up one. */
  game: string | null;
  ply: number;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  /** The engine's choice. */
  bestUci: Uci;
  bestSan: San;
  /** The opponent's best reply, where the text is about it. */
  replyUci: Uci | null;
  replySan: San | null;
  /** One plain line on what happened. */
  what: string;
  idea: Idea | null;
  /** What the coach would say about this move; null when no idea fits. */
  ideaSentence: string | null;
  /** The habit's rule. */
  rule: string;
}

/** A copy of rapid-01 without clocks: the same moves, so the same examples. */
const LEFT_OUT = "rapid-01-no-clocks";

/**
 * The second set in page order: a fixture slip as habit, game and ply, or a made-up one by name.
 * Every `careful_when_winning` slip is in it, and every idea found in the fixture games.
 */
const SECOND_SET: readonly ([Habit, string, number] | string)[] = [
  ["look_at_reply", "rapid-06", 17],
  "made-up-move-away",
  ["careful_when_winning", "rapid-08", 33],
  ["look_at_reply", "rapid-05", 43], // the pawn it names is where they give checkmate
  "made-up-trade-rooks",
  ["develop_first", "rapid-07", 24], // the knight also makes room for the rook on a8
  ["careful_when_winning", "missed-rook-skewer", 55],
  "made-up-protect",
  ["careful_when_winning", "rapid-08", 35], // the idea leaves out the check that costs the queen
  ["develop_first", "rapid-01", 15],
  "made-up-win-piece",
  ["careful_when_winning", "rapid-03", 52],
  "made-up-stop-check",
  ["careful_when_winning", "rapid-08", 37],
  "made-up-trade-queens",
];

interface Row {
  ply: number;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  bestUci: Uci;
  bestSan: San;
  facts: string | null;
}

const idOf = (game: string) => `fixture:${game}`;

/** Runs `use` on the fixture games, analysed with the recorded engine output. */
export async function withAnalysedGames<T>(use: (db: Database) => T): Promise<T> {
  const home = makeFixtureHome();
  try {
    await runAnalyze({ home, out: () => {}, err: () => {}, progress: () => {} });
    const db = openDatabase(join(home, ".chess-coach", "coach.db"));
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
  idea: MissedIdea | null;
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
    for (const h of HABITS) {
      for (const slip of results[h].slips) {
        // `keep_time` is about the clock, so it has no idea (spec 6.5).
        const idea = h === "keep_time" ? null : slipIdea(db, id, slip.ply);
        found[h].push({ ...slip, game, idea });
      }
    }
  }
  return found;
}

/** chessops writes castling as the king taking its rook; the arrow goes where the king lands. */
function sanToUci(fen: Fen, san: San): Uci {
  const move = parseSan(position(fen), san);
  if (!move) throw new Error(`Illegal move ${san} in ${fen}`);
  const uci = makeUci(move);
  if (!san.startsWith("O-O")) return uci;
  return `e${uci[1]}${san.startsWith("O-O-O") ? "c" : "g"}${uci[1]}`;
}

const fenAfter = (fen: Fen, uci: Uci): Fen => makeFen(play(position(fen), uci).toSetup());

function toExample(
  m: Moment & { bestUci: Uci },
  missed: MissedIdea | null,
): Omit<Example, "id" | "kind" | "game"> {
  const { key, movedBefore: _, replyUci, replySan, ...move } = m;
  // A `develop_first` text is about the piece at home, except in rapid-07 (see its note).
  const showReply = m.habit !== "develop_first" || key.startsWith("rapid-07:");
  return {
    ...move,
    replyUci: showReply ? replyUci : null,
    replySan: showReply ? replySan : null,
    what: whatHappened(m, missed?.idea ?? null),
    idea: missed?.idea ?? null,
    ideaSentence: missed && ideaSentence(missed, Math.ceil(m.ply / 2)),
    rule: RULES[m.habit],
  };
}

function fromGame(db: Database, habit: Habit, slip: FoundSlip): Omit<Example, "id"> {
  const rows = db
    .prepare<[string], Row>(
      `SELECT p.ply, p.side AS color, p.fen_before AS fenBefore, p.uci, p.san,
         m.best_uci AS bestUci, m.best_san AS bestSan, b.facts
       FROM plies p JOIN move_evals m USING (game_id, ply) LEFT JOIN blunders b USING (game_id, ply)
       WHERE p.game_id = ? ORDER BY p.ply`,
    )
    .all(idOf(slip.game));
  const index = rows.findIndex((r) => r.ply === slip.ply);
  const found = rows[index];
  if (!found || slip.freePiece) throw new Error(`Can't show ${slip.game} ply ${slip.ply}`);
  const { facts, ...row } = found;
  const replySan = facts === null ? null : (JSON.parse(facts).refutationSan[0] as San);
  const from = row.uci.slice(0, 2);
  const moment = {
    ...row,
    key: `${slip.game}:${slip.ply}`,
    habit,
    replyUci: replySan && sanToUci(fenAfter(row.fenBefore, row.uci), replySan),
    replySan,
    movedBefore:
      !/^[a-h]/.test(row.san) && rows.slice(0, index).some((r) => r.uci.slice(2, 4) === from),
  };
  return { kind: "slip", game: slip.game, ...toExample(moment, slip.idea) };
}

/** A made-up line played out. Illegal moves throw. */
function fromMadeUp(made: MadeUp): Omit<Example, "id"> {
  let fen = made.from ?? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  let fenBefore = fen;
  let uci = "";
  for (const san of made.line) {
    fenBefore = fen;
    uci = sanToUci(fen, san);
    fen = fenAfter(fen, uci);
  }
  const bestUci = sanToUci(fenBefore, made.best);
  const replyUci = sanToUci(fen, made.reply);
  const moment = {
    ply: position(fenBefore).fullmoves * 2 - (made.myColor === "white" ? 1 : 0),
    color: made.myColor,
    fenBefore,
    uci,
    san: made.line.at(-1) ?? "",
    bestUci,
    bestSan: made.best,
    key: made.name,
    habit: made.habit,
    replyUci,
    replySan: made.reply,
    movedBefore: false,
  };
  const missed = missedIdea(fenBefore, uci, bestUci, replyUci);
  return { kind: "made_up", game: null, ...toExample(moment, missed) };
}

/** All the examples, in the order of the page. */
export function collectExamples(db: Database): Example[] {
  const found = findSlips(db);
  return SECOND_SET.map((entry, i) => {
    const id = `N${String(i + 1).padStart(2, "0")}`;
    if (typeof entry === "string") {
      const made = MADE_UP.find((m) => m.name === entry);
      if (!made) throw new Error(`No made-up example ${entry}`);
      return { id, ...fromMadeUp(made) };
    }
    const [habit, game, ply] = entry;
    const slip = found[habit].find((s) => s.game === game && s.ply === ply);
    if (!slip) throw new Error(`${game} ply ${ply} is no slip in ${habit}`);
    return { id, ...fromGame(db, habit, slip) };
  });
}
