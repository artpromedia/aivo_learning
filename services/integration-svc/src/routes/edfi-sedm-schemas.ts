/**
 * Fastify JSON Schema definitions for the Ed-Fi SEDM 6.1 export routes.
 * Mirrors `connectors-schemas.ts` conventions (passthrough response bodies —
 * the adapter's own TS types are the real contract; these schemas validate
 * request shape and give the OpenAPI doc real operationIds).
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

const passthroughObject = {
  type: "object",
  additionalProperties: true,
} as const;

export const getEdFiSedmCapabilitiesSchema = {
  tags: ["Ed-Fi SEDM"],
  operationId: "getEdFiSedmCapabilities",
  summary: "Ed-Fi SEDM 6.1 adapter identity + per-surface capability status",
  response: { 200: passthroughObject, 409: errorResponse },
} as const;

export const postEdFiSedmExportSchema = {
  tags: ["Ed-Fi SEDM"],
  operationId: "postEdFiSedmExport",
  summary: "Run the Ed-Fi SEDM 6.1 export adapter for one or more learner/plan targets",
  security: [{ bearerAuth: [] }],
  body: {
    type: "object",
    required: ["tenantId", "targets"],
    additionalProperties: false,
    properties: {
      tenantId: { type: "string" },
      targets: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["learnerId", "planId"],
          additionalProperties: false,
          properties: { learnerId: { type: "string" }, planId: { type: "string" } },
        },
      },
      runId: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 409: errorResponse },
} as const;
