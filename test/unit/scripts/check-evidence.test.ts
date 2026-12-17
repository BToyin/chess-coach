import { describe, expect, it } from "vitest";
import { type CheckInput, checkEvidence, namedPaths } from "../../../scripts/check-evidence.ts";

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

const GOOD = `**Task:** [M9-01 Example](docs/tasks/M9-01-example.md) · **Risk:** risk:low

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
      'risk:high PRs need the section "## Blast radius / Rollback plan"',
    ]);
    const withSection = `${GOOD}\n## Blast radius / Rollback plan\n\nRevert.\n`;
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
