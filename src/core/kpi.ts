/** `kpi_snapshots`: spec sections 1 and 5. */

import type { IsoDate, TimeClass } from "./chess.ts";
import type { Theme } from "./patterns.ts";

export interface KpiSnapshot {
  date: IsoDate;
  /** Blunders per game over the last 20 analysed games. */
  blundersPerGame20: number | null;
  /** Time-trouble blunders ÷ clock-known blunders. */
  ttBlunderShare: number | null;
  /** Games that reached time trouble ÷ games with clock data. */
  ttGamesShare: number | null;
  /** Blunders per 100 fast moves. */
  fastBlunderRate: number | null;
  /** Blunders per 100 other (not fast) moves. */
  otherBlunderRate: number | null;
  theme: Theme | null;
  newItemAccuracy: number | null;
  repeatAccuracy: number | null;
  /** The owner's current rating per time class. */
  ratings: Partial<Record<TimeClass, number>>;
  isBaseline: boolean;
}
