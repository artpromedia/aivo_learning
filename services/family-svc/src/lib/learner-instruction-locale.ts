/**
 * The learner's effective instruction locale, read from the canonical stores.
 *
 * Precedence is NOT re-implemented here: the learner's `language_profiles` axes, the
 * guardian's family default and the organization policy go to
 * `EffectiveLanguageResolver.forLearnerInstruction()`, the platform's one precedence engine.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  languageCascadeBatches,
  learners,
  organizationLanguagePolicies,
  userLanguagePreferences,
} from "@aivo/db";
import { DEFAULT_LOCALE, normalizeToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import { EffectiveLanguageResolver, type OrganizationLanguagePolicyInput } from "@aivo/i18n-contract/resolver";
import { isUuid } from "../auth.js";
import { FamilyLearnerLanguageRepository } from "./learner-language-repository.js";

/**
 * The family's default learning language — the tier a learner axis inherits from.
 *
 * Defined as "what the guardian last cascaded, and has not undone", falling back to the
 * guardian's own interface language before any cascade has run. Resolved from the LEARNER's
 * guardian rather than from the caller, so an administrator reading a learner's axes sees
 * the family they belong to and not their own account's language.
 *
 * Returns null when neither exists; the resolver then falls through to the organization
 * default and finally to English, rather than this function inventing one.
 */
export async function readFamilyDefaultLocale(db: any, learnerId: string): Promise<string | null> {
  const [learner] = await db
    .select({ parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  const guardianId = learner?.parentId;
  if (!isUuid(guardianId)) return null;

  const [batch] = await db
    .select({ locale: languageCascadeBatches.locale })
    .from(languageCascadeBatches)
    .where(
      and(
        eq(languageCascadeBatches.guardianId, guardianId),
        // An undone cascade is not the family default any more.
        isNull(languageCascadeBatches.undoneAt),
      ),
    )
    .orderBy(desc(languageCascadeBatches.createdAt))
    .limit(1);
  if (batch?.locale) return batch.locale;

  const [pref] = await db
    .select({ uiLocale: userLanguagePreferences.uiLocale })
    .from(userLanguagePreferences)
    .where(eq(userLanguagePreferences.userId, guardianId))
    .limit(1);
  return pref?.uiLocale ?? null;
}

/**
 * The organization's policy tier, or null when the tenant has none. Stored codes are
 * normalized so a tag written before a registry change cannot narrow anybody's language.
 */
async function readOrganizationLanguagePolicy(
  db: any,
  tenantId: string,
): Promise<OrganizationLanguagePolicyInput | null> {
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
}

/**
 * The locale this learner is taught (and so answers) in. Throws when a store cannot be
 * read: a caller authorizing something on this answer must fail closed, not guess.
 */
export async function resolveLearnerInstructionLocale(
  db: any,
  learnerId: string,
  tenantId: string,
): Promise<SupportedLocale> {
  const [learner, familyDefault, org] = await Promise.all([
    new FamilyLearnerLanguageRepository({ db, tenantId }).get(learnerId),
    readFamilyDefaultLocale(db, learnerId),
    readOrganizationLanguagePolicy(db, tenantId),
  ]);
  return new EffectiveLanguageResolver({ learner, familyDefault, org }).forLearnerInstruction().locale;
}
