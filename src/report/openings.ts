/**
 * What the reports say about the owner's two openings (spec 6.5): how they went and whether to show
 * the tip of each (M2-07), and the typical ideas missed and played (M2-13). Never part of the focus.
 */

import type { Database } from "better-sqlite3";
import { OPENING_TIP_MIN_GAMES, type San, type Thresholds } from "../core/index.ts";
import {
  gameOpening,
  OPENING_IDEAS,
  OPENINGS,
  type Opening,
  type OpeningIdea,
} from "../patterns/index.ts";
import { analysedGames, loadAnalysedGame, windowSize } from "../patterns/load.ts";
import { type Outcome, reportGameById } from "./last.ts";

/** One typical idea, as the reports speak about it. Two games can have two versions of the same idea. */
export interface IdeaNote extends Pick<OpeningIdea, "id" | "target"> {
  /** The owner's move number. */
  move: number;
  /** Only the piece and where it goes: "Nd5" for "Ncd5", "Ng5" for "Ng5+". */
  san: San;
  /** It is `d4`, and the owner still had the right to castle, on either side. */
  canStillCastle: boolean;
}

/** The ideas of one game. The first of each list is the one that the reports name. */
interface GameIdeas {
  opening: Opening;
  /** This opening's mistake was made (M2-07). */
  mistake: boolean;
  /** The costliest first; ties: the first one played. */
  missed: IdeaNote[];
  /** The last one played first. */
  played: IdeaNote[];
}

/** In how many games an idea came up, and its version in most of them; ties: the newest game's. */
interface IdeaCount {
  games: number;
  note: IdeaNote;
}

/** One idea of an opening, over several games. */
export interface IdeaGames {
  missed: IdeaCount | null;
  played: IdeaCount | null;
}

export interface OpeningNote {
  opening: Opening;
  games: number;
  results: Record<Outcome, number>;
  /** Its mistake happened in at least `OPENING_TIP_MIN_GAMES` of these games. */
  showTip: boolean;
  /** The ideas missed or played at least once, in `OPENING_IDEAS` order. */
  ideas: IdeaGames[];
}

/** An idea to look for, or that was missed or played, in one of the openings. */
export interface OpeningIdeaNote {
  opening: Opening;
  idea: IdeaNote;
}

/** What `coach report --last` says about the opening. */
export interface LastOpening extends OpeningIdeaNote {
  /** False: none was missed, and this is the last one played. */
  missed: boolean;
}

/** Each opening played in the last `WINDOW_GAMES` analysed games, in `OPENINGS` order. */
export function openingNotes(db: Database, overrides: Partial<Thresholds> = {}): OpeningNote[] {
  const played = analysedGames(db)
    .slice(0, windowSize(overrides))
    .flatMap(({ id }) => {
      const found = gameIdeas(db, id);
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
        ideas: OPENING_IDEAS[opening].flatMap((id) => {
          const inGames = (kind: "missed" | "played") =>
            countOf(games.flatMap((game) => game[kind].find((idea) => idea.id === id) ?? []));
          const idea = { missed: inGames("missed"), played: inGames("played") };
          return idea.missed || idea.played ? [idea] : [];
        }),
      },
    ];
  });
}

/** The idea missed in most games, if in `OPENING_TIP_MIN_GAMES`; ties: the first in the lists. */
export function ideaToLookFor(notes: readonly OpeningNote[]): OpeningIdeaNote | null {
  const [most] = notes
    .flatMap(({ opening, ideas }) =>
      ideas.flatMap(({ missed }) => (missed ? [{ opening, ...missed }] : [])),
    )
    .sort((a, b) => b.games - a.games);
  if (!most || most.games < OPENING_TIP_MIN_GAMES) return null;
  return { opening: most.opening, idea: most.note };
}

/** Null when the game has neither opening, or no idea was missed or played in it. */
export function lastOpening(db: Database, gameId: string): LastOpening | null {
  const found = gameIdeas(db, gameId);
  const idea = found?.missed[0] ?? found?.played[0];
  return found && idea ? { opening: found.opening, idea, missed: found.missed.length > 0 } : null;
}

function gameIdeas(db: Database, gameId: string): GameIdeas | null {
  const found = gameOpening(db, gameId);
  const moves = loadAnalysedGame(db, gameId)?.moves;
  if (!found || !moves) return null;
  const { opening, mistake, missedIdeas, playedIdeas } = found;
  const byPly = new Map(moves.map((move) => [move.ply.ply, move]));
  const cost = ({ ply }: OpeningIdea) => byPly.get(ply)?.numbers.drop ?? 0;
  // Only White plays d4 as an idea, so only White's rights count.
  const canCastle = (ply: number) => /[KQ]/.test(byPly.get(ply)?.ply.fenBefore.split(" ")[2] ?? "");
  const note = ({ ply, id, san, target }: OpeningIdea): IdeaNote => ({
    id,
    target,
    move: Math.ceil(ply / 2),
    san: `${/^[A-Z]/.exec(san) ?? ""}${/[a-h][1-8](?=[+#]?$)/.exec(san) ?? ""}`,
    canStillCastle: id === "d4" && canCastle(ply),
  });
  return {
    opening,
    mistake,
    missed: missedIdeas.toSorted((a, b) => cost(b) - cost(a)).map(note),
    played: playedIdeas.toReversed().map(note),
  };
}

/** `notes`: one for each game, the newest game's first. */
function countOf(notes: readonly IdeaNote[]): IdeaCount | null {
  const version = ({ san, target, canStillCastle }: IdeaNote) =>
    [san, target, canStillCastle].join();
  const inGames = (note: IdeaNote) => notes.filter((n) => version(n) === version(note)).length;
  const [note] = notes.toSorted((a, b) => inGames(b) - inGames(a));
  return note ? { games: notes.length, note } : null;
}
