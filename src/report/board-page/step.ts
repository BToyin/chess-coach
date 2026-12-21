/**
 * Stepping through the board page (M1-13 AC4): a pure function from the page's state and an
 * action to the next state. The page's script calls this very function: `render.ts` inlines
 * its source, so the page and the tests run the same code. It must stay self-contained (no
 * imports, no helpers outside it) and use only erasable type annotations: Node strips them, so
 * the function's source is plain JavaScript.
 */

/** The two views of a blunder: the move played and its punishment, or the better move. */
export type View = "allowed" | "better";

export interface PageState {
  /** Which blunder is shown, from 0. */
  blunder: number;
  view: View;
  /** Which position of the line: 0 is before the move, n is after the line's nth move. */
  step: number;
}

export type PageAction =
  | { type: "previous" }
  | { type: "next" }
  /** Go to the position after move `step` of the line (0: the start). */
  | { type: "goto"; step: number }
  /** Switch view; the new view starts from its first position. */
  | { type: "view"; view: View }
  /** Show another blunder, from the start of its first view. */
  | { type: "blunder"; blunder: number };

/** How many positions each view of a blunder has (its moves plus one). */
export interface LineLengths {
  allowed: number;
  better: number;
}

export type StepFunction = (
  state: PageState,
  action: PageAction,
  lengths: readonly LineLengths[],
) => PageState;

/** The next state; out-of-range moves stay at the nearest end. */
export const step: StepFunction = function step(state, action, lengths) {
  const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
  const lastStep = (blunder: number, view: View) => {
    const line = lengths[blunder];
    return line ? Math.max(line[view] - 1, 0) : 0;
  };
  const at = (value: number) => clamp(value, 0, lastStep(state.blunder, state.view));
  switch (action.type) {
    case "previous":
      return { ...state, step: at(state.step - 1) };
    case "next":
      return { ...state, step: at(state.step + 1) };
    case "goto":
      return { ...state, step: at(action.step) };
    case "view":
      return { ...state, view: action.view, step: 0 };
    case "blunder":
      return {
        blunder: clamp(action.blunder, 0, Math.max(lengths.length - 1, 0)),
        view: "allowed",
        step: 0,
      };
    default:
      return state;
  }
};
