/**
 * The two openings of spec 6.5 (M2-07), and the one early mistake counted in each: only where a
 * knight or a bishop goes, and what the move cost. Their typical ideas are in `opening-ideas.ts`.
 */

import type { Database } from "better-sqlite3";
import { opposite, parseSquare } from "chessops/util";
import { DEVELOP_MAX_MOVE, HABIT_COST_MIN, type Ply, type Square } from "../core/index.ts";
import { getPlies } from "../db/repos/plies.ts";
import { isAttacked } from "./ideas.ts";
import { loadAnalysedGame, type OwnerMove } from "./load.ts";
import { isFianchettoed, type OpeningIdea, openingIdeas } from "./opening-ideas.ts";
import { positionOf } from "./position.ts";

/** In the order the report shows them. */
export const OPENINGS = ["italian", "pirc"] as const;
export type Opening = (typeof OPENINGS)[number];

export interface GameOpening {
  opening: Opening;
  /** The owner made this opening's mistake at least once. */
  mistake: boolean;
  /** In the order played. The engine's best move was the idea. */
  missedIdeas: OpeningIdea[];
  /** In the order played. The owner's move was the idea, and cost little. */
  playedIdeas: OpeningIdea[];
}

/** Italian: Nf3 and Bc4 are both among the owner's first moves, up to this number (spec 6.5). */
const ITALIAN_BY_MOVE = 5;

/** The opening of an analysed game. Null when it is neither, or the game isn't analysed. */
export function gameOpening(db: Database, gameId: string): GameOpening | null {
  const moves = loadAnalysedGame(db, gameId)?.moves;
  const opening = moves && openingOf(getPlies(db, gameId));
  if (!opening) return null;
  const costly = (move: OwnerMove) => move.numbers.drop >= HABIT_COST_MIN;
  const isMistake = opening === "italian" ? leavesC4 : playsBg4TooSoon;
  const early = moves.slice(0, DEVELOP_MAX_MOVE);
  const mistake = early.some((move, i) => costly(move) && isMistake(early, i));
  return { opening, mistake, ...openingIdeas(opening, moves) };
}

/** Which of the two openings a whole game is, if any. */
function openingOf(plies: readonly Ply[]): Opening | null {
  const mine = plies.filter((ply) => ply.isMine);
  const start = plies.slice(0, 2).map((ply) => ply.san);
  if (start[0] !== "e4") return null;
  if (mine[0]?.side === "black") return start[1] === "d6" ? "pirc" : null;
  const first = mine.slice(0, ITALIAN_BY_MOVE);
  const italian =
    start[1] === "e5" &&
    first.some((ply) => goesTo(ply, "N", "f3")) &&
    first.some((ply) => goesTo(ply, "B", "c4"));
  return italian ? "italian" : null;
}

/**
 * Italian: the bishop on c4 moves again without capturing. Not when it was attacked, or when the
 * engine's best move was with that bishop too: then "leave it there" would be wrong.
 */
function leavesC4(moves: readonly OwnerMove[], index: number): boolean {
  const move = moves[index];
  if (!move) return false;
  const { ply, numbers } = move;
  const bishopLeaves = ply.uci.startsWith("c4") && ply.san.startsWith("B") && !captures(ply);
  return bishopLeaves && !numbers.bestUci.startsWith("c4") && !attackedOn(ply, "c4");
}

/** Whether the owner's piece on a square was attacked before a move, as the ideas define it. */
function attackedOn({ fenBefore, side }: Ply, name: Square): boolean {
  const square = parseSquare(name);
  return square !== undefined && isAttacked(positionOf(fenBefore), opposite(side), square);
}

/** Pirc: ...Bg4 while the bishop hasn't been to g7, or the owner hasn't castled, or both. */
function playsBg4TooSoon(moves: readonly OwnerMove[], index: number): boolean {
  const ply = moves[index]?.ply;
  if (!ply || !goesTo(ply, "B", "g4")) return false;
  return !isFianchettoed(moves.slice(0, index).map((move) => move.ply));
}

const captures = ({ san }: Ply) => san.includes("x");
/** As the move is written: "Bxc4" is not "Bc4". */
const goesTo = (ply: Ply, piece: "N" | "B", square: Square) =>
  ply.san.startsWith(piece) && ply.uci.slice(2, 4) === square && !captures(ply);
