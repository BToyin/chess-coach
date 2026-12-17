import { describe, expect, it } from "vitest";
import {
  type ChangedFile,
  checkGates,
  dependenciesDiffer,
  type FloorInput,
  floorOf,
  floorReasons,
  ownedPaths,
} from "../../../scripts/risk-floor.ts";

function file(path: string, extra: Partial<ChangedFile> = {}): ChangedFile {
  return { path, status: "A", additions: 10, deletions: 0, addedLines: [], ...extra };
}

function floor(files: ChangedFile[], extra: Partial<FloorInput> = {}) {
  return floorOf(
    floorReasons({
      files,
      ownedPaths: [
        "src/",
        "docs/",
        "scripts/",
        "evals/",
        "CLAUDE.md",
        ".claude/",
        ".github/",
        "pnpm-lock.yaml",
      ],
      taskId: "M9-01",
      dependenciesChanged: false,
      ...extra,
    }),
  );
}

describe("risk floor: spec 8.7 table (M0-07 AC2)", () => {
  it.each([
    "docs/SPEC.md",
    "docs/tasks/M1-01-config.md",
    "src/core/game.ts",
    "src/db/migrations/002-more.sql",
    "CLAUDE.md",
    ".claude/agents/tester.md",
    ".github/workflows/ci.yml",
    "scripts/risk-floor.ts",
    "evals/golden/set.json",
    "src/coach/llm/request.ts",
    "pnpm-lock.yaml",
  ])("high: %s", (path) => {
    expect(floor([file(path)])).toBe("high");
  });

  it("high: dependency fields in package.json", () => {
    expect(
      floor([file("package.json", { status: "M" })], {
        dependenciesChanged: true,
        ownedPaths: ["package.json"],
      }),
    ).toBe("high");
    expect(floor([file("package.json", { status: "M" })], { ownedPaths: ["package.json"] })).toBe(
      "low",
    );
  });

  it("high: a file changed or deleted outside the owned paths", () => {
    const input = { ownedPaths: ["src/data/"] };
    expect(floor([file("src/data/sync.ts")], input)).toBe("low");
    expect(floor([file("src/drill/srs.ts")], input)).toBe("high");
    expect(floor([file("README.md", { status: "D" })], input)).toBe("high");
  });

  it("owned paths always include unit tests and the task's evidence and acceptance folders", () => {
    const input = { ownedPaths: ["src/data/"] };
    expect(floor([file("test/unit/data/sync.test.ts")], input)).toBe("low");
    expect(floor([file("docs/evidence/M9-01/01-coach.txt")], input)).toBe("low");
    expect(floor([file("test/acceptance/M9-01/a.test.ts")], input)).toBe("low");
    expect(floor([file("test/acceptance/M9-02/a.test.ts")], input)).toBe("high");
  });

  it.each(["DROP TABLE games;", "delete from plies where 1", "TRUNCATE archives"])(
    "high: SQL with %s",
    (line) => {
      expect(floor([file("src/data/repo.ts", { addedLines: [`db.exec("${line}")`] })])).toBe(
        "high",
      );
    },
  );

  it("only SQL in .sql files and source under src/ counts, not docs or tests", () => {
    const addedLines = ["Never use DROP TABLE in a migration"];
    expect(floor([file("docs/adr/004-x.md", { addedLines })])).toBe("low");
    expect(floor([file("test/unit/a.test.ts", { addedLines })])).toBe("low");
    expect(floor([file("src/db/x.sql", { addedLines })])).toBe("high");
  });

  it('a column named "drop" is not destructive SQL', () => {
    expect(floor([file("src/data/repo.ts", { addedLines: ['SELECT "drop" FROM blunders'] })])).toBe(
      "low",
    );
  });

  it.each([
    "src/analysis/see.ts",
    "src/engine/uci.ts",
    "src/patterns/aggregate.ts",
    "src/drill/item-builder.ts",
    "src/drill/grading.ts",
  ])("medium: %s (even when new)", (path) => {
    expect(floor([file(path)])).toBe("medium");
  });

  it("medium: changing an existing non-test file under src/; a new one is low", () => {
    expect(floor([file("src/data/sync.ts", { status: "M" })])).toBe("medium");
    expect(floor([file("src/data/sync.ts", { status: "A" })])).toBe("low");
    expect(floor([file("src/data/sync.test.ts", { status: "M" })])).toBe("low");
  });

  it("medium: over 400 non-test lines; test lines don't count", () => {
    expect(floor([file("src/data/a.ts", { additions: 401 })])).toBe("medium");
    expect(floor([file("src/data/a.ts", { additions: 400 })])).toBe("low");
    expect(floor([file("test/unit/a.test.ts", { additions: 5000 })])).toBe("low");
  });

  it("low: everything else inside owned paths", () => {
    expect(floor([file("src/data/new.ts"), file("docs/adr/003-x.md")])).toBe("low");
  });
});

describe("risk gates (M0-07 AC2)", () => {
  const base = { floor: "low" as const, ownerApproved: false, riskSignoff: false };

  it("needs exactly one risk label", () => {
    expect(checkGates({ ...base, labels: [] })).toHaveLength(1);
    expect(checkGates({ ...base, labels: ["risk:low", "risk:high"] })).toHaveLength(1);
    expect(checkGates({ ...base, labels: ["risk:low", "bug"] })).toEqual([]);
  });

  it("fails a label below the floor", () => {
    expect(
      checkGates({ ...base, labels: ["risk:low"], floor: "medium", riskSignoff: true }),
    ).toEqual(["Label risk:low is below the path floor risk:medium; raise it"]);
  });

  it("high needs the owner's approval", () => {
    expect(checkGates({ ...base, labels: ["risk:high"] })).toEqual([
      "Effective risk is high: waiting for the owner's owner-approved label",
    ]);
    expect(checkGates({ ...base, labels: ["risk:high"], ownerApproved: true })).toEqual([]);
  });

  it("medium needs reviewer/risk-signoff", () => {
    expect(checkGates({ ...base, labels: ["risk:medium"] })).toEqual([
      "Effective risk is medium: waiting for the reviewer/risk-signoff status",
    ]);
    expect(checkGates({ ...base, labels: ["risk:medium"], riskSignoff: true })).toEqual([]);
  });

  it("the effective risk is the higher of label and floor", () => {
    expect(
      checkGates({ ...base, labels: ["risk:low"], floor: "high", ownerApproved: true }),
    ).toEqual(["Label risk:low is below the path floor risk:high; raise it"]);
  });
});

describe("helpers", () => {
  it("reads owned paths from a task file", () => {
    expect(ownedPaths("| Owned paths | `src/db/` (connection), `test/helpers/` |\n")).toEqual([
      "src/db/",
      "test/helpers/",
    ]);
  });

  it("notices dependency changes but not script changes", () => {
    const a = JSON.stringify({ scripts: { x: "1" }, dependencies: { a: "1" } });
    expect(
      dependenciesDiffer(a, JSON.stringify({ scripts: { x: "2" }, dependencies: { a: "1" } })),
    ).toBe(false);
    expect(
      dependenciesDiffer(a, JSON.stringify({ scripts: { x: "1" }, dependencies: { a: "2" } })),
    ).toBe(true);
  });
});
