import { describe, expect, it } from "vitest";
import { extractItemUnit, extractLessonUnit, type ItemSource, type LessonTemplateSource } from "../server/extract.js";
import {
  fieldVariantProblems,
  missingLocaleManifests,
  parseVariantFile,
  unclassifiedFields,
  validateLocaleVariants,
  type ParsedVariantFile,
  type UnitsByDomain,
} from "../server/validate.js";
import { CONTENT_VARIANTS_SCHEMA, SOURCE_LOCALE, TARGET_LOCALES, type ContentDomain, type ContentUnit, type FieldVariant } from "../types.js";
import { ECHO_LESSON, NOVA_LESSON, OPTIONS, V2_MATH_ITEM, machineDraft, reviewedVariant } from "./fixtures.js";

const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);
const echo = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, OPTIONS);
const item = extractItemUnit(V2_MATH_ITEM as ItemSource, "baseline-core", OPTIONS);
const UNITS: UnitsByDomain = new Map<ContentDomain, Map<string, ContentUnit>>([
  ["lessons", new Map([[nova.unitId, nova], [echo.unitId, echo]])],
  ["items", new Map([[item.unitId, item]])],
]);

function shard(domain: ContentDomain, units: Record<string, Record<string, unknown>>, locale = "es", name = "test"): unknown {
  return {
    schema: CONTENT_VARIANTS_SCHEMA,
    locale,
    domain,
    shard: name,
    units: Object.fromEntries(Object.entries(units).map(([id, fields]) => [id, { fields }])),
  };
}

function parse(raw: unknown, domain: ContentDomain = "lessons", locale = "es", name = "test") {
  return parseVariantFile(raw, { locale, domain, shard: name, file: `locales/${locale}/${domain}/${name}.json` });
}

function validate(files: unknown[], domain: ContentDomain = "lessons", strict = false) {
  const parsed = files.map((raw, i) => {
    const result = parse(raw, domain, "es", (raw as { shard: string }).shard);
    if (!result.parsed) throw new Error(JSON.stringify(result.issues));
    return { file: `f${i}`, parsed: result.parsed as ParsedVariantFile };
  });
  return validateLocaleVariants({ locale: "es", files: parsed, units: UNITS, strict });
}

const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);
const TITLE = NOVA_LESSON.lesson.title;

describe("field variant rules", () => {
  it("accepts a machine draft and a reviewed variant as the console records it", () => {
    expect(fieldVariantProblems(machineDraft("Comparar fracciones", TITLE))).toEqual([]);
    expect(fieldVariantProblems(reviewedVariant("Comparar fracciones", TITLE))).toEqual([]);
  });

  it("rejects a reviewed status without a reviewer or review time", () => {
    expect(fieldVariantProblems(reviewedVariant("x", TITLE, { reviewer: null }))).toContain(
      "a reviewed variant needs the reviewer and reviewedAt the review console records",
    );
    expect(fieldVariantProblems(reviewedVariant("x", TITLE, { reviewedAt: null }))).toContain(
      "a reviewed variant needs the reviewer and reviewedAt the review console records",
    );
    expect(fieldVariantProblems(reviewedVariant("x", TITLE, { reviewer: "  " }))).not.toEqual([]);
  });

  it("rejects a machine draft that carries a reviewer, or lacks provider and model", () => {
    expect(fieldVariantProblems(machineDraft("x", TITLE, { reviewer: "someone" }))).toContain("a machine_draft variant has no reviewer");
    expect(fieldVariantProblems(machineDraft("x", TITLE, { provider: null }))).toContain("a machine-drafted variant records its provider and model");
    expect(fieldVariantProblems(machineDraft("x", TITLE, { origin: "human", provider: null, model: null }))).toContain(
      "a machine_draft variant has origin machine",
    );
  });

  it("rejects unknown statuses, bad hashes, missing and extra keys", () => {
    const v = machineDraft("x", TITLE) as unknown as Record<string, unknown>;
    expect(fieldVariantProblems({ ...v, status: "approved" })).toContain("status must be one of machine_draft, reviewed, stale");
    expect(fieldVariantProblems({ ...v, status: "certified" })).not.toEqual([]);
    expect(fieldVariantProblems({ ...v, sourceHash: "abc" })).toContain("sourceHash must be sha256:<64 hex>");
    const { draftedAt: _drop, ...missing } = v;
    expect(fieldVariantProblems(missing)).toContain("missing key draftedAt");
    expect(fieldVariantProblems({ ...v, calibration: "x" })).toContain("unexpected key calibration");
    expect(fieldVariantProblems({ ...v, text: "" })).toContain("text must be non-empty");
  });

  it("lets a stale variant keep the reviewer of the text it replaced", () => {
    expect(fieldVariantProblems(reviewedVariant("x", TITLE, { status: "stale" }))).toEqual([]);
    expect(fieldVariantProblems(machineDraft("x", TITLE, { status: "stale" }))).toEqual([]);
  });
});

describe("file shape", () => {
  it("accepts every target locale and rejects the source locale and anything else", () => {
    for (const locale of TARGET_LOCALES) expect(parse(shard("lessons", {}, locale), "lessons", locale).issues).toEqual([]);
    expect(codes(parse(shard("lessons", {}, SOURCE_LOCALE), "lessons", SOURCE_LOCALE).issues)).toContain("source_locale_variant");
    expect(codes(parse(shard("lessons", {}, "it"), "lessons", "it").issues)).toContain("locale_not_supported");
    expect(codes(parse(shard("lessons", {}, "fr"), "lessons", "es").issues)).toContain("locale_mismatch");
  });

  it("requires the schema, domain and shard name to match the file", () => {
    expect(codes(parse({ ...(shard("lessons", {}) as object), schema: "v0" }).issues)).toContain("file_schema");
    expect(codes(parse(shard("scenes", {})).issues)).toContain("domain_mismatch");
    expect(codes(parse(shard("lessons", {}, "es", "other")).issues)).toContain("shard_mismatch");
    expect(codes(parse({ ...(shard("lessons", {}) as object), extra: true }).issues)).toContain("file_shape");
  });

  it("reports a bad variant and keeps the rest of the file", () => {
    const result = parse(
      shard("lessons", {
        [nova.unitId]: {
          "lesson.title": machineDraft("Comparar fracciones", TITLE),
          "lesson.why": { ...machineDraft("x", NOVA_LESSON.lesson.why), status: "reviewed" },
          "lesson..bad": machineDraft("x", TITLE),
        },
      }),
    );
    expect(codes(result.issues).sort()).toEqual(["field_path", "variant_shape"]);
    expect(Object.keys(result.parsed!.file.units[nova.unitId].fields)).toEqual(["lesson.title"]);
    expect(result.parsed!.rejected).toBe(2);
  });
});

describe("validation against the English", () => {
  it("accepts a current machine draft that keeps its protected spans", () => {
    const objective = NOVA_LESSON.lesson.objective;
    const result = validate([
      shard("lessons", {
        [nova.unitId]: {
          "lesson.title": machineDraft("Comparar fracciones", TITLE),
          "lesson.objective": machineDraft("Compara dos fracciones con >, < o =.", objective),
        },
      }),
    ]);
    expect(result.issues).toEqual([]);
    expect(result.stats.lessons).toEqual({ units: 1, machine_draft: 2, reviewed: 0, stale: 0 });
  });

  it("rejects a variant that drops a never-translate span", () => {
    const hint = "Solve for x: x + 3 = 7.";
    const result = validate([shard("lessons", { [nova.unitId]: { "lesson.steps[#n2].hints[1]": machineDraft("Resuelve: equis más tres es siete.", hint) } })]);
    expect(codes(result.issues)).toEqual(["protected_span_missing", "protected_span_missing"]);
  });

  it("reports a variant made from older English as stale (warning; error when strict)", () => {
    const old = machineDraft("Comparar números", "Comparing numbers");
    const file = shard("lessons", { [nova.unitId]: { "lesson.title": old } });
    const result = validate([file]);
    expect(result.issues).toMatchObject([{ code: "stale_unmarked", severity: "warning" }]);
    expect(result.stats.lessons.stale).toBe(1);
    expect(validate([file], "lessons", true).issues).toMatchObject([{ code: "stale_unmarked", severity: "error" }]);
    // Once marked stale it is accounted for and no longer reported.
    expect(validate([shard("lessons", { [nova.unitId]: { "lesson.title": { ...old, status: "stale" } } })]).issues).toEqual([]);
  });

  it("rejects variants on fields that are not translatable", () => {
    const result = validate([
      shard("lessons", {
        [nova.unitId]: {
          "lesson.skillCode": machineDraft("3.NF.d", "3.NF.d — Compare fractions"),
          "lesson.steps[#n2].micSeed": machineDraft("tres cuartos es mayor", "three fourths is bigger"),
        },
      }),
    ]);
    expect(codes(result.issues)).toEqual(["field_not_translatable", "field_not_translatable"]);
  });

  it("rejects drafts in a unit whose marking is not confirmed (option A literacy)", () => {
    const prompt = ECHO_LESSON.lesson.steps[0].prompt;
    const result = validate([shard("lessons", { [echo.unitId]: { "lesson.steps[#e1].prompt": machineDraft("¿Cómo está tu voz hoy?", prompt) } })]);
    expect(codes(result.issues)).toEqual(["unit_marking_incomplete"]);
  });

  it("reports orphans as warnings and a unit in two shards as an error", () => {
    const orphan = validate([shard("lessons", { "gone.v1": {}, [nova.unitId]: { "lesson.removed": machineDraft("x", "x") } })]);
    expect(orphan.issues.map((i) => [i.code, i.severity])).toEqual([
      ["orphan_unit", "warning"],
      ["orphan_field", "warning"],
    ]);
    const twice = validate([
      shard("lessons", { [nova.unitId]: {} }),
      shard("lessons", { [nova.unitId]: {} }),
    ]);
    expect(codes(twice.issues)).toEqual(["duplicate_unit"]);
  });

  it("requires a manifest for every target locale", () => {
    expect(missingLocaleManifests(new Set(TARGET_LOCALES))).toEqual([]);
    const missing = missingLocaleManifests(new Set(TARGET_LOCALES.slice(1)));
    expect(missing).toMatchObject([{ code: "missing_locale_manifest", locale: TARGET_LOCALES[0] }]);
  });

  it("lists unclassified strings", () => {
    const unit: ContentUnit = { ...nova, fields: [...nova.fields, { ...nova.fields[0], path: "mystery", role: "unclassified" }] };
    expect(unclassifiedFields([unit])).toMatchObject([{ code: "unclassified_string", path: "mystery" }]);
  });

  it("never writes a reviewer: validation returns findings only", () => {
    const variant: FieldVariant = machineDraft("Comparar fracciones", TITLE);
    const file = shard("lessons", { [nova.unitId]: { "lesson.title": variant } });
    const snapshot = JSON.stringify(file);
    validate([file]);
    expect(JSON.stringify(file)).toBe(snapshot);
  });
});
