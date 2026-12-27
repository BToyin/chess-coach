/**
 * `pnpm eval:habits` (M2-04 AC4, spec 10.1): is the coach's advice still fair? It runs the habit
 * checks on the fixture games with the recorded engine output, so it needs no engine and no
 * network, and holds the result against the owner's answers in `golden/habits.jsonl`.
 *
 * Whether an answer still counts is worked out on every run, never stored: the habit must still
 * find the slip, and the coach must still say exactly what the owner read.
 *
 * `golden/slips.json` holds the slips and sentences to compare with. `node evals/habits.ts --save`
 * writes it again; `golden/README.md` says when that is right.
 */

import { readFileSync, writeFileSync } from "node:fs";
import type { Database } from "better-sqlite3";
import {
  type Fen,
  HABITS,
  type Habit,
  type MissedIdea,
  type PieceRole,
  type Uci,
} from "../src/core/index.ts";
import { missedIdea } from "../src/patterns/index.ts";
import { findSlips, withAnalysedGames } from "./examples.ts";
import { freePieceOf } from "./free-piece.ts";
import { freePieceSentence, ideaSentence, RULES } from "./words.ts";

/** Spec 10.1: a habit with at least this many answers is judged ... */
export const MIN_ANSWERS = 5;
/** ... and at least this share of them must be "yes". */
export const FAIR_TARGET = 0.8;

export const ANSWERS_FILE = new URL("./golden/habits.jsonl", import.meta.url);
export const SLIPS_FILE = new URL("./golden/slips.json", import.meta.url);

/** One line of `golden/habits.jsonl`. `habit` can be one that was dropped later. */
export interface Answer {
  id: string;
  habit: string;
  kind: "slip" | "look_alike" | "made_up";
  fen: Fen;
  move: Uci;
  best: Uci | null;
  answer: "yes" | "no" | "not sure";
}

/** What the page said in an example: the rule, and the sentence about the move if it had one. */
export interface Shown {
  rule: string;
  idea: string | null;
  replyUci: Uci | null;
  ply: number;
}

/** A slip the checks find now, or a made-up one, and what the coach says about it. */
export interface Slip {
  /** "rapid-06 move 9", or "made-up N04". */
  name: string;
  fen: Fen;
  move: Uci;
  /** The free piece, then the idea, as `coach report --last` says them; null: only the rule. */
  says: string | null;
}

export type Rules = Readonly<Record<Habit, string>>;
export type Slips = Record<Habit, Slip[]>;
/** `golden/slips.json`: per habit, its rule and the sentences about each slip. */
export type Saved = Record<Habit, { rule: string; slips: Record<string, string | null> }>;

const byHabit = <T>(make: (habit: Habit) => T) =>
  Object.fromEntries(HABITS.map((h) => [h, make(h)])) as Record<Habit, T>;

export function readAnswers(): Answer[] {
  const lines = readFileSync(ANSWERS_FILE, "utf8").trimEnd().split("\n");
  return lines.map((line) => JSON.parse(line));
}

/** What the owner read on the two pages, by example. The first page showed the rule alone. */
export function readShown(): Map<string, Shown> {
  const read = (name: string) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
  const shown = new Map<string, Shown>();
  for (const { id, coach, ply } of read("./examples.json"))
    shown.set(id, { rule: coach, idea: null, replyUci: null, ply });
  for (const { id, rule, ideaSentence: idea, replyUci, ply } of read("./examples-2.json"))
    shown.set(id, { rule, idea, replyUci, ply });
  return shown;
}

function say(freePiece: PieceRole | null, idea: MissedIdea | null, ply: number): string | null {
  const move = Math.ceil(ply / 2);
  const sentences = [
    ...(freePiece ? [freePieceSentence(freePiece, move)] : []),
    ...(idea ? [ideaSentence(idea, move)] : []),
  ];
  return sentences.join(" ") || null;
}

/** Every slip in the fixture games. */
export function gameSlips(db: Database): Slips {
  const found = findSlips(db);
  const at = db.prepare<[string, number], { fen: Fen; move: Uci }>(
    "SELECT fen_before AS fen, uci AS move FROM plies WHERE game_id = ? AND ply = ?",
  );
  return byHabit((habit) =>
    found[habit].map(({ game, ply, freePiece, idea }) => {
      const row = at.get(`fixture:${game}`, ply);
      if (!row) throw new Error(`No move at ${game} ply ${ply}`);
      const name = `${game} move ${Math.ceil(ply / 2)}`;
      return { name, ...row, says: say(freePiece, idea, ply) };
    }),
  );
}

/** The made-up examples of the habits still in use, with what the coach says about them now. */
export function madeUpSlips(answers: readonly Answer[], shown: ReadonlyMap<string, Shown>): Slips {
  return byHabit((habit) =>
    answers
      .filter((a) => a.kind === "made_up" && a.habit === habit)
      .map(({ id, fen, move, best }) => {
        const { replyUci, ply } = shown.get(id) ?? {};
        if (!best || !replyUci || !ply) throw new Error(`${id} has no better move or reply`);
        // Only this habit marks free pieces (spec 6.5).
        const free = habit === "look_at_reply" ? freePieceOf(fen, move, best, replyUci) : null;
        const says = say(free, missedIdea(fen, move, best, replyUci), ply);
        return { name: `made-up ${id}`, fen, move, says };
      }),
  );
}

export type Reason = "counts" | "look_alike" | "dropped" | "gone" | "said" | "newer";

/** Per answer, whether it still counts, and if not, why. */
export function judge(
  answers: readonly Answer[],
  shown: ReadonlyMap<string, Shown>,
  slips: Slips,
  rules: Rules,
): Map<string, Reason> {
  const seen = new Set<string>();
  const reasons = new Map<string, Reason>();
  const reasonFor = (a: Answer): Reason => {
    if (a.kind === "look_alike") return "look_alike"; // the coach gives no advice on it
    const habit = HABITS.find((h) => h === a.habit);
    if (!habit) return "dropped";
    const slip = slips[habit].find((s) => s.fen === a.fen && s.move === a.move);
    if (!slip) return "gone";
    const read = shown.get(a.id);
    if (read?.rule !== rules[habit] || read.idea !== slip.says) return "said";
    const key = `${habit} ${a.fen} ${a.move}`;
    if (seen.has(key)) return "newer";
    seen.add(key);
    return "counts";
  };
  // Newest first, so that of two answers about the same advice the newer one counts.
  for (const a of [...answers].reverse()) reasons.set(a.id, reasonFor(a));
  return reasons;
}

export function toSaved(slips: Slips, rules: Rules): Saved {
  return byHabit((h) => ({
    rule: rules[h],
    slips: Object.fromEntries(slips[h].map((s) => [s.name, s.says])),
  }));
}

/** What is different from the last save, one line each. */
export function changes(before: Saved, now: Saved): string[] {
  const quote = (text: string | null | undefined) => (text ? `"${text}"` : "only the rule");
  return HABITS.flatMap((h) => {
    const [old, live] = [before[h], now[h]];
    const lines = old.rule === live.rule ? [] : [`${h}: the rule now reads "${live.rule}"`];
    for (const name of Object.keys(live.slips)) {
      if (!(name in old.slips)) lines.push(`${h}: ${name} is a new slip`);
      else if (old.slips[name] !== live.slips[name])
        lines.push(`${h}: ${name} now says ${quote(live.slips[name])}`);
    }
    for (const name of Object.keys(old.slips))
      if (!(name in live.slips)) lines.push(`${h}: ${name} is no longer a slip`);
    return lines;
  });
}

const WHY_NOT: readonly [Reason, string][] = [
  ["said", "the coach now says something else"],
  ["gone", "no longer a slip"],
  ["dropped", "the habit was dropped"],
  ["look_alike", "a look-alike, so the coach gives no advice"],
  ["newer", "answered again later"],
];

export interface Evaluation {
  text: string;
  /** False when a judged habit is below the target, or something changed since the last save. */
  ok: boolean;
}

/** Holds the live slips and sentences against the answers and against the saved slips. */
export function evaluate(input: {
  answers: readonly Answer[];
  shown: ReadonlyMap<string, Shown>;
  games: Slips;
  rules: Rules;
  saved: Saved;
}): Evaluation {
  const { answers, shown, games, rules, saved } = input;
  const madeUp = madeUpSlips(answers, shown);
  const all = byHabit((h) => [...games[h], ...madeUp[h]]);
  const reasons = judge(answers, shown, all, rules);
  const lines = [
    "Is the coach's advice fair? The owner's answers, checked against today's rules.",
    "",
  ];
  let ok = true;

  for (const h of HABITS) {
    const counted = answers.filter((a) => a.habit === h && reasons.get(a.id) === "counts");
    const fair = counted.filter((a) => a.answer === "yes").length;
    const made = counted.filter((a) => a.kind === "made_up").length;
    const share = counted.length === 0 ? 0 : fair / counted.length;
    let verdict = "too few to judge";
    if (counted.length >= MIN_ANSWERS) {
      verdict = share >= FAIR_TARGET ? "target met" : "BELOW TARGET";
      ok &&= share >= FAIR_TARGET;
    }
    // Rounded down, so 79.9% never reads as 80%.
    const percent = counted.length === 0 ? "" : ` (${Math.floor((fair * 100) / counted.length)}%)`;
    lines.push(
      `${h}: ${verdict}`,
      `  Slips in the fixture games: ${games[h].length}`,
      `  Answers that count: ${counted.length}${made ? ` (${made} on made-up positions)` : ""}`,
      `  Called fair: ${fair} of ${counted.length}${percent}`,
    );
    const unfair = counted.filter((a) => a.answer !== "yes").map((a) => a.id);
    if (unfair.length > 0) lines.push(`  Not called fair: ${unfair.join(", ")}`);
    lines.push("");
  }
  lines.push(
    `Target: at least ${FAIR_TARGET * 100}% fair, judged from ${MIN_ANSWERS} answers. "Not sure" counts as not fair.`,
    "",
  );

  const left = answers.filter((a) => reasons.get(a.id) !== "counts");
  lines.push(`Answers that no longer count: ${left.length} of ${answers.length}`);
  for (const [reason, why] of WHY_NOT) {
    const ids = left.filter((a) => reasons.get(a.id) === reason).map((a) => a.id);
    if (ids.length > 0) lines.push(`  ${why}: ${ids.join(", ")}`);
  }

  const changed = changes(saved, toSaved(all, rules));
  lines.push(
    "",
    `Changed since slips.json was saved: ${changed.length === 0 ? "nothing" : ""}`.trimEnd(),
  );
  for (const line of changed) lines.push(`  ${line}`);
  if (changed.length > 0) {
    ok = false;
    lines.push("Ask the owner to judge what changed (evals/golden/README.md).");
  }
  return { text: `${lines.join("\n")}\n`, ok };
}

export const readSaved = (): Saved => JSON.parse(readFileSync(SLIPS_FILE, "utf8"));

if (import.meta.main) {
  const answers = readAnswers();
  const shown = readShown();
  const games = await withAnalysedGames(gameSlips);
  if (process.argv.includes("--save")) {
    const madeUp = madeUpSlips(answers, shown);
    const all = byHabit((h) => [...games[h], ...madeUp[h]]);
    writeFileSync(SLIPS_FILE, `${JSON.stringify(toSaved(all, RULES), null, 2)}\n`);
  }
  const { text, ok } = evaluate({ answers, shown, games, rules: RULES, saved: readSaved() });
  process.stdout.write(text);
  process.exitCode = ok ? 0 : 1;
}
