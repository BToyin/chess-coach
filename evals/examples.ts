/**
 * Collects the examples of the third review (M2-11, spec 10.1): slips of the fixture games whose
 * advice M2-11 changed, and made-up ones where they could win a piece. It uses the recorded engine
 * output, so it needs no engine and no network and always gives the same list.
 *
 * All three sets are kept as the owner saw them (`examples.json`, `examples-2.json` and their pages
 * in `docs/evidence/M2-04/`; `examples-3.json` and `review-3.html` here). The rules and sentences
 * changed after the answers (D26, M2-11), so they can't be built again. `examples-4.json` holds the
 * three examples of the third set that were asked again in chat with their new sentences.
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
import { madeUpSlip } from "./made-up-slip.ts";
import { type Moment, play, position, RULES, sayAbout, whatHappened } from "./words.ts";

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
  /** What the coach would say about this move, as `coach report` prints it; null: only the rule. */
  says: string | null;
  /** The habit's rule. */
  rule: string;
}

/** A copy of rapid-01 without clocks: the same moves, so the same examples. */
const LEFT_OUT = "rapid-01-no-clocks";

/** The third set in page order: a fixture slip as habit, game and ply, or a made-up one by name. */
const THIRD_SET: readonly ([Habit, string, number] | string)[] = [
  ["look_at_reply", "rapid-08", 33], // a check
  ["develop_first", "rapid-01", 15],
  ["look_at_reply", "rapid-06", 17], // a capture
  "made-up-move-away", // a piece they win for a pawn
  ["look_at_reply", "rapid-04", 21], // checkmate
  ["develop_first", "rapid-07", 24], // the knight also makes room for the rook on a8
  ["look_at_reply", "rapid-05", 43], // checkmate they were already threatening
  ["look_at_reply", "rapid-07", 112], // a check that wins the rook behind the king
  "made-up-protect", // a piece for nothing
  ["look_at_reply", "missed-rook-skewer", 55], // a check they were already threatening
  ["develop_first", "rapid-07", 26],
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
  slip: Pick<HabitSlip, "freePiece" | "reply">,
  missed: MissedIdea | null,
): Omit<Example, "id" | "kind" | "game"> {
  const { key, movedBefore: _, replyUci, replySan, ...move } = m;
  // A `develop_first` text is about the piece at home, except in rapid-07 (see its note).
  const showReply = m.habit !== "develop_first" || key.startsWith("rapid-07:");
  return {
    ...move,
    replyUci: showReply ? replyUci : null,
    replySan: showReply ? replySan : null,
    what: whatHappened(m),
    idea: missed?.idea ?? null,
    says: sayAbout(m.habit, slip, missed, m.ply),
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
  if (!found) throw new Error(`Can't show ${slip.game} ply ${slip.ply}`);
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
  return { kind: "slip", game: slip.game, ...toExample(moment, slip, slip.idea) };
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
  const slip = madeUpSlip(fenBefore, uci, bestUci, replyUci);
  return { kind: "made_up", game: null, ...toExample(moment, slip, missed) };
}

/** All the examples, in the order of the page. */
export function collectExamples(db: Database): Example[] {
  const found = findSlips(db);
  return THIRD_SET.map((entry, i) => {
    const id = `P${String(i + 1).padStart(2, "0")}`;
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
