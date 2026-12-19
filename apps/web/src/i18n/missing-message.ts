/**
 * What next-intl does when a message cannot be resolved (design sweep P1;
 * the owner approved the default on 17 Dec).
 *
 * next-intl's own fallback returns `namespace.key`, so production printed
 * `learningExperience.projects.responseModes.writing` to learners. Catalogs
 * are already deep-merged over English (`loadMessages`), so a key that still
 * cannot be resolved has no English message either. In production that
 * renders NOTHING and records the key path (never a message value) through
 * ./fallbackTelemetry. Development and tests keep the key path on screen and
 * the console error, so the defect is seen and fixed where it was made.
 *
 * The registry test (./__tests__/server-enum-keys.test.ts) is what keeps the
 * gap from shipping; this only stops a gap that did ship from showing a
 * learner the inside of the catalog.
 */
import type { IntlError } from "next-intl";
import { recordMissingMessage } from "./fallbackTelemetry";

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production";
}

export interface MessageFallbackInput {
  error: IntlError;
  key: string;
  namespace?: string;
}

/** `getMessageFallback` for both the request config and the client provider. */
export function messageFallback(
  { error, key, namespace }: MessageFallbackInput,
  production: boolean = isProductionRuntime(),
): string {
  const path = namespace ? `${namespace}.${key}` : key;
  if (!production) return path;
  recordMissingMessage({ key: path, code: String(error.code) });
  return "";
}

/** `onError` for both: quiet in production (the fallback records the key), loud elsewhere. */
export function onIntlError(error: IntlError, production: boolean = isProductionRuntime()): void {
  if (production) return;
  // eslint-disable-next-line no-console
  console.error(error);
}
