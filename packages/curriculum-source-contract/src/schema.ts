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
  DATA_PRESENCE_STATUSES,
  KNOWN_LICENSE_IDENTIFIERS,
  KNOWN_MEDIA_TYPES,
  REFRESH_CADENCES,
  RIGHTS_OBLIGATION_STATUSES,
  RIGHTS_PERMISSION_STATUSES,
  RIGHTS_RESTRICTION_STATUSES,
  SOURCE_AUTHORITY_TYPES,
  SOURCE_CARD_AUTHORITY_KINDS,
  SOURCE_CARD_CLASSIFICATIONS,
  SOURCE_CARD_DECISION_KINDS,
  SOURCE_CARD_ISSUE_CODES,
  SOURCE_CARD_LEVELS,
  SOURCE_CARD_LICENCE_IDENTIFIERS,
  SOURCE_VERIFICATION_STATES,
  THIRD_PARTY_EXCLUSION_STATUSES,
} from "./vocabulary.js";
import { MAX_ARTIFACT_BYTES_CEILING } from "./descriptor.js";
import { TRAINING_SOURCE_CARD_CONTRACT_VERSION } from "./training-source-card.js";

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

/* ------------------------- Training-source cards ----------------------- */

const SOURCE_ID = z.string().regex(/^[a-z0-9][a-z0-9._:-]{2,63}$/);
const SHA256_HEX = z.string().regex(/^[0-9a-f]{64}$/);
const DIGEST = z.string().regex(/^sha256:[0-9a-f]{64}$/);
const HTTPS_URL = z.string().url().max(2000).regex(/^https:\/\//);
/** Object-store / file URI (scheme://bucket/key) — no credentials, no query, never data:. */
const OBJECT_URI = z.string().regex(/^[a-z][a-z0-9+.-]*:\/\/[^\s@?#]+$/).max(2000);
const LOCALE = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);

export const EvidenceObjectRefSchema = z
  .object({ uri: OBJECT_URI, sha256: SHA256_HEX })
  .strict();

export const RetrievalEvidenceSchema = z
  .object({
    retrievedAtUtc: RFC3339,
    httpStatus: z.number().int().min(100).max(599),
    finalUrl: HTTPS_URL,
    etag: z.string().min(1).max(512).optional(),
    lastModified: z.string().min(1).max(128).optional(),
    contentSha256: SHA256_HEX,
    contentLength: z.number().int().min(0).optional(),
    mediaType: z.string().min(1).max(128).optional(),
    evidenceObjectRef: EvidenceObjectRefSchema,
  })
  .strict();

export const LicenceSnapshotSchema = z
  .object({
    sha256: SHA256_HEX,
    retrievedAtUtc: RFC3339,
    evidenceObjectRef: EvidenceObjectRefSchema,
  })
  .strict();

export const SourceCardLicenceSchema = z
  .object({
    identifier: z.enum(SOURCE_CARD_LICENCE_IDENTIFIERS),
    name: z.string().min(1).max(255).optional(),
    url: HTTPS_URL,
    snapshot: LicenceSnapshotSchema,
    termsEffectiveFrom: DATE.optional(),
    termsEffectiveUntil: DATE.optional(),
    agreementReference: z.string().min(1).max(255).optional(),
    commercialUse: z.enum(RIGHTS_PERMISSION_STATUSES),
    modelTraining: z.enum(RIGHTS_PERMISSION_STATUSES),
    redistribution: z.enum(RIGHTS_PERMISSION_STATUSES),
    attribution: z.enum(RIGHTS_OBLIGATION_STATUSES),
    attributionText: z.string().min(1).max(2000).optional(),
    shareAlike: z.enum(RIGHTS_RESTRICTION_STATUSES),
    noDerivatives: z.enum(RIGHTS_RESTRICTION_STATUSES),
    trademarkRestrictions: z.enum(RIGHTS_RESTRICTION_STATUSES),
    robotsOrApiTerms: z
      .object({
        status: z.enum(RIGHTS_RESTRICTION_STATUSES),
        url: HTTPS_URL.optional(),
        snapshotSha256: SHA256_HEX.optional(),
        note: z.string().min(1).max(2000).optional(),
      })
      .strict(),
  })
  .strict();

export const DecisionSignatureSchema = z
  .object({
    alg: z.literal("hmac-sha256"),
    keyVersion: z.number().int().min(1),
    signer: z.string().min(1).max(255),
    signedAt: RFC3339,
    payloadSha256: DIGEST,
    signature: SHA256_HEX,
  })
  .strict();

export const SourceCardDecisionEventSchema = z
  .object({
    eventId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{3,127}$/),
    kind: z.enum(SOURCE_CARD_DECISION_KINDS),
    sourceId: SOURCE_ID,
    version: z.string().min(1).max(128),
    cardDigest: DIGEST,
    classification: z.enum(SOURCE_CARD_CLASSIFICATIONS).optional(),
    decidedBy: z.string().min(1).max(255),
    decidedByRole: z.string().min(1).max(64),
    decidedAtUtc: RFC3339,
    rationale: z.string().min(1).max(4000),
    expiresAtUtc: RFC3339.optional(),
    signature: DecisionSignatureSchema,
  })
  .strict();

export const TrainingSourceCardSchema = z
  .object({
    cardContractVersion: z.literal(TRAINING_SOURCE_CARD_CONTRACT_VERSION),
    sourceId: SOURCE_ID,
    version: z.string().min(1).max(128),
    level: z.enum(SOURCE_CARD_LEVELS),
    parentSourceId: SOURCE_ID.optional(),
    parentVersion: z.string().min(1).max(128).optional(),
    title: z.string().min(1).max(500),
    authority: z
      .object({
        name: z.string().min(1).max(255),
        kind: z.enum(SOURCE_CARD_AUTHORITY_KINDS),
      })
      .strict(),
    rightsOwner: z.string().min(1).max(255),
    jurisdictionPath: z.array(z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,15}$/)).min(1).max(8),
    language: LOCALE,
    additionalLanguages: z.array(LOCALE).max(32).optional(),
    sourceUrl: HTTPS_URL,
    assetUrl: HTTPS_URL.optional(),
    retrievalEvidence: RetrievalEvidenceSchema,
    licence: SourceCardLicenceSchema,
    privacy: z
      .object({
        childData: z.enum(DATA_PRESENCE_STATUSES),
        personalData: z.enum(DATA_PRESENCE_STATUSES),
        note: z.string().min(1).max(2000).optional(),
      })
      .strict(),
    thirdPartyExclusions: z
      .array(
        z
          .object({
            description: z.string().min(1).max(1000),
            scope: z.string().min(1).max(1000).optional(),
            licenceIdentifier: z.string().min(1).max(64).optional(),
            status: z.enum(THIRD_PARTY_EXCLUSION_STATUSES),
            sourceId: SOURCE_ID.optional().describe(
              "Links the exclusion to a descendant source card (its sourceId) so two borrowed " +
                "components under one licence identifier can be distinguished; without it a " +
                "licence identifier links only when exactly one descendant carries it.",
            ),
          })
          .strict(),
      )
      .max(500),
    automation: z
      .object({
        extractor: z.string().regex(/^[a-z][a-z0-9-]*\/[0-9]+(\.[0-9]+){0,2}$/),
        extractedAtUtc: RFC3339,
        discoveredBy: z.string().min(1).max(160),
        suggestedClassification: z.enum(SOURCE_CARD_CLASSIFICATIONS),
        issues: z.array(z.enum(SOURCE_CARD_ISSUE_CODES)).max(64),
      })
      .strict(),
    review: z
      .object({
        reviewer: z.string().min(1).max(255).optional(),
        reviewedAtUtc: RFC3339.optional(),
        expiresAtUtc: RFC3339.optional(),
        rationale: z.string().min(1).max(4000).optional(),
      })
      .strict(),
    decisions: z.array(SourceCardDecisionEventSchema).max(256),
  })
  .strict();

/** Registry consumed by the JSON Schema artifact generator. */
export const CONTRACT_SCHEMAS = {
  CurriculumSourceDescriptor: CurriculumSourceDescriptorSchema,
  SourceLicense: SourceLicenseSchema,
  SourceVerification: SourceVerificationSchema,
  SourcePause: SourcePauseSchema,
  TrainingSourceCard: TrainingSourceCardSchema,
  SourceCardDecisionEvent: SourceCardDecisionEventSchema,
} as const;
