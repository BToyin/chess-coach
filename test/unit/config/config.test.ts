import { chmodSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isExecutableFile } from "../../../src/config/file.ts";
import {
  DEFAULT_LLM,
  defaultEnginePath,
  FALLBACK_ENGINE_PATH,
  fieldName,
  parseConfig,
  readRawConfig,
  writeConfig,
} from "../../../src/config/index.ts";
import { ConfigInvalidError } from "../../../src/core/index.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "coach-config-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("fieldName", () => {
  it("joins keys with dots and indexes with brackets", () => {
    expect(fieldName(["timeClasses", 0])).toBe("timeClasses[0]");
    expect(fieldName(["llm", "pricing", "inputPerMTok"])).toBe("llm.pricing.inputPerMTok");
    expect(fieldName([])).toBe("(whole file)");
  });
});

describe("parseConfig", () => {
  it("fills in defaults for a minimal config", () => {
    expect(parseConfig({ username: "Me", engine: { path: "/sf" } })).toEqual({
      username: "Me",
      timeClasses: ["rapid"],
      engine: { path: "/sf" },
      dbPath: "~/.chess-coach/coach.db",
      llm: DEFAULT_LLM,
    });
  });

  it("rejects a missing username and an empty time-class list", () => {
    expect(() => parseConfig({ engine: { path: "/sf" } })).toThrow(/"username"/);
    expect(() => parseConfig({ username: "Me", engine: { path: "/sf" }, timeClasses: [] })).toThrow(
      /"timeClasses"/,
    );
  });

  it("keeps threshold overrides and drops nothing else", () => {
    const config = parseConfig({
      username: "Me",
      engine: { path: "/sf" },
      thresholds: { BLUNDER_DROP: 12 },
      countMissedMate: false,
    });
    expect(config.thresholds).toEqual({ BLUNDER_DROP: 12 });
    expect(config.countMissedMate).toBe(false);
    expect("userAgentContact" in config).toBe(false);
  });
});

describe("readRawConfig and writeConfig", () => {
  it("returns null for no file and throws ConfigInvalidError for bad JSON", () => {
    expect(readRawConfig(join(dir, "none.json"))).toBeNull();
    writeFileSync(join(dir, "bad.json"), "{ nope");
    expect(() => readRawConfig(join(dir, "bad.json"))).toThrow(ConfigInvalidError);
    writeFileSync(join(dir, "list.json"), "[]");
    expect(() => readRawConfig(join(dir, "list.json"))).toThrow(/JSON object/);
  });

  it("writes pretty JSON readable by the owner only, creating the folder", () => {
    const path = join(dir, "sub", "config.json");
    const config = parseConfig({ username: "Me", engine: { path: "/sf" } });
    writeConfig(path, config);
    expect(readRawConfig(path)).toEqual(config);
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });
});

describe("defaultEnginePath", () => {
  it("finds an executable stockfish on PATH, skipping non-executables", () => {
    const a = join(dir, "a");
    const b = join(dir, "b");
    mkdirSync(a);
    mkdirSync(b);
    writeFileSync(join(a, "stockfish"), "", { mode: 0o644 });
    writeFileSync(join(b, "stockfish"), "", { mode: 0o755 });
    expect(defaultEnginePath(`${a}:${b}`, { platform: "linux" })).toBe(join(b, "stockfish"));
  });

  it("falls back when PATH has no stockfish", () => {
    expect(defaultEnginePath("", { platform: "linux" })).toBe(FALLBACK_ENGINE_PATH);
    expect(defaultEnginePath(undefined, { platform: "linux", isExecutable: () => false })).toBe(
      FALLBACK_ENGINE_PATH,
    );
  });

  it("isExecutableFile is false for a folder, a missing file and a file without x", () => {
    const f = join(dir, "sf");
    writeFileSync(f, "", { mode: 0o644 });
    expect(isExecutableFile(f)).toBe(false);
    chmodSync(f, 0o755);
    expect(isExecutableFile(f)).toBe(true);
    expect(isExecutableFile(dir)).toBe(false);
    expect(isExecutableFile(join(dir, "missing"))).toBe(false);
  });
});
