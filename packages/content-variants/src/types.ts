/**
 * Content language variants (K-T1): the record shapes K-T2 (translation
 * pipeline), K-T4 (placement in other languages) and the review console
 * (FE-T3) share. Types and constants only; nothing here reads data.
 *
 * Design: docs/i18n/kt1-content-variants-design.md.
 */
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";

/** Schema id of a per-locale variant shard file. */
export const CONTENT_VARIANTS_SCHEMA = "aivo.content-variants/1" as const;
/** Schema id of `data/locales/<locale>/manifest.json`. */
export const LOCALE_MANIFEST_SCHEMA = "aivo.content-variants.locale/1" as const;
/** Schema id of `data/source-markers/<domain>.json`. */
export const SOURCE_MARKERS_SCHEMA = "aivo.content-variants.source-markers/1" as const;
/** Schema id of `data/policy.json`. */
export const POLICY_SCHEMA = "aivo.content-variants.policy/1" as const;

/** The authored source language. It never has variant files. */
export const SOURCE_LOCALE: SupportedLocale = DEFAULT_LOCALE;
/** The locales a variant may be written in: every supported locale except the source. */
export const TARGET_LOCALES: readonly SupportedLocale[] = SUPPORTED_LOCALES.filter(
  (locale) => locale !== DEFAULT_LOCALE,
);

/** Content families that carry variants, one data directory each. */
export const CONTENT_DOMAINS = ["skills", "items", "lessons", "packs", "scenes"] as const;
export type ContentDomain = (typeof CONTENT_DOMAINS)[number];

/** K-T0 coverage-report layer for each domain (skill text, items, lessons). */
export const DOMAIN_LAYER: Readonly<Record<ContentDomain, "skill_text" | "items" | "lessons">> = {
  skills: "skill_text",
  items: "items",
  lessons: "lessons",
  packs: "lessons",
  scenes: "lessons",
};

/** Variant lifecycle. Only the review console moves a variant to `reviewed`. */
export const VARIANT_STATUSES = ["machine_draft", "reviewed", "stale"] as const;
export type VariantStatus = (typeof VARIANT_STATUSES)[number];

/** Who wrote the current `text`: the provider's draft, or a person. */
export const VARIANT_ORIGINS = ["machine", "human"] as const;
export type VariantOrigin = (typeof VARIANT_ORIGINS)[number];

/** One localized English field. Every key is required; unknown keys are rejected. */
export interface FieldVariant {
  /** The localized text. */
  text: string;
  /** `sha256:<hex>` of the canonical English this text was made from (see `sourceHash`). */
  sourceHash: string;
  status: VariantStatus;
  origin: VariantOrigin;
  /** Provider id of the machine draft; required for `origin: "machine"`. */
  provider: string | null;
  /** Model id of the machine draft; required for `origin: "machine"`. */
  model: string | null;
  /** ISO-8601 time the text was produced. */
  draftedAt: string;
  /** Set only by the review console. Required for `reviewed`; null for `machine_draft`. */
  reviewer: string | null;
  /** Set only by the review console, with `reviewer`. */
  reviewedAt: string | null;
}

/**
 * K-T4 placement review of a translated item, as a whole: a person confirmed
 * it is the same item (same skill, same evidence statement, same answer) in
 * this language. Distinct from each field's text review. Only the review
 * console moves it to `reviewed`.
 */
export const PLACEMENT_REVIEW_STATES = ["draft", "reviewed"] as const;
export type PlacementReviewState = (typeof PLACEMENT_REVIEW_STATES)[number];

/** Difficulty calibration of a translated item, in its own locale only. */
export const PLACEMENT_CALIBRATION_STATUSES = ["uncalibrated", "calibrated"] as const;
export type PlacementCalibrationStatus = (typeof PLACEMENT_CALIBRATION_STATUSES)[number];

/** No statistic yet in this locale: `label` is "uncalibrated for <locale>". */
export interface UncalibratedPlacement {
  status: "uncalibrated";
  /** Must equal the variant file's locale: a statistic never crosses languages. */
  locale: string;
  label: string;
}

/**
 * Parameters estimated from responses in this locale only, written by the
 * reviewed calibration step (never by the pipeline). `label` is
 * "calibrated for <locale>".
 */
export interface CalibratedPlacement {
  status: "calibrated";
  locale: string;
  label: string;
  /** IRT difficulty b, estimated in this locale. */
  difficulty: number;
  /** Responses in this locale the estimate used. */
  sampleSize: number;
  runId: string;
  calibratedAt: string;
}

export type PlacementCalibration = UncalibratedPlacement | CalibratedPlacement;

/** The `placement` block of an item unit. Every key is required; unknown keys are rejected. */
export interface PlacementItemState {
  reviewState: PlacementReviewState;
  /** Set only by the review console, with `reviewedAt` and `reviewedUnitHash`. */
  reviewer: string | null;
  reviewedAt: string | null;
  /** The English `unitSourceHash` the review was made against; a changed English unit voids it. */
  reviewedUnitHash: string | null;
  calibration: PlacementCalibration;
}

/** The variants of one unit in one locale. */
export interface UnitVariants {
  /** Field path → variant. */
  fields: Record<string, FieldVariant>;
  /** Item units only (K-T4), required there: the placement review and per-locale calibration. */
  placement?: PlacementItemState;
}

/** `data/locales/<locale>/<domain>/<shard>.json`. */
export interface VariantFile {
  schema: typeof CONTENT_VARIANTS_SCHEMA;
  locale: string;
  domain: ContentDomain;
  /** Equals the file name without `.json`. */
  shard: string;
  /** Unit id → variants. */
  units: Record<string, UnitVariants>;
}

/** `data/locales/<locale>/manifest.json`. */
export interface LocaleManifest {
  schema: typeof LOCALE_MANIFEST_SCHEMA;
  locale: string;
  sourceLocale: string;
}

/**
 * What a string in a unit is, for translation:
 * - `translatable`: support-layer copy; the only role a variant may address;
 * - `learning_text`: the learning itself, in `targetLanguage` (option A
 *   passages, spelling, phonics and articulation targets; Lingua words);
 * - `answer_bound`: text an answer is checked against;
 * - `fixed`: ids, enums, codes, citations, proper names, no-text strings;
 * - `out_of_scope`: adult metadata K-T1 does not localize;
 * - `unclassified`: no rule recognised it (the repository check fails).
 */
export const FIELD_ROLES = [
  "translatable",
  "learning_text",
  "answer_bound",
  "fixed",
  "out_of_scope",
  "unclassified",
] as const;
export type FieldRole = (typeof FIELD_ROLES)[number];

/** Never-translate span kinds. */
export const PROTECTED_KINDS = [
  "math",
  "variable",
  "code",
  "glossary",
  "target_language",
  "placeholder",
] as const;
export type ProtectedKind = (typeof PROTECTED_KINDS)[number];

/** A span of the English that a variant must contain verbatim. */
export interface ProtectedSpan {
  kind: ProtectedKind;
  text: string;
  /** UTF-16 offsets into the English source; `-1` when a marker's text is not located. */
  start: number;
  end: number;
  /** For `target_language`: the language of the span. */
  lang?: string;
  /** `auto` from the detection rules, `marker` from data/source-markers. */
  origin: "auto" | "marker";
}

/** Subjects whose units need a person's marking confirmation before drafting. */
export const MARKING_SCOPES = ["literacy", "world_language", "coding"] as const;
export type MarkingScope = (typeof MARKING_SCOPES)[number];

/** Context K-T2 sends with a unit (content strings only, never learner data). */
export interface FieldContext {
  /** Last property name of the path. */
  key: string;
  /** The path with array selectors reduced to `[]`, as the role rules see it. */
  pattern: string;
  /** Lessons: the step this string belongs to. */
  stepId?: string;
  stepKind?: string;
  stage?: string;
  /** Packs: the functioning level of a level variant. */
  functioningLevel?: string;
}

/** One string of a unit, classified. */
export interface UnitField {
  path: string;
  /** The English text. */
  source: string;
  sourceHash: string;
  role: FieldRole;
  /** Why the role was chosen when it is not `translatable` (rule name). */
  reason?: string;
  audience: "learner" | "adult";
  /** Set on `learning_text`: the language the text is in. */
  targetLanguage: string | null;
  /** Never-translate spans; populated on `translatable` fields. */
  protected: ProtectedSpan[];
  context: FieldContext;
}

/** One translatable unit with every string classified. */
export interface ContentUnit {
  domain: ContentDomain;
  unitId: string;
  /** Canonical subject id (`@aivo/aivo-intelligence-contracts`), or null. */
  subject: string | null;
  gradeBand: string | null;
  /** English title for review context, when the unit has one. */
  title: string | null;
  scope: MarkingScope | null;
  /** The unit's target language (option A "en", a Lingua language), when known. */
  targetLanguage: string | null;
  markingRequired: boolean;
  markingComplete: boolean;
  /** False while marking is required and not confirmed: nothing may be drafted or served. */
  draftable: boolean;
  unitSourceHash: string;
  fields: UnitField[];
  /** Lessons: scene units embedded in this lesson's steps. */
  sceneRefs?: string[];
}

/** K-T0's L-2 setting, per locale. Default: reviewed only. */
export const TRANSLATION_POLICIES = ["reviewed_only", "machine_draft_labelled"] as const;
export type TranslationPolicy = (typeof TRANSLATION_POLICIES)[number];

/** What the resolver needs from K-T0 for one serve. */
export interface ServingGate {
  /** The learner's instruction locale. */
  locale: SupportedLocale;
  /** K-T0: `gateInstructionalLocale(record).status === "AVAILABLE"` for this locale × subject. */
  contentCertified: boolean;
  translationPolicy: TranslationPolicy;
}

/** Why a translatable field served English. */
export const FALLBACK_REASONS = [
  "locale_not_certified",
  "marking_incomplete",
  "missing",
  "stale",
  "machine_draft_not_allowed",
  "invalid_variant",
  /** This field had a servable variant, but another field of the unit (or group) did not. */
  "unit_incomplete",
] as const;
export type FallbackReason = (typeof FALLBACK_REASONS)[number];

export interface FieldResolution {
  path: string;
  role: FieldRole;
  text: string;
  /** The locale `text` is in: the requested locale or the source locale. */
  servedLocale: SupportedLocale;
  localized: boolean;
  /** Status of the served variant when localized. */
  status: "reviewed" | "machine_draft" | null;
  /** Set when a translatable field served English instead of the requested locale. */
  reason: FallbackReason | null;
}

export interface UnitResolution {
  domain: ContentDomain;
  unitId: string;
  requestedLocale: SupportedLocale;
  servedLocale: SupportedLocale;
  /** True whenever `servedLocale` is not `requestedLocale`. */
  fallbackApplied: boolean;
  /** First fallback reason in field order, when `fallbackApplied`. */
  reason: FallbackReason | null;
  /** True when any served field is a machine draft (the screen must label it). */
  machineTranslated: boolean;
  /** Field path → served text, for every string the unit has. */
  texts: Record<string, string>;
  fields: FieldResolution[];
}

/**
 * Why a placement item serves English (K-T4): the K-T1 field reasons, plus
 * the item-level placement review.
 */
export const PLACEMENT_FALLBACK_REASONS = [
  ...FALLBACK_REASONS,
  /** The item unit has no placement block. */
  "placement_missing",
  /** Every field is reviewed, but the item as a placement item is not. */
  "placement_not_reviewed",
  /** The placement review was made against older English. */
  "placement_review_stale",
] as const;
export type PlacementFallbackReason = (typeof PLACEMENT_FALLBACK_REASONS)[number];

export interface PlacementItemResolution {
  unitId: string;
  requestedLocale: SupportedLocale;
  /** True when the item serves in `requestedLocale` (a reviewed, current placement variant, or English requested). */
  servable: boolean;
  /** True when the served text is a variant (not the English source). */
  localized: boolean;
  reason: PlacementFallbackReason | null;
  /** The text resolution (English whenever `localized` is false). */
  resolution: UnitResolution;
  /** The variant's per-locale calibration when localized; null otherwise. */
  calibration: PlacementCalibration | null;
}

export interface GroupResolution {
  requestedLocale: SupportedLocale;
  servedLocale: SupportedLocale;
  fallbackApplied: boolean;
  reason: FallbackReason | null;
  machineTranslated: boolean;
  units: UnitResolution[];
}

/** A validator or loader finding. */
export interface VariantIssue {
  code: string;
  severity: "error" | "warning";
  detail: string;
  locale?: string;
  domain?: string;
  file?: string;
  unitId?: string;
  path?: string;
}
