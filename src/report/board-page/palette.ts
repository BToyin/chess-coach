/**
 * The board page's colours (M1-13 AC10). Every colour the page uses comes from here, and
 * `TEXT_PAIRS` lists each text colour with each background it is drawn on, so a test can check
 * that every pair meets the WCAG AA contrast ratio.
 */

export const PALETTE = {
  /** Page background and the cards on it. */
  page: "#f4f1ea",
  surface: "#ffffff",
  border: "#d6d0c4",
  /** Body text and secondary text. */
  text: "#1d2025",
  muted: "#535a63",
  /** "What your move allowed": headings, tab, caption border; tint behind its caption. */
  allowed: "#b42318",
  allowedTint: "#fdecea",
  /** "The better move": the same roles in green. */
  better: "#16703a",
  betterTint: "#e6f3ea",
  /** Text on a filled accent button. */
  onAccent: "#ffffff",
  /** Keyboard focus ring. */
  focus: "#1f4fd1",
  /** Board squares (the Lichess brown board), last-move and check highlights. */
  lightSquare: "#f0d9b5",
  darkSquare: "#b58863",
  lastMove: "#e8d630",
  check: "#e5281f",
  /** Arrows, by `ArrowKind`. */
  arrowPlayed: "#d4202c",
  arrowBest: "#168a3e",
  arrowOpponent: "#f08a00",
  arrowReply: "#2563d9",
  /** A thin dark edge that keeps arrows visible on both square colours. */
  arrowEdge: "#000000",
  /** The win % bars. */
  barBefore: "#5b6470",
  barTrack: "#e7e2d8",
} as const;

export type PaletteName = keyof typeof PALETTE;

/** A text colour and a background it is drawn on. Large text needs 3:1, other text 4.5:1. */
export interface TextPair {
  text: PaletteName;
  background: PaletteName;
  large: boolean;
}

/** Every text-on-background combination the page uses. */
export const TEXT_PAIRS: readonly TextPair[] = [
  { text: "text", background: "page", large: false },
  { text: "text", background: "surface", large: false },
  { text: "muted", background: "page", large: false },
  { text: "muted", background: "surface", large: false },
  { text: "text", background: "allowedTint", large: false },
  { text: "text", background: "betterTint", large: false },
  { text: "allowed", background: "surface", large: false },
  { text: "allowed", background: "allowedTint", large: false },
  { text: "better", background: "surface", large: false },
  { text: "better", background: "betterTint", large: false },
  { text: "onAccent", background: "allowed", large: false },
  { text: "onAccent", background: "better", large: false },
  { text: "text", background: "barTrack", large: false },
];

/** Relative luminance of a `#rrggbb` colour (WCAG 2.2). */
export function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** The WCAG contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG 2.2 level AA minimum contrast for normal text, and for large text. */
export const WCAG_AA_TEXT = 4.5;
export const WCAG_AA_LARGE_TEXT = 3;
