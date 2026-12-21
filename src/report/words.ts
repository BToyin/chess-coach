/**
 * The words both reports use for a move and a clock (M1-07, M1-13), so the board page and the
 * text report always say the same thing. Pure functions; nothing here prints.
 */

import type { TimeBucket } from "../core/index.ts";

const BUCKET_WORDS: Readonly<Record<Exclude<TimeBucket, "unknown">, string>> = {
  time_trouble: "time trouble",
  low: "low",
  comfortable: "comfortable",
};

/** A move as in a game score: ply 55 `Red1` is "28. Red1", ply 56 `Ba4+` is "28... Ba4+". */
export function moveLabel(ply: number, san: string): string {
  return ply % 2 === 1 ? `${(ply + 1) / 2}. ${san}` : `${ply / 2}... ${san}`;
}

/** A clock as h:mm:ss or m:ss, whole seconds rounded down. */
export function clockText(ms: number): string {
  const total = Math.floor(ms / 1000);
  const s = String(total % 60).padStart(2, "0");
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** The owner's clock after the move and its time bucket, or "clock unknown". */
export function clockWords(blunder: { clockMs: number | null; timeBucket: TimeBucket }): string {
  if (blunder.clockMs === null || blunder.timeBucket === "unknown") return "clock unknown";
  return `${clockText(blunder.clockMs)} left (${BUCKET_WORDS[blunder.timeBucket]})`;
}

/** A winning chance as a whole percentage: "93%". */
export function percent(win: number): string {
  return `${Math.round(win)}%`;
}
