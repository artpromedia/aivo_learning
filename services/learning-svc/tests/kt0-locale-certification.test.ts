/**
 * K-T0 — the per-language, per-subject switch, wired into serving.
 *
 * Every lesson-serving path in learning-svc asks the locale certification
 * gate (`decideServingLocale` → `gateInstructionalLocale`) for the language
 * of the subject it serves: the prepare language state, the generated-script
 * cache keys (active and promoted), the certified-variant key and the
 * explainer profile. These tests pin:
 *   - with the committed registry, every non-English request serves English
 *     with fallbackApplied=true, for every tutor (nothing changes today);
 *   - fallbackApplied is always present and derived;
 *   - each serving path calls the gate (observer) and obeys it (a fixture
 *     registry certifying Spanish math serves Spanish math and nothing else);
 *   - a certified locale serves the localized variant; a stale one falls back;
 *   - the composed lesson's own language is reconciled into the state.
 * Synthetic data only; no database, no provider.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { SUBJECT_IDS, TUTOR_SUBJECTS } from "@aivo/aivo-intelligence-contracts";
import {
  buildLocaleCertificationRegistry,
  unavailableLocaleCertificationRegistry,
  type LocaleCertificationFile,
  type LocaleCertificationRegistry,
} from "@aivo/content-pack/locale-certification";
import {
  INSTRUCTIONAL_CONTENT_LOCALES,
  contentLocaleOfSource,
  decideServingLocale,
  languageStateFor,
  lessonSubjectsFor,
  localeCertificationRegistry,
  observeServingDecisionsForTest,
  reconcileServedContentLocale,
  serveLocaleFor,
  setLocaleCertificationRegistryForTest,
  type ServingPath,
} from "../src/services/instructional-locale.js";
import {
  generatedScriptLocaleFor,
  resolveCertifiedTemplate,
  resolveLeveledTemplate,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";
import { explainerLocaleFor, safeExplainerProfile } from "../src/services/lesson-explainer.js";
import {
  certifiedVariantLocaleFor,
  queueContentVariantRequest,
  selectCertifiedVariant,
} from "../src/services/content-variant-gate.js";

const TUTORS = Object.keys(TUTOR_SUBJECTS);
const TARGET_LOCALES = SUPPORTED_LOCALES.filter((l) => l !== "en");

afterEach(() => {
  setLocaleCertificationRegistryForTest(null);
  observeServingDecisionsForTest(null);
});

/** Synthetic per-locale file: English certified (baseline), others not. */
function fileFor(locale: string, certify: readonly string[] = []): LocaleCertificationFile {
  return {
    kind: "aivo.locale-certification/1",
    locale,
    translationServing: "reviewed_only",
    records: SUBJECT_IDS.map((subject) => {
      const certified = locale === "en" || certify.includes(subject);
      return {
        locale,
        subject,
        interfaceTranslated: true,
        contentState: certified ? "CERTIFIED" : "UNAVAILABLE",
        modelLanguageState: certified ? "CERTIFIED" : "UNAVAILABLE",
        direction: locale === "ar" ? "rtl" : "ltr",
        tts: "UNAVAILABLE",
        asr: "UNAVAILABLE",
        ...(certified ? { certificationRef: `synthetic-test-certification:${locale}:${subject}` } : {}),
      };
    }) as LocaleCertificationFile["records"],
  };
}

/** A fixture where Spanish is certified for math only. */
function spanishMathRegistry(): LocaleCertificationRegistry {
  const { registry, issues } = buildLocaleCertificationRegistry([fileFor("en"), fileFor("es", ["math"])]);
  assert.deepEqual(issues, []);
  return registry;
}

function recordPaths(): ServingPath[] {
  const paths: ServingPath[] = [];
  observeServingDecisionsForTest(({ path }) => paths.push(path));
  return paths;
}

const CELL: LeveledCell = {
  tutorSlug: "nova",
  subject: "Math",
  skillCode: "4.NF.2",
  topic: "Comparing fractions",
  gradeTarget: "4",
  deliveryLevel: "2",
  functioningLevel: "STANDARD",
  difficultyBand: "below_grade",
  locale: "es",
  accessPlanClass: "standard",
  brainContext: { learner_id: "synthetic-learner", tenant_id: "synthetic-tenant" },
};

/** A store that records the cell it is asked for and never has a row. */
function recordingStore(): { store: ScriptStore; asked: LeveledCell[] } {
  const asked: LeveledCell[] = [];
  return {
    asked,
    store: {
      loadActive: async (cell) => {
        asked.push(cell);
        return null;
      },
      save: async () => ({ id: "00000000-0000-0000-0000-00000000abcd" }),
    },
  };
}

/** A generator that never produces a usable script (no provider is called). */
const failingGenerate = (async () => {
  throw new Error("synthetic: no provider in tests");
}) as never;

/** A drizzle-shaped stand-in: every read returns no rows, every write succeeds. */
function emptyDb() {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "from", "where", "insert", "values", "onConflictDoNothing"]) chain[m] = () => chain;
  chain.orderBy = () => Object.assign(Promise.resolve([]), { limit: () => Promise.resolve([]) });
  return chain;
}

const RENDER = {
  readAloudAuto: false,
  chunking: false,
  reducedChoices: false,
  largeText: false,
  visualsFirst: false,
  simplifiedCopy: false,
  confidenceGoal: false,
  extraWaitTime: false,
} as never;

// ---------------------------------------------------------------------------
// The committed registry: nothing changes for learners today.
// ---------------------------------------------------------------------------

test("the committed registry covers exactly the platform's supported locales and every subject", () => {
  const registry = localeCertificationRegistry();
  assert.equal(registry.status, "loaded");
  assert.deepEqual(Object.keys(registry.locales).sort(), [...SUPPORTED_LOCALES].sort());
  for (const locale of SUPPORTED_LOCALES) {
    assert.deepEqual(Object.keys(registry.locales[locale]!.records).sort(), [...SUBJECT_IDS].sort(), locale);
  }
  // The derived summary keeps saying what the hard-coded list said.
  assert.deepEqual([...INSTRUCTIONAL_CONTENT_LOCALES], ["en"]);
});

test("a non-certified locale never serves non-English content, for every tutor (committed registry)", () => {
  for (const locale of TARGET_LOCALES) {
    for (const tutor of TUTORS) {
      const state = languageStateFor({ instructionalLocale: locale, source: "learnerOverride", subjects: lessonSubjectsFor(tutor) });
      assert.equal(state.servedLocale, "en", `${locale}/${tutor}`);
      assert.equal(state.fallbackApplied, true);
      assert.equal(state.fallbackReason, "CONTENT_UNCERTIFIED");
      assert.equal(state.machineTranslated, false);
      assert.equal(generatedScriptLocaleFor(locale, tutor), "en");
      assert.equal(certifiedVariantLocaleFor(locale, tutor), "en");
      assert.equal(explainerLocaleFor(locale, tutor), "en");
    }
  }
});

test("fallbackApplied is always present and derived; English never claims a fallback", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const subjects of [undefined, ["math"], ["reading", "writing"], []]) {
      const state = languageStateFor({ instructionalLocale: locale, source: "familyDefault", subjects });
      assert.equal(typeof state.fallbackApplied, "boolean");
      assert.equal(state.fallbackApplied, state.servedLocale !== state.requestedLocale);
      assert.equal(state.fallbackReason === null, !state.fallbackApplied, `${locale}: a reason exactly when it fell back`);
      if (locale === "en") assert.equal(state.fallbackApplied, false);
    }
  }
});

// ---------------------------------------------------------------------------
// Each serving path calls the gate.
// ---------------------------------------------------------------------------

test("each lesson-serving path asks the gate", async () => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  delete process.env.LESSON_IMAGE_DIGEST;
  const LOG = { warn: () => {}, info: () => {} };
  const expectPath = async (path: ServingPath, run: () => unknown) => {
    const paths = recordPaths();
    await run();
    assert.ok(paths.includes(path), `${path} must be decided by the gate (saw: ${paths.join(", ") || "nothing"})`);
  };

  await expectPath("lesson_prepare", () => languageStateFor({ instructionalLocale: "es", source: "learnerOverride", subjects: ["math"] }));
  await expectPath("lesson_prepare", () => serveLocaleFor("es", ["math"]));
  await expectPath("generated_script_key", () => generatedScriptLocaleFor("es", "nova"));
  await expectPath("generated_script_key", () => resolveLeveledTemplate(recordingStore().store, CELL, LOG, failingGenerate));
  await expectPath("generated_script_key", () => resolveCertifiedTemplate(emptyDb(), CELL, LOG));
  await expectPath("certified_variant_key", () => certifiedVariantLocaleFor("es", "nova"));
  await expectPath("certified_variant_key", () =>
    selectCertifiedVariant(emptyDb(), { tutorSlug: "nova", skillCode: "4.NF.2", targetGrade: "4", readingDemand: "2", locale: "es", responseMode: "any" }),
  );
  await expectPath("certified_variant_key", () =>
    queueContentVariantRequest(emptyDb(), {
      tenantId: null,
      learnerId: null,
      key: { tutorSlug: "nova", skillCode: "4.NF.2", targetGrade: "4", readingDemand: "2", locale: "es", responseMode: "any" },
      reason: "synthetic",
    }),
  );
  await expectPath("explainer_profile", () => explainerLocaleFor("es", "nova"));
  await expectPath("explainer_profile", () => safeExplainerProfile({ renderProfile: RENDER, pacing: "moderate", locale: "es", tutorSlug: "nova" }));
});

test("each serving path obeys the per-subject record (Spanish certified for math only)", async () => {
  setLocaleCertificationRegistryForTest(spanishMathRegistry());
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  const LOG = { warn: () => {}, info: () => {} };

  // Prepare state: Nova (math) serves Spanish; Sage (reading + writing) and
  // Compass do not; a missing subject list demands every subject.
  const nova = languageStateFor({ instructionalLocale: "es", source: "learnerOverride", subjects: lessonSubjectsFor("nova") });
  assert.deepEqual(
    { served: nova.servedLocale, fallback: nova.fallbackApplied, reason: nova.fallbackReason },
    { served: "es", fallback: false, reason: null },
  );
  const sage = languageStateFor({ instructionalLocale: "es", source: "learnerOverride", subjects: lessonSubjectsFor("sage") });
  assert.deepEqual({ served: sage.servedLocale, fallback: sage.fallbackApplied }, { served: "en", fallback: true });
  assert.equal(serveLocaleFor("es"), "en", "without subjects every subject must be certified");
  assert.equal(serveLocaleFor("es", ["math"]), "es");

  // Generated-script cache key: the store is asked for the gated locale.
  assert.equal(generatedScriptLocaleFor("es", "nova"), "es");
  assert.equal(generatedScriptLocaleFor("es", "sage"), "en");
  const novaStore = recordingStore();
  await resolveLeveledTemplate(novaStore.store, CELL, LOG, failingGenerate);
  assert.equal(novaStore.asked[0]?.locale, "es", "certified subject: the Spanish cell is read");
  const sageStore = recordingStore();
  await resolveLeveledTemplate(sageStore.store, { ...CELL, tutorSlug: "sage", subject: "Reading & Writing" }, LOG, failingGenerate);
  assert.equal(sageStore.asked[0]?.locale, "en", "uncertified subject: the English cell is read, never a Spanish-stamped one");

  // Certified-variant key: a certified locale is matched against its own rows.
  assert.equal(certifiedVariantLocaleFor("es", "nova"), "es");
  assert.equal(certifiedVariantLocaleFor("es", "harmony"), "en");

  // Explainer profile: the gate allows Spanish math, the composer cannot
  // author it, so the storyboard stays English and says so in its locale.
  assert.equal(explainerLocaleFor("es", "nova"), "en");
  assert.equal(safeExplainerProfile({ renderProfile: RENDER, pacing: "moderate", locale: "es", tutorSlug: "nova" }).locale, "en");
});

// ---------------------------------------------------------------------------
// Localized variants, staleness, reconciliation.
// ---------------------------------------------------------------------------

test("a certified locale serves the localized variant; a stale translation falls back to English", () => {
  setLocaleCertificationRegistryForTest(spanishMathRegistry());
  const current = decideServingLocale({
    path: "lesson_prepare",
    requestedLocale: "es",
    subjects: ["math"],
    translation: { variant: { locale: "es", sourceHash: "sha256:v2", status: "reviewed" }, currentSourceHash: "sha256:v2" },
  });
  assert.deepEqual({ served: current.servedLocale, fallback: current.fallbackApplied }, { served: "es", fallback: false });

  for (const variant of [
    { locale: "es", sourceHash: "sha256:v1", status: "reviewed" as const },
    { locale: "es", sourceHash: "sha256:v2", status: "stale" as const },
  ]) {
    const stale = decideServingLocale({
      path: "lesson_prepare",
      requestedLocale: "es",
      subjects: ["math"],
      translation: { variant, currentSourceHash: "sha256:v2" },
    });
    assert.deepEqual(
      { served: stale.servedLocale, fallback: stale.fallbackApplied, reason: stale.fallbackReason },
      { served: "en", fallback: true, reason: "TRANSLATION_STALE" },
    );
  }
});

test("the composed lesson's language is reconciled into the state", () => {
  setLocaleCertificationRegistryForTest(spanishMathRegistry());
  const gated = languageStateFor({ instructionalLocale: "es", source: "learnerOverride", subjects: ["math"] });
  assert.equal(gated.servedLocale, "es");

  // An authored template is the English source: the state must say English.
  const authored = reconcileServedContentLocale(gated, contentLocaleOfSource("authored", gated.servedLocale));
  assert.deepEqual(
    { served: authored.servedLocale, fallback: authored.fallbackApplied, reason: authored.fallbackReason },
    { served: "en", fallback: true, reason: "TRANSLATION_MISSING" },
  );
  assert.equal(contentLocaleOfSource("authored_fallback", "es"), "en");
  // Generated and certified-variant content is in the locale it was keyed by.
  assert.equal(reconcileServedContentLocale(gated, contentLocaleOfSource("generated", gated.servedLocale)), gated);
  assert.equal(reconcileServedContentLocale(gated, contentLocaleOfSource("authored_variant", gated.servedLocale)), gated);

  // Today (committed registry) reconciliation is a no-op for every locale.
  setLocaleCertificationRegistryForTest(null);
  for (const locale of SUPPORTED_LOCALES) {
    const state = languageStateFor({ instructionalLocale: locale as SupportedLocale, source: "default", subjects: ["math"] });
    for (const source of ["generated", "authored", "authored_variant", "authored_fallback"] as const) {
      assert.equal(reconcileServedContentLocale(state, contentLocaleOfSource(source, state.servedLocale)), state);
    }
  }
});

test("an unreadable registry serves English to everyone and says why", () => {
  setLocaleCertificationRegistryForTest(unavailableLocaleCertificationRegistry());
  const es = languageStateFor({ instructionalLocale: "es", source: "learnerOverride", subjects: ["math"] });
  assert.deepEqual(
    { served: es.servedLocale, fallback: es.fallbackApplied, reason: es.fallbackReason },
    { served: "en", fallback: true, reason: "REGISTRY_UNAVAILABLE" },
  );
  const en = languageStateFor({ instructionalLocale: "en", source: "learnerOverride", subjects: ["math"] });
  assert.deepEqual({ served: en.servedLocale, fallback: en.fallbackApplied }, { served: "en", fallback: false });
});
