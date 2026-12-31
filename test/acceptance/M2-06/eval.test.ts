/**
 * M2-06 AC3: `pnpm eval:habits` also checks the sentence about a piece that could be taken for
 * free. No slip in the fixture games has one, so two of the owner's made-up examples show it.
 */

import { describe, expect, it } from "vitest";
import {
  evaluate,
  gameSlips,
  judge,
  madeUpSlips,
  readAnswers,
  readSaved,
  readShown,
  type Saved,
  type Slips,
} from "../../../evals/habits.ts";
import { madeUpSlip } from "../../../evals/made-up-slip.ts";
import { slipSentence as evalSentence, RULES } from "../../../evals/words.ts";
import { slipSentence } from "../../../src/report/habit-words.ts";
import { addGame, emptyDb } from "../M2-02/helpers.ts";

const answers = readAnswers();
const shown = readShown();
const saved = readSaved();
const madeUp = madeUpSlips(answers, shown);

/** By hand (M2-11). P04 is N04 and P09 is N10, asked again with these words. In N04 a pawn takes back on c5. In N12 the knight takes only a pawn. */
const SAID = {
  "made-up N04":
    "At move 6 you left a bishop they could win for a pawn. Your bishop was attacked. The better move took it out of danger.",
  "made-up N10":
    "At move 5 you left a knight that could be taken for free. Your knight was attacked. The better move protected it.",
  "made-up N12":
    "At move 4 you missed that their knight could take your pawn. You could win a knight.",
};

/** The saved slips as if they were the ones found in the games, except the made-up ones. */
const games = Object.fromEntries(
  Object.entries(saved).map(([habit, { slips }]) => [
    habit,
    Object.entries(slips)
      .filter(([name]) => !name.startsWith("made-up"))
      .map(([name, says]) => ({ name, fen: name, move: "", says })),
  ]),
) as Slips;
const run = (change: { games?: Slips; saved?: Saved } = {}) =>
  evaluate({ answers, shown, games, rules: RULES, saved, ...change });

/** The saved slips with another text for one of `look_at_reply`. */
const savedAs = (name: string, says: string): Saved => {
  const { rule, slips } = saved.look_at_reply;
  return { ...saved, look_at_reply: { rule, slips: { ...slips, [name]: says } } };
};

describe("M2-06 AC3: the free piece in pnpm eval:habits", () => {
  it("says the free piece before the idea, in the report's own words", () => {
    const said = madeUp.look_at_reply.map(({ name, says }) => [name, says]);
    expect(Object.fromEntries(said)).toEqual({
      ...SAID,
      "made-up P04": SAID["made-up N04"],
      "made-up P09": SAID["made-up N10"],
    });
    expect(evalSentence).toBe(slipSentence);
  });

  it("N04, N10 and N12 were read without those sentences, so P04 and P09 count instead", () => {
    const why = judge(answers, shown, madeUp, RULES);
    expect(["N04", "N10", "N12"].map((id) => why.get(id))).toEqual(["said", "said", "said"]);
    expect(["P04", "P09"].map((id) => why.get(id))).toEqual(["counts", "counts"]);
  });

  it("says it for a slip in a game too", () => {
    const db = emptyDb();
    try {
      // 3. Qxe5+ leaves the queen to the knight.
      const moves = "e2e4 e7e5 d1h5 b8c6 h5e5 c6e5";
      const spec = { moves, notes: { 3: { blunder: { reply: "c6e5" } } } };
      addGame(db, "white", spec, "fixture:queen");
      const [slip] = gameSlips(db).look_at_reply;
      expect(slip?.name).toBe("queen move 3");
      expect(slip?.says).toBe("At move 3 you left a queen that could be taken for free.");
    } finally {
      db.close();
    }
  });

  it("notices a slip that gains the mark, one that loses it and a reworded sentence", () => {
    const idea = "At move 6 your bishop was attacked. The better move took it out of danger.";
    const gained = run({ saved: savedAs("made-up N04", idea) });
    expect(gained.ok).toBe(false);
    expect(gained.text).toContain(`made-up N04 now says "${SAID["made-up N04"]}"`);

    const both = `At move 4 you left a pawn they could win. ${SAID["made-up N12"]}`;
    const lost = run({ saved: savedAs("made-up N12", both) });
    expect(lost.ok).toBe(false);
    expect(lost.text).toContain(`made-up N12 now says "${SAID["made-up N12"]}"`);

    const old = SAID["made-up N10"].replace("could be taken for free", "was free");
    expect(run({ saved: savedAs("made-up N10", old) }).ok).toBe(false);
    expect(run().ok).toBe(true);
  });

  it("asks the habit check itself: a bishop that had just taken a rook wasn't free (M2-09)", () => {
    const e10 = answers.find(({ id }) => id === "E10");
    if (!e10?.best) throw new Error("No E10");
    // 17...Bxa1 Qxa1.
    const slip = madeUpSlip(e10.fen, e10.move, e10.best, "d1a1");
    expect(slip).toMatchObject({ freePiece: null, reply: null });
  });
});
