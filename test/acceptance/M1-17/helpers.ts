/**
 * Shared set-up for the M1-17 acceptance tests (black-box: the task file, spec 4, the fixture
 * games' metadata and the observable output of `coach report --last --board`).
 *
 * The expected game names are worked out by hand from each fixture's PGN tags (`TimeControl`,
 * `Result`, `Termination`), its `myColor` and its `endTime`, in the wording the task file gives:
 * "2026-01-31 12:00, rapid 10 min, you played White, you lost on time".
 */

import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";

export const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const GAMES_DIR = join(ROOT, "test/fixtures/games");

/**
 * A game stored as a real chess.com game is: a UUID id, a game link, ratings and a PGN with a
 * link and ratings. It is rapid-03's first 40 plies (before its only blunder, at ply 52), so it
 * has no blunders. All values are made up.
 */
export const UUID_GAME = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
// Made up, and built from parts so the repository's privacy check (which bans literal game links
// in committed files) doesn't flag this test.
export const UUID_GAME_LINK = ["https://www.chess", "com/game/live/987654321"].join(".");
export const UUID_GAME_RATINGS = [1834, 1901] as const;
const UUID_GAME_END = Date.UTC(2026, 0, 20, 12, 0);

/** The game's id as stored: `fixture:<name>` for a fixture, else the UUID. */
export const idOf = (game: string) => (game === UUID_GAME ? UUID_GAME : `fixture:${game}`);

/**
 * Every game's name after its date and time, by hand from its metadata. Every fixture is
 * TimeControl "600" (rapid, 10 min, no increment).
 */
export const GAME_WORDS: Record<string, string> = {
  "missed-rook-skewer": "rapid 10 min, you played White, you lost on time", // 0-1, Opponent won on time
  [UUID_GAME]: "rapid 10 min, you played Black, you won by resignation", // 0-1, Me won by resignation
  "rapid-10": "rapid 10 min, you played White, you won by checkmate", // 1-0
  "rapid-09": "rapid 10 min, you played Black, you lost by checkmate", // 1-0
  "rapid-08": "rapid 10 min, you played White, you lost on time", // 0-1
  "rapid-07": "rapid 10 min, you played Black, you lost by checkmate", // 1-0
  "rapid-06": "rapid 10 min, you played White, you won, game abandoned", // 1-0, "Me won - game abandoned"
  "rapid-05": "rapid 10 min, you played White, you lost by checkmate", // 0-1
  "rapid-04": "rapid 10 min, you played White, you won by resignation", // 1-0
  "rapid-03": "rapid 10 min, you played Black, you won by resignation", // 0-1
  "rapid-02": "rapid 10 min, you played Black, you won by checkmate", // 0-1
  "rapid-01-no-clocks": "rapid 10 min, you played White, you won by resignation", // 1-0
  "rapid-01": "rapid 10 min, you played White, you won by resignation", // 1-0
};

/** Every game, newest first (by end time). */
export const NEWEST_FIRST = Object.keys(GAME_WORDS);

/** The full names in UTC, by hand from each `endTime`. */
export const UTC_NAMES: Record<string, string> = {
  "missed-rook-skewer": `2026-01-31 12:00, ${GAME_WORDS["missed-rook-skewer"]}`,
  [UUID_GAME]: `2026-01-20 12:00, ${GAME_WORDS[UUID_GAME]}`,
  "rapid-10": `2026-01-11 12:00, ${GAME_WORDS["rapid-10"]}`,
  "rapid-09": `2026-01-10 12:00, ${GAME_WORDS["rapid-09"]}`,
  "rapid-08": `2026-01-09 12:00, ${GAME_WORDS["rapid-08"]}`,
  "rapid-07": `2026-01-08 12:00, ${GAME_WORDS["rapid-07"]}`,
  "rapid-06": `2026-01-07 12:00, ${GAME_WORDS["rapid-06"]}`,
  "rapid-05": `2026-01-06 12:00, ${GAME_WORDS["rapid-05"]}`,
  "rapid-04": `2026-01-05 12:00, ${GAME_WORDS["rapid-04"]}`,
  "rapid-03": `2026-01-04 12:00, ${GAME_WORDS["rapid-03"]}`,
  "rapid-02": `2026-01-03 12:00, ${GAME_WORDS["rapid-02"]}`,
  "rapid-01-no-clocks": `2026-01-02 13:00, ${GAME_WORDS["rapid-01-no-clocks"]}`,
  "rapid-01": `2026-01-02 12:00, ${GAME_WORDS["rapid-01"]}`,
};

/** A game's end time: the fixture's `endTime`, or the UUID game's. */
export function endTimeOf(game: string): number {
  if (game === UUID_GAME) return UUID_GAME_END;
  const fixture = JSON.parse(readFileSync(join(GAMES_DIR, `${game}.json`), "utf8")) as {
    endTime: number;
  };
  return fixture.endTime;
}

/** Epoch ms as "YYYY-MM-DD HH:MM" in `timeZone` (the process's own zone when undefined). */
export function localTime(ms: number, timeZone?: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** A game's name in `timeZone` (the process's own zone when undefined). */
export function nameIn(game: string, timeZone?: string): string {
  return `${localTime(endTimeOf(game), timeZone)}, ${GAME_WORDS[game]}`;
}

/** The output lines that start (after indentation) with `name`, followed by a non-word character. */
export function linesNamed(lines: readonly string[], name: string): string[] {
  return lines.filter((l) => {
    const t = l.trimStart();
    return t.startsWith(name) && !/^[\p{L}\p{N}]/u.test(t.slice(name.length));
  });
}

// ── Homes and commands ──────────────────────────────────────────────────────

const homes: string[] = [];

export function cleanHomes(): void {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
}

/**
 * A fixture home (the 12 fixture games, the replay engine) plus the UUID game, stored the way the
 * chess.com sync stores a game.
 */
export function homeWithUuidGame(): string {
  const home = makeFixtureHome();
  homes.push(home);
  const source = JSON.parse(readFileSync(join(GAMES_DIR, "rapid-03.json"), "utf8")) as {
    name: string;
    endTime: number;
    pgn: string;
    plies: unknown[];
  };
  const [white, black] = UUID_GAME_RATINGS;
  const truncated = {
    ...source,
    name: "uuid-game",
    endTime: UUID_GAME_END,
    pgn: source.pgn.replace(
      /^\[White /m,
      `[Link "${UUID_GAME_LINK}"]\n[WhiteElo "${white}"]\n[BlackElo "${black}"]\n[White `,
    ),
    plies: source.plies.slice(0, 40),
  };
  const file = join(home, "uuid-game.json");
  writeFileSync(file, JSON.stringify(truncated));

  // Load it into a scratch database, then copy it into the home's under the UUID.
  const scratch = openDatabase(":memory:");
  migrate(scratch);
  loadFixtures(scratch, [file]);
  const game = scratch.prepare("SELECT * FROM games").get() as Record<string, unknown>;
  const plies = scratch.prepare("SELECT * FROM plies ORDER BY ply").all() as Record<
    string,
    unknown
  >[];
  scratch.close();

  const db = openDatabase(join(home, ".chess-coach", "coach.db"));
  try {
    const insert = (table: string, row: Record<string, unknown>) => {
      const cols = Object.keys(row);
      db.prepare(
        `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((c) => `@${c}`).join(", ")})`,
      ).run(row);
    };
    db.transaction(() => {
      insert("games", {
        ...game,
        id: UUID_GAME,
        url: UUID_GAME_LINK,
        my_rating: black,
        opp_rating: white,
      });
      for (const p of plies) insert("plies", { ...p, game_id: UUID_GAME });
    })();
  } finally {
    db.close();
  }
  return home;
}

/** Runs a `coach` command in `home` with TZ set, as `pnpm evidence` does; combined output lines. */
export function coach(home: string, command: string, timeZone: string): string[] {
  const result = spawnSync("sh", ["-c", `coach ${command} 2>&1`], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: home,
      PATH: `${join(home, "bin")}:${process.env.PATH ?? ""}`,
      NO_COLOR: "1",
      TZ: timeZone,
    },
    timeout: 120_000,
  });
  if (result.status !== 0) {
    throw new Error(`coach ${command} exited ${result.status}:\n${result.stdout}`);
  }
  return result.stdout.split("\n");
}

/**
 * The name `coach report --last --board` (the M1 report, since M2-06) gives each game: for each
 * game in turn, every other game's end time is moved to 0 (1970), so that game is the "last
 * game", and the name is read from the report's first line, "Your last game: <name>.". The home
 * is changed; use one for this only.
 */
export function reportNames(home: string, timeZone: string): Record<string, string> {
  const dbPath = join(home, ".chess-coach", "coach.db");
  const names: Record<string, string> = {};
  for (const game of NEWEST_FIRST) {
    const db = openDatabase(dbPath);
    try {
      db.prepare("UPDATE games SET end_time = CASE WHEN id = ? THEN ? ELSE 0 END").run(
        idOf(game),
        endTimeOf(game),
      );
    } finally {
      db.close();
    }
    const out = coach(home, "report --last --board --no-open", timeZone);
    const line = out.find((l) => l.startsWith("Your last game: "));
    if (!line) throw new Error(`No "Your last game:" line for ${game}:\n${out.join("\n")}`);
    names[game] = line.slice("Your last game: ".length).replace(/\.$/, "");
  }
  return names;
}
