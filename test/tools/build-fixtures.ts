/**
 * Builds fixture files from raw chess.com archive responses (M0-05). Run it locally; the raw
 * files and the selection file stay outside the repository, because they hold real names,
 * game ids and the owner's username.
 *
 *   node test/tools/build-fixtures.ts <username> <selection.json>
 *
 * selection.json:
 *   {
 *     "games": [{ "archive": "/tmp/2026-12.json", "uuid": "…", "name": "missed-rook-skewer",
 *                 "description": "…", "stripClocks": false }],
 *     "archives": [{ "archive": "/tmp/2026-11.json", "name": "archive-2026-11", "limit": 3 }]
 *   }
 *
 * Games go to test/fixtures/games/<name>.json and archives to test/fixtures/chesscom/<name>.json.
 *
 * Regenerating the committed game fixtures from their own anonymised PGNs (no raw data
 * needed), e.g. after a change to the ply generator (M1-00):
 *
 *   node test/tools/build-fixtures.ts --regenerate
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { FixtureGame } from "../../src/core/index.ts";
import { anonymiseArchive, anonymisePgn, stripClocks } from "./anonymise.ts";
import { fixtureFromPgn } from "./plies.ts";

interface Selection {
  games: Array<{
    archive: string;
    uuid: string;
    name: string;
    description: string;
    stripClocks?: boolean;
  }>;
  archives: Array<{ archive: string; name: string; limit?: number }>;
}

const FIXTURES = fileURLToPath(new URL("../fixtures/", import.meta.url));

type RawGame = Record<string, unknown> & { uuid: string; pgn: string };

function readArchive(path: string): { games: RawGame[] } {
  return JSON.parse(readFileSync(path, "utf8"));
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function build(username: string, selection: Selection): string[] {
  const written: string[] = [];
  for (const pick of selection.games) {
    const raw = readArchive(pick.archive).games.find((g) => g.uuid === pick.uuid);
    if (!raw) throw new Error(`Game for fixture ${pick.name} not found in ${pick.archive}`);
    let pgn = anonymisePgn(raw.pgn, username);
    if (pick.stripClocks) pgn = stripClocks(pgn);
    const path = `${FIXTURES}games/${pick.name}.json`;
    writeFileSync(path, json(fixtureFromPgn(pick.name, pick.description, pgn)));
    written.push(path);
  }
  for (const pick of selection.archives) {
    const path = `${FIXTURES}chesscom/${pick.name}.json`;
    writeFileSync(path, json(anonymiseArchive(readArchive(pick.archive), username, pick.limit)));
    written.push(path);
  }
  return written;
}

const DAY_MS = 86_400_000;
/** 2026-01-01T12:00:00Z: dummy dates only, unrelated to when the games were played. */
const DUMMY_EPOCH_MS = Date.UTC(2026, 0, 1, 12);

/**
 * Dummy `endTime` per fixture (M1-00 AC9): distinct, in a fixed order, with the
 * missed-rook-skewer game the most recent, as it is in the owner's history (spec 6.3).
 */
export function dummyEndTime(name: string): number {
  if (name === "missed-rook-skewer") return DUMMY_EPOCH_MS + 30 * DAY_MS;
  const match = /^rapid-(\d+)(-no-clocks)?$/.exec(name);
  if (!match) throw new Error(`No dummy end time for fixture ${name}`);
  return DUMMY_EPOCH_MS + Number(match[1]) * DAY_MS + (match[2] ? 3_600_000 : 0);
}

/** Rebuilds every committed game fixture from its own PGN, keeping name, description and colour. */
export function regenerate(): string[] {
  const dir = `${FIXTURES}games/`;
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => {
      const old = JSON.parse(readFileSync(dir + file, "utf8")) as FixtureGame;
      const fresh = fixtureFromPgn(old.name, old.description, old.pgn);
      if (fresh.myColor !== old.myColor) throw new Error(`Colour changed for ${old.name}`);
      const { name, description, myColor, pgn, plies } = fresh;
      const game: FixtureGame = {
        name,
        description,
        myColor,
        endTime: dummyEndTime(name),
        pgn,
        plies,
      };
      writeFileSync(dir + file, json(game));
      return dir + file;
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--regenerate") {
  for (const path of regenerate()) console.log(path);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [username, selectionPath] = process.argv.slice(2);
  if (!username || !selectionPath) {
    console.error("Usage: node test/tools/build-fixtures.ts <username> <selection.json>");
    process.exit(2);
  }
  const written = build(username, JSON.parse(readFileSync(selectionPath, "utf8")));
  for (const path of written) console.log(path);
}
