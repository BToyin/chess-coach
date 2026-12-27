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
  /** By hand, from the owner's two replies. Everything else was a yes. */
  const NO = ["E05", "E07", "E11", "E12", "E14", "E15", "E18", "E20", "E21", "E24", "E25", "E26"];

  it("has 27 answers from the first set and 13 from the second, as the owner gave them", () => {
    const ids = (letter: string, n: number) =>
      Array.from({ length: n }, (_, i) => `${letter}${String(i + 1).padStart(2, "0")}`);
    expect(answers.map((a) => a.id)).toEqual([...ids("E", 27), ...ids("N", 13)]);
    expect(answers.filter((a) => a.answer === "no").map((a) => a.id)).toEqual([...NO, "N03"]);
    expect(answers.filter((a) => a.answer === "yes")).toHaveLength(27);
  });

  it("holds positions, moves and answers only, the same as on the pages", () => {
    const examples = [
      ...JSON.parse(read("evals/examples.json")),
      ...JSON.parse(read("evals/examples-2.json")),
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
  });

  const reasons = (slips = games, rules: typeof RULES = RULES, given = answers) => {
    const made = madeUpSlips(given, shown);
    const all = Object.fromEntries(HABITS.map((h) => [h, [...slips[h], ...made[h]]])) as Slips;
    return judge(given, shown, all, rules);
  };

  it("a first-set answer counts only while its slip and its sentence are unchanged", () => {
    // By hand: three clocks, four replies and one early move whose better move has no idea.
    const counted = [...reasons()].filter(([, why]) => why === "counts").map(([id]) => id);
    const first = counted.filter((id) => id.startsWith("E")).sort();
    expect(first).toEqual(["E03", "E04", "E06", "E09", "E10", "E19", "E23", "E27"]);
    // All of the second set but the two whose lost piece could be taken for free (next test).
    const second = counted.filter((id) => id.startsWith("N")).sort();
    const others = ["N01", "N02", "N03", "N05", "N06", "N07", "N08", "N09", "N11", "N12", "N13"];
    expect(second).toEqual(others);
  });

  it("N04 and N10 don't count: the owner didn't read that the piece could be taken for free", () => {
    // By hand (spec 6.5, free_piece: the reply wins 2 or more), neither move being a capture:
    // N04: bxc5 takes a bishop, dxc5 takes the pawn back and nothing more can take: 3 - 1 = 2.
    // N10: Bxd4 takes a knight. Qxd4 would lose the queen to Nxd4, so nobody takes back: 3.
    const made = madeUpSlips(answers, shown).look_at_reply;
    const says = (id: string) => made.find((s) => s.name === `made-up ${id}`)?.says;
    expect(says("N04")).toBe(
      "At move 6 you left a bishop that could be taken for free. " +
        "At move 6 your bishop was attacked. The better move took it out of danger.",
    );
    expect(says("N10")).toBe(
      "At move 5 you left a knight that could be taken for free. " +
        "At move 5 your knight was attacked. The better move protected it.",
    );
    // N12's reply takes only a pawn, so it has no such sentence.
    expect(says("N12")).toBe("At move 4 you could win a knight.");
    expect(["N04", "N10"].map((id) => reasons().get(id))).toEqual(["said", "said"]);
    expect(about(run().text, "look_at_reply")).toContain("Answers that count: 7 (1 on made-up");
  });

  it("a changed sentence, a changed rule or a lost slip stops an answer from counting", () => {
    const [e06, n01] = ["E06", "N01"].map((id) => answers.find((a) => a.id === id));
    const other: Slips = {
      ...games,
      look_at_reply: games.look_at_reply
        .filter((s) => s.fen !== e06?.fen)
        .map((s) => (s.fen === n01?.fen ? { ...s, says: "Something else." } : s)),
    };
    expect(reasons(other).get("E06")).toBe("gone");
    expect(reasons(other).get("N01")).toBe("said");
    const reworded = reasons(games, { ...RULES, keep_time: "Play faster." });
    expect(["E04", "E09", "E23"].map((id) => reworded.get(id))).toEqual(["said", "said", "said"]);
    expect(reworded.get("E06")).toBe("counts");
  });

  it("of two answers about the same advice only the newer one counts", () => {
    const n01 = answers.find((a) => a.id === "N01") as Answer;
    const twice: Answer[] = [{ ...n01, id: "OLD", answer: "no" }, ...answers];
    const read = new Map(shown).set("OLD", shown.get("N01") as never);
    const why = judge(twice, read, games, RULES);
    expect([why.get("OLD"), why.get("N01")]).toEqual(["newer", "counts"]);
    const { text } = run({ answers: twice, shown: read });
    expect(about(text, "look_at_reply")).toContain("Called fair: 7 of 7 (100%)");
  });
});

describe("M2-04 AC4: pnpm eval:habits", () => {
  it("prints per habit the slips found, the answers that count and the share called fair", () => {
    const { text, ok } = run();
    expect(ok).toBe(true);
    // By hand from the answers: E04 E09 E23; E06 E10 E19 E27 N01 N06 N12;
    // N02 N05 N07 N09 N11 N13; E03 N03 N08.
    const expected: Record<Habit, [string, string]> = {
      keep_time: ["too few to judge", "3 of 3 (100%)"],
      look_at_reply: ["target met", "7 of 7 (100%)"],
      careful_when_winning: ["target met", "6 of 6 (100%)"],
      develop_first: ["too few to judge", "2 of 3 (66%)"],
    };
    for (const h of HABITS) {
      expect(about(text, h)).toContain(`${h}: ${expected[h][0]}\n`);
      expect(about(text, h)).toContain(`Slips in the fixture games: ${games[h].length}\n`);
      expect(about(text, h)).toContain(`Called fair: ${expected[h][1]}`);
    }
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
