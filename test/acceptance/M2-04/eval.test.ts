/**
 * M2-04 AC3 to AC5: the owner's answers, and `pnpm eval:habits`, which checks them against
 * today's rules and sentences.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { withAnalysedGames } from "../../../evals/examples.ts";
import {
  type Answer,
  evaluate,
  gameSlips,
  judge,
  madeUpSlips,
  readAnswers,
  readSaved,
  readShown,
  type Slips,
} from "../../../evals/habits.ts";
import { RULES } from "../../../evals/words.ts";
import { HABITS, type Habit } from "../../../src/core/index.ts";
import { checkFile } from "../../privacy/privacy.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const read = (path: string) => readFileSync(`${ROOT}${path}`, "utf8");

const answers = readAnswers();
const shown = readShown();
const saved = readSaved();
let games: Slips;
beforeAll(async () => {
  games = await withAnalysedGames(gameSlips);
}, 60_000);

type Input = Parameters<typeof evaluate>[0];
const run = (change: Partial<Input> = {}) =>
  evaluate({ answers, shown, games, rules: RULES, saved, ...change });

/** The part of the output about one habit. */
const about = (text: string, habit: Habit) =>
  text.split("\n\n").find((part) => part.startsWith(`${habit}:`)) ?? "";

describe("M2-04 AC3: the owner's answers", () => {
  /** By hand, from the owner's replies. Everything else was a yes, but P02: "not sure". */
  const NO = ["E05", "E07", "E11", "E12", "E14", "E15", "E18", "E20", "E21", "E24", "E25", "E26"];

  it("has 27, 13, 11 and 4 answers from the four sets, as the owner gave them", () => {
    const ids = (letter: string, n: number) =>
      Array.from({ length: n }, (_, i) => `${letter}${String(i + 1).padStart(2, "0")}`);
    expect(answers.map((a) => a.id)).toEqual([
      ...ids("E", 27),
      ...ids("N", 13),
      ...ids("P", 11),
      ...ids("Q", 4),
    ]);
    const given = (answer: Answer["answer"]) =>
      answers.filter((a) => a.answer === answer).map((a) => a.id);
    expect(given("no")).toEqual([...NO, "N03", "P03", "P08"]);
    expect(given("not sure")).toEqual(["P02"]);
    // 15 + 12 + 8 + 4.
    expect(given("yes")).toHaveLength(39);
  });

  it("holds positions, moves and answers only, the same as on the pages", () => {
    const examples = [
      ...JSON.parse(read("evals/examples.json")),
      ...JSON.parse(read("evals/examples-2.json")),
      ...JSON.parse(read("evals/examples-3.json")),
      ...JSON.parse(read("evals/examples-4.json")),
    ];
    for (const { answer: _, ...rest } of answers) {
      const e = examples.find(({ id }) => id === rest.id);
      const { id, habit, kind, fenBefore: fen, uci: move, bestUci: best } = e;
      expect(rest).toEqual({ id, habit, kind, fen, move, best });
    }
    for (const file of ["evals/golden/habits.jsonl", "evals/golden/slips.json"])
      expect(checkFile(file, read(file))).toEqual([]);
  });

  it("what the owner read is kept as it was", () => {
    const hash = (path: string) => createHash("sha256").update(read(path)).digest("hex");
    expect(hash("evals/examples.json")).toBe(
      "335ed1736602ff3d1b3df2194836e47ba29622461973800894e53b6065f3ab22",
    );
    expect(hash("evals/examples-2.json")).toBe(
      "4fba75b35d2e56f2e678cb7b055acb4387e320afa336ae26830c516dd370b450",
    );
    expect(hash("evals/examples-3.json")).toBe(
      "207a9e536579353d409624ae932ef8079736d03955e7daa11471b6b7c1e070ed",
    );
  });

  it("the fourth set is examples of the third with the sentences asked in chat", () => {
    const third = JSON.parse(read("evals/examples-3.json"));
    const asked = [
      ["Q01", "P01", "At move 17 you missed their knight check. It could cost you your queen."],
      ["Q02", "P08", "At move 56 you missed their rook check. It could cost you your rook."],
      [
        "Q03",
        "P10",
        "At move 28 you missed their bishop check. It could cost you your rook. They were already threatening it. The better move stopped it.",
      ],
      // The review of PR 52: the rook wasn't in danger yet, so they weren't "already threatening it".
      [
        "Q04",
        "P10",
        "At move 28 you missed their bishop check. It could cost you your rook. The better move stopped that check.",
      ],
    ];
    expect(JSON.parse(read("evals/examples-4.json"))).toEqual(
      asked.map(([id, from, says]) => ({
        ...third.find((e: { id: string }) => e.id === from),
        id,
        says,
      })),
    );
  });

  const reasons = (slips = games, rules: typeof RULES = RULES, given = answers) => {
    const made = madeUpSlips(given, shown);
    const all = Object.fromEntries(HABITS.map((h) => [h, [...slips[h], ...made[h]]])) as Slips;
    return judge(given, shown, all, rules);
  };

  it("a first-set answer counts only while its slip and its sentence are unchanged", () => {
    // By hand: three clocks and one reply that only took back, so nothing is said about it. M2-11
    // changed what is said about the others and changed the rule of develop_first.
    const counted = [...reasons()].filter(([, why]) => why === "counts").map(([id]) => id);
    const first = counted.filter((id) => id.startsWith("E")).sort();
    expect(first).toEqual(["E04", "E09", "E10", "E23"]);
    // careful_when_winning: its rule and sentences didn't change (M2-11 AC9). And N01: 9...Bxc3 is
    // an even trade, so again only the idea is said, as the owner read it.
    const second = counted.filter((id) => id.startsWith("N")).sort();
    expect(second).toEqual(["N01", "N02", "N05", "N07", "N09", "N11", "N13"]);
    // P01, P08 and P10 got new words and P03 is no longer named, so those four stop counting. The
    // new words were asked again as Q01 to Q03, and P10 once more as Q04, so Q03 stops counting too.
    const third = counted.filter((id) => /^[PQ]/.test(id)).sort();
    expect(third).toEqual(["P02", "P04", "P05", "P06", "P07", "P09", "P11", "Q01", "Q02", "Q04"]);
    expect(["P01", "P03", "P08", "P10", "Q03"].map((id) => reasons().get(id))).toEqual(
      Array(5).fill("said"),
    );
  });

  it("N04, N10 and N12 don't count: the owner didn't read which piece they could take", () => {
    // By hand (spec 6.5, free_piece: the reply wins 2 or more), neither move being a capture:
    // N04: bxc5 takes a bishop, dxc5 takes the pawn back and nothing more can take: 3 - 1 = 2. So
    // they give a pawn for it (M2-11).
    // N10: Bxd4 takes a knight. Qxd4 would lose the queen to Nxd4, so nobody takes back: 3.
    const made = madeUpSlips(answers, shown).look_at_reply;
    const says = (id: string) => made.find((s) => s.name === `made-up ${id}`)?.says;
    expect(says("N04")).toBe(
      "At move 6 you left a bishop they could win for a pawn. " +
        "Your bishop was attacked. The better move took it out of danger.",
    );
    expect(says("N10")).toBe(
      "At move 5 you left a knight that could be taken for free. " +
        "Your knight was attacked. The better move protected it.",
    );
    // N12's reply, Nxf7, takes only a pawn: no piece they win, but it is named (M2-11).
    expect(says("N12")).toBe(
      "At move 4 you missed that their knight could take your pawn. You could win a knight.",
    );
    const why = ["N04", "N10", "N12"].map((id) => reasons().get(id));
    expect(why).toEqual(["said", "said", "said"]);
    expect(about(run().text, "look_at_reply")).toContain(
      "Answers that count: 9 (2 on made-up positions)\n",
    );
  });

  it("a changed sentence, a changed rule or a lost slip stops an answer from counting", () => {
    const [e10, n05] = ["E10", "N05"].map((id) => answers.find((a) => a.id === id));
    const other: Slips = {
      ...games,
      look_at_reply: games.look_at_reply.filter((s) => s.fen !== e10?.fen),
      careful_when_winning: games.careful_when_winning.map((s) =>
        s.fen === n05?.fen ? { ...s, says: "Something else." } : s,
      ),
    };
    expect(reasons(other).get("E10")).toBe("gone");
    expect(reasons(other).get("N05")).toBe("said");
    const reworded = reasons(games, { ...RULES, keep_time: "Play faster." });
    expect(["E04", "E09", "E23"].map((id) => reworded.get(id))).toEqual(["said", "said", "said"]);
    expect(reworded.get("E10")).toBe("counts");
  });

  it("of two answers about the same advice only the newer one counts", () => {
    const n05 = answers.find((a) => a.id === "N05") as Answer;
    const twice: Answer[] = [{ ...n05, id: "OLD", answer: "no" }, ...answers];
    const read = new Map(shown).set("OLD", shown.get("N05") as never);
    const why = judge(twice, read, games, RULES);
    expect([why.get("OLD"), why.get("N05")]).toEqual(["newer", "counts"]);
    const { text } = run({ answers: twice, shown: read });
    expect(about(text, "careful_when_winning")).toContain("Called fair: 6 of 6 (100%)");
  });
});

describe("M2-04 AC4: pnpm eval:habits", () => {
  it("prints per habit the slips found, the answers that count and the share called fair", () => {
    const { text, ok } = run();
    expect(ok).toBe(true);
    // By hand from the answers: E04 E09 E23; E10 N01 P04 P05 P07 P09 Q01 Q02 Q04; N02 N05 N07 N09 N11
    // N13; P06 P11, and P02 "not sure".
    const expected: Record<Habit, [string, string]> = {
      keep_time: ["too few to judge", "3 of 3 (100%)"],
      look_at_reply: ["target met", "9 of 9 (100%)"],
      careful_when_winning: ["target met", "6 of 6 (100%)"],
      develop_first: ["too few to judge", "2 of 3 (66%)"],
    };
    for (const h of HABITS) {
      expect(about(text, h)).toContain(`${h}: ${expected[h][0]}\n`);
      expect(about(text, h)).toContain(`Slips in the fixture games: ${games[h].length}\n`);
      expect(about(text, h)).toContain(`Called fair: ${expected[h][1]}`);
    }
    expect(about(text, "develop_first")).toContain("Not called fair: P02");
    // 40 + 11 + 4 answers; 3 + 9 + 6 + 3 count.
    expect(text).toContain("Answers that no longer count: 34 of 55\n");
    expect(text).toContain("Changed since slips.json was saved: nothing");
  });

  it("names a slip that appeared and one that disappeared, and fails", () => {
    const [gone, ...rest] = games.keep_time;
    const added = { name: "rapid-99 move 3", fen: "x", move: "e2e4", says: null };
    const { text, ok } = run({ games: { ...games, keep_time: [...rest, added] } });
    expect(ok).toBe(false);
    expect(text).toContain("keep_time: rapid-99 move 3 is a new slip");
    expect(text).toContain(`keep_time: ${gone?.name} is no longer a slip`);
  });

  it("notices a changed rule or sentence, and fails", () => {
    const rules = { ...RULES, develop_first: "Bring out your pieces." };
    const rule = run({ rules });
    expect(rule.ok).toBe(false);
    expect(rule.text).toContain('develop_first: the rule now reads "Bring out your pieces."');
    expect(about(rule.text, "develop_first")).toContain("Answers that count: 0");

    const [slip, ...rest] = games.careful_when_winning;
    if (!slip) throw new Error("No slip");
    const changed = [{ ...slip, says: "Take care." }, ...rest];
    const sentence = run({ games: { ...games, careful_when_winning: changed } });
    expect(sentence.ok).toBe(false);
    expect(sentence.text).toContain(`careful_when_winning: ${slip.name} now says "Take care."`);
    expect(about(sentence.text, "careful_when_winning")).toContain("Answers that count: 5");
  });

  it("runs as one script, without an engine or network, the same every time", () => {
    const { scripts } = JSON.parse(read("package.json"));
    expect(scripts["eval:habits"]).toBe("node evals/habits.ts");
    // Every way out throws, and no Stockfish can be found.
    const block =
      "import net from 'node:net';" +
      "const no = () => { process.stderr.write('NETWORK'); process.exit(9); };" +
      "net.Socket.prototype.connect = no; globalThis.fetch = no;";
    const preload = `--import=data:text/javascript,${encodeURIComponent(block)}`;
    const once = () =>
      spawnSync(process.execPath, ["evals/habits.ts"], {
        cwd: ROOT,
        encoding: "utf8",
        env: { PATH: "/nowhere", NODE_OPTIONS: preload },
      });
    const [one, two] = [once(), once()];
    expect([one.status, one.stdout]).toEqual([0, run().text]);
    expect(one.stderr).not.toContain("NETWORK");
    expect(two.stdout).toBe(one.stdout);
  }, 60_000);
});

describe("M2-04 AC5: below the target", () => {
  /** The owner's answers with some of them changed. */
  const withAnswers = (ids: string[], answer: Answer["answer"]) =>
    run({ answers: answers.map((a) => (ids.includes(a.id) ? { ...a, answer } : a)) });

  it("no habit with 5 or more answers is below 80% fair", () => {
    expect(run().text).not.toContain("BELOW TARGET");
  });

  it('fails a habit with 5 or more answers under 80%; "not sure" counts as not fair', () => {
    const { text, ok } = withAnswers(["N02", "N05"], "not sure"); // 4 of 6
    expect(ok).toBe(false);
    expect(about(text, "careful_when_winning")).toContain("careful_when_winning: BELOW TARGET");
    expect(about(text, "careful_when_winning")).toContain("4 of 6 (66%)");
    expect(about(text, "careful_when_winning")).toContain("Not called fair: N02, N05");
  });

  it("exactly 80% of 5 answers meets the target; fewer than 5 are never judged", () => {
    const five = run({
      answers: answers
        .filter((a) => a.id !== "N05")
        .map((a) => (a.id === "N11" ? { ...a, answer: "no" as const } : a)),
    });
    expect(about(five.text, "careful_when_winning")).toContain("4 of 5 (80%)");
    expect(about(five.text, "careful_when_winning")).toContain(": target met");
    const { text, ok } = withAnswers(["E04", "E09", "E23"], "no"); // 0 of 3
    expect(ok).toBe(true);
    expect(about(text, "keep_time")).toContain("keep_time: too few to judge");
  });
});
