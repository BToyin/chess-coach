/**
 * The opening notes of `coach report --details` (spec 6.5, M2-07): how the owner's two openings
 * went, and whether to show the tip of each. Never part of the focus.
 */

import type { Database } from "better-sqlite3";
import { OPENING_TIP_MIN_GAMES, type Thresholds } from "../core/index.ts";
import { gameOpening, OPENINGS, type Opening } from "../patterns/index.ts";
import { analysedGames } from "../patterns/load.ts";
import { windowSize } from "./focus.ts";
import { type Outcome, reportGameById } from "./last.ts";

export interface OpeningNote {
  opening: Opening;
  games: number;
  results: Record<Outcome, number>;
  /** Its mistake happened in at least `OPENING_TIP_MIN_GAMES` of these games. */
  showTip: boolean;
}

/** Each opening played in the last `WINDOW_GAMES` analysed games, in `OPENINGS` order. */
export function openingNotes(db: Database, overrides: Partial<Thresholds> = {}): OpeningNote[] {
  const played = analysedGames(db)
    .slice(0, windowSize(overrides))
    .flatMap(({ id }) => {
      const found = gameOpening(db, id);
      const outcome = reportGameById(db, id)?.outcome;
      return found && outcome ? [{ ...found, outcome }] : [];
    });
  return OPENINGS.flatMap((opening) => {
    const games = played.filter((game) => game.opening === opening);
    if (games.length === 0) return [];
    const count = (outcome: Outcome) => games.filter((game) => game.outcome === outcome).length;
    return [
      {
        opening,
        games: games.length,
        results: { won: count("won"), drawn: count("drawn"), lost: count("lost") },
        showTip: games.filter((game) => game.mistake).length >= OPENING_TIP_MIN_GAMES,
      },
    ];
  });
}
