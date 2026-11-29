/**
 * Per-route Fastify JSON Schema definitions for `research-svc`.
 *
 * See `services/learning-svc/src/routes/schemas.ts` for the canonical
 * 5.2 reference. Conventions:
 *   - `tags: ["Research"]` on every public route, `["Health"]` on probes.
 *   - Stable `operationId` so the generated client names things deterministically.
 *   - `additionalProperties: true` on response objects so any extra fields
 *     (drizzle row spreads, future additions) flow through to the client.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

const cohortRow = {
  type: "object",
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    count: { type: "integer" },
  },
} as const;

export const listCohortsSchema = {
  tags: ["Research"],
  operationId: "listResearchCohorts",
  summary: "List learner cohorts with counts",
  response: {
    200: {
      type: "object",
      required: ["cohorts"],
      additionalProperties: true,
      properties: { cohorts: { type: "array", items: cohortRow } },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const engagementMetricsSchema = {
  tags: ["Research"],
  operationId: "getEngagementMetrics",
  summary: "Aggregate engagement metrics for the configured period",
  response: {
    200: {
      type: "object",
      required: ["period", "totalSessions"],
      additionalProperties: true,
      properties: {
        period: { type: "string" },
        totalSessions: { type: "integer" },
        // Nullable: `null` + `status.<metric>.status = "unavailable"` when no
        // real source exists for the period — never a placeholder literal.
        avgSessionDurationMin: { type: ["number", "null"] },
        avgSessionsPerLearnerPerWeek: { type: ["number", "null"] },
        completionRate: { type: ["number", "null"] },
        status: { type: "object", additionalProperties: true },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const masteryMetricsSchema = {
  tags: ["Research"],
  operationId: "getMasteryMetrics",
  summary: "Aggregate mastery metrics with per-subject breakdown",
  response: {
    200: {
      type: "object",
      required: ["period"],
      additionalProperties: true,
      properties: {
        period: { type: "string" },
        // Growth is never computed here (efficacy-shaped); always null with
        // `status.avgMasteryGrowth.status = "unavailable"`.
        avgMasteryGrowth: { type: ["number", "null"] },
        status: { type: "object", additionalProperties: true },
        subjectBreakdown: {
          type: "object",
          additionalProperties: {
            type: "object",
            additionalProperties: true,
            properties: {
              avgMastery: { type: ["number", "null"] },
              growth: { type: ["number", "null"] },
            },
          },
        },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const exportAnonymizedSchema = {
  tags: ["Research"],
  operationId: "exportAnonymizedDataset",
  summary: "Download an anonymized research dataset",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      format: { type: "string", enum: ["json"] },
      // An active research_study protocol (with ethics approval) that lists
      // functioningLevel in population.exportFields releases that field.
      protocolId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["format", "exportedAt", "participants"],
      additionalProperties: true,
      properties: {
        format: { type: "string" },
        exportedAt: { type: "string", format: "date-time" },
        // Only learners with this active consent are exported.
        consentType: { type: "string" },
        fields: { type: "array", items: { type: "string" } },
        participants: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: true,
            properties: {
              participantId: { type: "string" },
              functioningLevel: { type: "string" },
              enrolledAt: { type: ["string", "null"], format: "date-time" },
            },
          },
        },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    // Honest unavailable envelope when the pseudonym keyring is not
    // configured — the export fails closed rather than emitting unkeyed ids.
    503: {
      type: "object",
      required: ["unavailable"],
      additionalProperties: true,
      properties: {
        unavailable: {
          type: "object",
          additionalProperties: true,
          properties: {
            state: { type: "string" },
            capabilityId: { type: "string" },
            reasonCodes: { type: "array", items: { type: "string" } },
            fallback: { type: "string" },
          },
        },
      },
    },
  },
} as const;

export const listReportsSchema = {
  tags: ["Research"],
  operationId: "listResearchReports",
  summary: "List saved research reports",
  response: {
    200: {
      type: "object",
      required: ["reports"],
      additionalProperties: true,
      properties: {
        reports: { type: "array", items: { type: "object", additionalProperties: true } },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "researchHealth",
  summary: "Service health probe",
  response: {
    200: {
      type: "object",
      required: ["status", "service", "sha", "timestamp"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        service: { type: "string" },
        sha: { type: ["string", "null"] },
        timestamp: { type: "string", format: "date-time" },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// F4 — learning-outcome measurement (docs/product-success/feature-contracts.md#f4)
//
// Error envelope is the shared `{ error: { code, message, retryable, fields? } }`.
// Response objects stay `additionalProperties: true` so drizzle row spreads and
// jsonb content (results, denominators with "unknown", …) flow through intact.
// ---------------------------------------------------------------------------

export const measurementErrorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: {
    error: {
      type: "object",
      required: ["code", "message", "retryable"],
      additionalProperties: true,
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        retryable: { type: "boolean" },
        fields: { type: "array", items: { type: "string" } },
      },
    },
  },
} as const;

const measurementErrors = {
  400: measurementErrorResponse,
  401: measurementErrorResponse,
  403: measurementErrorResponse,
  404: measurementErrorResponse,
  409: measurementErrorResponse,
  503: measurementErrorResponse,
} as const;

const sourceEnvelope = {
  type: "object",
  additionalProperties: true,
  properties: { service: { type: "string" }, contract: { type: "string" } },
} as const;

const looseObject = { type: "object", additionalProperties: true } as const;

const protocolRow = {
  type: "object",
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    protocolKey: { type: "string" },
    tenantId: { type: ["string", "null"] },
    title: { type: "string" },
    purpose: { type: "string" },
    status: { type: "string" },
    version: { type: "integer" },
    activatedDigest: { type: ["string", "null"] },
  },
} as const;

function measurementBody(bodyProps: Record<string, unknown>, required: string[]) {
  return {
    type: "object",
    required: ["source", ...required],
    additionalProperties: true,
    properties: { source: sourceEnvelope, asOf: { type: "string" }, ...bodyProps },
  } as const;
}

function measurementResponse(_status: 200, bodyProps: Record<string, unknown>, required: string[]) {
  return { 200: measurementBody(bodyProps, required), ...measurementErrors } as const;
}

export const createProtocolSchema = {
  tags: ["Research", "Measurement"],
  operationId: "createMeasurementProtocol",
  summary: "Create a pre-declared measurement protocol (idempotent on protocolKey)",
  body: { type: "object", additionalProperties: true },
  response: {
    201: {
      type: "object",
      required: ["source", "protocol", "replayed"],
      additionalProperties: true,
      properties: { source: sourceEnvelope, protocol: protocolRow, replayed: { type: "boolean" } },
    },
    200: {
      type: "object",
      required: ["source", "protocol", "replayed"],
      additionalProperties: true,
      properties: { source: sourceEnvelope, protocol: protocolRow, replayed: { type: "boolean" } },
    },
    ...measurementErrors,
  },
} as const;

export const activateProtocolSchema = {
  tags: ["Research", "Measurement"],
  operationId: "activateMeasurementProtocol",
  summary: "Activate a protocol, freezing the pre-declared digest",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(200, { protocol: protocolRow }, ["protocol"]),
} as const;

export const amendProtocolSchema = {
  tags: ["Research", "Measurement"],
  operationId: "amendMeasurementProtocol",
  summary: "Record an auditable amendment (version +1, status amended)",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(200, { protocol: protocolRow, amendment: looseObject }, ["protocol", "amendment"]),
} as const;

export const directEditRefusedSchema = {
  tags: ["Research", "Measurement"],
  operationId: "measurementProtocolDirectEditRefused",
  summary: "Direct edits are refused: protocol fields change only through amendments",
  body: { type: "object", additionalProperties: true },
  response: { ...measurementErrors },
} as const;

export const getProtocolSchema = {
  tags: ["Research", "Measurement"],
  operationId: "getMeasurementProtocol",
  summary: "Read a protocol with its amendments, assignments and export index",
  response: measurementResponse(
    200,
    {
      protocol: protocolRow,
      amendments: { type: "array", items: looseObject },
      reviewerAssignments: { type: "array", items: looseObject },
      exports: { type: "array", items: looseObject },
      denominators: looseObject,
    },
    ["protocol", "amendments", "reviewerAssignments", "exports"],
  ),
} as const;

export const listProtocolsSchema = {
  tags: ["Research", "Measurement"],
  operationId: "listMeasurementProtocols",
  summary: "List protocol metadata visible to the caller",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      status: { type: "string", enum: ["draft", "active", "amended", "closed"] },
      purpose: { type: "string", enum: ["operational_pilot", "research_study"] },
      tenantId: { type: "string", format: "uuid" },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
    },
  },
  response: measurementResponse(200, { protocols: { type: "array", items: looseObject } }, ["protocols"]),
} as const;

export const learnerParticipationSchema = {
  tags: ["Research", "Measurement"],
  operationId: "getLearnerMeasurementParticipation",
  summary: "Read a guardian-scoped participation summary",
  response: measurementResponse(200, { participants: { type: "array", items: looseObject } }, ["participants"]),
} as const;

export const withdrawLearnerParticipationSchema = {
  tags: ["Research", "Measurement"],
  operationId: "withdrawLearnerMeasurementParticipation",
  summary: "Withdraw a learner from a measurement protocol",
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      expectedVersion: { type: "integer", minimum: 1 },
      reason: { type: "string", maxLength: 1000 },
    },
  },
  response: measurementResponse(200, { participant: looseObject }, ["participant"]),
} as const;

export const recordParticipantsSchema = {
  tags: ["Research", "Measurement"],
  operationId: "recordMeasurementParticipants",
  summary: "Record participants with their funnel stage (pseudonym minted server-side)",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(
    200,
    {
      recorded: { type: "integer" },
      duplicates: { type: "integer" },
      participants: { type: "array", items: looseObject },
    },
    ["recorded", "duplicates"],
  ),
} as const;

export const updateParticipantSchema = {
  tags: ["Research", "Measurement"],
  operationId: "updateMeasurementParticipant",
  summary: "Move a participant forward in the funnel or record an exit",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(200, { participant: looseObject }, ["participant"]),
} as const;

export const recordObservationsSchema = {
  tags: ["Research", "Measurement"],
  operationId: "recordMeasurementObservations",
  summary: "Record outcome observations (idempotent on observationKey)",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(
    200,
    {
      recorded: { type: "integer" },
      duplicates: { type: "integer" },
      observations: { type: "array", items: looseObject },
    },
    ["recorded", "duplicates"],
  ),
} as const;

export const correctObservationSchema = {
  tags: ["Research", "Measurement"],
  operationId: "correctMeasurementObservation",
  summary: "Correct an observation by supersession (lineage via supersededById)",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(200, { superseded: looseObject, observation: looseObject, replayed: { type: "boolean" } }, ["superseded", "observation"]),
} as const;

export const assignReviewerSchema = {
  tags: ["Research", "Measurement"],
  operationId: "assignMeasurementReviewer",
  summary: "Assign a human reviewer with an independence attestation",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(200, { assignment: looseObject, replayed: { type: "boolean" } }, ["assignment"]),
} as const;

export const recordReviewSchema = {
  tags: ["Research", "Measurement"],
  operationId: "recordMeasurementReview",
  summary: "Record an HMAC-signed, attributed review of an analysis digest",
  body: { type: "object", additionalProperties: true },
  response: measurementResponse(200, { review: looseObject, replayed: { type: "boolean" } }, ["review"]),
} as const;

export const createExportSchema = {
  tags: ["Research", "Measurement"],
  operationId: "createMeasurementExport",
  summary: "Produce a minimized, suppressed, provenance-bearing analysis export",
  body: { type: "object", additionalProperties: true },
  response: { 201: measurementBody({ export: looseObject }, ["export"]), ...measurementErrors },
} as const;

export const getExportSchema = {
  tags: ["Research", "Measurement"],
  operationId: "getMeasurementExport",
  summary: "Read a stored export",
  response: measurementResponse(200, { export: looseObject }, ["export"]),
} as const;
