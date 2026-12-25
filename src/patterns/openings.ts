/**
 * The two openings of spec 6.5 (M2-07), and the one early mistake counted in each. No opening
 * theory: only where a knight or a bishop goes, and what the move cost.
 */

import type { Database } from "better-sqlite3";
import { DEVELOP_MAX_MOVE, HABIT_COST_MIN, type Ply, type Square } from "../core/index.ts";
import { getPlies } from "../db/repos/plies.ts";
import { isCastling } from "./develop.ts";
import { loadAnalysedGame, type OwnerMove } from "./load.ts";

/** In the order the report shows them. */
export const OPENINGS = ["italian", "pirc"] as const;
export type Opening = (typeof OPENINGS)[number];

export interface GameOpening {
  opening: Opening;
  /** The owner made this opening's mistake at least once. */
  mistake: boolean;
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
  const plies = early.map((move) => move.ply);
  return { opening, mistake: early.some((move, i) => costly(move) && isMistake(plies, i)) };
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

/** Italian: the bishop on c4 moves again without capturing. */
function leavesC4(plies: readonly Ply[], index: number): boolean {
  const ply = plies[index];
  return ply?.uci.startsWith("c4") === true && ply.san.startsWith("B") && !captures(ply);
}

/** Pirc: ...Bg4 while the bishop hasn't been to g7, or the owner hasn't castled, or both. */
function playsBg4TooSoon(plies: readonly Ply[], index: number): boolean {
  const ply = plies[index];
  if (!ply || !goesTo(ply, "B", "g4")) return false;
  const before = plies.slice(0, index);
  return !(before.some((p) => landsOn(p, "B", "g7")) && before.some((p) => isCastling(p.san)));
}

const captures = ({ san }: Ply) => san.includes("x");
const landsOn = ({ san, uci }: Ply, piece: "N" | "B", square: Square) =>
  san.startsWith(piece) && uci.slice(2, 4) === square;
/** As the move is written: "Bxc4" is not "Bc4". */
const goesTo = (ply: Ply, piece: "N" | "B", square: Square) =>
  landsOn(ply, piece, square) && !captures(ply);
