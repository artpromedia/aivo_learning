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
