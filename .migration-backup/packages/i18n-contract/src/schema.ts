/**
 * Zod validation built from the canonical registry. Import from `@aivo/i18n-contract/schema`
 * in BFFs / API boundaries that need to parse a client-supplied locale or language-preferences
 * object. Kept out of the zero-dependency `index` entry so React Native need not bundle Zod.
 */
import { z } from "zod";
import {
  SUPPORTED_LOCALES,
  TRANSLATION_REVIEW_STATUSES,
  normalizeToSupported,
  type SupportedLocale,
} from "./index.js";

/** A strict supported-locale enum (rejects unsupported/region-qualified tags). */
export const supportedLocaleSchema = z.enum(SUPPORTED_LOCALES);

/** A lenient locale: accepts any BCP-47-ish string and normalizes it to a supported base code,
 *  failing only if it cannot be mapped. Use at API edges that receive `Accept-Language`-style tags. */
export const coercibleLocaleSchema = z
  .string()
  .transform((raw, ctx) => {
    const match = normalizeToSupported(raw);
    if (!match) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Unsupported locale: ${raw}` });
      return z.NEVER;
    }
    return match satisfies SupportedLocale;
  });

export const userLanguagePreferencesSchema = z.object({
  uiLocale: supportedLocaleSchema,
  notificationLocale: supportedLocaleSchema.optional(),
  preferredContentLocale: supportedLocaleSchema.optional(),
});

export const learnerLanguageContextSchema = z.object({
  instructionalLanguage: z.string().min(2),
  communicationLanguage: z.string().min(2).optional(),
  assessmentLanguage: z.string().min(2).optional(),
  curriculumLanguage: z.string().min(2).optional(),
  targetLanguage: z.string().min(2).optional(),
});

export const organizationLanguagePolicySchema = z
  .object({
    defaultLocale: supportedLocaleSchema,
    allowedLocales: z.array(supportedLocaleSchema).min(1),
    fallbackLocale: supportedLocaleSchema,
  })
  .refine((p) => p.allowedLocales.includes(p.defaultLocale), {
    message: "defaultLocale must be one of allowedLocales",
    path: ["defaultLocale"],
  });

export const translationReviewStatusSchema = z.enum(TRANSLATION_REVIEW_STATUSES);

/** The stable-error-code envelope the brief mandates for backend messages. */
export const localizedErrorSchema = z.object({
  code: z.string().regex(/^[A-Z][A-Z0-9_]+$/, "code must be SCREAMING_SNAKE_CASE"),
  message: z.string(),
  details: z.record(z.unknown()).optional(),
});

export type UserLanguagePreferencesInput = z.infer<typeof userLanguagePreferencesSchema>;
export type OrganizationLanguagePolicyInput = z.infer<typeof organizationLanguagePolicySchema>;
export type LocalizedError = z.infer<typeof localizedErrorSchema>;

/* ============================================================================
 * Language-preference write schemas
 *
 * Every locale-bearing field on every write path parses through one of these. The API
 * boundary must NEVER persist a free-text locale: `coercibleLocaleSchema` normalizes
 * "es-MX" / "ES" / "es_419" to the supported base code and rejects anything it cannot map,
 * which is what makes `normalizeToSupported` an invariant of the column rather than a
 * courtesy some call sites remember to apply.
 * ==========================================================================*/
import {
  LANGUAGE_SCOPES,
  LEARNER_LANGUAGE_SCOPES,
  LOCALE_DISABLED_REASONS,
  LOCALE_ERROR_CODES,
  LOCALE_READINESS,
  PREFERENCE_SOURCES,
  USER_LANGUAGE_SCOPES,
} from "./index.js";

export const languageScopeSchema = z.enum(LANGUAGE_SCOPES);
export const userLanguageScopeSchema = z.enum(USER_LANGUAGE_SCOPES);
export const learnerLanguageScopeSchema = z.enum(LEARNER_LANGUAGE_SCOPES);
export const localeReadinessSchema = z.enum(LOCALE_READINESS);
export const preferenceSourceSchema = z.enum(PREFERENCE_SOURCES);
export const localeErrorCodeSchema = z.enum(LOCALE_ERROR_CODES);
export const localeDisabledReasonSchema = z.enum(LOCALE_DISABLED_REASONS);

/** One switcher row, as served by the public and account option endpoints. */
export const localeOptionSchema = z.object({
  tag: supportedLocaleSchema,
  nativeName: z.string().min(1),
  displayName: z.string().min(1),
  direction: z.enum(["ltr", "rtl"]),
  readiness: localeReadinessSchema,
  enabledForOrg: z.boolean(),
  disabledReason: localeDisabledReasonSchema.nullable(),
});

/**
 * The capability block on the authenticated preferences payload. Server-computed from
 * authoritative guardianship — a client must treat an absent block as all-false, never as
 * permission.
 */
export const languagePreferenceCapabilitiesSchema = z.object({
  canManageFamilyLanguage: z.boolean(),
});

/** A nullable locale: `null` is meaningful (clear the field / inherit), `undefined` is "leave alone". */
const nullableLocale = coercibleLocaleSchema.nullable();

/**
 * PATCH body for `/api/users/me/language-preferences`.
 *
 * Every field optional so a client may save one row at a time (the design's save-on-select),
 * but `.refine` rejects `{}` — an empty PATCH that returned 200 would look like a successful
 * write and is exactly the "silently swallowed preference write" this contract forbids.
 * `uiLocale` cannot be nulled: a user always has chrome to read.
 */
export const userLanguagePreferencesPatchSchema = z
  .object({
    uiLocale: coercibleLocaleSchema.optional(),
    notificationLocale: nullableLocale.optional(),
    preferredContentLocale: nullableLocale.optional(),
  })
  .refine((p) => Object.keys(p).length > 0, {
    message: "At least one of uiLocale, notificationLocale, preferredContentLocale is required",
  });

/** The full persisted user record, as returned by GET/PATCH. */
export const userLanguagePreferencesRecordSchema = z.object({
  userId: z.string(),
  uiLocale: supportedLocaleSchema,
  notificationLocale: supportedLocaleSchema.nullable(),
  preferredContentLocale: supportedLocaleSchema.nullable(),
  source: preferenceSourceSchema,
  explicit: z.boolean(),
  updatedAt: z.string(),
});

/**
 * PATCH body for a learner's axes.
 *
 * `null` on an axis means INHERIT and is stored as null — the schema keeps the distinction
 * between "set to null" and "not mentioned" that `Partial<T>` alone would lose, because a
 * cascade's preservation guarantee is defined in terms of stored nulls.
 */
export const learnerLanguageAxesPatchSchema = z
  .object({
    followFamilyDefault: z.boolean().optional(),
    instructionalLocale: nullableLocale.optional(),
    communicationLocale: nullableLocale.optional(),
    assessmentLocale: nullableLocale.optional(),
    curriculumLocale: nullableLocale.optional(),
  })
  .refine((p) => Object.keys(p).length > 0, {
    message: "At least one axis or followFamilyDefault is required",
  })
  .refine(
    (p) =>
      p.followFamilyDefault !== true ||
      Object.keys(p).every((k) => k === "followFamilyDefault"),
    {
      message:
        "followFamilyDefault:true clears every axis — do not send axis values in the same request",
      path: ["followFamilyDefault"],
    },
  );

/** The clinical language-profile fields family-svc owns, preserved verbatim. */
export const learnerLanguageProfilePatchSchema = z.object({
  primaryLanguage: z.string().min(1).max(50).optional(),
  secondaryLanguages: z.array(z.string().min(1).max(50)).max(20).optional(),
  dominanceByDomain: z.record(z.unknown()).optional(),
  processingSpeed: z.record(z.unknown()).optional(),
  codeSwitchingFrequency: z.number().min(0).max(1).nullable().optional(),
  preferredInstructionLanguage: z.string().min(1).max(50).nullable().optional(),
});

/** Body for the cascade preview — read-only, so it is safe to call repeatedly. */
export const familyCascadePreviewSchema = z.object({
  locale: coercibleLocaleSchema,
  scopes: z.array(learnerLanguageScopeSchema).min(1),
});

/**
 * Body for applying a cascade.
 *
 * `overrideLearnerIds` is the ONLY way a learner's existing value is replaced, and it is
 * per-learner by construction: there is no "override all" flag, because the parent has to
 * see whose choice they are replacing before they can replace it.
 */
export const familyCascadeApplySchema = familyCascadePreviewSchema.extend({
  overrideLearnerIds: z.array(z.string().uuid()).max(200).optional(),
  idempotencyKey: z.string().min(8).max(200),
});

export const familyCascadeUndoSchema = z.object({
  undoToken: z.string().min(8).max(200),
});

/** Organization policy write. Reuses the cross-field refinement above. */
export const organizationLanguagePolicyPatchSchema = organizationLanguagePolicySchema.refine(
  (p) => p.allowedLocales.includes(p.fallbackLocale),
  { message: "fallbackLocale must be one of allowedLocales", path: ["fallbackLocale"] },
);

export type UserLanguagePreferencesPatch = z.infer<typeof userLanguagePreferencesPatchSchema>;
export type LearnerLanguageAxesPatch = z.infer<typeof learnerLanguageAxesPatchSchema>;
export type FamilyCascadePreviewInput = z.infer<typeof familyCascadePreviewSchema>;
export type FamilyCascadeApplyInput = z.infer<typeof familyCascadeApplySchema>;
