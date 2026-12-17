/**
 * The privacy check behind the CI test (spec section 4, M0-05 AC7). The repository is
 * public, so no committed file may link to a chess.com game or player, and every committed
 * PGN or golden-set game must be anonymised.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ALLOWED_TAGS, ME, OPPONENT } from "../tools/anonymise.ts";

const PLAYERS = new Set([ME, OPPONENT]);
const ALLOWED = new Set<string>(ALLOWED_TAGS);

/** A chess.com game or player link. Templates such as `/pub/player/{username}` don't match. */
const CHESSCOM_LINK =
  /chess\.com\/(?:game\/(?:live|daily)\/|(?:live|daily)\/game\/|analysis\/game\/(?:live|daily)\/|member\/|pub\/player\/)[A-Za-z0-9_-]+/i;

/** Files whose PGNs and usernames are checked: fixtures, golden sets and any .pgn file. */
function holdsGames(path: string): boolean {
  return /^(test\/fixtures|evals)\//.test(path) || path.endsWith(".pgn");
}

function pgnsIn(path: string, text: string): string[] {
  if (path.endsWith(".pgn")) return [text];
  if (!path.endsWith(".json")) return [];
  const found: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === "string") {
      if (/^\[\w+ "/m.test(value)) found.push(value);
    } else if (Array.isArray(value)) {
      value.forEach(walk);
    } else if (value && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) {
        if (key === "username" && typeof inner === "string" && !PLAYERS.has(inner)) {
          found.push(`[White "${inner}"]`);
        }
        walk(inner);
      }
    }
  };
  walk(JSON.parse(text));
  return found;
}

/** Returns one line per problem found in a file; empty when the file is clean. */
export function checkFile(path: string, text: string): string[] {
  const problems: string[] = [];
  const link = CHESSCOM_LINK.exec(text);
  if (link) problems.push(`${path}: chess.com game or player link "${link[0]}"`);
  if (!holdsGames(path)) return problems;

  for (const pgn of pgnsIn(path, text)) {
    for (const [, tag, value] of pgn.matchAll(/^\[(\w+) "([^"]*)"\]/gm)) {
      if (!tag) continue;
      if (!ALLOWED.has(tag)) problems.push(`${path}: PGN tag ${tag} is not allowed`);
      if ((tag === "White" || tag === "Black") && !PLAYERS.has(value ?? "")) {
        problems.push(`${path}: player "${value}" is not Me or Opponent`);
      }
      const winner = tag === "Termination" ? /^(\S+) won\b/.exec(value ?? "")?.[1] : undefined;
      if (winner && !PLAYERS.has(winner)) {
        problems.push(`${path}: Termination names "${winner}"`);
      }
    }
  }
  return problems;
}

/** Every file git would commit: tracked files plus untracked ones that aren't ignored. */
export function repositoryFiles(root: string): string[] {
  return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter((path) => path && path !== "pnpm-lock.yaml" && !path.startsWith("spikes/"));
}

export function checkRepository(root: string): string[] {
  return repositoryFiles(root).flatMap((path) => {
    let text: string;
    try {
      text = readFileSync(`${root}/${path}`, "utf8");
    } catch {
      return []; // deleted but not yet staged
    }
    return checkFile(path, text);
  });
}
