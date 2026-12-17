/** Clock tags and time themes: spec sections 6.4 and 6.5. */

/** The owner's clock after a move, bucketed (spec 6.4). */
export type TimeBucket = "time_trouble" | "low" | "comfortable" | "unknown";

/** Time-management themes that compete with the pattern themes (spec 6.5). */
export type TimeTheme = "time_trouble" | "rushing";
