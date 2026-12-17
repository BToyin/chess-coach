/**
 * Anonymiser for real chess.com data (spec section 4, M0-05 AC6). The repository is public,
 * so a real game is committed only after this:
 *
 * - PGN: only the `White`, `Black`, `Result`, `TimeControl` and `Termination` tags are kept.
 *   The players become `Me` and `Opponent`, also inside `Termination`. The movetext keeps
 *   the moves and `[%clk]` comments; every other comment, NAG and variation is dropped.
 * - Archive JSON: usernames replaced, and game URLs, ids, ratings and other identifying
 *   fields replaced with fixed dummy values.
 */

import { type ChildNode, type PgnNodeData, parseComment, parsePgn } from "chessops/pgn";

export const ME = "Me";
export const OPPONENT = "Opponent";

/** The only PGN tags a committed game may have. */
export const ALLOWED_TAGS = ["White", "Black", "Result", "TimeControl", "Termination"] as const;

const TAG_ORDER: readonly string[] = ALLOWED_TAGS;

/** Formats seconds the way chess.com writes `[%clk]`: H:MM:SS, with tenths when present. */
export function formatClock(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const whole = Math.floor(tenths / 10);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const frac = tenths % 10 ? `.${tenths % 10}` : "";
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${frac}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replaces each name, matched case-insensitively as a whole word, with its stand-in. */
function replaceNames(text: string, names: ReadonlyArray<[string, string]>): string {
  return names.reduce(
    (out, [name, standIn]) =>
      name
        ? out.replace(new RegExp(`(?<![\\w-])${escapeRegExp(name)}(?![\\w-])`, "gi"), standIn)
        : out,
    text,
  );
}

function sameUser(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Anonymises one PGN. `myUsername` is compared case-insensitively with the `White` and
 * `Black` tags (spec 5); the call fails if the owner played neither side.
 */
export function anonymisePgn(pgn: string, myUsername: string): string {
  const games = parsePgn(pgn);
  const game = games[0];
  if (!game || games.length !== 1) throw new Error("Expected exactly one game in the PGN");

  const white = game.headers.get("White") ?? "";
  const black = game.headers.get("Black") ?? "";
  let iAmWhite: boolean;
  if (sameUser(white, myUsername)) iAmWhite = true;
  else if (sameUser(black, myUsername)) iAmWhite = false;
  else throw new Error("The owner's username is neither White nor Black in this game");

  const names: Array<[string, string]> = iAmWhite
    ? [
        [white, ME],
        [black, OPPONENT],
      ]
    : [
        [black, ME],
        [white, OPPONENT],
      ];

  const tags = new Map<string, string>([
    ["White", iAmWhite ? ME : OPPONENT],
    ["Black", iAmWhite ? OPPONENT : ME],
  ]);
  for (const tag of ["Result", "TimeControl", "Termination"]) {
    const value = game.headers.get(tag);
    if (value !== undefined) tags.set(tag, replaceNames(value, names));
  }

  const header = TAG_ORDER.filter((tag) => tags.has(tag))
    .map((tag) => `[${tag} "${(tags.get(tag) ?? "").replace(/["\\]/g, "")}"]`)
    .join("\n");

  const tokens: string[] = [];
  let ply = 0;
  let node: ChildNode<PgnNodeData> | undefined = game.moves.children[0];
  while (node) {
    const moveNumber = Math.floor(ply / 2) + 1;
    tokens.push(ply % 2 === 0 ? `${moveNumber}.` : `${moveNumber}...`, node.data.san);
    const clock = (node.data.comments ?? [])
      .map((comment) => parseComment(comment).clock)
      .find((c) => c !== undefined);
    if (clock !== undefined) tokens.push(`{[%clk ${formatClock(clock)}]}`);
    ply++;
    node = node.children[0];
  }
  tokens.push(tags.get("Result") ?? "*");

  return `${header}\n\n${tokens.join(" ")}\n`;
}

/** Removes every `[%clk]` comment, for the fixture without clocks (AC2). */
export function stripClocks(pgn: string): string {
  return pgn.replace(/ \{\[%clk [^\]]*\]\}/g, "");
}

/** Fixed dummy values used in anonymised chess.com JSON. */
export const DUMMY = {
  rating: 1500,
  endTime: 1_700_000_000,
  playerUuid: "00000000-0000-0000-0000-000000000000",
} as const;

type Json = Record<string, unknown>;

function dummyGameUuid(index: number): string {
  return `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`;
}

function anonymisePlayer(player: Json, isMe: boolean): Json {
  const username = isMe ? ME : OPPONENT;
  return {
    rating: DUMMY.rating,
    result: player.result,
    "@id": `https://example.invalid/player/${username.toLowerCase()}`,
    username,
    uuid: DUMMY.playerUuid,
  };
}

/**
 * Anonymises one monthly archive response (`/pub/player/{username}/games/{YYYY}/{MM}`).
 * Each game keeps only the fields the app reads; `limit` keeps the first N games.
 */
export function anonymiseArchive(archive: { games: Json[] }, myUsername: string, limit = Infinity) {
  return {
    games: archive.games.slice(0, limit).map((game, index) => {
      const white = game.white as Json;
      const black = game.black as Json;
      const iAmWhite = sameUser(String(white.username), myUsername);
      if (!iAmWhite && !sameUser(String(black.username), myUsername)) {
        throw new Error(`Game ${index}: the owner's username is neither white nor black`);
      }
      const uuid = dummyGameUuid(index);
      return {
        url: `https://example.invalid/game/${uuid}`,
        pgn: anonymisePgn(String(game.pgn), myUsername),
        time_control: game.time_control,
        end_time: DUMMY.endTime + index * 3600,
        rated: game.rated,
        uuid,
        initial_setup: game.initial_setup,
        fen: game.fen,
        time_class: game.time_class,
        rules: game.rules,
        white: anonymisePlayer(white, iAmWhite),
        black: anonymisePlayer(black, !iAmWhite),
      };
    }),
  };
}
