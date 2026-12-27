/**
 * The data behind `coach report --board` (spec 6.5, M2-06): the slip of the focus that cost most
 * in the last games, with its board page. Uses the stored engine lines and never runs the engine.
 */

import type { Database } from "better-sqlite3";
import { fenKey } from "../chess/notation.ts";
import {
  type Focus,
  type MissedIdea,
  type PieceRole,
  REFUTATION_MAX_PLIES,
  type Thresholds,
} from "../core/index.ts";
import { gameHabits } from "../patterns/index.ts";
import { analysedGames, loadAnalysedGame, type OwnerMove } from "../patterns/load.ts";
import { type BoardPageData, examplePageData, sanLine, storedLines } from "./board.ts";
import type { BucketOf } from "./clock.ts";
import { type FocusReport, focusReport, windowSize } from "./focus.ts";
import { type ReportBlunder, type ReportGame, reportGameById } from "./last.ts";
import { type AtMove, costliestFirst, ideaAt, moveNumber } from "./last-focus.ts";

interface FocusRule {
  focus: Focus;
  /** The clock that the rule of `keep_time` asks for, as in `coach report`. */
  goalMs: number | null;
  /** The analysed games it looked at; at most `WINDOW_GAMES`. */
  windowGames: number;
}

export interface ExampleView extends FocusRule {
  kind: "example";
  game: ReportGame;
  move: number;
  freePiece: PieceRole | null;
  idea: AtMove<MissedIdea> | null;
  data: BoardPageData;
}

export type ExampleReport =
  | Exclude<FocusReport, { kind: "focus" }>
  /** The focus is about the clock, or it never went wrong in these games. */
  | (FocusRule & { kind: "no_example" })
  | ExampleView;

/** The example, or why there is none. `overrides` are the config's thresholds. */
export function exampleReport(
  db: Database,
  bucketOf: BucketOf,
  overrides: Partial<Thresholds> = {},
): ExampleReport {
  const report = focusReport(db, overrides);
  if (report.kind !== "focus") return report;
  const { focus, goalMs, windowGames } = report;
  const rule = { focus, goalMs, windowGames };
  const worst = focus.habit === "keep_time" ? undefined : costliestSlip(db, focus, overrides);
  if (!worst) return { kind: "no_example", ...rule };

  const { game, baseMs, move, freePiece } = worst;
  const blunder = asBlunder(db, move, bucketOf, baseMs);
  return {
    kind: "example",
    ...rule,
    game,
    move: moveNumber(move.ply.ply),
    freePiece,
    idea: ideaAt(move)[0] ?? null,
    data: examplePageData(db, game, blunder),
  };
}

/** Over the last `WINDOW_GAMES` analysed games; of slips that cost the same, the newest. */
function costliestSlip(db: Database, { habit }: Focus, overrides: Partial<Thresholds>) {
  const perGame = analysedGames(db)
    .slice(0, windowSize(overrides))
    .flatMap(({ id }) => {
      const slips = gameHabits(db, id, overrides)?.results[habit].slips ?? [];
      const played = slips.length > 0 ? loadAnalysedGame(db, id) : null;
      const game = reportGameById(db, id);
      const slipOf = (move: OwnerMove) => slips.find((slip) => slip.ply === move.ply.ply);
      const move = played?.moves.filter(slipOf).sort(costliestFirst)[0];
      if (!played || !game || !move) return [];
      return [{ game, baseMs: played.baseMs, move, freePiece: slipOf(move)?.freePiece ?? null }];
    });
  // The games are newest first, and sorting keeps that order for ties.
  return perGame.sort((a, b) => b.move.numbers.drop - a.move.numbers.drop)[0];
}

/**
 * The slip as the board page shows a blunder. A slip of `develop_first` can cost too little to be
 * a stored blunder; then the opponent's reply comes from the engine line stored for the position.
 */
function asBlunder(
  db: Database,
  { ply, numbers, blunder }: OwnerMove,
  bucketOf: BucketOf,
  baseMs: number | null,
): ReportBlunder {
  const { clockMsAfter: clockMs, fenAfter } = ply;
  const reply = storedLines(db, fenKey(fenAfter))[0] ?? [];
  return {
    ply: ply.ply,
    san: ply.san,
    fenBefore: ply.fenBefore,
    bestSan: numbers.bestSan,
    winBefore: numbers.winBefore,
    winAfter: numbers.winAfter,
    drop: numbers.drop,
    refutationSan:
      blunder?.facts.refutationSan ?? sanLine(fenAfter, reply.slice(0, REFUTATION_MAX_PLIES)),
    clockMs,
    timeBucket: clockMs === null ? "unknown" : bucketOf(clockMs, baseMs),
  };
}
