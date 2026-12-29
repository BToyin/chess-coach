/**
 * Collects the examples of the opening ideas review (M2-13 AC8, spec 6.5 "Opening ideas"): every
 * idea missed in the fixture games, one that was played, and made-up ones for ideas those games
 * don't show. What the coach says comes from `coach report --last` itself. It uses stored engine
 * output, so it needs no engine and always gives the same list.
 */

import type { Database } from "better-sqlite3";
import type { Color, San } from "../src/core/index.ts";
import { migrate, openDatabase } from "../src/db/index.ts";
import { insertNewGames } from "../src/db/repos/games.ts";
import { insertMoveEvals } from "../src/db/repos/move-evals.ts";
import { insertPlies } from "../src/db/repos/plies.ts";
import type { Opening } from "../src/patterns/index.ts";
import { lastOpeningLine } from "../src/report/habit-words.ts";
import type { LastFocusView } from "../src/report/index.ts";
import { lastOpening } from "../src/report/openings.ts";
import { pliesFromPgn } from "../test/tools/plies.ts";
import type { PageExample } from "./page.ts";
import { sanToUci } from "./words.ts";

export interface OpeningExample extends PageExample {
  /** The fixture game's name; null for a made-up one. */
  game: string | null;
  opening: Opening;
  bestSan: San;
}

export interface MadeUpOpening {
  myColor: Color;
  /** The last move is the owner's, instead of `best`. */
  line: string;
  best: San;
  /** The owner's win chance (6.1) with `best` and after the move played. */
  win: readonly [best: number, played: number];
}

/**
 * Well-known move orders. Checked with Stockfish 19, 30 million nodes for each number (depth 34 to
 * 41): `best` is its first choice of 3 lines or, for Ng5, half a point behind it.
 */
export const MADE_UP_OPENINGS = {
  d4: {
    myColor: "white",
    line: "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Qf6 h3",
    best: "d4",
    win: [58.3, 52.4],
  },
  // d4 at once loses a pawn: 5...Nxd4 6.Nxd4 Bxd4. With a pawn on c3 White could take back.
  c3: {
    myColor: "white",
    line: "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O d6 d4",
    best: "c3",
    win: [51.8, 40.3],
  },
  e5: {
    myColor: "white",
    line: "e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Bc5 Re1",
    best: "e5",
    win: [53.7, 43.1],
  },
  // In the 3-line search d3 gave 52.0 and Ng5 51.5.
  f7: {
    myColor: "white",
    line: "e4 e5 Nf3 Nc6 Bc4 Nf6 c3",
    best: "Ng5",
    win: [50.2, 42.9],
  },
  break: {
    myColor: "black",
    line: "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Be6",
    best: "e5",
    win: [47.7, 38.6],
  },
  pin: {
    myColor: "black",
    line: "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Bd3 O-O O-O e6",
    best: "Bg4",
    win: [47.1, 35.9],
  },
} as const satisfies Record<string, MadeUpOpening>;

/** In page order: a fixture game and the ply of its idea, or a made-up one. */
const SET: readonly ([string, number] | keyof typeof MADE_UP_OPENINGS)[] = [
  ["rapid-06", 17],
  ["rapid-03", 10],
  "d4",
  ["rapid-09", 20],
  "f7",
  "break",
  "c3",
  "e5",
  "pin",
  ["rapid-08", 7], // played, not missed
];

const WHAT: Readonly<Record<Opening, string>> = {
  italian: "This is the Italian: you are White, and your bishop goes to c4 early.",
  pirc: "This is the Pirc: you are Black, and your first move is the pawn to d6.",
};

/** What `coach report --last` says about the opening, when its takeaway is about something else. */
function saysAbout(db: Database, gameId: string) {
  const opening = lastOpening(db, gameId);
  const view = { opening, takeaway: { ideaFrom: null } } as LastFocusView;
  const says = lastOpeningLine(view);
  if (!opening || says === null) throw new Error(`${gameId} has no opening idea`);
  return { opening: opening.opening, move: opening.idea.move, says };
}

type Row = Pick<OpeningExample, "ply" | "color" | "fenBefore" | "uci" | "san" | "bestSan">;

function toExample(db: Database, gameId: string, ply: number) {
  const row = db
    .prepare<[string, number], Row>(
      `SELECT p.ply, p.side AS color, p.fen_before AS fenBefore, p.uci, p.san, m.best_san AS bestSan
       FROM plies p JOIN move_evals m USING (game_id, ply) WHERE p.game_id = ? AND p.ply = ?`,
    )
    .get(gameId, ply);
  if (!row) throw new Error(`${gameId} has no analysed move at ply ${ply}`);
  const { opening, move, says } = saysAbout(db, gameId);
  if (move !== Math.ceil(ply / 2)) throw new Error(`${gameId}: the coach speaks of move ${move}`);
  const bestUci = sanToUci(row.fenBefore, row.bestSan);
  return { ...row, bestUci, opening, what: WHAT[opening], says };
}

/** Stores a made-up game in an empty database, as analysed, and reads its example. */
function fromMadeUp({ myColor, line, best, win: [winBefore, winAfter] }: MadeUpOpening) {
  const gameId = "made-up";
  const plies = pliesFromPgn(`${line} *`).map((ply, i) => ({
    ...ply,
    gameId,
    ply: i + 1,
    timeSpentMs: null,
    timeSpentApprox: false,
    isMine: ply.side === myColor,
  }));
  const last = plies.length;
  if (last !== line.split(" ").length) throw new Error(`Not read in full: ${line}`);
  const db = openDatabase(":memory:");
  try {
    migrate(db);
    insertNewGames(db, [
      {
        id: gameId,
        url: "",
        endTime: 0,
        timeClass: "rapid",
        timeControl: "-",
        baseMs: null,
        incrementMs: null,
        rules: "chess",
        myColor,
        myRating: null,
        oppRating: null,
        result: "1/2-1/2",
        termination: "",
        pgn: "",
        fetchedAt: 0,
      },
    ]);
    insertPlies(db, plies);
    insertMoveEvals(
      db,
      plies
        .filter((p) => p.isMine)
        .map(({ ply, uci, san, fenBefore }) => ({
          gameId,
          ply,
          pass: 2,
          // The moves before it count as good ones.
          ...(ply === last
            ? { winBefore, winAfter, bestUci: sanToUci(fenBefore, best), bestSan: best }
            : { winBefore, winAfter: winBefore, bestUci: uci, bestSan: san }),
          drop: ply === last ? winBefore - winAfter : 0,
        })),
    );
    return toExample(db, gameId, last);
  } finally {
    db.close();
  }
}

/** All the examples, in the order of the page. `db` holds the analysed fixture games. */
export function collectOpeningExamples(db: Database): OpeningExample[] {
  return SET.map((entry, i) => {
    const id = `O${String(i + 1).padStart(2, "0")}`;
    if (typeof entry === "string")
      return { id, kind: "made_up", game: null, ...fromMadeUp(MADE_UP_OPENINGS[entry]) };
    const [game, ply] = entry;
    return { id, kind: "slip", game, ...toExample(db, `fixture:${game}`, ply) };
  });
}
