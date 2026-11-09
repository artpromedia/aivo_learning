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
 *   2. Which language can we actually serve this SUBJECT in today?  Answered
 *      per subject by the locale certification registry (K-T0): one
 *      `LocaleCertification` record per locale x subject, kept as data in
 *      @aivo/content-pack and read server-side only. A subject serves in the
 *      learner's language only when `gateInstructionalLocale` passes its
 *      record (CERTIFIED with a certificationRef, model language CERTIFIED).
 *      Every lesson-serving path (this prepare state, the generated-script
 *      cache key, the certified-variant key, the explainer profile) asks
 *      {@link decideServingLocale}, so the serve decision and the keys can
 *      never disagree about which languages exist. Only English (the source
 *      language) is certified today.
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
  SUPPORTED_LOCALES,
  type LearnerLanguageAxes,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import {
  EffectiveLanguageResolver,
  type LanguageResolutionSource,
  type OrganizationLanguagePolicyInput,
} from "@aivo/i18n-contract/resolver";
import { SUBJECT_IDS, TUTOR_SUBJECTS } from "@aivo/aivo-intelligence-contracts";
import {
  decideContentLocale,
  servableLocales,
  unavailableLocaleCertificationRegistry,
  type ContentLocaleDecision,
  type ContentLocaleFallbackReason,
  type ContentLocaleInput,
  type ContentServePurpose,
  type LocaleCertificationRegistry,
} from "@aivo/content-pack/locale-certification";
import { loadLocaleCertificationRegistry } from "@aivo/content-pack/server/locale-certification";

// ---------------------------------------------------------------------------
// The certification registry (server-side, loaded once)
// ---------------------------------------------------------------------------

let registryOverride: LocaleCertificationRegistry | null = null;
let loadedRegistry: LocaleCertificationRegistry | null = null;

/**
 * The locale certification registry this process serves against. Read once
 * from @aivo/content-pack's data through its server-only loader. A registry
 * that cannot be read or fails validation is never a blocked lesson: the
 * process serves English to everyone, with `fallbackApplied: true` and
 * `fallbackReason: "REGISTRY_UNAVAILABLE"`, and says so once in its log.
 */
export function localeCertificationRegistry(): LocaleCertificationRegistry {
  if (registryOverride) return registryOverride;
  if (!loadedRegistry) {
    try {
      loadedRegistry = loadLocaleCertificationRegistry();
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "instructional_locale.registry_unavailable",
          err: String(err),
          msg: "locale certification registry unreadable; serving English for every locale",
        }),
      );
      loadedRegistry = unavailableLocaleCertificationRegistry();
    }
  }
  return loadedRegistry;
}

/** Test seam: serve against a fixture registry (null restores the committed one). */
export function setLocaleCertificationRegistryForTest(registry: LocaleCertificationRegistry | null): void {
  registryOverride = registry;
}

/** The lesson-serving paths that ask for a serve decision (logs, tests). */
export type ServingPath =
  | "lesson_prepare"
  | "generated_script_key"
  | "certified_variant_key"
  | "explainer_profile";

type DecisionObserver = (event: { path: ServingPath; decision: ContentLocaleDecision }) => void;
let decisionObserver: DecisionObserver | null = null;

/** Test seam: observe every serve decision (null removes the observer). */
export function observeServingDecisionsForTest(observer: DecisionObserver | null): void {
  decisionObserver = observer;
}

/** Every canonical subject: the strictest reading when a caller names none. */
const ALL_SUBJECTS: readonly string[] = SUBJECT_IDS;

/**
 * The canonical subjects a tutor's lessons belong to. An umbrella tutor
 * (Sage: reading + writing; Compass: executive-function + life) serves in a
 * locale only when every one of its subjects is certified there. An unknown
 * slug has no subject, and nothing but English can serve without one.
 */
export function lessonSubjectsFor(tutorSlug: string | null | undefined): readonly string[] {
  if (!tutorSlug) return [];
  return (TUTOR_SUBJECTS as Readonly<Record<string, readonly string[]>>)[tutorSlug] ?? [];
}

/**
 * The one serve decision for learning-svc's lesson-serving paths: the
 * requested locale (normalized to a supported one, else English) gated per
 * subject through `gateInstructionalLocale`.
 */
export function decideServingLocale(args: {
  path: ServingPath;
  requestedLocale: string | null | undefined;
  subjects?: readonly string[];
  purpose?: ContentServePurpose;
  translation?: ContentLocaleInput["translation"];
}): ContentLocaleDecision {
  const decision = decideContentLocale(localeCertificationRegistry(), {
    requestedLocale: normalizeToSupported(args.requestedLocale) ?? DEFAULT_LOCALE,
    subjects: args.subjects ?? ALL_SUBJECTS,
    purpose: args.purpose ?? "lesson",
    ...(args.translation ? { translation: args.translation } : {}),
  });
  decisionObserver?.({ path: args.path, decision });
  return decision;
}

/**
 * Locales with at least one subject the gate serves, derived from the
 * registry (`["en"]` today). A SUMMARY for logs and reports only: a serve is
 * always decided per subject by {@link decideServingLocale}. Kept for its
 * existing importers; it no longer gates anything itself.
 */
export const INSTRUCTIONAL_CONTENT_LOCALES: readonly SupportedLocale[] = servableLocales(
  localeCertificationRegistry(),
).filter((locale): locale is SupportedLocale => (SUPPORTED_LOCALES as readonly string[]).includes(locale));

// ---------------------------------------------------------------------------
// The language state of a serve
// ---------------------------------------------------------------------------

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
  /**
   * K-T0: why the requested language was not served (the gate's reason for
   * the first subject that failed, or a translation reason); null when
   * nothing fell back.
   */
  fallbackReason: ContentLocaleFallbackReason | null;
  /**
   * K-T0 (L-2): true only when the served lesson is a machine-drafted
   * translation the locale's setting allows, so the client labels it.
   * Always false today.
   */
  machineTranslated: boolean;
  /** Script direction of the served content. */
  direction: "ltr" | "rtl";
  /** Which stored input supplied `requestedLocale`. */
  source: LanguageResolutionSource;
  /** The locale the client said its chrome is in, when it sent one. */
  clientLocale: SupportedLocale | null;
}

/**
 * Clamp a requested locale to one the subject(s) can actually be served in.
 * Without `subjects` the locale must be certified for every subject.
 */
export function serveLocaleFor(
  requested: string | null | undefined,
  subjects?: readonly string[],
): SupportedLocale {
  return decideServingLocale({ path: "lesson_prepare", requestedLocale: requested, subjects })
    .servedLocale as SupportedLocale;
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
  /** Canonical subjects of the lesson; omitted = every subject must pass. */
  subjects?: readonly string[];
}): InstructionalLanguageState {
  const requestedLocale = args.instructionalLocale;
  const decision = decideServingLocale({
    path: "lesson_prepare",
    requestedLocale,
    subjects: args.subjects,
  });
  const servedLocale = decision.servedLocale as SupportedLocale;
  return {
    requestedLocale,
    servedLocale,
    fallbackApplied: servedLocale !== requestedLocale,
    fallbackReason: servedLocale !== requestedLocale ? decision.fallbackReason : null,
    machineTranslated: decision.machineTranslated,
    direction: decision.direction,
    source: args.source,
    clientLocale: normalizeToSupported(args.clientLocale) ?? null,
  };
}

/**
 * The language a composed lesson's words are actually in, by content source:
 * an authored template (or the authored fallback) is the English source,
 * because no localized template variant exists until K-T1; a generated script
 * or a certified authored variant is in the locale its cache key or matrix
 * row was looked up with (`keyedLocale`, the gated served locale).
 */
export function contentLocaleOfSource(
  contentSource: "generated" | "authored" | "authored_variant" | "authored_fallback",
  keyedLocale: SupportedLocale,
): SupportedLocale {
  return contentSource === "generated" || contentSource === "authored_variant" ? keyedLocale : DEFAULT_LOCALE;
}

/**
 * Make the language state describe the lesson actually composed. When the
 * gate allowed the learner's language but the served content is English
 * (no localized variant existed), the state says English and why. A no-op
 * whenever the two already agree, which is every serve today.
 */
export function reconcileServedContentLocale(
  state: InstructionalLanguageState,
  contentLocale: SupportedLocale,
): InstructionalLanguageState {
  if (contentLocale === state.servedLocale) return state;
  const fallbackApplied = contentLocale !== state.requestedLocale;
  return {
    ...state,
    servedLocale: contentLocale,
    fallbackApplied,
    fallbackReason: fallbackApplied ? "TRANSLATION_MISSING" : null,
    machineTranslated: false,
    direction: localeCertificationRegistry().locales[contentLocale]?.direction ?? "ltr",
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
  args: {
    learnerId: string;
    tenantId: string;
    clientLocale?: string | null;
    log: MinimalLog;
    /** K-T0: canonical subjects of the lesson ({@link lessonSubjectsFor}). */
    subjects?: readonly string[];
  },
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
    subjects: args.subjects,
  });
}
