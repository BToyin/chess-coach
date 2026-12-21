/**
 * The stored blunder (spec 5, 6.4; M1-06 AC7). Until the classifier exists (M2-03), every
 * blunder is `unclassified` under `CLASSIFIER_VERSION`, with no attacked piece or attacker in
 * its facts and no theme reminder.
 */

import {
  CLASSIFIER_VERSION,
  type ContextTags,
  type Facts,
  type MoveEval,
  type Ply,
} from "../core/index.ts";
import type { NewBlunder } from "../db/repos/blunders.ts";

/** The `blunders` row for an owner move found by `detectBlunder`, with its context tags. */
export function blunderRecord(ply: Ply, numbers: MoveEval, tags: ContextTags): NewBlunder {
  const facts: Facts = {
    pattern: "unclassified",
    subPattern: null,
    phase: tags.phase,
    move: {
      san: ply.san,
      from: ply.uci.slice(0, 2),
      to: ply.uci.slice(2, 4),
      piece: tags.pieceMoved,
    },
    bestSan: numbers.bestSan,
    refutationSan: tags.refutationSan,
    materialLost: tags.materialLost,
    attacked: null,
    attacker: null,
    winBefore: numbers.winBefore,
    winAfter: numbers.winAfter,
    clockMs: tags.clockMs,
    timeBucket: tags.timeBucket,
    timeSpentMs: tags.timeSpentMs,
    fastMove: tags.fastMove,
    themeReminder: "",
  };
  return {
    gameId: ply.gameId,
    ply: ply.ply,
    drop: numbers.drop,
    pattern: "unclassified",
    subPattern: null,
    secondaryPatterns: [],
    phase: tags.phase,
    pieceMoved: tags.pieceMoved,
    pieceLost: tags.pieceLost,
    materialLost: tags.materialLost,
    clockMs: tags.clockMs,
    timeSpentMs: tags.timeSpentMs,
    timeBucket: tags.timeBucket,
    fastMove: tags.fastMove,
    facts,
    classifierVersion: CLASSIFIER_VERSION,
  };
}
