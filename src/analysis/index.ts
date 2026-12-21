/** The analysis lane's entry point (spec 6.1): the eval pipeline and win-percentage maths. */

export {
  type AnalysisCounts,
  type AnalysisEvent,
  type AnalysisSettings,
  type AnalyzeOptions,
  analysisSettings,
  analyzeGames,
  type Evaluator,
  toEval,
} from "./pipeline.ts";
export { sanOf } from "./san.ts";
export { type MoveNumbers, moveNumbers, needsPass2, type Score, winPercent } from "./win.ts";
