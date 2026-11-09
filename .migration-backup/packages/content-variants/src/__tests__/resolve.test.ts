import { describe, expect, it } from "vitest";
import {
  extractItemUnit,
  extractLessonUnit,
  extractSceneUnit,
  type ItemSource,
  type LessonTemplateSource,
  type SceneSource,
} from "../server/extract.js";
import { resolveUnit, resolveUnitGroup, servingGateFromDecision } from "../server/resolve.js";
import { sourceHash } from "../server/hash.js";
import { SOURCE_MARKERS_SCHEMA, type ContentUnit, type FieldVariant, type ServingGate, type UnitVariants } from "../types.js";
import { ECHO_LESSON, NOVA_SCENE, OPTIONS, V2_MATH_ITEM, machineDraft, reviewedVariant } from "./fixtures.js";

/** A small math lesson: three translatable strings, one answer-bound. */
const LESSON = {
  id: "nova.mini.v1",
  tutorSlug: "nova",
  gradeBand: "1",
  lesson: {
    title: "Add within 5",
    steps: [{ id: "a", stage: "practice", kind: "mcq", prompt: "What is 2 + 1?", choices: [{ t: "three", correct: true }], micSeed: "three" }],
  },
};
const unit = extractLessonUnit(LESSON as LessonTemplateSource, OPTIONS);
const SOURCES: Record<string, string> = { "lesson.title": "Add within 5", "lesson.steps[#a].prompt": "What is 2 + 1?", "lesson.steps[#a].choices[0].t": "three" };
const ES: Record<string, string> = { "lesson.title": "Suma hasta 5", "lesson.steps[#a].prompt": "¿Cuánto es 2 + 1?", "lesson.steps[#a].choices[0].t": "tres" };

function variants(make: (text: string, source: string) => FieldVariant, override: Partial<Record<string, FieldVariant>> = {}): UnitVariants {
  const fields: Record<string, FieldVariant> = {};
  for (const [path, source] of Object.entries(SOURCES)) fields[path] = override[path] ?? make(ES[path], source);
  return { fields };
}

const certified: ServingGate = { locale: "es", contentCertified: true, translationPolicy: "reviewed_only" };

describe("resolveUnit", () => {
  it("serves reviewed variants in the requested locale; answer-bound text stays English", () => {
    const r = resolveUnit(unit, variants(reviewedVariant), certified);
    expect(r).toMatchObject({ servedLocale: "es", fallbackApplied: false, reason: null, machineTranslated: false });
    expect(r.texts["lesson.title"]).toBe("Suma hasta 5");
    expect(r.texts["lesson.steps[#a].micSeed"]).toBe("three");
    expect(r.fields.find((f) => f.path === "lesson.steps[#a].micSeed")).toMatchObject({ localized: false, reason: null });
  });

  it("serves English when the locale is not certified (K-T0), even with reviewed variants", () => {
    const r = resolveUnit(unit, variants(reviewedVariant), { ...certified, contentCertified: false });
    expect(r).toMatchObject({ servedLocale: "en", fallbackApplied: true, reason: "locale_not_certified" });
    for (const [path, source] of Object.entries(SOURCES)) expect(r.texts[path]).toBe(source);
    expect(r.fields.filter((f) => f.role === "translatable").every((f) => f.reason === "locale_not_certified")).toBe(true);
  });

  it("falls back with missing when a variant is absent", () => {
    const partial = variants(reviewedVariant);
    delete partial.fields["lesson.steps[#a].prompt"];
    const r = resolveUnit(unit, partial, certified);
    expect(r).toMatchObject({ servedLocale: "en", fallbackApplied: true, reason: "missing" });
    // All or nothing: the fields that had a variant serve English too.
    expect(r.fields.find((f) => f.path === "lesson.title")).toMatchObject({ text: "Add within 5", localized: false, reason: "unit_incomplete" });
    expect(resolveUnit(unit, undefined, certified).reason).toBe("missing");
  });

  it("treats a changed English source as stale at serve time, whatever the recorded status", () => {
    const older = reviewedVariant("Suma hasta 10", "Add within 10");
    const r = resolveUnit(unit, variants(reviewedVariant, { "lesson.title": older }), certified);
    expect(r).toMatchObject({ servedLocale: "en", reason: "stale" });
    const marked = resolveUnit(unit, variants(reviewedVariant, { "lesson.title": { ...reviewedVariant("x", "Add within 5"), status: "stale" } }), certified);
    expect(marked.reason).toBe("stale");
  });

  it("does not serve machine drafts under reviewed_only", () => {
    const r = resolveUnit(unit, variants(machineDraft), certified);
    expect(r).toMatchObject({ servedLocale: "en", reason: "machine_draft_not_allowed", machineTranslated: false });
  });

  it("serves machine drafts labelled under machine_draft_labelled", () => {
    const r = resolveUnit(unit, variants(machineDraft), { ...certified, translationPolicy: "machine_draft_labelled" });
    expect(r).toMatchObject({ servedLocale: "es", fallbackApplied: false, machineTranslated: true });
    expect(r.fields.find((f) => f.path === "lesson.title")).toMatchObject({ status: "machine_draft", localized: true });
  });

  it("never serves a machine draft for a placement item, whatever the setting", () => {
    const item = extractItemUnit(V2_MATH_ITEM as ItemSource, "baseline-core", OPTIONS);
    const fields: Record<string, FieldVariant> = {};
    for (const f of item.fields.filter((x) => x.role === "translatable")) fields[f.path] = machineDraft(`es:${f.source}`, f.source);
    // Keep the protected spans so only the policy decides.
    fields["prompt"] = machineDraft("🦆🦆 y 🦆 nadan.\n2 + 1 = ¿cuántos patos?", V2_MATH_ITEM.prompt);
    const r = resolveUnit(item, { fields }, { ...certified, translationPolicy: "machine_draft_labelled" });
    expect(r).toMatchObject({ servedLocale: "en", reason: "machine_draft_not_allowed" });
    const reviewed = Object.fromEntries(Object.entries(fields).map(([p, v]) => [p, { ...v, status: "reviewed" as const, reviewer: "r@example.test", reviewedAt: "2026-11-06T12:00:00Z" }]));
    expect(resolveUnit(item, { fields: reviewed }, certified).servedLocale).toBe("es");
  });

  it("serves English for a unit whose marking is not confirmed, and once confirmed serves it", () => {
    const echo = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, OPTIONS);
    const all = (u: ContentUnit): UnitVariants => ({
      fields: Object.fromEntries(
        u.fields.filter((f) => f.role === "translatable").map((f) => [f.path, reviewedVariant(f.protected.map((s) => s.text).join(" ") || `es ${f.source}`, f.source)]),
      ),
    });
    expect(resolveUnit(echo, all(echo), certified).reason).toBe("marking_incomplete");
    const markers = {
      schema: SOURCE_MARKERS_SCHEMA,
      domain: "lessons" as const,
      units: { [echo.unitId]: { markingComplete: { unitSourceHash: echo.unitSourceHash, by: "synthetic-author", at: "2026-11-06T09:00:00Z" } } },
    };
    const confirmed = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, { ...OPTIONS, markers });
    const r = resolveUnit(confirmed, all(confirmed), certified);
    expect(r.servedLocale).toBe("es");
    // Option A: the learning text is English inside a Spanish-supported lesson.
    expect(r.texts["lesson.steps[#e4].micSeed"]).toBe("sun");
    expect(r.texts["lesson.steps[#e6].choices[0].t"]).toBe("Sock");
  });

  it("treats a malformed variant as invalid", () => {
    const broken = { ...reviewedVariant("Suma hasta 5", "Add within 5"), reviewer: null };
    expect(resolveUnit(unit, variants(reviewedVariant, { "lesson.title": broken }), certified).reason).toBe("invalid_variant");
  });

  it("serves English with no fallback when English is requested", () => {
    const r = resolveUnit(unit, variants(reviewedVariant), { ...certified, locale: "en" });
    expect(r).toMatchObject({ requestedLocale: "en", servedLocale: "en", fallbackApplied: false, reason: null });
  });

  it("reports the first reason in field order", () => {
    const r = resolveUnit(
      unit,
      variants(reviewedVariant, { "lesson.title": machineDraft("Suma hasta 5", "Add within 5"), "lesson.steps[#a].prompt": reviewedVariant("x", "older") }),
      certified,
    );
    expect(r.reason).toBe("machine_draft_not_allowed");
    expect(r.fields.filter((f) => f.reason).map((f) => f.reason)).toEqual(["machine_draft_not_allowed", "stale", "unit_incomplete"]);
  });
});

describe("resolveUnitGroup", () => {
  const scene = extractSceneUnit(NOVA_SCENE as SceneSource, OPTIONS);
  const sceneVariants: UnitVariants = {
    fields: Object.fromEntries(scene.fields.filter((f) => f.role === "translatable").map((f) => [f.path, reviewedVariant(`es ${f.source.replace(/\d/g, "")}`.trim(), f.source)])),
  };
  // The scene prompt has no protected spans, so any text is a valid variant here.

  it("serves a lesson and its scenes in one language when all are complete", () => {
    const g = resolveUnitGroup([{ unit, variants: variants(reviewedVariant) }, { unit: scene, variants: sceneVariants }], certified);
    expect(g).toMatchObject({ servedLocale: "es", fallbackApplied: false });
  });

  it("serves all of them in English when one is incomplete", () => {
    const g = resolveUnitGroup([{ unit, variants: variants(reviewedVariant) }, { unit: scene, variants: undefined }], certified);
    expect(g).toMatchObject({ servedLocale: "en", fallbackApplied: true, reason: "missing" });
    expect(g.units[0]).toMatchObject({ servedLocale: "en", fallbackApplied: true, reason: "unit_incomplete" });
    expect(g.units[0].texts["lesson.title"]).toBe("Add within 5");
  });
});

describe("servingGateFromDecision", () => {
  it("maps K-T0's gate decision, default reviewed only", () => {
    expect(servingGateFromDecision({ status: "AVAILABLE", locale: "es" })).toEqual({ locale: "es", contentCertified: true, translationPolicy: "reviewed_only" });
    expect(servingGateFromDecision({ status: "UNAVAILABLE", locale: "ar" }, "machine_draft_labelled")).toEqual({
      locale: "ar",
      contentCertified: false,
      translationPolicy: "machine_draft_labelled",
    });
  });

  it("keeps the source hash the resolver compares against stable", () => {
    expect(sourceHash("Add within 5")).toBe(unit.fields.find((f) => f.path === "lesson.title")!.sourceHash);
  });
});
