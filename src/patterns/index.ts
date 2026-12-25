/**
 * Habits (spec 6.5): one game against the four habits, how often each slips, the focus, and the
 * idea behind the better move. Also the two openings of the opening notes.
 */

export {
  type FocusOptions,
  habitSummaries,
  type SummaryOptions,
  topIdea,
  updateFocus,
} from "./focus.ts";
export { gameHabits } from "./habits.ts";
export { missedIdea, slipIdea } from "./ideas.ts";
export { type GameOpening, gameOpening, OPENINGS, type Opening } from "./openings.ts";
