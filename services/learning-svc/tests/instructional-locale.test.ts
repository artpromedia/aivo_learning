/**
 * Instructional locale + language state (requirement 9 / D9).
 *
 * The failure this pins shut: "locale silently falls back to English". A
 * learner whose instruction is Spanish gets English words today, and that is
 * acceptable ONLY while the response says so. These tests hold the two halves
 * of that promise:
 *
 *   1. the state is derived, not asserted: `fallbackApplied` is exactly
 *      `servedLocale !== requestedLocale`, so there is no way to serve English
 *      under a Spanish label;
 *   2. every locale-bearing cache key clamps to the language its words are
 *      actually in, so the cross-learner caches (generated scripts, explainer
 *      storyboards) can never be seeded with an English row stamped `es`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  INSTRUCTIONAL_CONTENT_LOCALES,
  languageStateFor,
  serveLocaleFor,
} from "../src/services/instructional-locale.js";
import { generatedScriptLocaleFor } from "../src/services/lesson-script-generator.js";
import { explainerLocaleFor } from "../src/services/lesson-explainer.js";

test("an English learner is served English with no fallback claimed", () => {
  const state = languageStateFor({ instructionalLocale: "en", source: "learnerOverride" });
  assert.equal(state.requestedLocale, "en");
  assert.equal(state.servedLocale, "en");
  assert.equal(state.fallbackApplied, false);
  assert.equal(state.source, "learnerOverride");
  assert.equal(state.clientLocale, null);
});

test("a Spanish learner is served English AND told so", () => {
  const state = languageStateFor({ instructionalLocale: "es", source: "learnerOverride" });
  assert.equal(state.requestedLocale, "es");
  assert.equal(state.servedLocale, "en");
  assert.equal(state.fallbackApplied, true);
});

test("fallbackApplied is derived from the two locales, for every supported locale", () => {
  for (const locale of ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const) {
    const state = languageStateFor({ instructionalLocale: locale, source: "familyDefault" });
    assert.equal(
      state.fallbackApplied,
      state.servedLocale !== state.requestedLocale,
      `${locale}: fallbackApplied must equal servedLocale !== requestedLocale`,
    );
    assert.equal(state.requestedLocale, locale, "the requested locale is reported verbatim");
  }
});

test("the client's chrome locale is recorded, normalized, and never becomes the answer", () => {
  const state = languageStateFor({
    instructionalLocale: "en",
    source: "familyDefault",
    clientLocale: "es-MX",
  });
  // The parent may read the dashboard in Spanish while the child is taught in
  // English. Instruction wins; the hint is recorded, not obeyed.
  assert.equal(state.clientLocale, "es");
  assert.equal(state.requestedLocale, "en");
  assert.equal(state.servedLocale, "en");
  assert.equal(state.fallbackApplied, false);
});

test("an unresolvable client locale is null, not a guess", () => {
  assert.equal(languageStateFor({ instructionalLocale: "en", source: "default", clientLocale: "klingon" }).clientLocale, null);
  assert.equal(languageStateFor({ instructionalLocale: "en", source: "default", clientLocale: "" }).clientLocale, null);
});

test("the serve clamp only admits locales the content pipeline can write", () => {
  assert.deepEqual([...INSTRUCTIONAL_CONTENT_LOCALES], ["en"]);
  assert.equal(serveLocaleFor("en"), "en");
  assert.equal(serveLocaleFor("es"), "en");
  assert.equal(serveLocaleFor("zh-TW"), "en");
  assert.equal(serveLocaleFor(null), "en");
  assert.equal(serveLocaleFor("nonsense"), "en");
});

test("cache keys are stamped with the language their words are actually in", () => {
  // Generated-script cells and explainer assets are shared across learners, so
  // a locale stamp that lies would serve English to everyone who asked for
  // that language while the row claimed otherwise.
  assert.equal(generatedScriptLocaleFor("es"), "en");
  assert.equal(generatedScriptLocaleFor("EN"), "en");
  assert.equal(generatedScriptLocaleFor(undefined), "en");
  assert.equal(explainerLocaleFor("es"), "en");
  assert.equal(explainerLocaleFor("en"), "en");
  assert.equal(explainerLocaleFor(null), "en");
});
