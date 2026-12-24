/**
 * The words of the example review (M2-04): what happened, how much it cost, and what the coach
 * would say (the rules of spec 6.5). Every sentence is worked out from the position, except the
 * notes, which explain a quiet reply or a better move and were checked by hand.
 */

import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSquare, parseUci } from "chessops/util";
import {
  BLUNDER_DROP,
  type Color,
  type Fen,
  HABIT_COST_MIN,
  type Habit,
  PIECE_VALUES,
  type PieceRole,
  type San,
  type Uci,
} from "../src/core/index.ts";
import { clockText } from "../src/report/words.ts";

/** Spec 6.5 "Words". `{goal}` is the clock goal. */
const RULES: Readonly<Record<Habit, string>> = {
  keep_time: "Have {goal} left at move 20.",
  look_at_reply:
    "Before you move, look at every check and capture they would have, even from across the board.",
  careful_when_winning: "When you're ahead, make the safe move, not the clever one.",
  develop_first:
    "Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home.",
  slow_down: "Count to three before every move.",
};

export function coachSentence(habit: Habit, goalMs: number, freePiece: PieceRole | null): string {
  const rule = RULES[habit].replace("{goal}", `${goalMs / 60_000} minutes`);
  return freePiece === null
    ? rule
    : `You left a ${freePiece} that could be taken for free. ${rule}`;
}

/** What the reply does, where "they could take your ..." doesn't say it. By game and ply. */
const NOTES: Readonly<Record<string, string>> = {
  "missed-rook-skewer:55":
    "After your move, their bishop could give check. When your king moves away, they take the rook behind it.",
  "missed-rook-skewer:67":
    "After your move, their king could step to e6. That attacks one of your bishops and lets their rook attack the other.",
  "rapid-01:5": "Your bishop came out to c4.",
  "rapid-01:17":
    "Your bishop gave check, but a pawn could block it. A check with your queen would also have attacked their bishop on b4.",
  "rapid-02:32":
    "Your knight on e4 was under attack, and you moved the other knight to attack their queen. The queen could then go to c2 and attack the e4 knight too.",
  "rapid-03:52":
    "After your move, their rook could go to d6 and attack your bishop. If the bishop moves away, they take the rook behind it.",
  "rapid-05:19": "After your move, their pawn could go to g4 and attack your knight.",
  "rapid-06:5": "Their pawn on e5 had no defender, so you could have taken it.",
  "rapid-07:24":
    "Their pawn could then go to e5. That attacks your bishop and lets their queen attack your rook on a8.",
  "rapid-07:26":
    "Their pawn could then go to e5. That attacks your bishop and lets their queen attack your rook on a8.",
  "rapid-07:100": "You attacked their rook, but it could just move away.",
  "rapid-07:112":
    "After your move, their rook could give check. When your king moves away, they take the rook behind it.",
  "rapid-08:33":
    "After your move, their knight could give check on f3. Taking it costs you your queen or breaks up the pawns in front of your king.",
  "rapid-08:35":
    "After your move, their knight could give check on f3. Taking it costs you your queen or breaks up the pawns in front of your king.",
  "rapid-09:22": "After your move, their knight could go to e4 and attack your queen.",
  "rapid-10:13":
    "You brought out a knight. Pushing your pawn to e5 would have attacked their knight on f6 and let your queen attack b7.",
};

/** Notes whose better move, not the reply, is the point: the reply arrow would only distract. */
export const NO_REPLY_ARROW: ReadonlySet<string> = new Set([
  "rapid-01:5",
  "rapid-06:5",
  "rapid-10:13",
]);

/** The owner move an example is about. */
export interface Moment {
  /** `<game>:<ply>`, the key of `NOTES`. */
  key: string;
  habit: Habit;
  color: Color;
  fenBefore: Fen;
  uci: Uci;
  san: San;
  replyUci: Uci | null;
  replySan: San | null;
  winBefore: number;
  drop: number;
  timeSpentMs: number | null;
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
  return `${what} ${stillAtHome(pos, m.color)}${note}`;
}

const opposite = (color: Color): Color => (color === "white" ? "black" : "white");

function material(pos: Chess, color: Color): number {
  let total = 0;
  for (const [, piece] of pos.board) if (piece.color === color) total += PIECE_VALUES[piece.role];
  return total;
}

/** "in less than 2 seconds". */
function quickly(ms: number): string {
  const seconds = Math.floor(ms / 1000) + 1;
  return seconds === 1 ? "in less than a second" : `in less than ${seconds} seconds`;
}

/** One plain line on what happened. */
export function whatHappened(m: Moment): string {
  switch (m.habit) {
    case "look_at_reply":
      return replySentence(m);
    case "careful_when_winning": {
      const pos = position(m.fenBefore);
      const ahead = material(pos, m.color) > material(pos, opposite(m.color));
      const lead = ahead ? "You were ahead." : "You had the better position.";
      return `${lead} ${replySentence(m)}`;
    }
    case "develop_first":
      return developSentence(m);
    case "slow_down":
      return `You played this ${quickly(m.timeSpentMs ?? 0)}. ${replySentence(m)}`;
    case "keep_time":
      throw new Error("keep_time is about the clock: use clockSentence");
  }
}

/** The clocks of a `keep_time` example in words. */
export function clockSentence(c: {
  goalMs: number;
  move: number;
  thenMs: number;
  lowestMs: number;
}): string {
  const then = `At move 20 you had ${clockText(c.goalMs)} left. By move ${c.move} you were down to ${clockText(c.thenMs)}.`;
  return c.lowestMs < c.thenMs ? `${then} Your lowest was ${clockText(c.lowestMs)}.` : then;
}

/** Below this win chance the owner was already losing, so a small cost needs that context. */
const LOSING_MAX = 20;

/** How much the move cost, in words: under 5 points, under 15 (a blunder), or more. */
export function costWords({ winBefore, drop }: Pick<Moment, "winBefore" | "drop">): string {
  const cost = drop < HABIT_COST_MIN ? "Nothing much" : drop < BLUNDER_DROP ? "A little" : "A lot";
  return winBefore < LOSING_MAX ? `${cost}, because you were already losing` : cost;
}
