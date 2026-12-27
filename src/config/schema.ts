/**
 * The zod schema for `~/.chess-coach/config.json` (spec 2.1 S1, 5, 12) and its defaults.
 * The LLM model ID and prices below are the only ones in `src/` (spec 7.3); they are
 * estimates that M4-01 re-verifies.
 */

import { z } from "zod";
import {
  type Config,
  ConfigInvalidError,
  DEFAULT_THRESHOLDS,
  DEFAULT_TIME_CLASSES,
  type ThresholdName,
} from "../core/index.ts";
import { DEFAULT_DB_PATH } from "../db/index.ts";

/** LLM settings used when the config has none. Explanations are off until M4. */
export const DEFAULT_LLM: Config["llm"] = {
  enabled: false,
  model: "claude-opus-5-5",
  effort: "low",
  pricing: { inputPerMTok: 4, outputPerMTok: 20 },
};

const TIME_CLASSES = ["bullet", "blitz", "rapid", "daily"] as const;

const thresholdNames = Object.keys(DEFAULT_THRESHOLDS) as ThresholdName[];
const thresholdsSchema = z
  .strictObject(
    Object.fromEntries(thresholdNames.map((name) => [name, z.number().finite().optional()])) as {
      [K in ThresholdName]: z.ZodOptional<z.ZodNumber>;
    },
  )
  .optional();

/**
 * Objects are loose: fields the schema doesn't know are kept, so `coach init` never drops a
 * field the owner added by hand. Threshold names are strict, because an unknown one is a typo.
 */
export const configSchema = z.looseObject({
  username: z.string().trim().min(1, "must not be empty"),
  timeClasses: z
    .array(z.enum(TIME_CLASSES))
    .min(1, "list at least one time class")
    .default(() => [...DEFAULT_TIME_CLASSES]),
  engine: z.looseObject({ path: z.string().min(1, "must not be empty") }),
  dbPath: z.string().min(1, "must not be empty").default(DEFAULT_DB_PATH),
  llm: z
    .looseObject({
      enabled: z.boolean().default(DEFAULT_LLM.enabled),
      model: z.string().default(DEFAULT_LLM.model),
      effort: z.string().default(DEFAULT_LLM.effort),
      pricing: z
        .looseObject({
          inputPerMTok: z.number().nonnegative(),
          outputPerMTok: z.number().nonnegative(),
        })
        .default(() => ({ ...DEFAULT_LLM.pricing })),
    })
    .default(() => ({ ...DEFAULT_LLM, pricing: { ...DEFAULT_LLM.pricing } })),
  userAgentContact: z.string().trim().min(1, "remove it or give contact text").optional(),
  thresholds: thresholdsSchema,
  countMissedMate: z.boolean().optional(),
});

const WHOLE_FILE = "(whole file)";

export interface ParseOptions {
  /** Fields whose values `coach init` supplied, e.g. "username". */
  fromInit?: readonly string[];
}

/** `["timeClasses", 0]` → `timeClasses[0]`. */
export function fieldName(path: readonly PropertyKey[]): string {
  let name = "";
  for (const key of path) {
    if (typeof key === "number") name += `[${key}]`;
    else name += name ? `.${String(key)}` : String(key);
  }
  return name || WHOLE_FILE;
}

/** Drops keys whose value is `undefined`, so the result fits `exactOptionalPropertyTypes`. */
function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

/**
 * Validates a parsed config file and fills in defaults.
 *
 * The error's fix says to edit the field (spec 15, question 12). It also offers `coach init`
 * for the whole file, which `--force` replaces, and for the `fromInit` fields: values
 * `coach init` was just given, which may be in no file yet.
 *
 * @throws ConfigInvalidError naming the first field at fault.
 */
export function parseConfig(raw: unknown, { fromInit = [] }: ParseOptions = {}): Config {
  const result = configSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = fieldName(issue?.path ?? []);
    throw new ConfigInvalidError(field, issue?.message ?? "invalid", {
      cause: result.error,
      editField: field !== WHOLE_FILE && !fromInit.includes(field),
    });
  }
  const { thresholds, ...rest } = result.data;
  const config = withoutUndefined(rest) as Config;
  if (thresholds) config.thresholds = withoutUndefined(thresholds) as Config["thresholds"] & {};
  return config;
}
