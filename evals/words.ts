/**
 * The words of the example review (M2-04): what happened, and what the coach would say (spec 6.5).
 * Every sentence is worked out from the position, except the notes, which explain a quiet reply or
 * a better move and were checked by hand.
 */

import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSquare, parseUci } from "chessops/util";
import {
  CLOCK_GOAL_MOVE,
  CLOCK_GOAL_SHARE,
  type Color,
  type Fen,
  type Habit,
  type Idea,
  type MissedIdea,
  type PieceRole,
  type San,
  type Uci,
} from "../src/core/index.ts";

/** Spec 6.5 "Words", for a 10-minute game. */
export const RULES: Readonly<Record<Habit, string>> = {
  keep_time: `Have ${10 * CLOCK_GOAL_SHARE} minutes left at move ${CLOCK_GOAL_MOVE}.`,
  look_at_reply:
    "Before you move, look at every check and capture they would have, even from across the board.",
  careful_when_winning:
    "When you're ahead in pieces, first check if one of yours is attacked. Move it away or protect it. If none is, offer a trade.",
  develop_first:
    "Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home.",
};

/** Spec 6.5, "Said about one move". */
const IDEA_SENTENCES: Readonly<Record<Idea, string>> = {
  mate: "You had checkmate.",
  win_piece: "You could win a {piece}.",
  move_away: "Your {piece} was attacked. The better move took it out of danger.",
  protect: "Your {piece} was attacked. The better move protected it.",
  stop_check: "They had a dangerous check coming. The better move stopped it.",
  trade: "You were ahead. The better move offered a trade.",
  attack: "The better move attacked their {piece}.",
  develop: "The better move brought out a {piece}.",
};

/** "At move 12 your bishop was attacked. ...", as in the example of spec 6.5, `--last`. */
export function ideaSentence({ idea, piece }: MissedIdea, move: number): string {
  const text =
    idea === "develop" && piece === null ? "The better move castled." : IDEA_SENTENCES[idea];
  if (text.includes("{piece}") && piece === null) throw new Error(`${idea} needs a piece`);
  const said = text.replace("{piece}", piece ?? "");
  return `At move ${move} ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
}

/** What the reply does, where "they could take your ..." doesn't say it. By game and ply. */
const NOTES: Readonly<Record<string, string>> = {
  "missed-rook-skewer:55":
    "After your move, their bishop could give check. When your king moves away, they take the rook behind it.",
  "rapid-03:52":
    "After your move, their rook could go to d6 and attack your bishop. If the bishop moves away, they take the rook behind it.",
  "rapid-07:24":
    "Their pawn could then go to e5. That attacks your bishop and lets their queen attack your rook on a8.",
  "rapid-08:33":
    "After your move, their knight could give check on f3. Taking it costs you your queen or breaks up the pawns in front of your king.",
  "rapid-08:35":
    "After your move, their knight could give check on f3. Taking it costs you your queen or breaks up the pawns in front of your king.",
  "made-up-protect":
    "After your move, their bishop could take your knight on d4. If your queen takes back, their knight takes her.",
  "made-up-win-piece":
    "After your move, their knight could take your pawn on f7. There it attacks both your queen and your rook.",
  "made-up-trade-rooks":
    "After your move, their rook could give check on d1. Your knight can only get in the way, and then they take it with checkmate.",
  "made-up-trade-queens":
    "You were in check. After your move, their queen could give check again on f4 and then take your bishop on b4.",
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
export function whatHappened(m: Moment, idea: Idea | null): string {
  switch (m.habit) {
    case "look_at_reply":
      return replySentence(m);
    case "careful_when_winning":
      // The sentence about a trade says it already.
      return idea === "trade" ? replySentence(m) : `You were ahead. ${replySentence(m)}`;
    case "develop_first":
      return developSentence(m);
    case "keep_time":
      throw new Error("keep_time is about the clock, so it has no position to show");
  }
}
