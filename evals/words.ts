/**
 * The words of the example review (M2-04, M2-11): what happened, and what the coach would say (spec
 * 6.5). The rules and what is said about a move are those of `coach report`
 * (`src/report/habit-words.ts`).
 * Every other sentence is worked out from the position, except the notes, which explain a quiet
 * reply or a better move and were checked by hand.
 */

import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { makeUci, parseSquare, parseUci } from "chessops/util";
import {
  CLOCK_GOAL_SHARE,
  type Color,
  type Fen,
  HABITS,
  type Habit,
  type HabitSlip,
  type MissedIdea,
  type PieceRole,
  type San,
  type Uci,
} from "../src/core/index.ts";
import { habitRule, ideaSentence, slipSentence } from "../src/report/habit-words.ts";

export { ideaSentence, slipSentence } from "../src/report/habit-words.ts";

/** The base time the owner's answers are about: a 10-minute game. */
const BASE_MS = 600_000;

/** Every habit's rule, as `coach report` says it (spec 6.5 "Words"). */
export const RULES = Object.fromEntries(
  HABITS.map((habit) => [habit, habitRule(habit, BASE_MS * CLOCK_GOAL_SHARE)]),
) as Readonly<Record<Habit, string>>;

/**
 * What `coach report` says about one move, on top of the rule: for `look_at_reply` the overlooked
 * reply or the piece they could win, then the idea; for the other habits the idea. Null: nothing.
 */
export function sayAbout(
  habit: Habit,
  { freePiece, reply }: Pick<HabitSlip, "freePiece" | "reply">,
  idea: MissedIdea | null,
  ply: number,
): string | null {
  const move = Math.ceil(ply / 2);
  if (habit === "look_at_reply") return slipSentence({ move, freePiece, reply, idea });
  return idea && ideaSentence(idea, move);
}

/** What the reply does, where "they could take your ..." doesn't say it. By game and ply. */
const NOTES: Readonly<Record<string, string>> = {
  "missed-rook-skewer:55":
    "After your move, their bishop could give check. When your king moves away, they take the rook behind it.",
  "rapid-07:24":
    "Their pawn could then go to e5. That attacks your bishop and lets their queen attack your rook on a8.",
  "rapid-07:26":
    "Their pawn could then go to e5. That attacks your bishop and lets their queen attack your rook on a8.",
  "rapid-07:112":
    "After your move, their rook could give check on e8. When your king moves away, they take your rook behind it.",
  "rapid-08:33":
    "After your move, their knight could give check on f3. Taking it costs you your queen or breaks up the pawns in front of your king.",
  "made-up-protect":
    "After your move, their bishop could take your knight on d4. If your queen takes back, their knight takes her.",
};

/** The owner move an example is about. */
export interface Moment {
  /** `<game>:<ply>`, the key of `NOTES`. */
  key: string;
  habit: Habit;
  ply: number;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  bestSan: San;
  replyUci: Uci | null;
  replySan: San | null;
  /** Minor pieces moved earlier in the game have left their square; this one had too. */
  movedBefore: boolean;
}

export function position(fen: Fen): Chess {
  return Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
}

export function play(pos: Chess, uci: Uci): Chess {
  const move = parseUci(uci);
  if (!move || !pos.isLegal(move)) throw new Error(`Illegal move ${uci}`);
  const next = pos.clone();
  next.play(move);
  return next;
}

export function square(name: string): number {
  const value = parseSquare(name);
  if (value === undefined) throw new Error(`Bad square ${name}`);
  return value;
}

/** chessops writes castling as the king taking its rook; the arrow goes where the king lands. */
export function sanToUci(fen: Fen, san: San): Uci {
  const move = parseSan(position(fen), san);
  if (!move) throw new Error(`Illegal move ${san} in ${fen}`);
  const uci = makeUci(move);
  if (!san.startsWith("O-O")) return uci;
  return `e${uci[1]}${san.startsWith("O-O-O") ? "c" : "g"}${uci[1]}`;
}

const roleAt = (pos: Chess, name: string) => pos.board.getRole(square(name));

/** The piece `uci` captures, or null. */
function captured(pos: Chess, uci: Uci, san: San): PieceRole | null {
  return san.includes("x") ? (roleAt(pos, uci.slice(2, 4)) ?? "pawn") : null;
}

/** Whether the side to move can capture on `name`. */
function canTakeOn(pos: Chess, name: string): boolean {
  return [...pos.allDests().values()].some((dests) => dests.has(square(name)));
}

/** "After your move, they could take your knight on c3. You could take back." */
function replySentence(m: Moment): string {
  const note = NOTES[m.key];
  if (note) return note;
  const { replyUci, replySan } = m;
  if (!replyUci || !replySan) throw new Error(`${m.key} needs a note`);
  const before = position(m.fenBefore);
  const after = play(before, m.uci);
  const taken = captured(after, replyUci, replySan);
  const target = replyUci.slice(2, 4);
  const piece = roleAt(after, replyUci.slice(0, 2));
  const own = captured(before, m.uci, m.san);
  const prefix = own ? `You took a ${own}. ` : "";
  if (taken) {
    const what = `${prefix}After your move, their ${piece} could take your ${taken} on ${target}`;
    if (replySan.endsWith("#")) return `${what}, and that's checkmate.`;
    const back = canTakeOn(play(after, replyUci), target) ? " You could take back." : "";
    return `${what}${replySan.endsWith("+") ? ", with check" : ""}.${back}`;
  }
  if (replySan.endsWith("#"))
    return `${prefix}After your move, their ${piece} could give checkmate on ${target}.`;
  if (replySan.endsWith("+"))
    return `${prefix}After your move, their ${piece} could give check on ${target}.`;
  throw new Error(`${m.key} has a quiet reply, so it needs a note`);
}

const HOME: Readonly<Record<Color, readonly [string, PieceRole][]>> = {
  white: [
    ["b1", "knight"],
    ["g1", "knight"],
    ["c1", "bishop"],
    ["f1", "bishop"],
  ],
  black: [
    ["b8", "knight"],
    ["g8", "knight"],
    ["c8", "bishop"],
    ["f8", "bishop"],
  ],
};

/** "The knight on b1 and the bishop on c1 were still at home." */
function stillAtHome(pos: Chess, color: Color): string {
  const home = HOME[color]
    .filter(([name, role]) => {
      const piece = pos.board.get(square(name));
      return piece?.role === role && piece.color === color;
    })
    .map(([name, role]) => `${role} on ${name}`);
  const list =
    home.length > 1 ? `${home.slice(0, -1).join(", the ")} and the ${home.at(-1)}` : home[0];
  return `The ${list} ${home.length > 1 ? "were" : "was"} still at home.`;
}

function developSentence(m: Moment): string {
  const pos = position(m.fenBefore);
  const from = m.uci.slice(0, 2);
  const role = roleAt(pos, from);
  const attacked =
    m.movedBefore &&
    pos.kingAttackers(square(from), opposite(m.color), pos.board.occupied).nonEmpty();
  const what = m.movedBefore
    ? `You moved the same ${role} again.${attacked ? " It was under attack." : ""}`
    : `You moved a ${role}.`;
  const note = m.key.startsWith("rapid-07") ? ` ${NOTES[m.key]}` : "";
  const castling = m.bestSan.startsWith("O-O") ? " You hadn't castled yet." : "";
  return `${what} ${stillAtHome(pos, m.color)}${castling}${note}`;
}

const opposite = (color: Color): Color => (color === "white" ? "black" : "white");

/** One plain line on what happened. */
export function whatHappened(m: Moment): string {
  switch (m.habit) {
    case "look_at_reply":
      return replySentence(m);
    case "develop_first":
      return developSentence(m);
    case "careful_when_winning":
    case "keep_time":
      throw new Error(`No example of ${m.habit} in this set`);
  }
}
