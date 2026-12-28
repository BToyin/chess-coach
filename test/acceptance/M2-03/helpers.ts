/**
 * Set-up for the M2-03 acceptance tests: histories of small constructed games, already analysed,
 * whose slips are set by their stored rows.
 *
 * A game is written as a short code: letters, then the outcome (+ won, - lost, = drawn).
 *
 *   T  slip in keep_time             n  no clocks: keep_time doesn't apply
 *   R  slip in look_at_reply         w  a win chance of 85 when 2 pawns ahead, no slip
 *   W  slip in careful_when_winning  p  partly analysed: one owner move has no engine numbers
 *   D  slip in develop_first         u  not analysed at all
 *
 * So "RD-" is a lost game with slips in look_at_reply and develop_first, and "+" a clean win.
 */

import type { Database } from "better-sqlite3";
import type { Focus, Habit, HabitSummary } from "../../../src/core/index.ts";
import { HABITS } from "../../../src/core/index.ts";
import { addGame, type Note } from "../M2-02/helpers.ts";

const HOUR = 3_600_000;
const START = 1_767_225_600_000;

/**
 * Each owner move from the fourth on is there for one habit, so that a slip in one is never a slip
 * in another. The owner is 2 pawns ahead from the fourth move on in every game, so
 * careful_when_winning applies only where the win chance says so.
 */
const MOVES = [
  "e2e4 d7d5",
  "e4d5 c7c6",
  "d5c6 h7h6",
  "h2h3 g7g6", // R: ...bxc6 takes a pawn
  "a2a3 h6h5", // W: a blunder from 85 with a quiet reply; cxb7 was better, it attacks the rook
  "g1f3 b7b6",
  "f3g1 e7e6", // D: the knight moves again, and it cost 6 points; Nc3 was better
  "b2b3 f7f6", // T: 50 s left of 10 minutes
];

function notesOf(code: string): Record<number, Note> {
  const has = (letter: string) => code.includes(letter);
  const notes: Record<number, Note> = {
    1: {},
    2: {},
    3: {},
    4: has("R") ? { blunder: { reply: "b7c6" } } : {},
    5: has("W")
      ? { win: 85, best: "c6b7", blunder: { reply: "h6h5" } }
      : has("w")
        ? { win: 85 }
        : {},
    6: {},
    7: has("D") ? { drop: 6, best: "b1c3" } : {},
    8: has("T") ? { clock: 50_000 } : {},
  };
  for (const [move, note] of Object.entries(notes)) {
    if (has("u") || (has("p") && move === "6")) note.notAnalysed = true;
  }
  return notes;
}

/** Stores one game that ended at `endTime`. The colours alternate. */
export function addCoded(db: Database, code: string, endTime: number, id: string): void {
  const outcome = { "+": "won", "-": "lost", "=": "drawn" } as const;
  const last = code.at(-1) as keyof typeof outcome;
  if (!/^[TRWDnwpu]*[-+=]$/.test(code)) throw new Error(`Bad game code ${code}`);
  addGame(
    db,
    (endTime / HOUR) % 2 === 0 ? "white" : "black",
    {
      moves: MOVES.join(" "),
      notes: notesOf(code),
      outcome: outcome[last],
      clocks: !code.includes("n"),
    },
    id,
  );
  db.prepare("UPDATE games SET end_time = ? WHERE id = ?").run(endTime, id);
}

/**
 * Stores games one hour apart, written oldest first: after every stored game, or before them all.
 * They are inserted newest first and their ids fall with time, so only `end_time` gives the order.
 */
export function play(db: Database, codes: readonly string[], when: "after" | "before" = "after") {
  const range = db
    .prepare<[], { min: number | null; max: number | null }>(
      "SELECT min(end_time) AS min, max(end_time) AS max FROM games",
    )
    .get();
  const first =
    when === "after" ? (range?.max ?? START) + HOUR : (range?.min ?? START) - codes.length * HOUR;
  codes
    .map((code, i) => ({ code, endTime: first + i * HOUR }))
    .reverse()
    .forEach(({ code, endTime }) => {
      addCoded(db, code, endTime, `test:${5_000 - (endTime - START) / HOUR}`);
    });
}

export const times = (n: number, code: string): string[] => Array.from({ length: n }, () => code);

/** The newest stored game, as a focus picked now should name it. */
export function newest(db: Database): Pick<Focus, "afterGameId" | "afterEndTime"> {
  const row = db
    .prepare<[], Pick<Focus, "afterGameId" | "afterEndTime">>(
      `SELECT id AS afterGameId, end_time AS afterEndTime FROM games
       ORDER BY end_time DESC, id DESC LIMIT 1`,
    )
    .get();
  if (!row) throw new Error("No games");
  return row;
}

/** Every stored focus, oldest first, read straight from the table. */
export function storedFocuses(db: Database): Focus[] {
  return db
    .prepare<[], Focus>(
      `SELECT id, habit, reason, after_game_id AS afterGameId, after_end_time AS afterEndTime,
         slip_games AS slipGames, slip_not_won AS slipNotWon, window_games AS windowGames,
         created_at AS createdAt
       FROM focuses ORDER BY id`,
    )
    .all();
}

/** Summaries from [games, slipGames, slipNotWon, eligible] per habit. */
export function summaries(want: Record<Habit, [number, number, number, boolean]>): HabitSummary[] {
  return HABITS.map((habit) => {
    const [games, slipGames, slipNotWon, eligible] = want[habit];
    return { habit, games, slipGames, slipNotWon, eligible };
  });
}
