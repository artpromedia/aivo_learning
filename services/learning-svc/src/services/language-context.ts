/**
 * LanguageContext — instructional-language wiring (Workstream 9).
 *
 * Replaces the hard-coded `locale: "en"` in the lesson generation route
 * (lesson-shell.ts) with a resolved LanguageContext, using the platform's
 * REAL learner language-preference authority: `language_profiles`
 * (per-learner axes, migration 0057/0238) and `organization_language_
 * policies` (tenant default/allow-list/fallback, migration 0238) — both in
 * `packages/db`, already a learning-svc dependency. This module only
 * READS those tables; it does not modify packages/db.
 *
 * LOCAL MIRROR, NOT A NEW DEPENDENCY: `@aivo/i18n-contract` already owns
 * the canonical `EffectiveLanguageResolver` + `SUPPORTED_LOCALES` +
 * `LocaleReadiness` this logic mirrors (packages/i18n-contract/src/
 * resolver.ts, index.ts) — but it is not a declared dependency of
 * learning-svc (not present in package.json / node_modules), and this
 * workstream may not add one (no `pnpm install`, no new deps, no touching
 * packages/**). So the small slice of that logic learning-svc needs is
 * reimplemented locally, deterministically, against the SAME real tables
 * the canonical resolver reads, with the SAME precedence rule (learner
 * override -> org default -> English) and the SAME "fallbackApplied
 * includes 'nothing requested, served English'" convention.
 *
 * TODO(contract-import): once `@aivo/i18n-contract` is wired as a
 * learning-svc dependency (an orchestrator step, not this workstream), the
 * resolution in `resolveInstructionLanguage` should delegate to
 * `EffectiveLanguageResolver.forLearnerInstruction()` and this file's
 * `KNOWN_PLATFORM_LOCALES`/normalization helpers should import
 * `SUPPORTED_LOCALES`/`normalizeLegacyLocale` from that package instead of
 * mirroring them. TODO(contract-import): @aivo/aivo-intelligence-contracts
 * — LanguageContext itself mirrors the Day-One packet's Workstream 9 shape
 * field-for-field so a future contract type is a drop-in.
 */
import { eq } from "drizzle-orm";
import { languageProfiles, organizationLanguagePolicies } from "@aivo/db";

export const INSTRUCTIONAL_LANGUAGE_MATRIX_VERSION = "instructional-language-matrix/1";

/**
 * The platform's known locale set — mirrors `@aivo/i18n-contract`'s
 * `SUPPORTED_LOCALES` (10 locales: chrome/UI ships all of them via
 * next-intl, per CURRENT_STATE_AUDIT.md §9). A locale outside this set is
 * not merely "not certified for instruction" — the platform has never
 * heard of it at all.
 */
export const KNOWN_PLATFORM_LOCALES: ReadonlySet<string> = new Set([
  "en",
  "es",
  "fr",
  "de",
  "pt",
  "zh",
  "ja",
  "ko",
  "ar",
  "hi",
]);

export const DEFAULT_INSTRUCTION_LOCALE = "en";

/** A handful of common full-name aliases legacy `preferred_instruction_
 * language` rows may hold (varchar(50), historically free text — see
 * migration 0238's backfill comment). Tolerant on READ only; never used to
 * accept a write. */
const LEGACY_NAME_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  english: "en",
  spanish: "es",
  español: "es",
  french: "fr",
  français: "fr",
  german: "de",
  deutsch: "de",
  portuguese: "pt",
  português: "pt",
  chinese: "zh",
  mandarin: "zh",
  "simplified chinese": "zh",
  japanese: "ja",
  日本語: "ja",
  korean: "ko",
  한국어: "ko",
  arabic: "ar",
  العربية: "ar",
  hindi: "hi",
  हिन्दी: "hi",
});

/** Normalize a raw stored locale value (a BCP-47-ish tag OR a legacy
 * language name) to a base code, or null when neither resolves. Read-path
 * tolerant, matching `@aivo/i18n-contract` `normalizeLegacyLocale`. */
export function normalizeStoredLocale(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const asTag = trimmed.toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
  if (KNOWN_PLATFORM_LOCALES.has(asTag)) return asTag;
  return LEGACY_NAME_ALIASES[trimmed.toLowerCase()] ?? null;
}

// ---------------------------------------------------------------------------
// Instructional capability matrix — the deterministic truth per locale
// ---------------------------------------------------------------------------

export type LanguageCapabilityState =
  | "certified"
  | "supported"
  | "interface-only"
  | "unavailable"
  | "unsupported";

export interface InstructionalLanguageCapability {
  locale: string;
  /** Whether learning-svc's own generation/authoring path may teach in
   * this language today. "certified" = English only (the only language the
   * lesson-script generator, the certified-variant matrix, and every
   * authored template are written in — CURRENT_STATE_AUDIT.md §9).
   * "interface-only" = the platform ships UI/chrome translation for this
   * locale (@aivo/i18n-contract SUPPORTED_LOCALES) but zero instructional
   * content exists in it. "unsupported" = the platform does not know this
   * locale at all. */
  instructionalContentCertification: LanguageCapabilityState;
  /** Whether a SCORED assessment may be administered in this language.
   * Narrower than instructional certification by design (Workstream 9
   * rule: "assessment locale requires reviewed items and measurement-
   * equivalence evidence") — no non-English assessment bank/measurement-
   * equivalence evidence exists, so only English is ever "certified". */
  assessmentEquivalence: LanguageCapabilityState;
  /** learning-svc's generation path has no ASR/TTS integration at all
   * (that capability, where it exists, is owned by speech-eval-svc — see
   * CURRENT_STATE_AUDIT.md §7); reported "unavailable" for every locale,
   * including English, rather than a guess. */
  asrCapability: LanguageCapabilityState;
  ttsCapability: LanguageCapabilityState;
}

/** Deterministic, versioned per-locale instructional-capability matrix.
 * Today: en certified; other known platform locales interface-only;
 * anything else unsupported — that IS the truth (Workstream 9 packet). */
export function instructionalCapabilityFor(locale: string): InstructionalLanguageCapability {
  const normalized = normalizeStoredLocale(locale) ?? locale;
  if (normalized === DEFAULT_INSTRUCTION_LOCALE) {
    return {
      locale: normalized,
      instructionalContentCertification: "certified",
      assessmentEquivalence: "certified",
      asrCapability: "unavailable",
      ttsCapability: "unavailable",
    };
  }
  if (KNOWN_PLATFORM_LOCALES.has(normalized)) {
    return {
      locale: normalized,
      instructionalContentCertification: "interface-only",
      assessmentEquivalence: "unsupported",
      asrCapability: "unavailable",
      ttsCapability: "unavailable",
    };
  }
  return {
    locale: normalized,
    instructionalContentCertification: "unsupported",
    assessmentEquivalence: "unsupported",
    asrCapability: "unsupported",
    ttsCapability: "unsupported",
  };
}

/** The full matrix, one row per known platform locale plus a representative
 * "unsupported" example — what the capability-matrix route serves. */
export function fullInstructionalCapabilityMatrix(): InstructionalLanguageCapability[] {
  return [...KNOWN_PLATFORM_LOCALES].sort().map(instructionalCapabilityFor);
}

// ---------------------------------------------------------------------------
// Instruction-language resolution (real data, no fabricated fallback)
// ---------------------------------------------------------------------------

export type InstructionLanguageSource = "learner_override" | "org_default" | "default";

export interface InstructionLanguageResolution {
  /** What the learner's/org's stored preference asked for, after
   * normalization — null when nothing resolved. */
  requestedLocale: string | null;
  source: InstructionLanguageSource;
  /** The locale learning-svc will ACTUALLY teach in for this request.
   * Always "en" today (see instructionalCapabilityFor), but derived, never
   * hard-coded. */
  servedLocale: string;
  /** True whenever servedLocale !== requestedLocale, INCLUDING "nothing
   * was requested and English served" — mirrors @aivo/i18n-contract
   * ResolvedLanguage.fallbackApplied exactly, so a future contract-import
   * swap changes nothing structurally. */
  fallbackApplied: boolean;
  fallbackReason: string | null;
}

/** Resolve a learner's instruction-language PREFERENCE (what they asked
 * for), independent of whether learning-svc can currently teach in it.
 * Precedence: the learner's own `language_profiles.preferred_instruction_
 * language` axis, then the tenant's `organization_language_policies.
 * default_locale`, then nothing (caller applies the capability fallback). */
export async function resolveRequestedInstructionLocale(
  db: unknown,
  args: { learnerId: string; tenantId: string | null },
): Promise<{ requestedLocale: string | null; source: InstructionLanguageSource }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  let learnerLocale: string | null = null;
  try {
    const [row] = await dbAny
      .select({ preferredInstructionLanguage: languageProfiles.preferredInstructionLanguage })
      .from(languageProfiles)
      .where(eq(languageProfiles.learnerId, args.learnerId))
      .limit(1);
    learnerLocale = normalizeStoredLocale(row?.preferredInstructionLanguage ?? null);
  } catch {
    // Read failure degrades to "no learner preference known" — never blocks.
    learnerLocale = null;
  }
  if (learnerLocale) return { requestedLocale: learnerLocale, source: "learner_override" };

  if (args.tenantId) {
    try {
      const [org] = await dbAny
        .select({ defaultLocale: organizationLanguagePolicies.defaultLocale })
        .from(organizationLanguagePolicies)
        .where(eq(organizationLanguagePolicies.organizationId, args.tenantId))
        .limit(1);
      const orgLocale = normalizeStoredLocale(org?.defaultLocale ?? null);
      if (orgLocale) return { requestedLocale: orgLocale, source: "org_default" };
    } catch {
      // Read failure degrades the same way.
    }
  }
  return { requestedLocale: null, source: "default" };
}

/** Apply learning-svc's instructional capability to a requested locale,
 * producing the served locale + an EXPLICIT, never-silent fallback record. */
export function applyInstructionalCapability(
  requested: { requestedLocale: string | null; source: InstructionLanguageSource },
): InstructionLanguageResolution {
  const capability =
    requested.requestedLocale != null ? instructionalCapabilityFor(requested.requestedLocale) : null;
  const servedLocale =
    capability && capability.instructionalContentCertification === "certified"
      ? capability.locale
      : DEFAULT_INSTRUCTION_LOCALE;
  const fallbackApplied = servedLocale !== requested.requestedLocale;
  let fallbackReason: string | null = null;
  if (fallbackApplied) {
    fallbackReason =
      requested.requestedLocale == null
        ? "no_instruction_language_preference_resolved"
        : "instructional_content_unsupported_for_locale";
  }
  return {
    requestedLocale: requested.requestedLocale,
    source: requested.source,
    servedLocale,
    fallbackApplied,
    fallbackReason,
  };
}

/** Full resolution in one call: reads the real preference authority, then
 * applies the honest capability fallback. */
export async function resolveInstructionLanguage(
  db: unknown,
  args: { learnerId: string; tenantId: string | null },
): Promise<InstructionLanguageResolution> {
  const requested = await resolveRequestedInstructionLocale(db, args);
  return applyInstructionalCapability(requested);
}

// ---------------------------------------------------------------------------
// LanguageContext — the full Workstream 9 shape
// ---------------------------------------------------------------------------

export type BilingualScaffoldPolicy = "none";
export type ScriptPreference = "native";

/** TODO(contract-import): @aivo/aivo-intelligence-contracts LanguageContext. */
export interface LanguageContext {
  interfaceLocale: string;
  instructionLanguage: string;
  responseLanguage: string;
  assessmentLanguage: string;
  /** The care team's communication language is a PER-RECIPIENT preference
   * (a specific guardian/teacher's own account locale), not resolvable
   * from a per-learner lesson-generation request — honestly null here,
   * resolved per-recipient at notification/report dispatch instead of
   * guessed. */
  careTeamLanguage: string | null;
  bilingualScaffoldPolicy: BilingualScaffoldPolicy;
  scriptPreference: ScriptPreference;
  asrCapability: LanguageCapabilityState;
  ttsCapability: LanguageCapabilityState;
  instructionalContentCertification: LanguageCapabilityState;
  assessmentEquivalence: LanguageCapabilityState;
  requestedInstructionLanguage: string | null;
  fallbackApplied: boolean;
  fallbackReason: string | null;
}

export function buildLanguageContext(resolution: InstructionLanguageResolution): LanguageContext {
  const capability = instructionalCapabilityFor(resolution.servedLocale);
  const assessmentLanguage =
    capability.assessmentEquivalence === "certified" ? resolution.servedLocale : DEFAULT_INSTRUCTION_LOCALE;
  return {
    interfaceLocale: resolution.servedLocale,
    instructionLanguage: resolution.servedLocale,
    responseLanguage: resolution.servedLocale,
    assessmentLanguage,
    careTeamLanguage: null,
    bilingualScaffoldPolicy: "none",
    scriptPreference: "native",
    asrCapability: capability.asrCapability,
    ttsCapability: capability.ttsCapability,
    instructionalContentCertification: capability.instructionalContentCertification,
    assessmentEquivalence: capability.assessmentEquivalence,
    requestedInstructionLanguage: resolution.requestedLocale,
    fallbackApplied: resolution.fallbackApplied,
    fallbackReason: resolution.fallbackReason,
  };
}

/** Convenience: resolve + build in one call for a lesson-generation route. */
export async function resolveLanguageContext(
  db: unknown,
  args: { learnerId: string; tenantId: string | null },
): Promise<LanguageContext> {
  const resolution = await resolveInstructionLanguage(db, args);
  return buildLanguageContext(resolution);
}
