/**
 * Variant-file validation.
 *
 * Errors (CI fails): file shape and schema; a locale outside the nine target
 * locales (or the source locale); unknown statuses; `reviewed` without a
 * reviewer and review time; `machine_draft` with a reviewer; a machine
 * origin without provider and model; a unit in two shards; a variant on a
 * field that is not translatable; a machine draft or reviewed variant in a
 * unit whose marking is not confirmed; a protected span missing from a
 * current variant. K-T4, item units: a missing or malformed placement block
 * (review state, per-locale calibration; `placementStateProblems`), and a
 * `reviewed` placement item with a field that is not reviewed
 * (`placement_review_incomplete`).
 *
 * Warnings: a variant whose `sourceHash` no longer matches the English but
 * is not marked `stale` (`stale_unmarked`; `markStale` fixes it), a
 * variant whose unit or path no longer exists (`orphan_unit`,
 * `orphan_field`), and a placement review made against older English
 * (`placement_review_stale`).
 *
 * Nothing here writes or sets a reviewer.
 */
import {
  CONTENT_DOMAINS,
  CONTENT_VARIANTS_SCHEMA,
  LOCALE_MANIFEST_SCHEMA,
  PLACEMENT_CALIBRATION_STATUSES,
  PLACEMENT_REVIEW_STATES,
  SOURCE_LOCALE,
  TARGET_LOCALES,
  VARIANT_ORIGINS,
  VARIANT_STATUSES,
  type ContentDomain,
  type ContentUnit,
  type FieldVariant,
  type LocaleManifest,
  type PlacementCalibration,
  type PlacementItemState,
  type UnitVariants,
  type VariantFile,
  type VariantIssue,
} from "../types.js";
import { isCanonicalFieldPath } from "../field-path.js";
import { calibrationLabel } from "../placement.js";
import { SOURCE_HASH_PATTERN } from "./hash.js";
import { missingProtectedSpans } from "./protect.js";
import { SHARD_NAME, isIsoTime, isRecord, nonBlank } from "./util.js";

const FIELD_VARIANT_KEYS = ["text", "sourceHash", "status", "origin", "provider", "model", "draftedAt", "reviewer", "reviewedAt"] as const;

/** Shape and status-machine problems of one field variant (empty = valid). */
export function fieldVariantProblems(value: unknown): string[] {
  if (!isRecord(value)) return ["a field variant must be an object"];
  const problems: string[] = [];
  for (const key of Object.keys(value)) {
    if (!(FIELD_VARIANT_KEYS as readonly string[]).includes(key)) problems.push(`unexpected key ${key}`);
  }
  for (const key of FIELD_VARIANT_KEYS) if (!(key in value)) problems.push(`missing key ${key}`);
  if (!nonBlank(value.text)) problems.push("text must be non-empty");
  if (typeof value.sourceHash !== "string" || !SOURCE_HASH_PATTERN.test(value.sourceHash)) problems.push("sourceHash must be sha256:<64 hex>");
  if (!(VARIANT_STATUSES as readonly unknown[]).includes(value.status)) {
    problems.push(`status must be one of ${VARIANT_STATUSES.join(", ")}`);
  }
  if (!(VARIANT_ORIGINS as readonly unknown[]).includes(value.origin)) problems.push(`origin must be one of ${VARIANT_ORIGINS.join(", ")}`);
  for (const key of ["provider", "model", "reviewer"] as const) {
    if (value[key] !== null && !nonBlank(value[key])) problems.push(`${key} must be null or a non-empty string`);
  }
  if (value.origin === "machine" && (!nonBlank(value.provider) || !nonBlank(value.model))) {
    problems.push("a machine-drafted variant records its provider and model");
  }
  if (!isIsoTime(value.draftedAt)) problems.push("draftedAt must be an ISO-8601 time");
  if (value.reviewedAt !== null && !isIsoTime(value.reviewedAt)) problems.push("reviewedAt must be null or an ISO-8601 time");
  if (value.status === "reviewed" && (!nonBlank(value.reviewer) || !isIsoTime(value.reviewedAt))) {
    problems.push("a reviewed variant needs the reviewer and reviewedAt the review console records");
  }
  if (value.status === "machine_draft") {
    if (value.origin !== "machine") problems.push("a machine_draft variant has origin machine");
    if (value.reviewer !== null || value.reviewedAt !== null) problems.push("a machine_draft variant has no reviewer");
  }
  return problems;
}

const PLACEMENT_KEYS = ["reviewState", "reviewer", "reviewedAt", "reviewedUnitHash", "calibration"] as const;
const UNCALIBRATED_KEYS = ["status", "locale", "label"] as const;
const CALIBRATED_KEYS = ["status", "locale", "label", "difficulty", "sampleSize", "runId", "calibratedAt"] as const;

function keyProblems(value: Record<string, unknown>, keys: readonly string[], prefix: string): string[] {
  const problems: string[] = [];
  for (const key of Object.keys(value)) if (!keys.includes(key)) problems.push(`unexpected key ${prefix}${key}`);
  for (const key of keys) if (!(key in value)) problems.push(`missing key ${prefix}${key}`);
  return problems;
}

/**
 * Shape and review rules of an item unit's `placement` block (K-T4), in the
 * variant file of `locale` (empty = valid). The calibration must be this
 * locale's own: a statistic from another language is refused.
 */
export function placementStateProblems(value: unknown, locale: string): string[] {
  if (!isRecord(value)) return ["placement must be an object"];
  const problems = keyProblems(value, PLACEMENT_KEYS, "");
  if (!(PLACEMENT_REVIEW_STATES as readonly unknown[]).includes(value.reviewState)) {
    problems.push(`placement.reviewState must be one of ${PLACEMENT_REVIEW_STATES.join(", ")}`);
  }
  if (value.reviewer !== null && !nonBlank(value.reviewer)) problems.push("placement.reviewer must be null or a non-empty string");
  if (value.reviewedAt !== null && !isIsoTime(value.reviewedAt)) problems.push("placement.reviewedAt must be null or an ISO-8601 time");
  if (value.reviewedUnitHash !== null && (typeof value.reviewedUnitHash !== "string" || !SOURCE_HASH_PATTERN.test(value.reviewedUnitHash))) {
    problems.push("placement.reviewedUnitHash must be null or sha256:<64 hex>");
  }
  if (value.reviewState === "draft" && (value.reviewer !== null || value.reviewedAt !== null || value.reviewedUnitHash !== null)) {
    problems.push("a draft placement item has no reviewer, reviewedAt or reviewedUnitHash");
  }
  if (value.reviewState === "reviewed" && (!nonBlank(value.reviewer) || !isIsoTime(value.reviewedAt) || typeof value.reviewedUnitHash !== "string")) {
    problems.push("a reviewed placement item needs the reviewer, reviewedAt and reviewedUnitHash the review console records");
  }
  const calibration = value.calibration;
  if (!isRecord(calibration)) {
    problems.push("placement.calibration must be an object");
    return problems;
  }
  if (!(PLACEMENT_CALIBRATION_STATUSES as readonly unknown[]).includes(calibration.status)) {
    problems.push(`placement.calibration.status must be one of ${PLACEMENT_CALIBRATION_STATUSES.join(", ")}`);
    return problems;
  }
  const status = calibration.status as PlacementCalibration["status"];
  problems.push(...keyProblems(calibration, status === "calibrated" ? CALIBRATED_KEYS : UNCALIBRATED_KEYS, "placement.calibration."));
  if (calibration.locale !== locale) {
    problems.push(`placement.calibration.locale must be ${locale}: a statistic from another language is never used`);
  }
  if (calibration.label !== calibrationLabel(status, locale)) {
    problems.push(`placement.calibration.label must be "${calibrationLabel(status, locale)}"`);
  }
  if (status === "calibrated") {
    if (typeof calibration.difficulty !== "number" || !Number.isFinite(calibration.difficulty)) {
      problems.push("placement.calibration.difficulty must be a finite number");
    }
    if (!Number.isInteger(calibration.sampleSize) || (calibration.sampleSize as number) < 1) {
      problems.push("placement.calibration.sampleSize must be an integer of at least 1");
    }
    if (!nonBlank(calibration.runId)) problems.push("placement.calibration.runId must be a non-empty string");
    if (!isIsoTime(calibration.calibratedAt)) problems.push("placement.calibration.calibratedAt must be an ISO-8601 time");
  }
  return problems;
}

export interface ParsedVariantFile {
  file: VariantFile;
  /** Field variants that failed shape checks (excluded from `file`). */
  rejected: number;
}

/**
 * Shape-check one shard file. Invalid field variants are reported and left
 * out of the returned file, so a loader can serve the rest.
 */
export function parseVariantFile(
  raw: unknown,
  expected: { locale: string; domain: ContentDomain; shard: string; file: string },
): { parsed: ParsedVariantFile | null; issues: VariantIssue[] } {
  const issues: VariantIssue[] = [];
  const base = { locale: expected.locale, domain: expected.domain, file: expected.file };
  const err = (code: string, detail: string, unitId?: string, path?: string) =>
    issues.push({ code, severity: "error", detail, ...base, unitId, path });
  if (!isRecord(raw)) {
    err("file_shape", "a variant file must be an object");
    return { parsed: null, issues };
  }
  for (const key of Object.keys(raw)) if (!["schema", "locale", "domain", "shard", "units"].includes(key)) err("file_shape", `unexpected key ${key}`);
  if (raw.schema !== CONTENT_VARIANTS_SCHEMA) err("file_schema", `schema must be ${CONTENT_VARIANTS_SCHEMA}`);
  if (raw.locale === SOURCE_LOCALE) err("source_locale_variant", `${SOURCE_LOCALE} is the source language and has no variants`);
  else if (!(TARGET_LOCALES as readonly unknown[]).includes(raw.locale)) {
    err("locale_not_supported", `locale must be one of ${TARGET_LOCALES.join(", ")}`);
  }
  if (raw.locale !== expected.locale) err("locale_mismatch", `file is under ${expected.locale} but declares ${String(raw.locale)}`);
  if (!(CONTENT_DOMAINS as readonly unknown[]).includes(raw.domain) || raw.domain !== expected.domain) {
    err("domain_mismatch", `domain must be ${expected.domain}`);
  }
  if (typeof raw.shard !== "string" || !SHARD_NAME.test(raw.shard) || raw.shard !== expected.shard) {
    err("shard_mismatch", `shard must be a slug equal to the file name (${expected.shard})`);
  }
  if (!isRecord(raw.units)) {
    err("file_shape", "units must be an object of unit id → { fields }");
    return { parsed: null, issues };
  }
  if (issues.length > 0) return { parsed: null, issues };

  let rejected = 0;
  const units: VariantFile["units"] = {};
  // K-T4: an item unit also carries its placement block (required there, and
  // nowhere else). A unit whose block fails is left out whole: its text
  // would serve without the review state that decides placement.
  const isItems = expected.domain === "items";
  const unitKeys = isItems ? ["fields", "placement"] : ["fields"];
  for (const [unitId, unit] of Object.entries(raw.units)) {
    if (!isRecord(unit) || !isRecord(unit.fields) || Object.keys(unit).some((k) => !unitKeys.includes(k))) {
      err(
        "unit_shape",
        isItems
          ? "an item unit entry is { fields: { <path>: variant }, placement: { … } }"
          : "a unit entry is { fields: { <path>: variant } }",
        unitId,
      );
      continue;
    }
    let placement: PlacementItemState | undefined;
    if (isItems) {
      if (!("placement" in unit)) {
        err("placement_missing", "an item unit records its placement review state and calibration (initialPlacementState)", unitId);
        continue;
      }
      const problems = placementStateProblems(unit.placement, expected.locale);
      if (problems.length > 0) {
        for (const problem of problems) err("placement_shape", problem, unitId);
        continue;
      }
      placement = unit.placement as PlacementItemState;
    }
    const fields: Record<string, FieldVariant> = {};
    for (const [path, variant] of Object.entries(unit.fields)) {
      if (!isCanonicalFieldPath(path)) {
        err("field_path", "not a canonical field path", unitId, path);
        rejected += 1;
        continue;
      }
      const problems = fieldVariantProblems(variant);
      if (problems.length > 0) {
        for (const problem of problems) err("variant_shape", problem, unitId, path);
        rejected += 1;
        continue;
      }
      fields[path] = variant as FieldVariant;
    }
    const entry: UnitVariants = { fields };
    if (placement) entry.placement = placement;
    units[unitId] = entry;
  }
  return {
    parsed: {
      file: { schema: CONTENT_VARIANTS_SCHEMA, locale: expected.locale, domain: expected.domain, shard: expected.shard, units },
      rejected,
    },
    issues,
  };
}

/** Shape-check `data/locales/<locale>/manifest.json`. */
export function parseLocaleManifest(raw: unknown, locale: string, file: string): { manifest: LocaleManifest | null; issues: VariantIssue[] } {
  const issues: VariantIssue[] = [];
  const err = (code: string, detail: string) => issues.push({ code, severity: "error", detail, locale, file });
  if (!isRecord(raw)) {
    err("manifest_shape", "manifest must be an object");
    return { manifest: null, issues };
  }
  for (const key of Object.keys(raw)) if (!["schema", "locale", "sourceLocale"].includes(key)) err("manifest_shape", `unexpected key ${key}`);
  if (raw.schema !== LOCALE_MANIFEST_SCHEMA) err("manifest_schema", `schema must be ${LOCALE_MANIFEST_SCHEMA}`);
  if (raw.locale !== locale) err("locale_mismatch", `manifest under ${locale} declares ${String(raw.locale)}`);
  if (!(TARGET_LOCALES as readonly unknown[]).includes(raw.locale)) err("locale_not_supported", `locale must be one of ${TARGET_LOCALES.join(", ")}`);
  if (raw.sourceLocale !== SOURCE_LOCALE) err("manifest_shape", `sourceLocale must be ${SOURCE_LOCALE}`);
  return { manifest: issues.length === 0 ? (raw as unknown as LocaleManifest) : null, issues };
}

export type UnitsByDomain = ReadonlyMap<ContentDomain, ReadonlyMap<string, ContentUnit>>;

export interface LocaleValidation {
  locale: string;
  issues: VariantIssue[];
  /** Per domain: units with variants and variants by status (stale counts hash mismatches too). */
  stats: Record<ContentDomain, { units: number; machine_draft: number; reviewed: number; stale: number }>;
  /** K-T4: item units by placement review state and calibration status. */
  placement: { draft: number; reviewed: number; uncalibrated: number; calibrated: number };
}

function emptyStats(): LocaleValidation["stats"] {
  return Object.fromEntries(CONTENT_DOMAINS.map((d) => [d, { units: 0, machine_draft: 0, reviewed: 0, stale: 0 }])) as LocaleValidation["stats"];
}

/**
 * Validate one locale's parsed shard files against the current English units.
 * `files` are the results of `parseVariantFile` for that locale.
 */
export function validateLocaleVariants(args: {
  locale: string;
  files: ReadonlyArray<{ file: string; parsed: ParsedVariantFile }>;
  units: UnitsByDomain;
  strict?: boolean;
}): LocaleValidation {
  const issues: VariantIssue[] = [];
  const stats = emptyStats();
  const placementStats: LocaleValidation["placement"] = { draft: 0, reviewed: 0, uncalibrated: 0, calibrated: 0 };
  const seen = new Map<string, string>();
  const warn = args.strict ? "error" : "warning";

  for (const { file, parsed } of args.files) {
    const domain = parsed.file.domain;
    const units = args.units.get(domain) ?? new Map<string, ContentUnit>();
    const base = { locale: args.locale, domain, file };
    for (const [unitId, unitVariants] of Object.entries(parsed.file.units)) {
      const key = `${domain}\u0000${unitId}`;
      const first = seen.get(key);
      if (first) {
        issues.push({ code: "duplicate_unit", severity: "error", detail: `unit also appears in ${first}`, ...base, unitId });
        continue;
      }
      seen.set(key, file);
      stats[domain].units += 1;
      const unit = units.get(unitId);
      if (!unit) {
        issues.push({ code: "orphan_unit", severity: warn, detail: "no English unit has this id", ...base, unitId });
        continue;
      }
      const byPath = new Map(unit.fields.map((f) => [f.path, f]));
      for (const [path, variant] of Object.entries(unitVariants.fields)) {
        const field = byPath.get(path);
        if (!field) {
          issues.push({ code: "orphan_field", severity: warn, detail: "the unit has no string at this path", ...base, unitId, path });
          continue;
        }
        if (field.role !== "translatable") {
          issues.push({
            code: "field_not_translatable",
            severity: "error",
            detail: `the English field is ${field.role}${field.reason ? ` (${field.reason})` : ""}; only translatable fields take variants`,
            ...base,
            unitId,
            path,
          });
          continue;
        }
        const current = variant.sourceHash === field.sourceHash;
        if (variant.status === "stale" || !current) stats[domain].stale += 1;
        else stats[domain][variant.status] += 1;
        if (variant.status !== "stale" && !unit.draftable) {
          issues.push({
            code: "unit_marking_incomplete",
            severity: "error",
            detail: `this ${unit.scope} unit needs a confirmed marking (source-markers markingComplete) before it is drafted or reviewed`,
            ...base,
            unitId,
            path,
          });
        }
        if (variant.status === "stale") continue;
        if (!current) {
          issues.push({
            code: "stale_unmarked",
            severity: warn,
            detail: "the English changed after this text was made; mark it stale (--write-stale)",
            ...base,
            unitId,
            path,
          });
          continue;
        }
        for (const span of missingProtectedSpans(variant.text, field.protected)) {
          issues.push({
            code: "protected_span_missing",
            severity: "error",
            detail: `the ${span.kind} span "${span.text}" must appear verbatim`,
            ...base,
            unitId,
            path,
          });
        }
      }
      if (unitVariants.placement) {
        issues.push(...placementCrossCheck(unit, unitVariants, warn, base));
        placementStats[unitVariants.placement.reviewState] += 1;
        placementStats[unitVariants.placement.calibration.status] += 1;
      }
    }
  }
  return { locale: args.locale, issues, stats, placement: placementStats };
}

/**
 * K-T4: a placement item may be `reviewed` only when every translatable
 * English field has a current reviewed variant (error), and only for the
 * English it was reviewed against (`reviewedUnitHash`; a warning like
 * `stale_unmarked`, error with --strict — the resolver refuses it at serve
 * time either way).
 */
function placementCrossCheck(
  unit: ContentUnit,
  variants: UnitVariants,
  warn: "error" | "warning",
  base: { locale: string; domain: ContentDomain; file: string },
): VariantIssue[] {
  const placement = variants.placement!;
  if (placement.reviewState !== "reviewed") return [];
  const issues: VariantIssue[] = [];
  const unreviewed = unit.fields
    .filter((f) => f.role === "translatable")
    .filter((f) => {
      const v = variants.fields[f.path];
      return !v || v.status !== "reviewed" || v.sourceHash !== f.sourceHash;
    })
    .map((f) => f.path);
  if (unreviewed.length > 0) {
    issues.push({
      code: "placement_review_incomplete",
      severity: "error",
      detail: `a reviewed placement item needs a current reviewed variant for every translatable field; not reviewed: ${unreviewed.join(", ")}`,
      ...base,
      unitId: unit.unitId,
    });
  }
  if (placement.reviewedUnitHash !== unit.unitSourceHash) {
    issues.push({
      code: "placement_review_stale",
      severity: warn,
      detail: "the English item changed after its placement review; it serves English until it is reviewed again",
      ...base,
      unitId: unit.unitId,
    });
  }
  return issues;
}

/** Every target locale must ship a manifest (the scaffold). */
export function missingLocaleManifests(present: ReadonlySet<string>): VariantIssue[] {
  return TARGET_LOCALES.filter((locale) => !present.has(locale)).map((locale) => ({
    code: "missing_locale_manifest",
    severity: "error" as const,
    detail: `data/locales/${locale}/manifest.json is missing`,
    locale,
  }));
}

/** Units that still hold `unclassified` strings (the repository check fails on any). */
export function unclassifiedFields(units: Iterable<ContentUnit>): VariantIssue[] {
  const issues: VariantIssue[] = [];
  for (const unit of units) {
    for (const field of unit.fields) {
      if (field.role === "unclassified") {
        issues.push({
          code: "unclassified_string",
          severity: "error",
          detail: `no role rule covers ${field.context.pattern}`,
          domain: unit.domain,
          unitId: unit.unitId,
          path: field.path,
        });
      }
    }
  }
  return issues;
}
