import { z } from "zod";
import { CANONICAL_SUBJECTS, type CanonicalSubject } from "./domain-capabilities.js";

export const LANGUAGE_SERVICE_STATES = [
  "AVAILABLE_LOCAL",
  "AVAILABLE_OFFLINE",
  "UNAVAILABLE",
  "CONSENT_REQUIRED",
] as const;
export type LanguageServiceState = (typeof LANGUAGE_SERVICE_STATES)[number];

export interface LocaleCertification {
  locale: string;
  subject: CanonicalSubject;
  interfaceTranslated: boolean;
  contentState: "CERTIFIED" | "REVIEW_REQUIRED" | "UNAVAILABLE";
  modelLanguageState: "CERTIFIED" | "UNAVAILABLE";
  direction: "ltr" | "rtl";
  tts: LanguageServiceState;
  asr: LanguageServiceState;
  certificationRef?: string;
}

export type LocaleGateDecision =
  | {
      status: "AVAILABLE";
      locale: string;
      direction: "ltr" | "rtl";
      contentLanguageDisclosure: string;
      tts: LanguageServiceState;
      asr: LanguageServiceState;
    }
  | {
      status: "UNAVAILABLE";
      reason: "CONTENT_UNCERTIFIED" | "MODEL_LANGUAGE_UNAVAILABLE";
      locale: string;
      direction: "ltr" | "rtl";
      contentLanguageDisclosure: string;
    };

/**
 * Gates instructional content independently from translated interface copy.
 * A translated UI can never upgrade content/model readiness.
 */
export function gateInstructionalLocale(
  record: LocaleCertification,
): LocaleGateDecision {
  const disclosure = record.interfaceTranslated
    ? `The interface is translated for ${record.locale}; instructional content certification is ${record.contentState}.`
    : `The interface and instructional content availability for ${record.locale} are evaluated separately; content certification is ${record.contentState}.`;

  if (record.contentState !== "CERTIFIED" || !record.certificationRef?.trim()) {
    return {
      status: "UNAVAILABLE",
      reason: "CONTENT_UNCERTIFIED",
      locale: record.locale,
      direction: record.direction,
      contentLanguageDisclosure: disclosure,
    };
  }
  if (record.modelLanguageState !== "CERTIFIED") {
    return {
      status: "UNAVAILABLE",
      reason: "MODEL_LANGUAGE_UNAVAILABLE",
      locale: record.locale,
      direction: record.direction,
      contentLanguageDisclosure: disclosure,
    };
  }
  return {
    status: "AVAILABLE",
    locale: record.locale,
    direction: record.direction,
    contentLanguageDisclosure: disclosure,
    tts: record.tts,
    asr: record.asr,
  };
}

// ---------------------------------------------------------------------------
// K-T0: the per-locale, per-subject registry and the one serve decision.
//
// The records above are DATA (packages/content-pack/data/locale-certification,
// one file per locale), loaded server-side only through
// `@aivo/content-pack/server/locale-certification`. Everything below is pure:
// it validates files a caller already read and decides, per subject, which
// language a piece of content may be served in. It never reads a file.
// ---------------------------------------------------------------------------

/** The language every lesson, item and skill is authored in; every fallback serves it. */
export const SOURCE_CONTENT_LOCALE = "en";

/** File kind of one per-locale certification file. */
export const LOCALE_CERTIFICATION_FILE_KIND = "aivo.locale-certification/1";

/**
 * The owner's L-2 choice, per locale: serve only reviewed translations, or
 * also serve machine-translated lessons with a visible label. Placement
 * questions are reviewed-only whatever this says (`translationServingFor`).
 */
export const TRANSLATION_SERVING_POLICIES = [
  "reviewed_only",
  "reviewed_and_machine_labelled",
] as const;
export type TranslationServingPolicy = (typeof TRANSLATION_SERVING_POLICIES)[number];
export const DEFAULT_TRANSLATION_SERVING: TranslationServingPolicy = "reviewed_only";

/** Status of one localized variant of an English source unit (K-T1 records it). */
export const TRANSLATION_VARIANT_STATUSES = ["machine_draft", "reviewed", "stale"] as const;
export type TranslationVariantStatus = (typeof TRANSLATION_VARIANT_STATUSES)[number];

/** What the content is for: placement is always reviewed-only. */
export const CONTENT_SERVE_PURPOSES = ["lesson", "placement"] as const;
export type ContentServePurpose = (typeof CONTENT_SERVE_PURPOSES)[number];

const CONTENT_STATES = ["CERTIFIED", "REVIEW_REQUIRED", "UNAVAILABLE"] as const;
const MODEL_LANGUAGE_STATES = ["CERTIFIED", "UNAVAILABLE"] as const;

const localeCodeSchema = z
  .string()
  .min(2)
  .max(35)
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "a lower-case BCP-47 tag, e.g. \"es\"");

export const localeCertificationRecordSchema = z
  .object({
    locale: localeCodeSchema,
    subject: z.enum(CANONICAL_SUBJECTS),
    interfaceTranslated: z.boolean(),
    contentState: z.enum(CONTENT_STATES),
    modelLanguageState: z.enum(MODEL_LANGUAGE_STATES),
    direction: z.enum(["ltr", "rtl"]),
    tts: z.enum(LANGUAGE_SERVICE_STATES),
    asr: z.enum(LANGUAGE_SERVICE_STATES),
    certificationRef: z.string().optional(),
  })
  .strict();

export const localeCertificationFileSchema = z
  .object({
    kind: z.literal(LOCALE_CERTIFICATION_FILE_KIND),
    locale: localeCodeSchema,
    translationServing: z.enum(TRANSLATION_SERVING_POLICIES),
    note: z.string().optional(),
    records: z.array(localeCertificationRecordSchema),
  })
  .strict();

export type LocaleCertificationFile = z.infer<typeof localeCertificationFileSchema>;

export interface LocaleCertificationEntry {
  translationServing: TranslationServingPolicy;
  direction: "ltr" | "rtl";
  records: Readonly<Partial<Record<CanonicalSubject, LocaleCertification>>>;
}

export interface LocaleCertificationRegistry {
  sourceLocale: string;
  /**
   * "unavailable" = the data could not be loaded or validated. The registry
   * then holds nothing, and every non-source decision falls back with
   * REGISTRY_UNAVAILABLE: English for everyone, said honestly.
   */
  status: "loaded" | "unavailable";
  locales: Readonly<Record<string, LocaleCertificationEntry>>;
}

export interface LocaleCertificationIssue {
  /** File index or locale the issue belongs to. */
  where: string;
  message: string;
}

/** The registry used when the data cannot be read: nothing is certified. */
export function unavailableLocaleCertificationRegistry(): LocaleCertificationRegistry {
  return { sourceLocale: SOURCE_CONTENT_LOCALE, status: "unavailable", locales: {} };
}

/**
 * Validate per-locale certification files and assemble the registry.
 *
 * Rules: the file schema; one file per locale; each record's locale is its
 * file's; exactly one record per canonical subject; one direction per locale;
 * a CERTIFIED record carries a non-blank certificationRef; the source-locale
 * file is present. It does NOT forbid CERTIFIED for other locales: the record
 * is the switch a person sets once a subject is reviewed in that language.
 * Any issue makes the returned registry `unavailable` (fail closed to English).
 */
export function buildLocaleCertificationRegistry(
  files: readonly unknown[],
  options: { subjects?: readonly CanonicalSubject[]; sourceLocale?: string } = {},
): { registry: LocaleCertificationRegistry; issues: LocaleCertificationIssue[] } {
  const subjects = options.subjects ?? CANONICAL_SUBJECTS;
  const sourceLocale = options.sourceLocale ?? SOURCE_CONTENT_LOCALE;
  const issues: LocaleCertificationIssue[] = [];
  const locales: Record<string, LocaleCertificationEntry> = {};

  files.forEach((raw, index) => {
    const parsed = localeCertificationFileSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({ where: `file[${index}]`, message: `${issue.path.join(".") || "(root)"}: ${issue.message}` });
      }
      return;
    }
    const file = parsed.data;
    const where = file.locale;
    if (locales[file.locale]) {
      issues.push({ where, message: "more than one file for this locale" });
      return;
    }
    const records: Partial<Record<CanonicalSubject, LocaleCertification>> = {};
    const directions = new Set<string>();
    for (const record of file.records) {
      if (record.locale !== file.locale) {
        issues.push({ where, message: `${record.subject}: record locale "${record.locale}" is not the file's` });
      }
      if (records[record.subject]) {
        issues.push({ where, message: `${record.subject}: more than one record` });
      }
      if (record.contentState === "CERTIFIED" && !record.certificationRef?.trim()) {
        issues.push({ where, message: `${record.subject}: CERTIFIED without a certificationRef` });
      }
      directions.add(record.direction);
      records[record.subject] = record;
    }
    for (const subject of subjects) {
      if (!records[subject]) issues.push({ where, message: `${subject}: no record` });
    }
    if (directions.size > 1) issues.push({ where, message: "records disagree on direction" });
    locales[file.locale] = {
      translationServing: file.translationServing,
      direction: (file.records[0]?.direction ?? "ltr") as "ltr" | "rtl",
      records,
    };
  });

  if (!locales[sourceLocale]) {
    issues.push({ where: sourceLocale, message: "the source-locale file is missing" });
  }
  if (issues.length > 0) {
    return { registry: { ...unavailableLocaleCertificationRegistry(), sourceLocale }, issues };
  }
  return { registry: { sourceLocale, status: "loaded", locales }, issues };
}

/** The record for one locale and subject, or null when none exists. */
export function certificationFor(
  registry: LocaleCertificationRegistry,
  locale: string,
  subject: string,
): LocaleCertification | null {
  const entry = registry.locales[normalizeRegistryLocale(locale)];
  return (entry?.records as Record<string, LocaleCertification> | undefined)?.[subject] ?? null;
}

/** The effective L-2 setting: placement is reviewed-only whatever the locale says. */
export function translationServingFor(
  registry: LocaleCertificationRegistry,
  locale: string,
  purpose: ContentServePurpose,
): TranslationServingPolicy {
  if (purpose === "placement") return "reviewed_only";
  return registry.locales[normalizeRegistryLocale(locale)]?.translationServing ?? DEFAULT_TRANSLATION_SERVING;
}

/**
 * Locales with at least one subject the gate serves. A summary for reports;
 * a serve is always decided per subject by `decideContentLocale`.
 */
export function servableLocales(registry: LocaleCertificationRegistry): string[] {
  const out = new Set<string>([registry.sourceLocale]);
  for (const [locale, entry] of Object.entries(registry.locales)) {
    for (const record of Object.values(entry.records)) {
      if (record && gateInstructionalLocale(record).status === "AVAILABLE") {
        out.add(locale);
        break;
      }
    }
  }
  return [...out].sort((a, b) => (a === registry.sourceLocale ? -1 : b === registry.sourceLocale ? 1 : a.localeCompare(b)));
}

/** One localized variant of an English source unit, as K-T1 records it. */
export interface TranslationVariantRef {
  locale: string;
  /** Hash of the English source text the variant was made from. */
  sourceHash: string;
  status: TranslationVariantStatus;
}

export interface ContentLocaleInput {
  /** The learner's requested language, a base code such as "es". */
  requestedLocale: string | null | undefined;
  /** Canonical subjects the content belongs to (an umbrella tutor has two). */
  subjects: readonly string[];
  purpose: ContentServePurpose;
  /**
   * Present only on a path that stores per-locale variants of an English
   * unit: `{ variant: null }` = looked up, none exists. Absent = the path keys
   * its content by locale (a cache key, the certified-variant matrix), so the
   * per-subject gate alone decides.
   */
  translation?:
    | { variant: null }
    | { variant: TranslationVariantRef; currentSourceHash: string };
}

export type ContentLocaleFallbackReason =
  | "REGISTRY_UNAVAILABLE"
  | "SUBJECT_UNRESOLVED"
  | "NO_CERTIFICATION_RECORD"
  | "CONTENT_UNCERTIFIED"
  | "MODEL_LANGUAGE_UNAVAILABLE"
  | "TRANSLATION_MISSING"
  | "TRANSLATION_STALE"
  | "MACHINE_TRANSLATION_NOT_ALLOWED";

export interface ContentLocaleDecision {
  requestedLocale: string;
  /** The language the served words are actually in. */
  servedLocale: string;
  /** Always present; always `servedLocale !== requestedLocale`. */
  fallbackApplied: boolean;
  /** Why a non-source request is served in the source language; null otherwise. */
  fallbackReason: ContentLocaleFallbackReason | null;
  /** True only when a machine-drafted variant is served (the L-2 label). */
  machineTranslated: boolean;
  /** The L-2 setting that applied (placement: always reviewed_only). */
  translationServing: TranslationServingPolicy;
  /** Script direction of the served language. */
  direction: "ltr" | "rtl";
  /** The gate's decision for each subject of the requested locale. */
  gates: Array<{ subject: string; decision: LocaleGateDecision | null }>;
}

function normalizeRegistryLocale(locale: string | null | undefined): string {
  return String(locale ?? "").trim().toLowerCase().replace(/_/g, "-");
}

/**
 * The serve decision every lesson-serving path calls. A subject serves in a
 * learner's language only when its record passes `gateInstructionalLocale`
 * (CERTIFIED with a certificationRef, and model language CERTIFIED); every
 * subject of the content must pass. Otherwise the source language serves and
 * the decision says why. A path with per-locale variants additionally needs
 * a current variant the locale's L-2 setting allows: a stale or missing one
 * falls back, a machine draft serves only when the setting allows it for a
 * lesson (never for placement) and is then labelled.
 */
export function decideContentLocale(
  registry: LocaleCertificationRegistry,
  input: ContentLocaleInput,
): ContentLocaleDecision {
  const source = registry.sourceLocale;
  const requested = normalizeRegistryLocale(input.requestedLocale) || source;
  const translationServing = translationServingFor(registry, requested, input.purpose);
  const gates = input.subjects.map((subject) => {
    const record = certificationFor(registry, requested, subject);
    return { subject, decision: record ? gateInstructionalLocale(record) : null };
  });

  const serve = (locale: string, extra: { fallbackReason?: ContentLocaleFallbackReason; machineTranslated?: boolean } = {}): ContentLocaleDecision => ({
    requestedLocale: requested,
    servedLocale: locale,
    fallbackApplied: locale !== requested,
    fallbackReason: locale === requested ? null : (extra.fallbackReason ?? null),
    machineTranslated: locale === requested && extra.machineTranslated === true,
    translationServing,
    direction: registry.locales[locale]?.direction ?? "ltr",
    gates,
  });

  // The source language is what every fallback serves; it is still gated
  // above so its records are reported, but nothing can fall back from it.
  if (requested === source) return serve(source);

  if (registry.status !== "loaded") return serve(source, { fallbackReason: "REGISTRY_UNAVAILABLE" });
  if (input.subjects.length === 0) return serve(source, { fallbackReason: "SUBJECT_UNRESOLVED" });
  for (const gate of gates) {
    if (!gate.decision) return serve(source, { fallbackReason: "NO_CERTIFICATION_RECORD" });
    if (gate.decision.status !== "AVAILABLE") return serve(source, { fallbackReason: gate.decision.reason });
  }

  const translation = input.translation;
  if (!translation) return serve(requested);
  const variant = translation.variant;
  if (!variant || normalizeRegistryLocale(variant.locale) !== requested) {
    return serve(source, { fallbackReason: "TRANSLATION_MISSING" });
  }
  if (variant.status === "stale" || variant.sourceHash !== translation.currentSourceHash) {
    return serve(source, { fallbackReason: "TRANSLATION_STALE" });
  }
  if (variant.status === "machine_draft") {
    return translationServing === "reviewed_and_machine_labelled"
      ? serve(requested, { machineTranslated: true })
      : serve(source, { fallbackReason: "MACHINE_TRANSLATION_NOT_ALLOWED" });
  }
  return serve(requested);
}
