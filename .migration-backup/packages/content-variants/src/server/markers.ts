/**
 * Source markers: explicit never-translate information about the English,
 * for what the automatic rules cannot see (data/source-markers/<domain>.json).
 *
 * Every marker is pinned to the English it was written for. A field marker
 * whose `sourceHash` no longer matches is ignored, and a unit's
 * `markingComplete` counts only while its `unitSourceHash` matches, so an
 * English edit always reopens the marking.
 */
import {
  CONTENT_DOMAINS,
  PROTECTED_KINDS,
  SOURCE_MARKERS_SCHEMA,
  type ContentDomain,
  type ContentUnit,
  type ProtectedKind,
  type VariantIssue,
} from "../types.js";
import { isCanonicalFieldPath } from "../field-path.js";
import { SOURCE_HASH_PATTERN } from "./hash.js";
import { isIsoTime, isRecord, nonBlank } from "./util.js";

export interface MarkerSpan {
  kind: ProtectedKind;
  text: string;
  lang?: string;
}

export interface FieldMarker {
  /** The field's English hash when the marker was written. */
  sourceHash: string;
  /** Spans to protect in addition to the automatic ones. */
  protect?: MarkerSpan[];
  /** Automatic span texts that are ordinary words here (for example "Compass"). */
  release?: string[];
  /** Reclassify between `translatable` and `learning_text`. */
  role?: "translatable" | "learning_text";
  /** Language of the field when `role` is `learning_text`. */
  targetLanguage?: string;
}

export interface UnitMarker {
  /** A world-language unit's target language, when the content does not say. */
  targetLanguage?: string;
  fields?: Record<string, FieldMarker>;
  /** A person's confirmation that every target-language, code and variable token is marked. */
  markingComplete?: { unitSourceHash: string; by: string; at: string };
}

export interface SourceMarkerFile {
  schema: typeof SOURCE_MARKERS_SCHEMA;
  domain: ContentDomain;
  units: Record<string, UnitMarker>;
}

const LANG_TAG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/** Shape-check one marker file. Returns the file only when it has no errors. */
export function parseSourceMarkerFile(
  raw: unknown,
  domain: ContentDomain,
  file = `source-markers/${domain}.json`,
): { markers: SourceMarkerFile | null; issues: VariantIssue[] } {
  const issues: VariantIssue[] = [];
  const err = (code: string, detail: string, unitId?: string, path?: string) =>
    issues.push({ code, severity: "error", detail, file, domain, unitId, path });
  if (!isRecord(raw)) {
    err("marker_shape", "marker file must be an object");
    return { markers: null, issues };
  }
  if (raw.schema !== SOURCE_MARKERS_SCHEMA) err("marker_schema", `schema must be ${SOURCE_MARKERS_SCHEMA}`);
  if (raw.domain !== domain || !(CONTENT_DOMAINS as readonly unknown[]).includes(raw.domain)) {
    err("marker_domain", `domain must be ${domain}`);
  }
  for (const key of Object.keys(raw)) if (!["schema", "domain", "units"].includes(key)) err("marker_shape", `unexpected key ${key}`);
  if (!isRecord(raw.units)) {
    err("marker_shape", "units must be an object");
    return { markers: null, issues };
  }
  for (const [unitId, unit] of Object.entries(raw.units)) {
    if (!isRecord(unit)) {
      err("marker_shape", "unit marker must be an object", unitId);
      continue;
    }
    for (const key of Object.keys(unit)) {
      if (!["targetLanguage", "fields", "markingComplete"].includes(key)) err("marker_shape", `unexpected key ${key}`, unitId);
    }
    if (unit.targetLanguage !== undefined && !(typeof unit.targetLanguage === "string" && LANG_TAG.test(unit.targetLanguage))) {
      err("marker_shape", "targetLanguage must be a language tag", unitId);
    }
    if (unit.markingComplete !== undefined) {
      const mc = unit.markingComplete;
      if (
        !isRecord(mc) ||
        typeof mc.unitSourceHash !== "string" ||
        !SOURCE_HASH_PATTERN.test(mc.unitSourceHash) ||
        !nonBlank(mc.by) ||
        !isIsoTime(mc.at) ||
        Object.keys(mc).some((k) => !["unitSourceHash", "by", "at"].includes(k))
      ) {
        err("marker_shape", "markingComplete needs unitSourceHash (sha256:…), by and an ISO time at", unitId);
      }
    }
    if (unit.fields !== undefined && !isRecord(unit.fields)) err("marker_shape", "fields must be an object", unitId);
    for (const [path, field] of Object.entries(isRecord(unit.fields) ? unit.fields : {})) {
      if (!isCanonicalFieldPath(path)) err("marker_path", "not a canonical field path", unitId, path);
      if (!isRecord(field)) {
        err("marker_shape", "field marker must be an object", unitId, path);
        continue;
      }
      for (const key of Object.keys(field)) {
        if (!["sourceHash", "protect", "release", "role", "targetLanguage"].includes(key)) err("marker_shape", `unexpected key ${key}`, unitId, path);
      }
      if (typeof field.sourceHash !== "string" || !SOURCE_HASH_PATTERN.test(field.sourceHash)) {
        err("marker_shape", "sourceHash must be sha256:<64 hex>", unitId, path);
      }
      if (field.role !== undefined && field.role !== "translatable" && field.role !== "learning_text") {
        err("marker_shape", "role may only be translatable or learning_text", unitId, path);
      }
      if (field.targetLanguage !== undefined && !(typeof field.targetLanguage === "string" && LANG_TAG.test(field.targetLanguage))) {
        err("marker_shape", "targetLanguage must be a language tag", unitId, path);
      }
      if (field.release !== undefined && !(Array.isArray(field.release) && field.release.every(nonBlank))) {
        err("marker_shape", "release must be a list of span texts", unitId, path);
      }
      if (field.protect !== undefined) {
        if (!Array.isArray(field.protect)) err("marker_shape", "protect must be a list", unitId, path);
        for (const span of Array.isArray(field.protect) ? field.protect : []) {
          if (
            !isRecord(span) ||
            !(PROTECTED_KINDS as readonly unknown[]).includes(span.kind) ||
            !nonBlank(span.text) ||
            (span.lang !== undefined && !(typeof span.lang === "string" && LANG_TAG.test(span.lang))) ||
            Object.keys(span).some((k) => !["kind", "text", "lang"].includes(k))
          ) {
            err("marker_shape", "protect entries are { kind, text, lang? }", unitId, path);
          }
        }
      }
    }
  }
  if (issues.length > 0) return { markers: null, issues };
  return { markers: raw as unknown as SourceMarkerFile, issues };
}

/**
 * Check markers against the current English units: every unit and path
 * exists, protected texts occur in the English, and pins that no longer
 * match are reported (as warnings: the marker is ignored).
 */
export function checkMarkersAgainstUnits(
  markers: SourceMarkerFile,
  units: ReadonlyMap<string, ContentUnit>,
  file = `source-markers/${markers.domain}.json`,
): VariantIssue[] {
  const issues: VariantIssue[] = [];
  const domain = markers.domain;
  for (const [unitId, marker] of Object.entries(markers.units)) {
    const unit = units.get(unitId);
    if (!unit) {
      issues.push({ code: "marker_orphan_unit", severity: "warning", detail: "no English unit has this id", file, domain, unitId });
      continue;
    }
    if (marker.markingComplete && marker.markingComplete.unitSourceHash !== unit.unitSourceHash) {
      issues.push({
        code: "marker_stale_confirmation",
        severity: "warning",
        detail: "the English changed after the marking was confirmed; the unit is not draftable until it is confirmed again",
        file,
        domain,
        unitId,
      });
    }
    const byPath = new Map(unit.fields.map((f) => [f.path, f]));
    for (const [path, fieldMarker] of Object.entries(marker.fields ?? {})) {
      const field = byPath.get(path);
      if (!field) {
        issues.push({ code: "marker_orphan_field", severity: "warning", detail: "the unit has no string at this path", file, domain, unitId, path });
        continue;
      }
      if (fieldMarker.sourceHash !== field.sourceHash) {
        issues.push({ code: "marker_stale_field", severity: "warning", detail: "the English changed; this marker is ignored", file, domain, unitId, path });
        continue;
      }
      if (fieldMarker.role && !["translatable", "learning_text"].includes(field.role)) {
        issues.push({ code: "marker_role_not_allowed", severity: "error", detail: `role overrides apply only to translatable or learning text, not ${field.role}`, file, domain, unitId, path });
      }
      for (const span of fieldMarker.protect ?? []) {
        if (!field.source.includes(span.text)) {
          issues.push({ code: "marker_span_not_in_source", severity: "error", detail: `"${span.text}" does not occur in the English`, file, domain, unitId, path });
        }
      }
    }
  }
  return issues;
}
