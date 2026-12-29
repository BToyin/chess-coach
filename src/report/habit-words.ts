/**
 * Every sentence the coach says about habits, the focus and openings (spec 6.5), in one place: the reports
 * and the habit check (`evals/words.ts`) use the same text, so `pnpm eval:habits` notices a change
 * (M2-05 AC7). Fixed sentences for a beginner: no percentages, and no move codes but those of the
 * opening ideas. Nothing prints.
 */

import {
  CLOCK_GOAL_MOVE,
  CLOCK_LATE_MOVE,
  CLOCK_MEASURE_MOVE,
  FOCUS_GAMES,
  type Habit,
  type HabitSummary,
  type Idea,
  type MissedIdea,
  type MissedReply,
  type PieceRole,
} from "../core/index.ts";
import type { Opening, OpeningIdeaId } from "../patterns/index.ts";
import type { ClockMeasures, Rate } from "./clock.ts";
import type { ExampleView } from "./example.ts";
import type { FocusView } from "./focus.ts";
import { type Goal, ideaAfterReply, type LastFocusView, type SlipNote } from "./last-focus.ts";
import type { IdeaGames, IdeaNote, OpeningIdeaNote, OpeningNote } from "./openings.ts";
import { clockText } from "./words.ts";

interface HabitWords {
  name: string;
  /** What happened in a game with a slip: "you ... in 6 of your last 20 games". */
  slipped: string;
  /** Said after "Going well: ". */
  goingWell: string;
}

const HABIT_WORDS: Readonly<Record<Habit, HabitWords>> = {
  keep_time: {
    name: "Keep time for the end.",
    slipped: "you ran very low on time",
    goingWell: "you keep some time for the end.",
  },
  look_at_reply: {
    name: "Look at their checks and captures.",
    slipped: "you overlooked their check or capture",
    goingWell: "you look at their checks and captures.",
  },
  careful_when_winning: {
    name: "Stay careful when you're winning.",
    slipped: "you blundered when you were ahead in pieces",
    goingWell: "you stay careful when you're winning.",
  },
  develop_first: {
    name: "Bring your pieces out first.",
    slipped: "an early move cost you while a knight or bishop was still at home",
    goingWell: "you bring your pieces out early.",
  },
};

export const habitName = (habit: Habit): string => HABIT_WORDS[habit].name;

/** The `keep_time` goal in words: "5 minutes". Null when no game has a clock to work it out from. */
export function goalText(goalMs: number | null): string {
  if (goalMs === null) return "half your time";
  const [count, unit] =
    goalMs < 60_000 ? [Math.round(goalMs / 1000), "second"] : [goalMs / 60_000, "minute"];
  return `${Number(count.toFixed(1))} ${unit}${count === 1 ? "" : "s"}`;
}

/** The rule for the next game. Only `keep_time` uses the goal, the clock to have left. */
export function habitRule(habit: Habit, goalMs: number | null): string {
  switch (habit) {
    case "keep_time":
      return `Have ${goalText(goalMs)} left at move ${CLOCK_GOAL_MOVE}.`;
    case "look_at_reply":
      return "Before you move, look at every check and capture they would have, even from across the board.";
    case "careful_when_winning":
      return "When you're ahead in pieces, first check if one of yours is attacked. Move it away or protect it. If none is, offer a trade.";
    case "develop_first":
      return "Before you push a pawn or move the same piece again, ask if a knight or bishop is still at home. If so, bring it out or castle.";
  }
}

interface IdeaWords {
  /** Said about one move; `{piece}` is the piece the idea is about. */
  move: string;
  /** Said about a pattern, after "What you miss most: ". */
  pattern: string;
}

const IDEA_WORDS: Readonly<Record<Idea, IdeaWords>> = {
  mate: { move: "You had checkmate.", pattern: "look for checkmate first" },
  stop_mate: {
    move: "They were threatening checkmate. The better move stopped it.",
    pattern: "check if they threaten checkmate, and stop it",
  },
  win_piece: {
    move: "You could win a {piece}.",
    pattern: "see if you can take something safely",
  },
  move_away: {
    move: "Your {piece} was attacked. The better move took it out of danger.",
    pattern: "move an attacked piece out of danger",
  },
  protect: {
    move: "Your {piece} was attacked. The better move protected it.",
    pattern: "protect a piece or pawn that is attacked",
  },
  stop_check: {
    move: "They had a dangerous check coming. The better move stopped it.",
    pattern: "ask what check they could give next, and stop it",
  },
  trade: {
    move: "You were ahead. The better move was to trade pieces.",
    pattern: "when you're ahead, offer a trade",
  },
  attack: {
    move: "The better move attacked their {piece}.",
    pattern: "look for a move that attacks one of their pieces",
  },
  develop: {
    move: "The better move brought out a {piece}.",
    pattern: "bring out a knight or bishop, or castle",
  },
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const upperFirst = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

function ideaText({ idea, piece }: MissedIdea): string {
  const text =
    idea === "develop" && piece === null ? "The better move was to castle." : IDEA_WORDS[idea].move;
  if (text.includes("{piece}") && piece === null) throw new Error(`${idea} needs a piece`);
  return text.replace("{piece}", piece ?? "");
}

/** The idea behind one better move: "At move 12 your bishop was attacked. ..." */
export const ideaSentence = (idea: MissedIdea, move: number): string =>
  `At move ${move} ${lowerFirst(ideaText(idea))}`;

/** A piece they could win. `gives` is what it costs them. */
export function freePieceSentence(
  piece: PieceRole,
  move: number,
  gives: MissedReply["gives"] = "nothing",
): string {
  const left = `At move ${move} you left a ${piece}`;
  if (gives === "nothing") return `${left} that could be taken for free.`;
  return `${left} they could win${gives ? ` for a ${gives}` : ""}.`;
}

/** The overlooked reply of one slip; null when it can't be named. */
function replySentence({ move, freePiece, reply }: SlipNote): string | null {
  if (!reply) return null;
  const { kind, piece, takes, gives, costs } = reply;
  if (kind === "checkmate") return `At move ${move} you allowed checkmate by their ${piece}.`;
  if (freePiece) return freePieceSentence(freePiece, move, gives);
  if (kind === "check") {
    const cost = costs ? ` It could cost you your ${costs}.` : "";
    return `At move ${move} you missed their ${piece} check.${cost}`;
  }
  return `At move ${move} you missed that their ${piece} could take your ${takes}.`;
}

/** The idea that a named reply was already threatened. */
const THREATENED = { checkmate: "stop_mate", check: "stop_check", capture: null } as const;

/** The idea of a slip, right after a sentence about that move alone. Null: nothing to say. */
function ideaFollowing(slip: SlipNote): string | null {
  const idea = ideaAfterReply(slip);
  if (idea && slip.reply && idea.idea === THREATENED[slip.reply.kind])
    // The piece that the check costs may not have been in danger before.
    return slip.reply.costs
      ? "The better move stopped that check."
      : "They were already threatening it. The better move stopped it.";
  return idea && ideaText(idea);
}

/** The idea of a slip with its move number: "At move 12 your bishop was attacked. ..." */
const ownIdea = ({ idea, move }: SlipNote): string | null => idea && ideaSentence(idea, move);

const sentences = (...parts: (string | null)[]): string | null =>
  parts.filter((part) => part !== null).join(" ") || null;

/**
 * All that is said about one slip: the reply or the piece they could win, then the idea. Null when
 * there is nothing. `coach report --board` prints this, and `--last` when the game has one slip.
 */
export function slipSentence(slip: SlipNote): string | null {
  const reply = replySentence(slip);
  if (reply) return sentences(reply, ideaFollowing(slip));
  return ownIdea(slip);
}

// ── `coach report` ──────────────────────────────────────────────────────────

export const NOT_ANALYSED =
  'Your games are not analysed yet. Run "coach analyze", then this report again.';
/** None was picked yet, or the stored one is a habit the coach no longer uses (M2-05 AC9). */
export const NO_FOCUS = 'You have no focus right now. Run "coach analyze" to get one.';

export function focusHeading({ focus }: FocusView): string {
  return focus.reason === "too_few_games"
    ? "YOUR FOCUS FOR NOW"
    : `YOUR FOCUS FOR ${FOCUS_GAMES} GAMES`;
}

export function focusName({ focus, again }: FocusView): string {
  return `${habitName(focus.habit)}${again ? " (The same as last time.)" : ""}`;
}

/** A rule on its own line: "In your next game: have 5 minutes left at move 20." */
export const ruleLine = (habit: Habit, goalMs: number | null): string =>
  `In your next game: ${lowerFirst(habitRule(habit, goalMs))}`;

export const nextGameLine = ({ focus, goalMs }: Pick<FocusView, "focus" | "goalMs">): string =>
  ruleLine(focus.habit, goalMs);

/** "you ran very low on time in 6 of your last 20 games, and you didn't win 5 of them." */
function slipCounts(
  habit: Habit,
  { slipGames, slipNotWon }: Pick<HabitSummary, "slipGames" | "slipNotWon">,
  windowGames: number,
): string {
  const notWon = slipGames === 1 ? "it" : `${slipNotWon} of them`;
  const rest = slipNotWon === 0 ? "" : `, and you didn't win ${notWon}`;
  return `${HABIT_WORDS[habit].slipped} in ${slipGames} of your last ${windowGames} games${rest}.`;
}

export function whyLine({ focus, reasonHolds, summary, windowGames }: FocusView): string {
  switch (focus.reason) {
    case "too_few_games":
      return reasonHolds
        ? "Why: there are too few games to tell yet, and this is the best place to start."
        : "Why: when this focus was picked, there were too few games to tell, and this was the best place to start.";
    case "nothing_stands_out":
      return reasonHolds
        ? `Why: nothing stands out in your last ${windowGames} games, and this habit helps in every game.`
        : `Why: when this focus was picked, nothing stood out in your last ${focus.windowGames} games, and this habit helps in every game.`;
    case "first":
      if (summary.games === 0) return "Why: running out of time is a common way to lose.";
      if (summary.slipGames === 0)
        return "Why: you haven't run very low on time lately, but good moves at the end of a game need time.";
      return `Why: ${slipCounts(focus.habit, summary, windowGames)}`;
    case "evidence":
      // Every game that led to the pick can have left the window since.
      return summary.slipGames === 0
        ? `Why: when this focus was picked, ${slipCounts(focus.habit, focus, focus.windowGames)}`
        : `Why: ${slipCounts(focus.habit, summary, windowGames)}`;
  }
}

/** Whether `whyLine` gives today's count, so that the line after it can say only the older one. */
const whyHasCount = ({ focus, summary }: FocusView) =>
  (focus.reason === "first" || focus.reason === "evidence") && summary.slipGames > 0;

const CHANGE_WORDS = {
  better: "That's better.",
  worse: "That's worse.",
  same: "About the same.",
} as const;

/** Better or worse than the games before; null when they can't be compared. */
export function trendLine(view: FocusView): string | null {
  const { trend, summary, windowGames, focus } = view;
  if (trend.kind !== "compared") return null;
  const change = CHANGE_WORDS[trend.change];
  if (whyHasCount(view)) return `The ${windowGames} games before: ${trend.before}. ${change}`;
  return `Before and now: ${HABIT_WORDS[focus.habit].slipped} in ${trend.before} of the ${windowGames} games before, and in ${summary.slipGames} of your last ${windowGames}. ${change}`;
}

export function missedMostLine({ idea }: FocusView): string | null {
  return idea && `What you miss most: ${IDEA_WORDS[idea.idea].pattern} (${idea.count} times).`;
}

export function progressLine({ focus, progress, analysedGames, minGames }: FocusView): string {
  const next = progress.over ? ' Run "coach analyze" to get your next focus.' : "";
  if (focus.reason === "too_few_games")
    // More than enough when `coach analyze` stopped before it could pick the next focus.
    return `So far: ${Math.min(analysedGames, minGames)} of the ${minGames} games the coach needs to choose a focus for you.${next}`;
  const { played, kept, unchecked } = progress;
  const checked = played > unchecked ? ` You kept to it in ${kept || "none"} of them.` : "";
  const rest = unchecked === 0 ? "" : ` ${unchecked} couldn't be checked.`;
  return `So far: ${played} of ${FOCUS_GAMES} games played.${checked}${rest}${next}`;
}

export const alsoWatchLine = ({ alsoWatch, goalMs }: FocusView): string | null =>
  alsoWatch && `Also watch: ${lowerFirst(habitRule(alsoWatch, goalMs))}`;

export const goingWellLine = ({ goingWell }: FocusView): string | null =>
  goingWell && `Going well: ${HABIT_WORDS[goingWell].goingWell}`;

// ── `coach report --details` ────────────────────────────────────────────────

/** Why there is no better-or-worse line; null when there is one. */
export function noTrendLine({ trend, windowGames }: FocusView): string | null {
  switch (trend.kind) {
    case "compared":
      return null;
    case "too_few_games":
      return `Better or worse: the coach can tell after ${trend.missing} more analysed game${trend.missing === 1 ? "" : "s"}.`;
    case "too_few_checked": {
      const { games } = trend;
      const checked =
        games === 0 ? "couldn't be checked in any" : `could be checked in only ${games}`;
      const group =
        trend.group === "last"
          ? `your last ${windowGames} games`
          : `the ${windowGames} games before your last ${windowGames}`;
      return `Better or worse: the coach can't tell, because this habit ${checked} of ${group}.`;
    }
  }
}

export const habitsHeading = ({ windowGames }: FocusView): string =>
  `ALL YOUR HABITS, LAST ${windowGames} GAMES`;

/** The column titles of the habit table. */
export const HABIT_COLUMNS = ["", "games checked", "went wrong", "of those, not won"] as const;

export const habitRow = ({ habit, games, slipGames, slipNotWon }: HabitSummary): string[] => [
  habitName(habit).replace(/\.$/, ""),
  String(games),
  String(slipGames),
  String(slipNotWon),
];

export const clockHeading = ({ windowGames }: FocusView): string =>
  `YOUR CLOCK, LAST ${windowGames} GAMES`;

export const NO_CLOCKS = "None of these games has clock times.";
export const RATES_TITLE = "Blunders in every 100 of your moves:";

const rateRow = (label: string, { moves, blunders }: Rate): string[] =>
  moves === 0
    ? [label, "-", "(no moves)"]
    : [
        label,
        String(Math.round((100 * blunders) / moves)),
        `(${blunders} in ${moves} move${moves === 1 ? "" : "s"})`,
      ];

/** Without the fast moves when no thinking time is known; `UNKNOWN_SPEED` says so. */
export function rateRows(clock: ClockMeasures): string[][] {
  const { buckets, fast, slower } = clock;
  return [
    rateRow("with plenty of time", buckets.comfortable),
    rateRow("low on time", buckets.low),
    rateRow("very low on time", buckets.time_trouble),
    ...(knowsSpeed(clock) ? [rateRow("fast moves", fast), rateRow("other moves", slower)] : []),
  ];
}

const UNKNOWN_SPEED = "Fast moves: these games don't say how long each move took.";
const knowsSpeed = ({ fast, slower }: ClockMeasures) => fast.moves + slower.moves > 0;

/** Time-trouble games, time-trouble blunders, and the clock at move `CLOCK_MEASURE_MOVE`. */
export function clockLines({ goalBaseMs, summaries }: FocusView, clock: ClockMeasures): string[] {
  const { buckets, medianShareLeft } = clock;
  const keepTime = summaries.find((s) => s.habit === "keep_time");
  const blunders = Object.values(buckets).reduce((sum, rate) => sum + rate.blunders, 0);
  return [
    ...(knowsSpeed(clock) ? [] : [UNKNOWN_SPEED]),
    `You ran very low on time in ${keepTime?.slipGames} of the ${keepTime?.games} games with clock times.`,
    `Blunders made when very low on time: ${buckets.time_trouble.blunders} of ${blunders}.`,
    medianShareLeft === null || goalBaseMs === null
      ? `No game with clock times and a known starting time reached move ${CLOCK_MEASURE_MOVE}.`
      : `After move ${CLOCK_MEASURE_MOVE} you usually have ${clockText(Math.round(medianShareLeft * goalBaseMs))} left of ${clockText(goalBaseMs)}.`,
  ];
}

interface OpeningWords {
  name: string;
  side: string;
  tip: string;
}

const OPENING_WORDS: Readonly<Record<Opening, OpeningWords>> = {
  italian: {
    name: "Italian",
    side: "White",
    tip: "If nothing attacks your bishop on c4, leave it there and castle.",
  },
  pirc: {
    name: "Pirc",
    side: "Black",
    tip: "Put your bishop on g7 and castle before you play Bg4.",
  },
};

export const openingsHeading = ({ windowGames }: FocusView): string =>
  `YOUR OPENINGS, LAST ${windowGames} GAMES`;

/** The column titles of the opening table. */
export const OPENING_COLUMNS = ["", "games", "won", "drawn", "lost"] as const;

export const openingRow = ({ opening, games, results }: OpeningNote): string[] => [
  `${OPENING_WORDS[opening].name}, as ${OPENING_WORDS[opening].side}`,
  ...[games, results.won, results.drawn, results.lost].map(String),
];

/** Null until the opening's mistake has come back. */
export const openingTip = ({ opening, showTip }: OpeningNote): string | null =>
  showTip
    ? `Tip for the ${OPENING_WORDS[opening].name}: ${lowerFirst(OPENING_WORDS[opening].tip)}`
    : null;

/** What each typical idea is for, after its name and a colon; `{piece}` is the piece it attacks. */
const OPENING_IDEA_WORDS: Readonly<Record<OpeningIdeaId, string>> = {
  d4: "open the centre.",
  c3: "prepare d4, so that a pawn can take back in the centre.",
  nd5: "jump into the centre and attack their {piece}.",
  e5: "chase their knight away with the pawn.",
  f7: "aim at f7 together with your bishop.",
  break: "fight back in the centre with a pawn.",
  ng4: "attack the pawn on e5.",
  nfd7: "step back and attack the pawn on e5.",
  b5: "chase their {piece} and gain space.",
  pin: "pin the knight, which guards their centre.",
};

/** The move as a book names it: "Nd5", or "...Ng4" for Black. */
function openingMove({ opening, idea: { id, san } }: OpeningIdeaNote): string {
  // "Nd7" would be the knight from b8 to many readers.
  return `${opening === "pirc" ? "..." : ""}${id === "nfd7" ? "Nfd7" : san}`;
}

function openingIdeaText({ id, target, beforeCastling }: IdeaNote): string {
  if (id === "b5" && target === null) return "gain space on that side.";
  const text = OPENING_IDEA_WORDS[id].replace("{piece}", target ?? "piece");
  return beforeCastling ? `${text} You can do this before you castle.` : text;
}

/** "In your Italian games, look for Nd5: jump into the centre and attack their queen." */
export const openingIdeaLine = ({ openingIdea }: FocusView): string | null =>
  openingIdea &&
  `In your ${OPENING_WORDS[openingIdea.opening].name} games, look for ${openingMove(openingIdea)}: ${openingIdeaText(openingIdea.idea)}`;

export const openingIdeasTitle = ({ opening }: OpeningNote): string =>
  `Typical ideas in your ${OPENING_WORDS[opening].name} games:`;

/**
 * One idea with its numbers of games, and what it is for if it was missed: "Nd5: missed in 1 game,
 * played in 2. Jump into the centre ...". Two lines when the move missed and the one played differ.
 */
export function openingIdeaCounts(opening: Opening, { missed, played }: IdeaGames): string[] {
  const inGames = ({ games }: { games: number }) => plural(games, "game");
  const nameOf = ({ note }: { note: IdeaNote }) => openingMove({ opening, idea: note });
  const own = played && `${nameOf(played)}: played in ${inGames(played)}.`;
  if (!missed) return own ? [own] : [];
  const name = nameOf(missed);
  const same = played !== null && nameOf(played) === name;
  const also = same ? `, played in ${played.games}` : "";
  const line = `${name}: missed in ${inGames(missed)}${also}. ${upperFirst(openingIdeaText(missed.note))}`;
  return own && !same ? [line, own] : [line];
}

// ── `coach report --last` ───────────────────────────────────────────────────

/** What went wrong, after "Not this time: ". `keep_time` gives the clock instead. */
function slipsText(habit: Habit, n: number): string {
  const times = n === 1 ? "once" : `${n} times`;
  switch (habit) {
    case "keep_time":
      throw new Error("keep_time is judged by the clock");
    case "look_at_reply":
      return `you overlooked their check or capture ${times}.`;
    case "careful_when_winning":
      return `you blundered ${times} when you were ahead in pieces.`;
    case "develop_first":
      return `${plural(n, "early move")} cost you while a knight or bishop was still at home.`;
  }
}

/** Said after "You kept to your focus: ". "Found", because the coach doesn't count every mistake. */
const NO_SLIP: Readonly<Record<Exclude<Habit, "keep_time">, string>> = {
  look_at_reply: "no overlooked check or capture found.",
  careful_when_winning: "no careless move found when you were ahead in pieces.",
  develop_first: "no wasted early move found.",
};

/** Whether the goal was met, with the one number behind it. */
export function goalLine(habit: Habit, goal: Goal): string {
  switch (goal.kind) {
    case "clock":
      return `${goal.met ? "You kept to your focus" : "Not this time"}: ${clockText(goal.clockMs)} left at move ${CLOCK_GOAL_MOVE}. The goal is ${clockText(goal.goalMs)}.`;
    case "slips":
      return goal.slips === 0 && habit !== "keep_time"
        ? `You kept to your focus: ${NO_SLIP[habit]}`
        : `Not this time: ${slipsText(habit, goal.slips)}`;
    case "too_short":
      return `This game was too short to tell: it ended before your move ${CLOCK_GOAL_MOVE}.`;
    case "no_clock":
      return "The coach can't tell: this game's clock times are missing.";
    case "no_goal_clock":
      return `The coach can't tell: your clock time at move ${CLOCK_GOAL_MOVE} is missing.`;
    case "no_base":
      return "The coach can't tell: this game's starting time is unknown.";
    case "never_ahead":
      return "Nothing to check this time: you were never clearly ahead in pieces.";
  }
}

export const beforeFocusLine = ({ beforeFocus }: LastFocusView): string | null =>
  beforeFocus ? "You played this game before you got this focus." : null;

/** "a", "a and b", "a, b and c". */
const list = (items: readonly (string | number)[]): string =>
  items.length < 2 ? items.join() : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** The rule to take into the next game. */
export function takeawayLine({ keepGoing, takeaway, goalMs }: LastFocusView): string {
  const { habit, late } = takeaway;
  if (keepGoing)
    return `In your next game, keep doing this: ${lowerFirst(habitRule(habit, goalMs))}`;
  if (late) {
    const [goodUntil, rule] = late.goalMet
      ? [CLOCK_LATE_MOVE, `after move ${CLOCK_LATE_MOVE}, spend less time on each move.`]
      : [CLOCK_GOAL_MOVE, `have ${goalText(late.goalMs)} left at move ${CLOCK_LATE_MOVE}.`];
    return `Good until move ${goodUntil}, but then you ran down to ${clockText(late.lowestClockMs)}. In your next game: ${rule}`;
  }
  return ruleLine(habit, goalMs);
}

/** Where the habit went wrong: "It went wrong at moves 4 and 5." */
function whereSentence({ focus, takeaway: { habit, slips } }: LastFocusView): string {
  const at = `at move${slips.length === 1 ? "" : "s"} ${list(slips.map(({ move }) => move))}`;
  // For the focus, the line about the goal has said what went wrong.
  const said = habit === focus.habit && habit !== "keep_time";
  return said ? `It went wrong ${at}.` : `A${at.slice(1)} ${HABIT_WORDS[habit].slipped}.`;
}

/** What went wrong in the game, and the idea behind a better move; empty when nothing did. */
export function slipLines(view: LastFocusView): (string | null)[] {
  const { habit, slips, ideaFrom } = view.takeaway;
  if (slips.length === 0) return [];
  if (habit === "look_at_reply") return replyLines(view);
  return [whereSentence(view), ideaFrom && ownIdea(ideaFrom)];
}

/**
 * The same for `look_at_reply`: the moves, the named reply, the pieces they could win and the idea.
 * The moves are left out when the only one is named, and the reply when it is among the pieces.
 */
function replyLines(view: LastFocusView): (string | null)[] {
  const { slips, named, won, ideaFrom } = view.takeaway;
  const several = won.length > 1;
  const reply = named && several && won.includes(named) ? null : named;
  const piece = several ? null : (won.find((slip) => slip !== named) ?? null);
  const what = [
    reply && replySentence(reply),
    several ? wonSentence(won) : piece && replySentence(piece),
  ];
  // The slip that the sentence before the idea is about, when it is about one alone.
  const last = several ? null : (piece ?? reply ?? (slips.length === 1 ? ideaFrom : null));
  const idea = ideaFrom && (ideaFrom === last ? ideaFollowing(ideaFrom) : ownIdea(ideaFrom));
  if (slips.length > 1) return [whereSentence(view), sentences(...what, idea)];
  return [sentences(named ? null : whereSentence(view), ...what, idea)];
}

const wonSentence = (slips: readonly SlipNote[]): string =>
  `You left pieces they could win: ${list(slips.map(({ move, freePiece }) => `a ${freePiece} at move ${move}`))}.`;

/** The opening of the game, with the costliest typical idea missed, or else the last one played. */
export function lastOpeningLine({ opening: last, takeaway }: LastFocusView): string | null {
  if (!last) return null;
  const { opening, idea, missed } = last;
  const played = `You played the ${OPENING_WORDS[opening].name}`;
  const name = openingMove(last);
  if (!missed) return `${played}, with a typical idea at move ${idea.move}: ${name}.`;
  const said = takeaway.ideaFrom;
  // The takeaway has just said: "The better move attacked their queen."
  const isSaid =
    idea.id === "nd5" &&
    said?.move === idea.move &&
    said.idea?.idea === "attack" &&
    said.idea.piece === idea.target;
  const text = isSaid ? "jump into the centre." : openingIdeaText(idea);
  return `${played}. At move ${idea.move} the typical idea was ${name}: ${text}`;
}

export const LAST_BOARD_HINT =
  'To see your worst moves on a board, run "coach report --last --board".';

// ── `coach report --board` ──────────────────────────────────────────────────

const lastGames = (n: number) => (n === 1 ? "your last game" : `your last ${n} games`);

export const exampleLine = ({ windowGames, slip }: ExampleView): string =>
  `One example from ${lastGames(windowGames)}, the one that cost you most: move ${slip.move}.`;

export const noExampleLine = (habit: Habit, windowGames: number): string =>
  habit === "keep_time"
    ? "There is no example to show: this habit is about your clock, not about one move."
    : `There is no example to show: this didn't go wrong in ${lastGames(windowGames)}.`;
