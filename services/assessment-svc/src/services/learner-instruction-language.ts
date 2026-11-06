/**
 * K-T4 — the learner's instruction language, for the baseline.
 *
 * The baseline asks for the same language a lesson is taught in: the
 * learner's stored language axes, the guardian's family default and the
 * organization policy, decided by THE precedence engine
 * (`EffectiveLanguageResolver.forLearnerInstruction()`, @aivo/i18n-contract).
 * The three reads mirror learning-svc's
 * (`services/learning-svc/src/services/instructional-locale.ts`) so the two
 * services cannot disagree about a learner's language; they are kept here
 * rather than shared so this change does not touch a file K-T0 edits (a
 * follow-up moves both into one helper).
 *
 * Every read is best-effort: a store that cannot answer degrades to the next
 * precedence tier and finally English, never to a blocked baseline and never
 * to an invented language. Device signals (cookie, Accept-Language, the
 * client's chrome locale) never steer the baseline.
 *
 * What the baseline then SERVES in that language is decided per subject by
 * `placement-language.ts` (reviewed placement items only).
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

export interface LearnerInstructionLanguage {
  locale: SupportedLocale;
  /** Which stored input supplied `locale` (`default` = nothing resolved: English). */
  source: LanguageResolutionSource;
}

interface MinimalLog {
  warn?: (obj: unknown, msg: string) => void;
}

const INHERIT: LearnerLanguageAxes = {
  instructionalLocale: null,
  communicationLocale: null,
  assessmentLocale: null,
  curriculumLocale: null,
};

async function readLearnerAxes(db: any, learnerId: string, log?: MinimalLog): Promise<LearnerLanguageAxes> {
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
    if (!row) return INHERIT;
    // preferred_instruction_language is a legacy varchar that historically
    // stored a language NAME; one that cannot be resolved reads as inherit.
    return {
      instructionalLocale: normalizeLegacyLocale(row.preferredInstructionLanguage),
      communicationLocale: normalizeLegacyLocale(row.communicationLanguage),
      assessmentLocale: normalizeLegacyLocale(row.assessmentLanguage),
      curriculumLocale: normalizeLegacyLocale(row.curriculumLanguage),
    };
  } catch (err) {
    log?.warn?.({ event: "placement_language.profile_read_failed", err: String(err) }, "language profile unreadable");
    return INHERIT;
  }
}

/** The guardian's last un-undone cascade, else the guardian's interface language. */
async function readFamilyDefault(db: any, learnerId: string, log?: MinimalLog): Promise<string | null> {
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
      .where(and(eq(languageCascadeBatches.guardianId, guardianId), isNull(languageCascadeBatches.undoneAt)))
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
    log?.warn?.({ event: "placement_language.family_default_read_failed", err: String(err) }, "family default unreadable");
    return null;
  }
}

/** The organization's policy tier; unreadable = no policy. */
async function readOrgPolicy(db: any, tenantId: string | null, log?: MinimalLog): Promise<OrganizationLanguagePolicyInput | null> {
  if (!tenantId) return null;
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
    const allowedLocales = (Array.isArray(row.allowedLocales) ? row.allowedLocales : [])
      .map((tag: unknown) => normalizeToSupported(typeof tag === "string" ? tag : null))
      .filter((tag: SupportedLocale | null): tag is SupportedLocale => tag !== null);
    return {
      defaultLocale: normalizeToSupported(row.defaultLocale) ?? DEFAULT_LOCALE,
      allowedLocales,
      fallbackLocale: normalizeToSupported(row.fallbackLocale) ?? DEFAULT_LOCALE,
    };
  } catch (err) {
    log?.warn?.({ event: "placement_language.org_policy_read_failed", err: String(err) }, "organization language policy unreadable");
    return null;
  }
}

/** Pure: the decision from already-read stores (unit-testable without a database). */
export function instructionLanguageFrom(input: {
  learner: LearnerLanguageAxes;
  familyDefault: string | null;
  org: OrganizationLanguagePolicyInput | null;
}): LearnerInstructionLanguage {
  const resolved = new EffectiveLanguageResolver(input).forLearnerInstruction();
  return { locale: resolved.locale, source: resolved.source };
}

/** Resolve the learner's instruction language. Never throws. */
export async function resolveLearnerInstructionLanguage(
  db: any,
  args: { learnerId: string; tenantId: string | null; log?: MinimalLog },
): Promise<LearnerInstructionLanguage> {
  if (!db) return { locale: DEFAULT_LOCALE, source: "default" };
  const [learner, familyDefault, org] = await Promise.all([
    readLearnerAxes(db, args.learnerId, args.log),
    readFamilyDefault(db, args.learnerId, args.log),
    readOrgPolicy(db, args.tenantId, args.log),
  ]);
  return instructionLanguageFrom({ learner, familyDefault, org });
}
