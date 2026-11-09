import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  LOCALE_NATIVE_NAMES,
  LOCALE_ENGLISH_NAMES as CONTRACT_ENGLISH_NAMES,
  TONE_CRITICAL_NAMESPACES as CONTRACT_TONE_CRITICAL,
} from "@aivo/i18n-contract";

/**
 * Locale + model configuration for the machine-translation pass.
 *
 * The locale list, endonyms, and English names now come straight from the canonical
 * `@aivo/i18n-contract` registry — `config.test.ts` still asserts parity with the runtime
 * `src/i18n/request.ts`, but both sides now resolve to the same single source of truth, so
 * they can no longer drift. English is the source; everything else is a target.
 */
export const SOURCE_LOCALE = DEFAULT_LOCALE;
export type TargetLocale = Exclude<(typeof SUPPORTED_LOCALES)[number], "en">;
export const TARGET_LOCALES: TargetLocale[] = SUPPORTED_LOCALES.filter(
  (l): l is TargetLocale => l !== DEFAULT_LOCALE,
);
export const ALL_LOCALES = [...SUPPORTED_LOCALES] as const;

/** Native name of each language — used in the translation prompt. */
export const LOCALE_ENDONYMS: Record<string, string> = LOCALE_NATIVE_NAMES;

/** English name of each target language — the model grounds better with both. */
export const LOCALE_ENGLISH_NAMES: Record<string, string> = CONTRACT_ENGLISH_NAMES;

/**
 * Tone-critical, human-facing surfaces. Sourced from the contract so the strongest-model
 * routing matches the platform-wide definition of which namespaces are read by children or
 * carry the public brand voice.
 */
export const TONE_CRITICAL_NAMESPACES = CONTRACT_TONE_CRITICAL;

export const MODEL_TONE_CRITICAL = "claude-opus-4-8";
export const MODEL_DEFAULT = "claude-sonnet-4-6";

/** Pick the model for a namespace, honouring an explicit `--model` override. */
export function modelForNamespace(namespace: string, override?: string): string {
  if (override) return override;
  return TONE_CRITICAL_NAMESPACES.has(namespace) ? MODEL_TONE_CRITICAL : MODEL_DEFAULT;
}

/** apps/web/messages — resolved relative to this file, independent of cwd. */
export const MESSAGES_DIR = fileURLToPath(new URL("../../messages/", import.meta.url));

export function catalogPath(locale: string): string {
  return path.join(MESSAGES_DIR, `${locale}.json`);
}
