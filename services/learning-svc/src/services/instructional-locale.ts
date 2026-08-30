/**
 * Effective instructional locale for a lesson serve, and the EXPLICIT
 * language state every prepare response carries (requirement 9 / D9).
 *
 * Two different questions live here and they must never be conflated:
 *
 *   1. Which language should this learner be taught in?  Answered by the
 *      canonical stores (language_profiles axes, the guardian's family
 *      default, the organization policy) through
 *      `EffectiveLanguageResolver.forLearnerInstruction()` from
 *      @aivo/i18n-contract. Precedence is NOT re-implemented here: the
 *      platform has exactly one precedence engine and a CI gate that fails
 *      hand-rolled locale logic.
 *   2. Which language can we actually serve the lesson in today?  Answered
 *      by {@link INSTRUCTIONAL_CONTENT_LOCALES}: authored templates,
 *      generated scripts and explainer storyboards are English-only, so the
 *      answer is "en" until a localized content pipeline lands.
 *
 * When those two answers differ we serve English AND SAY SO
 * (`fallbackApplied: true`). Serving English while claiming the learner's
 * locale is the failure this module exists to make structurally impossible:
 * the field is always present on the response, so a silent fallback has
 * nowhere to hide.
 *
 * A note on the client-supplied `locale` on the prepare body: it is a chrome
 * signal (the page the learner happens to be on), and
 * docs/i18n/language-contexts.md forbids a device signal from steering
 * instruction. It is therefore recorded as `clientLocale` and used for
 * observability only. The lesson's language comes from the stored profile.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  languageCascadeBatches,
  languageProfiles,
  learners,
  organizationLanguagePolicies,
  userLanguagePreferences,
} from "@aivo/db";
import {
  DEFAULT_LOCALE,
  normalizeLegacyLocale,
  normalizeToSupported,
  type LearnerLanguageAxes,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import {
  EffectiveLanguageResolver,
  type LanguageResolutionSource,
  type OrganizationLanguagePolicyInput,
} from "@aivo/i18n-contract/resolver";

/**
 * The locales lesson CONTENT can honestly be served in today.
 *
 * Authored templates, the generated-script pipeline and the explainer
 * composer are all English-only, so this is the single registry the serving
 * paths clamp against (the generated-script cache key, the certified-variant
 * key and the explainer profile all pass through it). Adding a locale here
 * without a real localized content pipeline behind it would put a locale
 * stamp on English words, which is the exact lie this list prevents.
 */
export const INSTRUCTIONAL_CONTENT_LOCALES: readonly SupportedLocale[] = ["en"];

/** Explicit, always-present language state on a lesson serve. */
export interface InstructionalLanguageState {
  /**
   * The learner's effective instructional locale, resolved server-side from
   * the canonical stores. Never the client's word for it.
   */
  requestedLocale: SupportedLocale;
  /** The locale the served content is actually written in. */
  servedLocale: SupportedLocale;
  /**
   * True whenever `servedLocale` is not `requestedLocale`. This is content
   * availability, not policy: the resolver's own `fallbackApplied` answers a
   * different question (was a stored choice substituted by an org policy),
   * and is reported through `source` instead.
   */
  fallbackApplied: boolean;
  /** Which stored input supplied `requestedLocale`. */
  source: LanguageResolutionSource;
  /** The locale the client said its chrome is in, when it sent one. */
  clientLocale: SupportedLocale | null;
}

/** Clamp a requested locale to one the content pipeline can actually serve. */
export function serveLocaleFor(requested: string | null | undefined): SupportedLocale {
  const normalized = normalizeToSupported(requested);
  return normalized && INSTRUCTIONAL_CONTENT_LOCALES.includes(normalized)
    ? normalized
    : DEFAULT_LOCALE;
}

/**
 * Pure assembly of the language state from an already-resolved instructional
 * locale. Split out from the DB read so the honesty rule (served differs =>
 * fallbackApplied) is unit-testable without a database.
 */
export function languageStateFor(args: {
  instructionalLocale: SupportedLocale;
  source: LanguageResolutionSource;
  clientLocale?: string | null;
}): InstructionalLanguageState {
  const requestedLocale = args.instructionalLocale;
  const servedLocale = serveLocaleFor(requestedLocale);
  return {
    requestedLocale,
    servedLocale,
    fallbackApplied: servedLocale !== requestedLocale,
    source: args.source,
    clientLocale: normalizeToSupported(args.clientLocale) ?? null,
  };
}

interface MinimalLog {
  warn: (obj: unknown, msg: string) => void;
  info?: (obj: unknown, msg: string) => void;
}

/** Read one learner's stored language axes. Unreadable row = every axis inherits. */
async function readLearnerAxes(db: any, learnerId: string, log: MinimalLog): Promise<LearnerLanguageAxes> {
  const inherit: LearnerLanguageAxes = {
    instructionalLocale: null,
    communicationLocale: null,
    assessmentLocale: null,
    curriculumLocale: null,
  };
  try {
    const [row] = await db
      .select({
        preferredInstructionLanguage: languageProfiles.preferredInstructionLanguage,
        communicationLanguage: languageProfiles.communicationLanguage,
        assessmentLanguage: languageProfiles.assessmentLanguage,
        curriculumLanguage: languageProfiles.curriculumLanguage,
      })
      .from(languageProfiles)
      .where(eq(languageProfiles.learnerId, learnerId))
      .limit(1);
    if (!row) return inherit;
    // `normalizeLegacyLocale`, matching family-svc's learner-language
    // repository: preferred_instruction_language is a legacy varchar(50) that
    // historically stored a language NAME ("German"). A value that cannot be
    // resolved reads as inherit rather than being passed through.
    return {
      instructionalLocale: normalizeLegacyLocale(row.preferredInstructionLanguage),
      communicationLocale: normalizeLegacyLocale(row.communicationLanguage),
      assessmentLocale: normalizeLegacyLocale(row.assessmentLanguage),
      curriculumLocale: normalizeLegacyLocale(row.curriculumLanguage),
    };
  } catch (err) {
    log.warn(
      { event: "instructional_locale.profile_read_failed", err: String(err) },
      "language profile unreadable; resolving instruction from the family and org tiers only",
    );
    return inherit;
  }
}

/**
 * The family's default learning language: what the guardian last cascaded and
 * has not undone, else the guardian's own interface language. Mirrors
 * family-svc's `familyDefaultLocale` so the two services cannot disagree
 * about which language a lesson is in. Null when neither exists; the resolver
 * then falls through to the org default and finally English, rather than this
 * function inventing one.
 */
async function readFamilyDefault(db: any, learnerId: string, log: MinimalLog): Promise<string | null> {
  try {
    const [learner] = await db
      .select({ parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    const guardianId = learner?.parentId;
    if (!guardianId) return null;

    const [batch] = await db
      .select({ locale: languageCascadeBatches.locale })
      .from(languageCascadeBatches)
      .where(and(
        eq(languageCascadeBatches.guardianId, guardianId),
        isNull(languageCascadeBatches.undoneAt),
      ))
      .orderBy(desc(languageCascadeBatches.createdAt))
      .limit(1);
    if (batch?.locale) return batch.locale;

    const [pref] = await db
      .select({ uiLocale: userLanguagePreferences.uiLocale })
      .from(userLanguagePreferences)
      .where(eq(userLanguagePreferences.userId, guardianId))
      .limit(1);
    return pref?.uiLocale ?? null;
  } catch (err) {
    log.warn(
      { event: "instructional_locale.family_default_read_failed", err: String(err) },
      "family default unreadable; resolving instruction without it",
    );
    return null;
  }
}

/**
 * The organization's policy tier. Unreadable = no policy, never an invented
 * one. Stored codes are normalized on the way out: a column written before a
 * registry change could otherwise hand the resolver a tag it cannot resolve,
 * and a policy nobody can resolve must not narrow anybody's language.
 */
async function readOrgPolicy(
  db: any,
  tenantId: string,
  log: MinimalLog,
): Promise<OrganizationLanguagePolicyInput | null> {
  try {
    const [row] = await db
      .select({
        defaultLocale: organizationLanguagePolicies.defaultLocale,
        allowedLocales: organizationLanguagePolicies.allowedLocales,
        fallbackLocale: organizationLanguagePolicies.fallbackLocale,
      })
      .from(organizationLanguagePolicies)
      .where(eq(organizationLanguagePolicies.organizationId, tenantId))
      .limit(1);
    if (!row) return null;
    const defaultLocale = normalizeToSupported(row.defaultLocale);
    const fallbackLocale = normalizeToSupported(row.fallbackLocale);
    const allowedLocales = (Array.isArray(row.allowedLocales) ? row.allowedLocales : [])
      .map((tag: unknown) => normalizeToSupported(typeof tag === "string" ? tag : null))
      .filter((tag: SupportedLocale | null): tag is SupportedLocale => tag !== null);
    return {
      defaultLocale: defaultLocale ?? DEFAULT_LOCALE,
      allowedLocales,
      fallbackLocale: fallbackLocale ?? DEFAULT_LOCALE,
    };
  } catch (err) {
    log.warn(
      { event: "instructional_locale.org_policy_read_failed", err: String(err) },
      "organization language policy unreadable; resolving instruction without it",
    );
    return null;
  }
}

/**
 * Resolve the learner's effective instructional locale and the honest
 * language state of the serve. Every read is best-effort: a database that
 * cannot answer degrades to a lower precedence tier, never to a blocked
 * lesson and never to a fabricated locale.
 */
export async function resolveInstructionalLanguageState(
  db: any,
  args: { learnerId: string; tenantId: string; clientLocale?: string | null; log: MinimalLog },
): Promise<InstructionalLanguageState> {
  const [learner, familyDefault, org] = await Promise.all([
    readLearnerAxes(db, args.learnerId, args.log),
    readFamilyDefault(db, args.learnerId, args.log),
    readOrgPolicy(db, args.tenantId, args.log),
  ]);

  const resolved = new EffectiveLanguageResolver({
    learner,
    familyDefault,
    org,
  }).forLearnerInstruction();

  return languageStateFor({
    instructionalLocale: resolved.locale,
    source: resolved.source,
    clientLocale: args.clientLocale ?? null,
  });
}
