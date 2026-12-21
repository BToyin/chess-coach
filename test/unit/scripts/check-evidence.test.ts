import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type CheckInput,
  checkEvidence,
  checkSummary,
  glossaryTerms,
  namedPaths,
  unexplainedAcronyms,
} from "../../../scripts/check-evidence.ts";

const TASK = `# M9-01: Example
| Owned paths | \`src/x/\` |

## Acceptance criteria

- **AC1 First.** Given a, when b, then c.
- **AC2 Second.** Given d, when e, then f.
`;

const FILES = new Map<string, string>([
  ["docs/tasks/M9-01-example.md", TASK],
  ["test/acceptance/M9-01/x.test.ts", ""],
  ["docs/evidence/M9-01/01-coach-report.txt", ""],
]);

const SUMMARY = `## Summary

<!-- For a non-specialist, at most 100 words. -->

**What changed:** The report now shows c.

**Why:** The owner asked for it.

**What could go wrong:** Nothing outside the report.

**How to check it works:** Run the transcript below.

---

Details for those who want them:
`;

const GOOD = `**Task:** [M9-01 Example](docs/tasks/M9-01-example.md) · **Risk:** risk:low

${SUMMARY}
## Acceptance criteria → evidence

| AC | Evidence | Kind |
|---|---|---|
| AC1: Given a … | \`test/acceptance/M9-01/x.test.ts\` › "does c" | test |
| AC2: Given d … | [transcript](docs/evidence/M9-01/01-coach-report.txt) | CLI transcript |

## Test output

\`pnpm check\` at abc123: 10 passed

## Risk and known limitations

Label: risk:low because it's additive. Known limitations: none known.
`;

function input(body: string, labels: string[] = ["risk:low"]): CheckInput {
  return {
    body,
    labels,
    readFile: (path) => FILES.get(path) ?? null,
    exists: (path) => FILES.has(path),
  };
}

describe("check-evidence (M0-07 AC1)", () => {
  it("passes a complete evidence pack", () => {
    expect(checkEvidence(input(GOOD))).toEqual([]);
  });

  it("fails when the task link is missing or points nowhere", () => {
    expect(checkEvidence(input(GOOD.replace(/\*\*Task:\*\*.*\n/, "")))).toHaveLength(1);
    expect(checkEvidence(input(GOOD.replace("M9-01-example.md)", "M9-02-nope.md)")))).toEqual([
      "The task file docs/tasks/M9-02-nope.md doesn't exist at the head commit",
    ]);
  });

  it("fails when a criterion has no row", () => {
    const body = GOOD.replace(/\| AC2:.*\n/, "");
    expect(checkEvidence(input(body))).toEqual(["AC2 has no row in the evidence table"]);
  });

  it.each(["", "…", "TBD", "Covered by unit tests"])("fails on empty evidence %j", (cell) => {
    const body = GOOD.replace(/\| AC2: Given d … \| [^|]+\|/, `| AC2: Given d … | ${cell} |`);
    expect(checkEvidence(input(body))).toEqual([`AC2 has no evidence ("${cell}")`]);
  });

  it.each(["## Acceptance criteria → evidence", "## Test output", "## Risk and known limitations"])(
    "fails when %s is missing",
    (heading) => {
      const problems = checkEvidence(input(GOOD.replace(heading, "## Something else")));
      expect(problems).toContain(`Missing section "${heading}"`);
    },
  );

  it("requires the blast radius section on risk:high", () => {
    expect(checkEvidence(input(GOOD, ["risk:high"]))).toEqual([
      'risk:high PRs need a "**What you need to decide:**" line in the summary',
      'risk:high PRs need the section "## Blast radius / Rollback plan"',
    ]);
    const withSection = `${GOOD}\n## Blast radius / Rollback plan\n\nRevert.\n`.replace(
      "**How to check it works:**",
      "**What you need to decide:** Look at the report. Skip the tests.\n\n**How to check it works:**",
    );
    expect(checkEvidence(input(withSection, ["risk:high"]))).toEqual([]);
  });

  it("fails when a named file doesn't exist at the head commit", () => {
    const body = GOOD.replace("x.test.ts", "missing.test.ts");
    expect(checkEvidence(input(body))).toEqual([
      "AC1 names test/acceptance/M9-01/missing.test.ts, which doesn't exist at the head commit",
    ]);
  });

  it("reads paths from code spans and links, and ignores commands and URLs", () => {
    expect(
      namedPaths(
        '`src/a.ts` › "name", [t](docs/e/1.txt), `pnpm check`, [pr](https://example.invalid/x), `README.md`',
      ),
    ).toEqual(["src/a.ts", "README.md", "docs/e/1.txt"]);
  });
});

describe("check-evidence: the summary (M1-15)", () => {
  const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

  it("AC2 fails when the summary section is missing", () => {
    expect(checkEvidence(input(GOOD.replace(SUMMARY, "")))).toEqual([
      'Missing section "## Summary" at the top',
    ]);
  });

  it.each(["What changed", "Why", "What could go wrong", "How to check it works"])(
    "AC2 fails when the %s line is missing or empty",
    (field) => {
      const missing = GOOD.replace(`**${field}:**`, "");
      expect(checkSummary(missing, ["risk:low"])).toContain(
        `The summary has no "**${field}:**" line`,
      );
      const empty = GOOD.replace(new RegExp(`\\*\\*${field}:\\*\\*[^\\n]*`), `**${field}:**`);
      expect(checkSummary(empty, ["risk:low"])).toEqual([
        `The summary has no "**${field}:**" line`,
      ]);
    },
  );

  it("AC2 counts the four lines, not the labels or comments, against 100 words", () => {
    // The other three lines of SUMMARY hold 13 words.
    const at = (n: number) => GOOD.replace("The report now shows c.", words(n - 13));
    expect(checkSummary(at(100), ["risk:low"])).toEqual([]);
    expect(checkSummary(at(101), ["risk:low"])).toEqual([
      "The summary is 101 words; the limit is 100",
    ]);
  });

  it("AC2 ignores the details below the --- line", () => {
    expect(checkSummary(GOOD.replace("Details for those", `${words(200)} Details`), [])).toEqual(
      [],
    );
  });

  it("AC3 requires the decision line on risk:high only, at most 40 words", () => {
    expect(checkSummary(GOOD, ["risk:medium"])).toEqual([]);
    const decide = (n: number) =>
      GOOD.replace(
        "**How to check it works:**",
        `**What you need to decide:** ${words(n)}\n\n**How to check it works:**`,
      );
    expect(checkSummary(decide(40), ["risk:high"])).toEqual([]);
    expect(checkSummary(decide(41), ["risk:high"])).toEqual([
      '"What you need to decide" is 41 words; the limit is 40',
    ]);
  });

  it("AC4 flags acronyms that are neither in the glossary nor spelled out", () => {
    const glossary = glossaryTerms("| Term | Meaning |\n|---|---|\n| **PR** | Pull request. |\n");
    expect([...glossary]).toEqual(["PR"]);
    const body = GOOD.replace(
      "The report now shows c.",
      "Two PRs now keep the principal variation (PV); the PV and SEE are stored. `risk:high` and AC2.",
    );
    expect(unexplainedAcronyms(body, glossary)).toEqual(["SEE", "AC"]);
  });

  it("AC4 reads every term from docs/glossary.md", () => {
    const terms = glossaryTerms(readFileSync("docs/glossary.md", "utf8"));
    expect(terms.has("PV")).toBe(true);
    expect(terms.has("AC")).toBe(true);
  });
});
