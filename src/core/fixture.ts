/** The fixture format shared by M0-04 (schema tests) and M0-05 (game fixtures). */

import type { Color, EpochMs } from "./chess.ts";
import type { Ply } from "./game.ts";

/** One ply in a fixture: the `plies` columns a PGN alone determines. */
export type FixturePly = Pick<
  Ply,
  "fenBefore" | "fenAfter" | "fenKeyBefore" | "san" | "uci" | "side" | "clockMsAfter" | "clockKnown"
>;

/**
 * An anonymised real or constructed game. The PGN keeps only moves, `[%clk]` comments and the
 * `TimeControl`, `Result` and `Termination` tags; the players are `Me` and `Opponent`.
 */
export interface FixtureGame {
  /** File-safe name, e.g. "missed-rook-skewer". */
  name: string;
  /** What the fixture is for. */
  description: string;
  /** The colour `Me` played. */
  myColor: Color;
  /**
   * A dummy `games.end_time` (M1-00 AC9), so "the last game" is well defined in tests and
   * evidence. Fixed values, not the real dates. Absent means 0.
   */
  endTime?: EpochMs | undefined;
  pgn: string;
  /** In order, ply 1 first. */
  plies: FixturePly[];
}
