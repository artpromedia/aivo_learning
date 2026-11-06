/**
 * K-T4 — placement items in other languages: the placement block of an item
 * unit (review state, per-locale calibration), its validation, the
 * placement resolver and the review-write guard. Synthetic content only;
 * "reviewed" records here are test fixtures, never data.
 */
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { calibrationLabel, initialPlacementState } from "../placement.js";
import { extractItemUnit, extractLessonUnit, type ItemSource, type LessonTemplateSource } from "../server/extract.js";
import { reviewWrites } from "../server/maintain.js";
import { resolvePlacementItem } from "../server/resolve.js";
import { createVariantStore } from "../server/store.js";
import {
  parseVariantFile,
  placementStateProblems,
  validateLocaleVariants,
  type ParsedVariantFile,
  type UnitsByDomain,
} from "../server/validate.js";
import {
  CONTENT_VARIANTS_SCHEMA,
  LOCALE_MANIFEST_SCHEMA,
  PLACEMENT_FALLBACK_REASONS,
  TARGET_LOCALES,
  type ContentDomain,
  type ContentUnit,
  type FieldVariant,
  type PlacementItemState,
  type ServingGate,
  type UnitVariants,
  type VariantFile,
} from "../types.js";
import { NOVA_LESSON, OPTIONS, V2_MATH_ITEM, machineDraft, reviewedVariant } from "./fixtures.js";

const item = extractItemUnit(V2_MATH_ITEM as ItemSource, "baseline-core", OPTIONS);
const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);
const UNITS: UnitsByDomain = new Map<ContentDomain, Map<string, ContentUnit>>([
  ["items", new Map([[item.unitId, item]])],
  ["lessons", new Map([[nova.unitId, nova]])],
]);

/** Spanish text for every translatable field of the item, keeping its protected spans. */
const ES: Record<string, string> = {
  prompt: "🦆🦆 y 🦆 nadan juntos.\n2 + 1 = ¿cuántos patos?",
  "choices[#b].label": "dos patos",
  "hints[0]": "Cuenta todos los patos juntos.",
  "hints[1]": "Empieza con 2 y cuenta 1 más.",
};
const translatable = item.fields.filter((f) => f.role === "translatable");

function fieldsOf(make: (text: string, source: string) => FieldVariant): Record<string, FieldVariant> {
  return Object.fromEntries(translatable.map((f) => [f.path, make(ES[f.path] ?? `es ${f.source}`, f.source)]));
}

/** A placement block as the review console would record it (tests only). */
function reviewedPlacement(locale = "es", overrides: Partial<PlacementItemState> = {}): PlacementItemState {
  return {
    ...initialPlacementState(locale),
    reviewState: "reviewed",
    reviewer: "synthetic-reviewer@example.test",
    reviewedAt: "2026-11-06T12:00:00.000Z",
    reviewedUnitHash: item.unitSourceHash,
    ...overrides,
  };
}

function itemShard(units: Record<string, unknown>, locale = "es", name = "baseline-core"): unknown {
  return { schema: CONTENT_VARIANTS_SCHEMA, locale, domain: "items", shard: name, units };
}

function parse(raw: unknown, domain: ContentDomain = "items", locale = "es", name = "baseline-core") {
  return parseVariantFile(raw, { locale, domain, shard: name, file: `locales/${locale}/${domain}/${name}.json` });
}

const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);
const certified: ServingGate = { locale: "es", contentCertified: true, translationPolicy: "reviewed_only" };

describe("the placement block every translated item starts with", () => {
  it("is draft and uncalibrated for its locale, and valid in every target locale", () => {
    for (const locale of TARGET_LOCALES) {
      const state = initialPlacementState(locale);
      expect(state).toEqual({
        reviewState: "draft",
        reviewer: null,
        reviewedAt: null,
        reviewedUnitHash: null,
        calibration: { status: "uncalibrated", locale, label: `uncalibrated for ${locale}` },
      });
      expect(placementStateProblems(state, locale)).toEqual([]);
    }
    expect(calibrationLabel("uncalibrated", "es")).toBe("uncalibrated for es");
  });

  it("is required on item units and refused on every other domain", () => {
    const missing = parse(itemShard({ [item.unitId]: { fields: fieldsOf(machineDraft) } }));
    expect(codes(missing.issues)).toEqual(["placement_missing"]);
    expect(missing.parsed?.file.units[item.unitId]).toBeUndefined();

    const ok = parse(itemShard({ [item.unitId]: { fields: fieldsOf(machineDraft), placement: initialPlacementState("es") } }));
    expect(ok.issues).toEqual([]);
    expect(ok.parsed?.file.units[item.unitId]?.placement).toEqual(initialPlacementState("es"));

    const onLesson = parse(
      { schema: CONTENT_VARIANTS_SCHEMA, locale: "es", domain: "lessons", shard: "nova", units: { [nova.unitId]: { fields: {}, placement: initialPlacementState("es") } } },
      "lessons",
      "es",
      "nova",
    );
    expect(codes(onLesson.issues)).toEqual(["unit_shape"]);
  });

  it("rejects unknown keys, a draft with a reviewer and a reviewed block without one", () => {
    expect(placementStateProblems({ ...initialPlacementState("es"), approved: true }, "es")).toContain("unexpected key approved");
    const { reviewedUnitHash: _drop, ...missing } = initialPlacementState("es");
    expect(placementStateProblems(missing, "es")).toContain("missing key reviewedUnitHash");
    expect(placementStateProblems({ ...initialPlacementState("es"), reviewer: "someone" }, "es")).toContain(
      "a draft placement item has no reviewer, reviewedAt or reviewedUnitHash",
    );
    expect(placementStateProblems(reviewedPlacement("es", { reviewer: null }), "es")).toContain(
      "a reviewed placement item needs the reviewer, reviewedAt and reviewedUnitHash the review console records",
    );
    expect(placementStateProblems(reviewedPlacement("es", { reviewedUnitHash: null }), "es")).not.toEqual([]);
    expect(placementStateProblems({ ...initialPlacementState("es"), reviewState: "certified" }, "es")).toContain(
      "placement.reviewState must be one of draft, reviewed",
    );
    expect(placementStateProblems(reviewedPlacement(), "es")).toEqual([]);
  });

  it("refuses a calibration from another language, a wrong label and an unsupported calibration", () => {
    // The Spanish file may only hold Spanish statistics.
    const english = { ...initialPlacementState("es"), calibration: { status: "uncalibrated", locale: "en", label: "uncalibrated for en" } };
    expect(placementStateProblems(english, "es")).toContain("placement.calibration.locale must be es: a statistic from another language is never used");
    const french = { ...initialPlacementState("es"), calibration: initialPlacementState("fr").calibration };
    expect(placementStateProblems(french, "es").length).toBeGreaterThan(0);
    const label = { ...initialPlacementState("es"), calibration: { status: "uncalibrated", locale: "es", label: "uncalibrated" } };
    expect(placementStateProblems(label, "es")).toContain('placement.calibration.label must be "uncalibrated for es"');
    const extra = { ...initialPlacementState("es"), calibration: { ...initialPlacementState("es").calibration, difficulty: -1.2 } };
    expect(placementStateProblems(extra, "es")).toContain("unexpected key placement.calibration.difficulty");
    const calibrated = {
      ...initialPlacementState("es"),
      calibration: { status: "calibrated", locale: "es", label: "calibrated for es", difficulty: -1.9, sampleSize: 0, runId: "", calibratedAt: "soon" },
    };
    const problems = placementStateProblems(calibrated, "es");
    expect(problems).toContain("placement.calibration.sampleSize must be an integer of at least 1");
    expect(problems).toContain("placement.calibration.runId must be a non-empty string");
    expect(problems).toContain("placement.calibration.calibratedAt must be an ISO-8601 time");
    expect(
      placementStateProblems(
        { ...calibrated, calibration: { ...calibrated.calibration, sampleSize: 240, runId: "synthetic-run", calibratedAt: "2026-11-06T12:00:00Z" } },
        "es",
      ),
    ).toEqual([]);
  });

  it("parsing a file in another locale holds the calibration to that locale", () => {
    const r = parse(itemShard({ [item.unitId]: { fields: {}, placement: initialPlacementState("es") } }, "fr", "baseline-core"), "items", "fr");
    expect(codes(r.issues)).toEqual(["placement_shape", "placement_shape"]);
  });
});

describe("placement cross-checks against the English item", () => {
  function validate(units: Record<string, UnitVariants>, strict = false) {
    const parsed = parse(itemShard(units));
    if (!parsed.parsed) throw new Error(JSON.stringify(parsed.issues));
    return validateLocaleVariants({ locale: "es", files: [{ file: "f", parsed: parsed.parsed as ParsedVariantFile }], units: UNITS, strict });
  }

  it("a reviewed placement item needs every translatable field reviewed and current", () => {
    const fields = fieldsOf(reviewedVariant);
    fields["hints[1]"] = machineDraft(ES["hints[1]"], V2_MATH_ITEM.hints[1]);
    const r = validate({ [item.unitId]: { fields, placement: reviewedPlacement() } });
    expect(codes(r.issues)).toEqual(["placement_review_incomplete"]);
    expect(r.issues[0].detail).toContain("hints[1]");
    expect(validate({ [item.unitId]: { fields: fieldsOf(reviewedVariant), placement: reviewedPlacement() } }).issues).toEqual([]);
  });

  it("a placement review made against older English warns, and fails under --strict", () => {
    const stale = reviewedPlacement("es", { reviewedUnitHash: `sha256:${"0".repeat(64)}` });
    const units = { [item.unitId]: { fields: fieldsOf(reviewedVariant), placement: stale } };
    expect(validate(units).issues).toMatchObject([{ code: "placement_review_stale", severity: "warning" }]);
    expect(validate(units, true).issues).toMatchObject([{ code: "placement_review_stale", severity: "error" }]);
  });

  it("counts placement states without changing the per-domain stats", () => {
    const r = validate({ [item.unitId]: { fields: fieldsOf(machineDraft), placement: initialPlacementState("es") } });
    expect(r.issues).toEqual([]);
    expect(r.stats.items).toEqual({ units: 1, machine_draft: translatable.length, reviewed: 0, stale: 0 });
    expect(r.placement).toEqual({ draft: 1, reviewed: 0, uncalibrated: 1, calibrated: 0 });
  });
});

describe("resolvePlacementItem", () => {
  const reviewed: UnitVariants = { fields: fieldsOf(reviewedVariant), placement: reviewedPlacement() };

  it("serves a reviewed, current placement item in the locale with its own calibration", () => {
    const r = resolvePlacementItem(item, reviewed, certified);
    expect(r).toMatchObject({ servable: true, localized: true, reason: null, calibration: { status: "uncalibrated", label: "uncalibrated for es" } });
    expect(r.resolution.servedLocale).toBe("es");
    expect(r.resolution.texts.prompt).toBe(ES.prompt);
    // Answer and choice ids are not variant fields: the item stays the English item.
    expect(r.resolution.texts.answerKey).toBe("d");
  });

  it("never serves a machine draft, even under the labelled L-2 setting", () => {
    const drafts: UnitVariants = { fields: fieldsOf(machineDraft), placement: reviewedPlacement() };
    const r = resolvePlacementItem(item, drafts, { ...certified, translationPolicy: "machine_draft_labelled" });
    expect(r).toMatchObject({ servable: false, localized: false, reason: "machine_draft_not_allowed" });
    expect(r.resolution.servedLocale).toBe("en");
    expect(r.resolution.texts.prompt).toBe(V2_MATH_ITEM.prompt);
  });

  it("serves English with a reason for every way an item is not ready", () => {
    const reason = (variants: UnitVariants | undefined, gate: ServingGate = certified) => resolvePlacementItem(item, variants, gate).reason;
    expect(reason(reviewed, { ...certified, contentCertified: false })).toBe("locale_not_certified");
    expect(reason(undefined)).toBe("missing");
    expect(reason({ fields: fieldsOf(reviewedVariant) })).toBe("placement_missing");
    expect(reason({ fields: fieldsOf(reviewedVariant), placement: initialPlacementState("es") })).toBe("placement_not_reviewed");
    expect(reason({ fields: fieldsOf(reviewedVariant), placement: reviewedPlacement("es", { reviewedUnitHash: `sha256:${"1".repeat(64)}` }) })).toBe(
      "placement_review_stale",
    );
    expect(reason({ fields: fieldsOf(reviewedVariant), placement: reviewedPlacement("fr") })).toBe("invalid_variant");
    const stale = fieldsOf(reviewedVariant);
    stale.prompt = { ...stale.prompt, status: "stale" };
    expect(reason({ fields: stale, placement: reviewedPlacement() })).toBe("stale");
    // A placement review never stands in for a text review, nor the reverse.
    const r = resolvePlacementItem(item, { fields: fieldsOf(reviewedVariant), placement: initialPlacementState("es") }, certified);
    expect(r.resolution.servedLocale).toBe("en");
    expect(Object.values(r.resolution.texts)).not.toContain(ES.prompt);
    for (const code of ["placement_missing", "placement_not_reviewed", "placement_review_stale"]) {
      expect(PLACEMENT_FALLBACK_REASONS).toContain(code);
    }
  });

  it("English requested serves English, servable, with no fallback", () => {
    const r = resolvePlacementItem(item, undefined, { ...certified, locale: "en" });
    expect(r).toMatchObject({ servable: true, localized: false, reason: null, calibration: null });
    expect(r.resolution.fallbackApplied).toBe(false);
  });

  it("is for placement items only", () => {
    expect(() => resolvePlacementItem(nova, undefined, certified)).toThrow(/not a placement item/);
  });
});

describe("reviewWrites covers the placement block", () => {
  const file = (placement: PlacementItemState): VariantFile => ({
    schema: CONTENT_VARIANTS_SCHEMA,
    locale: "es",
    domain: "items",
    shard: "baseline-core",
    units: { [item.unitId]: { fields: fieldsOf(machineDraft), placement } },
  });

  it("reports a placement review or a calibration a run wrote, and nothing for a fresh draft", () => {
    expect(reviewWrites([], [file(initialPlacementState("es"))])).toEqual([]);
    expect(reviewWrites([file(initialPlacementState("es"))], [file(initialPlacementState("es"))])).toEqual([]);
    const review = reviewWrites([file(initialPlacementState("es"))], [file(reviewedPlacement())]);
    expect(review).toMatchObject([{ unitId: item.unitId, path: "$placement", detail: "placement became reviewed (was draft)" }]);
    const calibrated: PlacementItemState = {
      ...initialPlacementState("es"),
      calibration: { status: "calibrated", locale: "es", label: "calibrated for es", difficulty: -1.8, sampleSize: 120, runId: "synthetic", calibratedAt: "2026-11-06T12:00:00Z" },
    };
    expect(reviewWrites([file(initialPlacementState("es"))], [file(calibrated)])).toMatchObject([{ path: "$placement.calibration" }]);
    // Keeping an existing review is not a write.
    expect(reviewWrites([file(reviewedPlacement())], [file(reviewedPlacement())])).toEqual([]);
  });
});

describe("the loader keeps placement blocks", () => {
  it("returns an item unit's placement block, and leaves out an item without one", () => {
    const dir = mkdtempSync(join(tmpdir(), "kt4-variants-"));
    mkdirSync(join(dir, "locales", "es", "items"), { recursive: true });
    writeFileSync(join(dir, "locales", "es", "manifest.json"), JSON.stringify({ schema: LOCALE_MANIFEST_SCHEMA, locale: "es", sourceLocale: "en" }));
    writeFileSync(
      join(dir, "locales", "es", "items", "baseline-core.json"),
      JSON.stringify(
        itemShard({
          [item.unitId]: { fields: fieldsOf(machineDraft), placement: initialPlacementState("es") },
          "baseline-core/no-placement": { fields: {} },
        }),
      ),
    );
    const store = createVariantStore({ dataDir: dir });
    expect(store.get("es", "items", item.unitId)?.placement).toEqual(initialPlacementState("es"));
    expect(store.get("es", "items", "baseline-core/no-placement")).toBeUndefined();
    expect(codes(store.issues())).toEqual(["placement_missing"]);
  });
});
