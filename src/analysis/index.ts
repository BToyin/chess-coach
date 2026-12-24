/**
 * The analysis lane's entry point (spec 6.1, 6.2, 6.4): the eval pipeline, win-percentage maths,
 * blunder detection and context tags.
 */

export { blunderRecord } from "./blunder.ts";
export { type ContextSettings, contextSettings, contextTags } from "./context.ts";
export { detectBlunder, detectOptions } from "./detect.ts";
export {
  type AnalysisCounts,
  type AnalysisEvent,
  type AnalysisSettings,
  type AnalyzeOptions,
  analysisSettings,
  analyzeGames,
  type DetectionSettings,
  detectionSettings,
  type Evaluator,
  type FoundBlunder,
  toEval,
} from "./pipeline.ts";
export { sanOf } from "./san.ts";
export { see } from "./see.ts";
export { type MoveNumbers, moveNumbers, needsPass2, type Score, winPercent } from "./win.ts";
