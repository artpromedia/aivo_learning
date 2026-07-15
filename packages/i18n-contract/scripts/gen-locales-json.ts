/**
 * Emit `locales.json` from the canonical TypeScript registry so non-TypeScript consumers
 * (notably the Python `services/ai-svc`) share the exact same locale truth. Run via
 * `pnpm --filter @aivo/i18n-contract gen:json`. `index.test.ts`'s parity check fails CI if the
 * committed JSON ever drifts from the source.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  LOCALES,
  DO_NOT_TRANSLATE,
  IDENTICAL_ALLOWED,
  TUTOR_NAMES,
  OG_LOCALE,
  HREFLANG,
  TTS_BCP47,
} from "../src/index.js";

const payload = {
  $generated: "DO NOT EDIT — run `pnpm --filter @aivo/i18n-contract gen:json`. Source: src/index.ts.",
  defaultLocale: DEFAULT_LOCALE,
  supportedLocales: [...SUPPORTED_LOCALES],
  locales: Object.fromEntries(SUPPORTED_LOCALES.map((id) => [id, LOCALES[id]])),
  ogLocale: OG_LOCALE,
  hreflang: HREFLANG,
  ttsBcp47: TTS_BCP47,
  doNotTranslate: [...DO_NOT_TRANSLATE],
  identicalAllowed: [...IDENTICAL_ALLOWED],
  tutorNames: [...TUTOR_NAMES],
};

const out = fileURLToPath(new URL("../locales.json", import.meta.url));
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n");
console.log(`Wrote ${out}`);
