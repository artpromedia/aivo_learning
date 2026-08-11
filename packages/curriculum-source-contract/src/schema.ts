/**
 * Zod runtime schemas for the curriculum source contract (`./schema` entry —
 * the house pattern: the root entry stays zero-dependency, Zod lives here
 * only). `CONTRACT_SCHEMAS` feeds scripts/generate-json-schemas.mjs, which
 * emits the `schemas/*.schema.json` artifacts for non-TypeScript consumers.
 *
 * The Zod shapes REFINE the structural TypeScript contract; the issue-list
 * validator in descriptor.ts remains the authoritative field-by-field
 * validation (schema.test.ts pins agreement between the two).
 */
import { z } from "zod";
import {
  CHECKSUM_POLICIES,
  CONNECTOR_KINDS,
  KNOWN_LICENSE_IDENTIFIERS,
  KNOWN_MEDIA_TYPES,
  REFRESH_CADENCES,
  SOURCE_AUTHORITY_TYPES,
  SOURCE_VERIFICATION_STATES,
} from "./vocabulary.js";
import { MAX_ARTIFACT_BYTES_CEILING } from "./descriptor.js";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const RFC3339 = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);

export const SourceLicenseSchema = z
  .object({
    licenseIdentifier: z.enum(KNOWN_LICENSE_IDENTIFIERS),
    rightsHolder: z.string().min(1).max(255),
    attribution: z.string().min(1).max(500),
    instructionalUseAllowed: z.boolean(),
    redistributionAllowed: z.boolean(),
    modelTrainingUseAllowed: z.boolean(),
    commercialUseAllowed: z.boolean(),
    agreementReference: z.string().min(1).max(255).optional(),
    licenseEffectiveFrom: DATE,
    licenseEffectiveUntil: DATE.optional(),
  })
  .strict();

export const SourceVerificationSchema = z
  .object({
    state: z.enum(SOURCE_VERIFICATION_STATES),
    lastHumanReviewAt: RFC3339.optional(),
    nextHumanReviewAt: RFC3339.optional(),
  })
  .strict();

export const SourcePauseSchema = z
  .object({
    paused: z.boolean(),
    reason: z.string().min(1).max(2000).optional(),
  })
  .strict();

export const CurriculumSourceDescriptorSchema = z
  .object({
    contractVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    sourceId: z.string().regex(/^[a-z][a-z0-9-]{2,63}$/),
    jurisdiction: z.string().regex(/^[A-Z]{2}(_[A-Z]{2,4})?$/),
    region: z.string().min(1).max(64).optional(),
    authorityType: z.enum(SOURCE_AUTHORITY_TYPES),
    authorityName: z.string().min(1).max(255),
    frameworkCode: z.string().regex(/^[A-Z][A-Z0-9-]{1,31}$/),
    sourceUrl: z.string().url().max(1000),
    sourceHostAllowlist: z.array(z.string().min(1).max(255)).min(1).max(8),
    connectorKind: z.enum(CONNECTOR_KINDS),
    locale: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/),
    supportedLocales: z.array(z.string().min(2).max(35)).min(1).max(16),
    subjectScope: z.array(z.string().regex(/^[a-z][a-z0-9-]{1,39}$/)).min(1).max(24),
    nativeGradeScheme: z.string().regex(/^[A-Z][A-Z0-9-]{1,15}$/),
    refreshCadence: z.enum(REFRESH_CADENCES),
    parserVersion: z.string().regex(/^[a-z][a-z0-9-]*\/[0-9]+(\.[0-9]+){0,2}$/),
    normalizerVersion: z.string().regex(/^[a-z][a-z0-9-]*\/[0-9]+(\.[0-9]+){0,2}$/),
    expectedMediaTypes: z.array(z.enum(KNOWN_MEDIA_TYPES)).min(1).max(8),
    maximumArtifactBytes: z.number().int().positive().max(MAX_ARTIFACT_BYTES_CEILING),
    supportsEtag: z.boolean(),
    supportsLastModified: z.boolean(),
    checksumPolicy: z.enum(CHECKSUM_POLICIES),
    pinnedPublications: z
      .array(
        z
          .object({
            partKey: z.string().regex(/^[a-z][a-z0-9-]{2,63}$/),
            url: z.string().url().max(1000),
            mediaType: z.enum(KNOWN_MEDIA_TYPES),
            upstreamVersion: z.string().min(1).max(128).optional(),
          })
          .strict(),
      )
      .max(64)
      .optional(),
    license: SourceLicenseSchema,
    verification: SourceVerificationSchema,
    pause: SourcePauseSchema,
  })
  .strict();

/** Registry consumed by the JSON Schema artifact generator. */
export const CONTRACT_SCHEMAS = {
  CurriculumSourceDescriptor: CurriculumSourceDescriptorSchema,
  SourceLicense: SourceLicenseSchema,
  SourceVerification: SourceVerificationSchema,
  SourcePause: SourcePauseSchema,
} as const;
