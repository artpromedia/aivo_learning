/**
 * K-T0 — the per-language, per-subject switch.
 *
 * The committed registry (data/locale-certification) is read through the
 * SERVER-ONLY loader, and every decision goes through
 * `decideContentLocale`, which calls `gateInstructionalLocale` per subject.
 * The prompt's cases are pinned here:
 *   - a non-certified locale never serves non-English content;
 *   - fallbackApplied is always present (and always served !== requested);
 *   - a certified locale serves the localized variant;
 *   - a stale translation (source hash changed) falls back to English.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CANONICAL_SUBJECTS } from "../domain-capabilities.js";
import * as packageRoot from "../index.js";
import {
  buildLocaleCertificationRegistry,
  certificationFor,
  decideContentLocale,
  servableLocales,
  translationServingFor,
  unavailableLocaleCertificationRegistry,
  type ContentLocaleDecision,
  type LocaleCertification,
  type LocaleCertificationFile,
  type LocaleCertificationRegistry,
} from "../locale-certification.js";
import {
  LOCALE_CERTIFICATION_DATA_DIR,
  LocaleCertificationRegistryError,
  loadLocaleCertificationRegistry,
  readLocaleCertificationFiles,
} from "../server/locale-certification-registry.js";

/** The plan's ten locales (owner's language plan). */
const PLAN_LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
const TARGET_LOCALES = PLAN_LOCALES.filter((l) => l !== "en");

const committed = loadLocaleCertificationRegistry();

/** Synthetic per-locale file; every subject UNAVAILABLE unless overridden. */
function fileFor(
  locale: string,
  overrides: Partial<Record<string, Partial<LocaleCertification>>> = {},
  translationServing: LocaleCertificationFile["translationServing"] = "reviewed_only",
): LocaleCertificationFile {
  return {
    kind: "aivo.locale-certification/1",
    locale,
    translationServing,
    records: CANONICAL_SUBJECTS.map((subject) => ({
      locale,
      subject,
      interfaceTranslated: true,
      contentState: locale === "en" ? "CERTIFIED" : "UNAVAILABLE",
      modelLanguageState: locale === "en" ? "CERTIFIED" : "UNAVAILABLE",
      direction: locale === "ar" ? "rtl" : "ltr",
      tts: "UNAVAILABLE",
      asr: "UNAVAILABLE",
      ...(locale === "en" ? { certificationRef: `source-language-baseline:en:${subject}` } : {}),
      ...(overrides[subject] ?? {}),
    })) as LocaleCertificationFile["records"],
  };
}

const CERTIFIED_ES_MATH: Partial<LocaleCertification> = {
  contentState: "CERTIFIED",
  modelLanguageState: "CERTIFIED",
  certificationRef: "content-certification:math:es:v1",
};

function registryOf(...files: LocaleCertificationFile[]): LocaleCertificationRegistry {
  const { registry, issues } = buildLocaleCertificationRegistry(files);
  expect(issues).toEqual([]);
  return registry;
}

function expectHonest(decision: ContentLocaleDecision): void {
  expect(typeof decision.fallbackApplied).toBe("boolean");
  expect(decision.fallbackApplied).toBe(decision.servedLocale !== decision.requestedLocale);
  if (decision.fallbackApplied) expect(decision.fallbackReason).not.toBeNull();
  else expect(decision.fallbackReason).toBeNull();
}

describe("committed locale certification registry", () => {
  it("loads through the server loader: ten locales x sixteen subjects, no issues", () => {
    const { issues } = buildLocaleCertificationRegistry(readLocaleCertificationFiles());
    expect(issues).toEqual([]);
    expect(committed.status).toBe("loaded");
    expect(Object.keys(committed.locales).sort()).toEqual([...PLAN_LOCALES].sort());
    for (const locale of PLAN_LOCALES) {
      for (const subject of CANONICAL_SUBJECTS) {
        expect(certificationFor(committed, locale, subject), `${locale}/${subject}`).not.toBeNull();
      }
    }
  });

  it("certifies English (the source-language baseline) only, with the baseline ref", () => {
    for (const subject of CANONICAL_SUBJECTS) {
      const en = certificationFor(committed, "en", subject)!;
      expect(en.contentState).toBe("CERTIFIED");
      expect(en.modelLanguageState).toBe("CERTIFIED");
      expect(en.certificationRef).toBe(`source-language-baseline:en:${subject}`);
    }
    // A person certifies a subject by editing its record; that change must
    // update this expectation in the same commit, with its certificationRef.
    for (const locale of TARGET_LOCALES) {
      for (const subject of CANONICAL_SUBJECTS) {
        const record = certificationFor(committed, locale, subject)!;
        expect(record.contentState, `${locale}/${subject}`).toBe("UNAVAILABLE");
        expect(record.modelLanguageState, `${locale}/${subject}`).toBe("UNAVAILABLE");
        expect(record.certificationRef, `${locale}/${subject}`).toBeUndefined();
        expect(record.direction).toBe(locale === "ar" ? "rtl" : "ltr");
      }
    }
    expect(servableLocales(committed)).toEqual(["en"]);
  });

  it("defaults every locale's L-2 setting to reviewed only", () => {
    for (const locale of PLAN_LOCALES) {
      expect(committed.locales[locale]!.translationServing).toBe("reviewed_only");
      expect(translationServingFor(committed, locale, "lesson")).toBe("reviewed_only");
    }
  });
});

describe("registry validation", () => {
  const base = () => [fileFor("en"), fileFor("es")];

  it("rejects a duplicate subject, a missing subject and a foreign record locale", () => {
    const dup = fileFor("es");
    dup.records.push({ ...dup.records[0]! });
    const missing = fileFor("es");
    missing.records = missing.records.filter((r) => r.subject !== "art");
    const foreign = fileFor("es");
    foreign.records[0] = { ...foreign.records[0]!, locale: "fr" };
    for (const [bad, needle] of [[dup, "more than one record"], [missing, "art: no record"], [foreign, "not the file's"]] as const) {
      const { registry, issues } = buildLocaleCertificationRegistry([fileFor("en"), bad]);
      expect(issues.map((i) => i.message).join("\n")).toContain(needle);
      expect(registry.status).toBe("unavailable");
    }
  });

  it("rejects CERTIFIED without a certificationRef, mixed directions, a missing source file and duplicate locales", () => {
    const noRef = fileFor("es", { math: { contentState: "CERTIFIED", modelLanguageState: "CERTIFIED" } });
    const mixed = fileFor("es", { math: { direction: "rtl" } });
    expect(buildLocaleCertificationRegistry([fileFor("en"), noRef]).issues.map((i) => i.message)).toContain(
      "math: CERTIFIED without a certificationRef",
    );
    expect(buildLocaleCertificationRegistry([fileFor("en"), mixed]).issues.map((i) => i.message)).toContain(
      "records disagree on direction",
    );
    expect(buildLocaleCertificationRegistry([fileFor("es")]).issues.map((i) => i.message)).toContain(
      "the source-locale file is missing",
    );
    expect(buildLocaleCertificationRegistry([...base(), fileFor("es")]).issues.map((i) => i.message)).toContain(
      "more than one file for this locale",
    );
  });

  it("rejects unknown fields and states (strict schema)", () => {
    const bad = { ...fileFor("es"), extra: true };
    expect(buildLocaleCertificationRegistry([fileFor("en"), bad]).issues.length).toBeGreaterThan(0);
    const badState = fileFor("es", { math: { contentState: "SORT_OF" as never } });
    expect(buildLocaleCertificationRegistry([fileFor("en"), badState]).issues.length).toBeGreaterThan(0);
  });

  it("the server loader throws a typed error on invalid data", () => {
    expect(() => loadLocaleCertificationRegistry(join(LOCALE_CERTIFICATION_DATA_DIR, "..", "us-zz"))).toThrow(
      LocaleCertificationRegistryError,
    );
  });

  it("the package root does not export the server loader or the data", () => {
    const rootExports = Object.keys(packageRoot);
    for (const name of ["loadLocaleCertificationRegistry", "readLocaleCertificationFiles", "LOCALE_CERTIFICATION_DATA_DIR"]) {
      expect(rootExports).not.toContain(name);
    }
    const index = readFileSync(join(LOCALE_CERTIFICATION_DATA_DIR, "..", "..", "src", "index.ts"), "utf8");
    expect(index).not.toMatch(/server\//);
  });
});

describe("decideContentLocale", () => {
  it("a non-certified locale never serves non-English content (committed data, every subject)", () => {
    for (const locale of TARGET_LOCALES) {
      for (const subject of CANONICAL_SUBJECTS) {
        for (const purpose of ["lesson", "placement"] as const) {
          for (const translation of [
            undefined,
            { variant: null },
            { variant: { locale, sourceHash: "h1", status: "reviewed" as const }, currentSourceHash: "h1" },
          ]) {
            const decision = decideContentLocale(committed, { requestedLocale: locale, subjects: [subject], purpose, translation });
            expect(decision.servedLocale, `${locale}/${subject}/${purpose}`).toBe("en");
            expect(decision.fallbackApplied).toBe(true);
            expect(decision.fallbackReason).toBe("CONTENT_UNCERTIFIED");
            expect(decision.gates[0]!.decision?.status).toBe("UNAVAILABLE");
            expectHonest(decision);
          }
        }
      }
    }
  });

  it("a non-certified locale never serves non-English content (every uncertified record shape)", () => {
    const shapes: Array<[Partial<LocaleCertification>, string]> = [
      [{ contentState: "REVIEW_REQUIRED", certificationRef: "pending:es:math" }, "CONTENT_UNCERTIFIED"],
      [{ contentState: "CERTIFIED", modelLanguageState: "CERTIFIED", certificationRef: "   " }, "CONTENT_UNCERTIFIED"],
      [{ contentState: "CERTIFIED", modelLanguageState: "UNAVAILABLE", certificationRef: "content-certification:math:es:v1" }, "MODEL_LANGUAGE_UNAVAILABLE"],
    ];
    for (const [override, reason] of shapes) {
      // Built by hand: the blank-ref shape is (rightly) a validation issue, but
      // the gate must hold even for a record that slipped past validation.
      const registry: LocaleCertificationRegistry = {
        sourceLocale: "en",
        status: "loaded",
        locales: {
          en: { translationServing: "reviewed_only", direction: "ltr", records: Object.fromEntries(fileFor("en").records.map((r) => [r.subject, r])) },
          es: {
            translationServing: "reviewed_and_machine_labelled",
            direction: "ltr",
            records: Object.fromEntries(fileFor("es", { math: override }).records.map((r) => [r.subject, r])),
          },
        },
      };
      const decision = decideContentLocale(registry, { requestedLocale: "es", subjects: ["math"], purpose: "lesson" });
      expect(decision.servedLocale).toBe("en");
      expect(decision.fallbackReason).toBe(reason);
      expectHonest(decision);
    }
    // No record at all, an unknown locale, no subject, an unloadable registry.
    const registry = registryOf(fileFor("en"), fileFor("es"));
    expect(decideContentLocale(registry, { requestedLocale: "xx", subjects: ["math"], purpose: "lesson" }).fallbackReason).toBe("NO_CERTIFICATION_RECORD");
    expect(decideContentLocale(registry, { requestedLocale: "es", subjects: ["not-a-subject"], purpose: "lesson" }).fallbackReason).toBe("NO_CERTIFICATION_RECORD");
    expect(decideContentLocale(registry, { requestedLocale: "es", subjects: [], purpose: "lesson" }).fallbackReason).toBe("SUBJECT_UNRESOLVED");
    const down = decideContentLocale(unavailableLocaleCertificationRegistry(), { requestedLocale: "es", subjects: ["math"], purpose: "lesson" });
    expect(down).toMatchObject({ servedLocale: "en", fallbackApplied: true, fallbackReason: "REGISTRY_UNAVAILABLE" });
  });

  it("fallbackApplied is always present and derived, including for English and empty requests", () => {
    const registry = registryOf(fileFor("en"), fileFor("es", { math: CERTIFIED_ES_MATH }));
    const decisions = [
      decideContentLocale(registry, { requestedLocale: "en", subjects: ["math"], purpose: "lesson" }),
      decideContentLocale(registry, { requestedLocale: "EN", subjects: [], purpose: "placement" }),
      decideContentLocale(registry, { requestedLocale: null, subjects: ["math"], purpose: "lesson" }),
      decideContentLocale(registry, { requestedLocale: "es", subjects: ["math"], purpose: "lesson" }),
      decideContentLocale(registry, { requestedLocale: "es", subjects: ["reading"], purpose: "lesson" }),
      decideContentLocale(unavailableLocaleCertificationRegistry(), { requestedLocale: "en", subjects: ["math"], purpose: "lesson" }),
    ];
    for (const d of decisions) expectHonest(d);
    expect(decisions[0]).toMatchObject({ servedLocale: "en", fallbackApplied: false, fallbackReason: null });
    expect(decisions[1]).toMatchObject({ requestedLocale: "en", servedLocale: "en", fallbackApplied: false });
    expect(decisions[2]).toMatchObject({ requestedLocale: "en", servedLocale: "en", fallbackApplied: false });
    // English always serves, even when the registry could not be read.
    expect(decisions[5]).toMatchObject({ servedLocale: "en", fallbackApplied: false });
  });

  it("a certified locale serves the localized variant", () => {
    const registry = registryOf(fileFor("en"), fileFor("es", { math: CERTIFIED_ES_MATH }));
    // A path that keys content by locale (cache key, variant matrix).
    const keyed = decideContentLocale(registry, { requestedLocale: "es", subjects: ["math"], purpose: "lesson" });
    expect(keyed).toMatchObject({ servedLocale: "es", fallbackApplied: false, fallbackReason: null, machineTranslated: false, direction: "ltr" });
    expect(keyed.gates).toEqual([{ subject: "math", decision: expect.objectContaining({ status: "AVAILABLE", locale: "es" }) }]);
    // A path with per-locale variants: a reviewed variant of the CURRENT source.
    const variant = decideContentLocale(registry, {
      requestedLocale: "es",
      subjects: ["math"],
      purpose: "lesson",
      translation: { variant: { locale: "es", sourceHash: "sha256:abc", status: "reviewed" }, currentSourceHash: "sha256:abc" },
    });
    expect(variant).toMatchObject({ servedLocale: "es", fallbackApplied: false, machineTranslated: false });
    // Placement serves a reviewed variant too.
    expect(
      decideContentLocale(registry, {
        requestedLocale: "es",
        subjects: ["math"],
        purpose: "placement",
        translation: { variant: { locale: "es", sourceHash: "h", status: "reviewed" }, currentSourceHash: "h" },
      }).servedLocale,
    ).toBe("es");
    // Direction travels with the served language.
    const ar = registryOf(fileFor("en"), fileFor("ar", { math: { ...CERTIFIED_ES_MATH, certificationRef: "content-certification:math:ar:v1" } }));
    expect(decideContentLocale(ar, { requestedLocale: "ar", subjects: ["math"], purpose: "lesson" })).toMatchObject({ servedLocale: "ar", direction: "rtl" });
  });

  it("a stale translation (source hash changed) falls back to English", () => {
    const registry = registryOf(fileFor("en"), fileFor("es", { math: CERTIFIED_ES_MATH }, "reviewed_and_machine_labelled"));
    for (const variant of [
      { locale: "es", sourceHash: "sha256:old", status: "reviewed" as const },
      { locale: "es", sourceHash: "sha256:old", status: "machine_draft" as const },
      { locale: "es", sourceHash: "sha256:new", status: "stale" as const },
    ]) {
      const decision = decideContentLocale(registry, {
        requestedLocale: "es",
        subjects: ["math"],
        purpose: "lesson",
        translation: { variant, currentSourceHash: "sha256:new" },
      });
      expect(decision).toMatchObject({ servedLocale: "en", fallbackApplied: true, fallbackReason: "TRANSLATION_STALE", machineTranslated: false });
    }
    // A missing variant, or one in another language, falls back too.
    expect(
      decideContentLocale(registry, { requestedLocale: "es", subjects: ["math"], purpose: "lesson", translation: { variant: null } }).fallbackReason,
    ).toBe("TRANSLATION_MISSING");
    expect(
      decideContentLocale(registry, {
        requestedLocale: "es",
        subjects: ["math"],
        purpose: "lesson",
        translation: { variant: { locale: "fr", sourceHash: "h", status: "reviewed" }, currentSourceHash: "h" },
      }).fallbackReason,
    ).toBe("TRANSLATION_MISSING");
  });

  it("L-2: a machine draft serves labelled only when the locale allows it, and never for placement", () => {
    const draft = { variant: { locale: "es", sourceHash: "h", status: "machine_draft" as const }, currentSourceHash: "h" };
    const reviewedOnly = registryOf(fileFor("en"), fileFor("es", { math: CERTIFIED_ES_MATH }));
    const labelled = registryOf(fileFor("en"), fileFor("es", { math: CERTIFIED_ES_MATH }, "reviewed_and_machine_labelled"));
    expect(decideContentLocale(reviewedOnly, { requestedLocale: "es", subjects: ["math"], purpose: "lesson", translation: draft })).toMatchObject({
      servedLocale: "en",
      fallbackReason: "MACHINE_TRANSLATION_NOT_ALLOWED",
      translationServing: "reviewed_only",
    });
    expect(decideContentLocale(labelled, { requestedLocale: "es", subjects: ["math"], purpose: "lesson", translation: draft })).toMatchObject({
      servedLocale: "es",
      fallbackApplied: false,
      machineTranslated: true,
      translationServing: "reviewed_and_machine_labelled",
    });
    expect(decideContentLocale(labelled, { requestedLocale: "es", subjects: ["math"], purpose: "placement", translation: draft })).toMatchObject({
      servedLocale: "en",
      fallbackReason: "MACHINE_TRANSLATION_NOT_ALLOWED",
      translationServing: "reviewed_only",
      machineTranslated: false,
    });
    expect(translationServingFor(labelled, "es", "placement")).toBe("reviewed_only");
  });

  it("content spanning two subjects serves only when every subject is certified", () => {
    const one = registryOf(fileFor("en"), fileFor("es", { reading: { ...CERTIFIED_ES_MATH, certificationRef: "content-certification:reading:es:v1" } }));
    expect(decideContentLocale(one, { requestedLocale: "es", subjects: ["reading", "writing"], purpose: "lesson" })).toMatchObject({
      servedLocale: "en",
      fallbackReason: "CONTENT_UNCERTIFIED",
    });
    const both = registryOf(
      fileFor("en"),
      fileFor("es", {
        reading: { ...CERTIFIED_ES_MATH, certificationRef: "content-certification:reading:es:v1" },
        writing: { ...CERTIFIED_ES_MATH, certificationRef: "content-certification:writing:es:v1" },
      }),
    );
    expect(decideContentLocale(both, { requestedLocale: "es", subjects: ["reading", "writing"], purpose: "lesson" }).servedLocale).toBe("es");
    expect(servableLocales(both)).toEqual(["en", "es"]);
  });
});
