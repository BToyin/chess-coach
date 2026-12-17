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
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [username, selectionPath] = process.argv.slice(2);
  if (!username || !selectionPath) {
    console.error("Usage: node test/tools/build-fixtures.ts <username> <selection.json>");
    process.exit(2);
  }
  const written = build(username, JSON.parse(readFileSync(selectionPath, "utf8")));
  for (const path of written) console.log(path);
}
