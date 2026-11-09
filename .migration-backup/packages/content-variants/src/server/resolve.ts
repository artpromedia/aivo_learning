/**
 * The resolver: given a unit, its variants in the requested locale and the
 * K-T0 gate decision, return the localized text or English with a reason.
 *
 * A translatable field is served localized only when
 *   1. the locale × subject is certified (K-T0),
 *   2. the unit is draftable (marking confirmed where required),
 *   3. a variant exists and passes the shape checks,
 *   4. its `sourceHash` equals the hash of the English being served now,
 *   5. its status is `reviewed`, or `machine_draft` under K-T0's
 *      `machine_draft_labelled` setting — never for placement items.
 * Otherwise the field is English with the first failing reason.
 *
 * K-T4 placement items add an item-level review on top
 * (`resolvePlacementItem`).
 *
 * A unit is served all in one language: if any translatable field falls
 * back, every field serves English. Learning text, answer-bound and fixed
 * strings are always English and are never a fallback.
 *
 * This module is not wired into serving; K-T0 owns that.
 */
import {
  SOURCE_LOCALE,
  type ContentUnit,
  type FallbackReason,
  type FieldResolution,
  type GroupResolution,
  type PlacementFallbackReason,
  type PlacementItemResolution,
  type ServingGate,
  type TranslationPolicy,
  type UnitResolution,
  type UnitVariants,
} from "../types.js";
import { normalizeToSupported } from "@aivo/i18n-contract";
import { sourceHash } from "./hash.js";
import { fieldVariantProblems, placementStateProblems } from "./validate.js";

/** Domains that never serve a machine draft, whatever the L-2 setting (K-T0 rule 3). */
export const REVIEWED_ONLY_DOMAINS = new Set(["items"]);

/**
 * Build the gate from K-T0's `gateInstructionalLocale` decision and its
 * per-locale L-2 setting (default `reviewed_only`).
 */
export function servingGateFromDecision(
  decision: { status: "AVAILABLE" | "UNAVAILABLE"; locale: string },
  translationPolicy: TranslationPolicy = "reviewed_only",
): ServingGate {
  return {
    locale: normalizeToSupported(decision.locale) ?? SOURCE_LOCALE,
    contentCertified: decision.status === "AVAILABLE",
    translationPolicy,
  };
}

function english(field: ContentUnit["fields"][number], reason: FallbackReason | null): FieldResolution {
  return { path: field.path, role: field.role, text: field.source, servedLocale: SOURCE_LOCALE, localized: false, status: null, reason };
}

function resolveFields(unit: ContentUnit, variants: UnitVariants | undefined, gate: ServingGate): FieldResolution[] {
  const requested = gate.locale;
  return unit.fields.map((field) => {
    if (field.role !== "translatable" || requested === SOURCE_LOCALE) return english(field, null);
    if (!gate.contentCertified) return english(field, "locale_not_certified");
    if (!unit.draftable) return english(field, "marking_incomplete");
    const variant = variants?.fields?.[field.path];
    if (!variant) return english(field, "missing");
    if (fieldVariantProblems(variant).length > 0) return english(field, "invalid_variant");
    if (variant.status === "stale" || variant.sourceHash !== sourceHash(field.source)) return english(field, "stale");
    if (variant.status === "machine_draft") {
      const allowed = gate.translationPolicy === "machine_draft_labelled" && !REVIEWED_ONLY_DOMAINS.has(unit.domain);
      if (!allowed) return english(field, "machine_draft_not_allowed");
    }
    return {
      path: field.path,
      role: field.role,
      text: variant.text,
      servedLocale: requested,
      localized: true,
      status: variant.status === "reviewed" ? "reviewed" : "machine_draft",
      reason: null,
    };
  });
}

function assemble(unit: ContentUnit, fields: FieldResolution[], gate: ServingGate): UnitResolution {
  const requested = gate.locale;
  const translatable = fields.filter((f) => f.role === "translatable");
  let reason: FallbackReason | null;
  if (requested === SOURCE_LOCALE) reason = null;
  else if (translatable.length === 0) {
    // Nothing to translate (learning text, answer-bound or fixed strings
    // only): the unit is served as is, once the locale and marking allow it.
    reason = !gate.contentCertified ? "locale_not_certified" : !unit.draftable ? "marking_incomplete" : null;
  } else reason = translatable.find((f) => f.reason !== null)?.reason ?? null;
  const servedLocale = reason === null ? requested : SOURCE_LOCALE;
  const served: FieldResolution[] =
    servedLocale === requested
      ? fields
      : fields.map((f) => (f.localized ? revert(unit, f) : f));
  return {
    domain: unit.domain,
    unitId: unit.unitId,
    requestedLocale: requested,
    servedLocale,
    fallbackApplied: servedLocale !== requested,
    reason,
    machineTranslated: served.some((f) => f.status === "machine_draft"),
    texts: Object.fromEntries(served.map((f) => [f.path, f.text])),
    fields: served,
  };
}

/** A localized field served in English because its unit (or group) is not complete. */
function revert(unit: ContentUnit, f: FieldResolution): FieldResolution {
  const source = unit.fields.find((u) => u.path === f.path)!.source;
  return { ...f, text: source, servedLocale: SOURCE_LOCALE, localized: false, status: null, reason: "unit_incomplete" };
}

/** A resolution served in English: localized fields revert (`unit_incomplete`). */
function inEnglish(unit: ContentUnit, r: UnitResolution): UnitResolution {
  if (r.fallbackApplied || r.servedLocale === SOURCE_LOCALE) return r;
  const fields = r.fields.map((f) => (f.localized ? revert(unit, f) : f));
  return {
    ...r,
    servedLocale: SOURCE_LOCALE,
    fallbackApplied: true,
    reason: "unit_incomplete",
    machineTranslated: false,
    texts: Object.fromEntries(fields.map((f) => [f.path, f.text])),
    fields,
  };
}

/** Resolve one unit, all or nothing. */
export function resolveUnit(unit: ContentUnit, variants: UnitVariants | undefined, gate: ServingGate): UnitResolution {
  return assemble(unit, resolveFields(unit, variants, gate), gate);
}

/**
 * K-T4: resolve one placement item. The localized item serves only when
 *   1. its text resolves in the locale under `reviewed_only` — whatever the
 *      gate's L-2 setting: placement never serves a machine draft;
 *   2. its placement block is valid and `reviewed`;
 *   3. that review was made against the English being served now
 *      (`reviewedUnitHash === unit.unitSourceHash`).
 * Otherwise the item serves English with the first failing reason. English
 * requested serves English, servable, with no reason.
 */
export function resolvePlacementItem(
  unit: ContentUnit,
  variants: UnitVariants | undefined,
  gate: ServingGate,
): PlacementItemResolution {
  if (unit.domain !== "items") throw new Error(`resolvePlacementItem: ${unit.unitId} is a ${unit.domain} unit, not a placement item`);
  const resolution = resolveUnit(unit, variants, { ...gate, translationPolicy: "reviewed_only" });
  const base = { unitId: unit.unitId, requestedLocale: gate.locale };
  if (gate.locale === SOURCE_LOCALE) {
    return { ...base, servable: true, localized: false, reason: null, resolution, calibration: null };
  }
  const english = (reason: PlacementFallbackReason): PlacementItemResolution => ({
    ...base,
    servable: false,
    localized: false,
    reason,
    resolution: inEnglish(unit, resolution),
    calibration: null,
  });
  if (resolution.fallbackApplied) return english(resolution.reason ?? "missing");
  const placement = variants?.placement;
  if (!placement) return english("placement_missing");
  if (placementStateProblems(placement, gate.locale).length > 0) return english("invalid_variant");
  if (placement.reviewState !== "reviewed") return english("placement_not_reviewed");
  if (placement.reviewedUnitHash !== unit.unitSourceHash) return english("placement_review_stale");
  return { ...base, servable: true, localized: true, reason: null, resolution, calibration: placement.calibration };
}

/**
 * Resolve units served together (a lesson and its scenes) all or nothing:
 * if any unit falls back, every unit serves English.
 */
export function resolveUnitGroup(
  parts: ReadonlyArray<{ unit: ContentUnit; variants: UnitVariants | undefined }>,
  gate: ServingGate,
): GroupResolution {
  const resolved = parts.map(({ unit, variants }) => resolveUnit(unit, variants, gate));
  const fallback = resolved.find((r) => r.fallbackApplied);
  const units = fallback
    ? resolved.map((r, i) => {
        if (r.fallbackApplied) return r;
        // The group is one language: serve this complete unit in English too.
        const fields = r.fields.map((f) => (f.localized ? revert(parts[i].unit, f) : f));
        return {
          ...r,
          servedLocale: SOURCE_LOCALE,
          fallbackApplied: true,
          reason: "unit_incomplete" as const,
          machineTranslated: false,
          texts: Object.fromEntries(fields.map((f) => [f.path, f.text])),
          fields,
        };
      })
    : resolved;
  const servedLocale = fallback ? SOURCE_LOCALE : gate.locale;
  return {
    requestedLocale: gate.locale,
    servedLocale,
    fallbackApplied: servedLocale !== gate.locale,
    reason: fallback?.reason ?? null,
    machineTranslated: !fallback && units.some((u) => u.machineTranslated),
    units,
  };
}
