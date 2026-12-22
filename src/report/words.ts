/**
 * The words both reports use for a game, a move and a clock (M1-07, M1-13), so the board page,
 * the text report and `coach analyze` (M1-17) always say the same thing. Pure functions;
 * nothing here prints.
 */

import type { TimeBucket } from "../core/index.ts";
import type { ReportGame } from "./last.ts";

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

/** When the game ended, as `YYYY-MM-DD HH:MM` in `timeZone` (default the system's). */
export function gameTime(endTime: number, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(timeZone === undefined ? {} : { timeZone }),
  }).formatToParts(endTime);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}

/** Seconds as "45 s", or whole minutes as "10 min". */
function duration(ms: number): string {
  return ms % 60_000 === 0 ? `${ms / 60_000} min` : `${ms / 1000} s`;
}

/** The time control in words: "10 min", "15 min + 10 s", or chess.com's text if unparsed. */
export function timeControlWords(game: Pick<ReportGame, "baseMs" | "incrementMs" | "timeControl">) {
  if (game.baseMs === null) return game.timeControl;
  const increment = game.incrementMs ? ` + ${game.incrementMs / 1000} s` : "";
  return `${duration(game.baseMs)}${increment}`;
}

/** The result from the owner's side: "you lost on time", "a draw by agreement". */
export function resultWords(game: Pick<ReportGame, "outcome" | "ending">): string {
  const base = game.outcome === "drawn" ? "a draw" : `you ${game.outcome}`;
  if (game.ending === null) return base;
  return game.ending === "game abandoned" ? `${base}, game abandoned` : `${base} ${game.ending}`;
}

/**
 * The game as a person recognises it: when it ended, its time class and control, the owner's
 * colour and the result. Never the opponent, ratings, the chess.com link or the internal id.
 */
export function gameLine(game: ReportGame, timeZone?: string): string {
  return `${gameTime(game.endTime, timeZone)}, ${gameSummary(game)}`;
}

/**
 * The game without when it ended: "rapid 10 min, you played White, you lost on time".
 */
export function gameSummary(game: ReportGame): string {
  const colour = game.myColor === "white" ? "White" : "Black";
  return `${game.timeClass} ${timeControlWords(game)}, you played ${colour}, ${resultWords(game)}`;
}
