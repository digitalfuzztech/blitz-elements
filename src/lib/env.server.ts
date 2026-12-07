import "@tanstack/react-start/server-only";
import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);
const optionalUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);
const serverEnvironmentSchema = z.object({
  APP_ORIGIN: optionalUrl,
  DATABASE_URL: optionalString,
  AUTH_SECRET: optionalString,
  AUTH_BASE_URL: optionalUrl,
  EMAIL_FROM: optionalString,
  EMAIL_API_KEY: optionalString,
});

/** Accept explicit runtime bindings or local environment values.
 * Values are optional during Phase 1; each future integration must require its
 * own settings at startup. Never return this object from loaders/server functions.
 */
export function readServerEnvironment(source: Record<string, unknown>) {
  const result = serverEnvironmentSchema.safeParse(source);
  if (!result.success) {
    // Report names only, never the input or provider secrets.
    const names = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new Error(
      `Invalid server environment variables: ${names.join(", ")}`,
    );
  }
  return result.data;
}
