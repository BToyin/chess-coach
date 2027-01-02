/**
 * Set-up for the M2-13 tests: positions with an opening idea, and near misses, in games written as
 * in a score sheet. Every answer was worked out on the board from spec 6.5, "Opening ideas".
 */

import type { Database } from "better-sqlite3";
import { focusLines } from "../../../src/cli/commands/report.ts";
import type { PieceRole } from "../../../src/core/index.ts";
import { focusReport, openingNotes } from "../../../src/report/index.ts";
import { clock } from "../M2-05/helpers.ts";
import type { OpeningGame } from "../M2-07/helpers.ts";

/** Written out here, so the tests check the task file's names and not the code's. */
export type IdeaId = "d4" | "c3" | "nd5" | "e5" | "f7" | "break" | "ng4" | "nfd7" | "b5" | "pin";

export interface IdeaCase {
  name: string;
  color: OpeningGame["color"];
  /** The game up to the owner's move. */
  before: string;
  /** The move that is the idea, or in a near miss, isn't quite. */
  move: string;
}

export interface TrueCase extends IdeaCase {
  id: IdeaId;
  target: PieceRole | null;
  /** What `--last` says after "the typical idea was". */
  says: string;
  /** The move as the reports name it, when that isn't `move`. */
  named?: string;
}

/** The owner's other move in every case: a small pawn move that is no idea. */
export const quiet = ({ color }: Pick<IdeaCase, "color">) => (color === "white" ? "a3" : "a6");

export const moveNumber = ({ before }: Pick<IdeaCase, "before">) =>
  Math.floor(before.split(" ").length / 2) + 1;
export const plyOfCase = ({ before }: Pick<IdeaCase, "before">) => before.split(" ").length + 1;

/** The engine wanted the case's move, and the owner played the quiet one at this cost. */
export const missing = (c: IdeaCase, cost = 5): OpeningGame => ({
  color: c.color,
  moves: `${c.before} ${quiet(c)}`,
  costs: { [moveNumber(c)]: cost },
  best: { [moveNumber(c)]: c.move },
});

/** The owner played the case's move at this cost, and the engine wanted the quiet one. */
export const playing = (c: IdeaCase, cost = 0): OpeningGame => ({
  color: c.color,
  moves: `${c.before} ${c.move}`,
  costs: { [moveNumber(c)]: cost },
  best: { [moveNumber(c)]: cost > 0 ? quiet(c) : c.move },
});

export const BC4 = "e4 e5 Nf3 Nc6 Bc4";
/** The Italian with both sides' knights out. */
const TWO_KNIGHTS = `${BC4} Nf6`;
const PIRC = "e4 d6 d4 Nf6 Nc3 g6";
/** The Pirc with Black castled, and nothing yet on White's c4 and a4. */
const CASTLED = `${PIRC} Nf3 Bg7 Be2 O-O O-O`;
/** Black castled, the knight on f3 is in front of the queen, and e2 is empty. */
const PINNABLE = "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 Bg7 d3 O-O O-O";

/** White can't castle any more, or already has. */
const NO_CASTLING_D4 = "d4: open the centre.";
const D4 = "d4: open the centre. You can do this before you castle.";
const C3 = "c3: prepare d4, so that a pawn can take back in the centre.";
const nd5 = (piece: string) => `Nd5: jump into the centre and attack their ${piece}.`;
const E5 = "e5: chase their knight away with the pawn.";
const f7 = (move: string) => `${move}: aim at f7 together with your bishop.`;
const fight = (move: string) => `...${move}: fight back in the centre with a pawn.`;
const NG4 = "...Ng4: attack the pawn on e5.";
const NFD7 = "...Nfd7: step back and attack the pawn on e5.";
const chase = (piece: string) => `...b5: chase their ${piece} and gain space.`;
const SPACE = "...b5: gain space on that side.";
const PIN = "...Bg4: pin the knight, which guards their centre.";

const white = (
  id: IdeaId,
  name: string,
  before: string,
  move: string,
  says: string,
  target: PieceRole | null = null,
): TrueCase => ({ id, name: `${id}, ${name}`, color: "white", before, move, says, target });
const black = (...args: Parameters<typeof white>): TrueCase => ({
  ...white(...args),
  color: "black",
});

export const TRUE: TrueCase[] = [
  white("d4", "from d2", TWO_KNIGHTS, "d4", D4),
  white("d4", "from d3", `${BC4} Bc5 c3 Nf6 d3 d6`, "d4", D4),
  white("d4", "only the other side has castled", `${BC4} Bc5 c3 Nf6 d3 O-O`, "d4", D4),
  white("d4", "after castling", `${BC4} Bc5 O-O Nf6 d3 d6`, "d4", NO_CASTLING_D4),
  // Not castled, but the right to castle is gone on both sides.
  white(
    "d4",
    "the king moved without castling",
    `${BC4} Bc5 c3 Bxf2+ Kxf2 Qe7`,
    "d4",
    NO_CASTLING_D4,
  ),
  white(
    "d4",
    "the king went out and back",
    `${BC4} Bc5 d3 Nf6 Ke2 d6 Ke1 h6`,
    "d4",
    NO_CASTLING_D4,
  ),
  white("d4", "both rooks moved", `${BC4} Bc5 Nc3 Nf6 Rb1 d6 Rg1 h6`, "d4", NO_CASTLING_D4),
  white("d4", "only the king's rook moved", `${BC4} Bc5 d3 Nf6 Rg1 h6`, "d4", D4),
  white("d4", "only the queen's rook moved", `${BC4} Bc5 Nc3 Nf6 Rb1 h6`, "d4", D4),
  white("c3", "before d4", `${BC4} Bc5`, "c3", C3),
  white("c3", "with the pawn on d3", `${BC4} Bc5 d3 Nf6`, "c3", C3),
  white("nd5", "the queen on f6", `${BC4} Qf6 Nc3 Bc5`, "Nd5", nd5("queen"), "queen"),
  white("nd5", "the knight on f6", `${TWO_KNIGHTS} Nc3 Bc5`, "Nd5", nd5("knight"), "knight"),
  white("nd5", "the bishop on e7", "e4 e5 Nf3 d6 Bc4 Be7 Nc3 h6", "Nd5", nd5("bishop"), "bishop"),
  white(
    "nd5",
    "the rook on e7, not the knight on f6",
    "e4 e5 Nf3 d6 Bc4 Nf6 Nc3 Be7 d3 O-O O-O Re8 h3 Bf8 g3 Re7",
    "Nd5",
    nd5("rook"),
    "rook",
  ),
  // "A bishop before a knight": the rule in the same section for pieces of equal value.
  white(
    "nd5",
    "the bishop on e7 and the knight on f6",
    "e4 e5 Nf3 d6 Bc4 Nf6 Nc3 Be7",
    "Nd5",
    nd5("bishop"),
    "bishop",
  ),
  white("e5", "the knight on f6", `${TWO_KNIGHTS} d4 exd4`, "e5", E5),
  white("e5", "the knight on d6", `${TWO_KNIGHTS} d4 exd4 O-O Be7 Re1 O-O h3 Ne8 h4 Nd6`, "e5", E5),
  white("f7", "Ng5 with the bishop on c4", TWO_KNIGHTS, "Ng5", f7("Ng5")),
  white("f7", "Ng5 with the bishop on b3", `${TWO_KNIGHTS} Bb3 a5`, "Ng5", f7("Ng5")),
  white("f7", "Qb3 behind the bishop", `${TWO_KNIGHTS} c3 h6`, "Qb3", f7("Qb3")),
  black("break", "...e5", CASTLED, "e5", fight("e5")),
  black("break", "...c5", CASTLED, "c5", fight("c5")),
  black("break", "...c5 in two steps", `${CASTLED} c6 a4`, "c5", fight("c5")),
  black("ng4", "after the queens are gone", "e4 d6 d4 Nf6 e5 dxe5 dxe5 Qxd1+ Kxd1", "Ng4", NG4),
  black("nfd7", "attacked by e5", `${PIRC} f4 Bg7 e5`, "Nfd7", NFD7),
  black(
    "b5",
    "the bishop on c4",
    "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 c6 d3",
    "b5",
    chase("bishop"),
    "bishop",
  ),
  // The pawn on d3 keeps the bishop on e2 from b5, and nothing protects b5.
  black(
    "b5",
    "the knight on a4, unprotected",
    "e4 d6 Nc3 Nf6 d3 g6 Be2 Bg7 Na4",
    "b5",
    chase("knight"),
    "knight",
  ),
  black(
    "b5",
    "the bishop on c4 and the knight on a4",
    "e4 d6 Nc3 Nf6 Bc4 g6 d3 c6 Na4",
    "b5",
    chase("bishop"),
    "bishop",
  ),
  black("b5", "protected by c6, nothing attacked", `${PIRC} Nf3 c6 Be2 Bg7 O-O`, "b5", SPACE),
  // The rook protects b5 only once the pawn has left b7.
  black("b5", "protected by the rook on b8", `${PIRC} Nf3 Nbd7 Be2 Rb8 O-O`, "b5", SPACE),
  black("pin", "after ...Bg7 and castling", PINNABLE, "Bg4", PIN),
];

/** The reports name these moves as in the spec's table, whatever the score sheet needs. */
export const NAMED: TrueCase[] = [
  {
    ...white(
      "nd5",
      "Ncd5, because a knight on e3 can go there too",
      `${TWO_KNIGHTS} Nc3 h6 Nh4 a5 Nf5 g6 Ne3 d6`,
      "Ncd5",
      nd5("knight"),
      "knight",
    ),
    named: "Nd5",
  },
  {
    ...white("f7", "Ng5+", `${TWO_KNIGHTS} O-O Be7 d3 O-O c3 h6 h3 Kh7`, "Ng5+", f7("Ng5")),
    named: "Ng5",
  },
  {
    ...black(
      "nfd7",
      "Nd7, with no knight left on b8",
      "e4 d6 d4 Nf6 Nc3 Nc6 f4 g6 e5",
      "Nd7",
      NFD7,
    ),
    named: "Nfd7",
  },
];

const near = (name: string, before: string, move: string): IdeaCase => ({
  name,
  color: "white",
  before,
  move,
});
const nearBlack = (...args: Parameters<typeof near>): IdeaCase => ({
  ...near(...args),
  color: "black",
});

/** One clause of the condition is false in each. */
export const NEAR: IdeaCase[] = [
  near("d4: the pawn takes, from c3", `${BC4} Bc5 c3 d6 d4 exd4`, "cxd4"),
  near("d4: a knight goes there", `${BC4} h6 d4 exd4`, "Nxd4"),
  near("d4: the queen takes, from d3", `${BC4} h6 d4 exd4 Qd3 Nf6`, "Qxd4"),
  near("d4: the pawn goes to d3", `${BC4} Bc5`, "d3"),
  near("d4: the pawn goes on from d4", `${BC4} h6 d4 d6`, "d5"),
  near("c3: a pawn stands on d4", `${BC4} h6 d4 d6`, "c3"),
  near("c3: the pawn on d4 was taken", `${BC4} Nf6 d4 exd4`, "c3"),
  near("c3: the pawn on d4 went on to d5", `${BC4} h6 d4 d6 d5 Nb8`, "c3"),
  near("c3: a pawn takes there, from b2", `${BC4} Bb4 Nc3 Bxc3`, "bxc3"),
  near("c3: a black pawn on d4", `${BC4} Nd4 Nxd4 exd4`, "c3"),
  near("c3: a black knight on d4", `${BC4} Nd4`, "c3"),
  near("c3: the d-pawn went to e4", `${BC4} f5 d3 fxe4 dxe4 Nf6`, "c3"),
  near("nd5: a capture", `${TWO_KNIGHTS} Nc3 Be7 d3 d5`, "Nxd5"),
  near("f7: a capture on g5", `${BC4} Be7 O-O Bg5`, "Nxg5"),
  near("f7: a capture on b3", `${BC4} Na5 c3 Nb3`, "Qxb3"),
  near("nd5: only a pawn is attacked", `${BC4} h6 Nc3 h5`, "Nd5"),
  near("nd5: the knight comes from e3", `${TWO_KNIGHTS} c3 h6 d3 a6 Na3 d6 Nc2 g6 Ne3 g5`, "Nd5"),
  near("nd5: the bishop goes there", `${TWO_KNIGHTS} Nc3 Bc5`, "Bd5"),
  near("nd5: the knight goes to b5", `${TWO_KNIGHTS} Nc3 Bc5`, "Nb5"),
  near("e5: nothing is attacked", `${BC4} Be7 d4 exd4`, "e5"),
  near("e5: a bishop is attacked", `${BC4} Bd6 d4 exd4`, "e5"),
  near("e5: the pawn takes, from d4", `${TWO_KNIGHTS} d4 d6`, "dxe5"),
  near("e5: the pawn takes on d5", `${TWO_KNIGHTS} d3 d5`, "exd5"),
  near("f7: a pawn on d5 in between", `${TWO_KNIGHTS} O-O d5`, "Ng5"),
  near("f7: a bishop on e6 in between", `${BC4} d6 d3 Be6`, "Ng5"),
  near("f7: the same, with Qb3", `${BC4} d6 c3 Be6`, "Qb3"),
  near("f7: a knight on c4, in front of b3", `${TWO_KNIGHTS} Bb3 Na5 h3 Nc4`, "Ng5"),
  near("f7: the bishop is on b5", `${TWO_KNIGHTS} Bb5 a6`, "Ng5"),
  near("f7: the bishop is on d5", `${BC4} h6 Bd5 a5`, "Ng5"),
  near("f7: the pawn has left f7", `${BC4} f6`, "Ng5"),
  near("f7: the knight goes to h4", TWO_KNIGHTS, "Nh4"),
  near("f7: the queen goes to e2", TWO_KNIGHTS, "Qe2"),
  nearBlack("break: the pawn takes on e5", `${PIRC} f4 Bg7 e5`, "dxe5"),
  nearBlack("break: the pawn takes on c5", `${CASTLED} c5 dxc5`, "dxc5"),
  nearBlack("break: the pawn goes to d5", CASTLED, "d5"),
  nearBlack("break: the pawn goes to e6", CASTLED, "e6"),
  nearBlack("ng4: no pawn on e5", "e4 d6 d4 Nf6 Nc3", "Ng4"),
  nearBlack("ng4: the pawn on e5 is black", "e4 d6 d4 Nf6 Nc3 e5 Nf3", "Ng4"),
  nearBlack("ng4: a knight on e5", "e4 d6 Nf3 Nf6 e5 dxe5 Nxe5", "Ng4"),
  nearBlack("ng4: the knight comes from h6", "e4 d6 d4 Nh6 e5", "Ng4"),
  nearBlack("ng4: the bishop goes there", "e4 d6 d4 Nf6 e5 dxe5 dxe5 Qxd1+ Kxd1", "Bg4+"),
  nearBlack("nfd7: the knight isn't attacked", "e4 d6 d4 Nf6 Nc3", "Nfd7"),
  nearBlack("nfd7: a pawn on g5 attacks it", "e4 d6 d4 Nf6 g4 g6 g5", "Nfd7"),
  nearBlack("nfd7: the other knight goes there", `${PIRC} f4 Bg7 e5`, "Nbd7"),
  nearBlack("nfd7: the knight goes to d5", "e4 d6 d4 Nf6 e5", "Nd5"),
  nearBlack("b5: unprotected, nothing attacked", `${PIRC} Nf3 Bg7 Be2`, "b5"),
  nearBlack("b5: unprotected, a queen attacked", "e4 d6 d4 Nf6 Qd3 g6 Qc4", "b5"),
  nearBlack("b5: the pawn takes", "e4 d6 d4 Nf6 Nc3 c6 a3 g6 Nb5", "cxb5"),
  nearBlack("b5: the pawn goes to b6", "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 c6 d3", "b6"),
  nearBlack("pin: ...Bg7, but not castled", "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 Bg7 d3", "Bg4"),
  nearBlack("pin: castled, but no ...Bg7", "e4 d6 Nf3 Nf6 Nc3 e5 Bc4 Be7 d3 O-O O-O", "Bg4"),
  // Nothing stands on e2 in these two.
  nearBlack("pin: no knight on f3", "e4 d6 Nc3 Nf6 Bc4 g6 d3 Bg7 Nh3 O-O O-O", "Bg4"),
  nearBlack("pin: the queen is on d2", "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 Bg7 d3 O-O Bf4 h6 Qd2", "Bg4"),
  nearBlack("pin: a knight on e2, none on f3", "e4 d6 Nc3 Nf6 Bc4 g6 d3 Bg7 Nge2 O-O O-O", "Bg4"),
  nearBlack("pin: the queen on e2", "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 Bg7 d3 O-O Qe2", "Bg4"),
  nearBlack("pin: a bishop on e2", CASTLED, "Bg4"),
  nearBlack("pin: a knight on e2", `${PINNABLE} h6 Ne2`, "Bg4"),
  nearBlack("pin: a capture", "e4 d6 Nf3 Nf6 Nc3 g6 Bc4 Bg7 d3 O-O g4", "Bxg4"),
  nearBlack("ng4: a capture", "e4 d6 d4 Nf6 g4 g6 e5", "Nxg4"),
  nearBlack("nfd7: a capture", `${PIRC} Nf3 Bg7 Bb5+ Bd7 e5 O-O Bxd7`, "Nfxd7"),
  nearBlack("pin: the bishop goes to e6", PINNABLE, "Be6"),
];

/** The case of this idea, for games in the reports. */
export function caseOf(id: IdeaId, name = ""): TrueCase {
  const found = TRUE.find((c) => c.id === id && c.name.includes(name));
  if (!found) throw new Error(`No case ${id} ${name}`);
  return found;
}

/** `coach report`, line by line. */
export const reportLines = (db: Database) => focusLines(focusReport(db));
/** `coach report --details`, line by line. */
export const detailsLines = (db: Database) =>
  focusLines(focusReport(db), clock(db), openingNotes(db));

export const oneLine = (output: readonly string[]) => output.join(" ").replace(/\s+/g, " ").trim();

/** What `coach report` says about opening ideas; [] when nothing. */
export const tipsIn = (printed: string) => printed.match(/In your \w+ games, look for/g) ?? [];

/** What `--details` prints under the table of the openings, on one line. Null without a table. */
export function underTable(output: readonly string[]): string | null {
  const at = output.findIndex((line) => line.startsWith("YOUR OPENINGS"));
  if (at === -1) return null;
  const last = output.findLastIndex((line) => /^(Italian, as White|Pirc, as Black) +\d/.test(line));
  return oneLine(output.slice(last + 1));
}
