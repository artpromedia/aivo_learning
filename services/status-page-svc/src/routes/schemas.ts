/**
 * Per-route Fastify JSON Schema definitions for `status-page-svc`.
 * See `services/learning-svc/src/routes/schemas.ts` for the 5.2 reference.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

const serviceCheck = {
  type: "object",
  required: ["name", "status", "latencyMs", "statusCode"],
  additionalProperties: true,
  properties: {
    name: { type: "string" },
    status: { type: "string" },
    latencyMs: { type: "integer" },
    statusCode: { type: "integer" },
  },
} as const;

export const overviewSchema = {
  tags: ["Status"],
  operationId: "getStatusOverview",
  summary: "Aggregated health snapshot across all monitored services",
  response: {
    200: {
      type: "object",
      required: ["overall", "services", "checkedAt"],
      additionalProperties: true,
      properties: {
        overall: { type: "string" },
        services: { type: "array", items: serviceCheck },
        checkedAt: { type: "string", format: "date-time" },
        thresholds: {
          type: "object",
          additionalProperties: true,
          properties: {
            slowMs: { type: "integer" },
            downAlertAfter: { type: "integer" },
          },
        },
      },
    },
  },
} as const;

export const serviceStatusSchema = {
  tags: ["Status"],
  operationId: "getServiceStatus",
  summary: "Per-service health probe result",
  params: {
    type: "object",
    required: ["serviceName"],
    additionalProperties: true,
    properties: { serviceName: { type: "string" } },
  },
  response: {
    200: serviceCheck,
    404: errorResponse,
  },
} as const;

// Public incident row — the repository's StatusIncident minus internal-only
// fields (createdBy, autoCreated, affectedTenants). additionalProperties:false
// makes the serializer strip anything internal that leaks into the handler.
const publicIncident = {
  type: "object",
  required: ["id", "title", "lifecycle", "impact", "createdAt", "updatedAt"],
  additionalProperties: false,
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    lifecycle: { type: "string" },
    impact: { type: "string" },
    affectedComponentIds: { type: "array", items: { type: "string" } },
    postmortemUrl: { type: ["string", "null"] },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
    resolvedAt: { type: ["string", "null"], format: "date-time" },
  },
} as const;

export const listIncidentsSchema = {
  tags: ["Status"],
  operationId: "listIncidents",
  summary: "List active and recent incidents (public read of the status-page store)",
  response: {
    200: {
      type: "object",
      required: ["incidents", "total"],
      additionalProperties: true,
      properties: {
        incidents: {
          type: "array",
          items: publicIncident,
        },
        total: { type: "integer" },
      },
    },
  },
} as const;

export const createIncidentSchema = {
  tags: ["Status"],
  operationId: "createIncident",
  summary: "Open a new incident (admin only)",
  body: {
    type: "object",
    required: ["title"],
    additionalProperties: true,
    properties: {
      title: { type: "string" },
      description: { type: "string" },
      severity: { type: "string" },
      affectedServices: { type: "array", items: { type: "string" } },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["id", "title", "status", "createdAt"],
      additionalProperties: true,
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        severity: { type: "string" },
        affectedServices: { type: "array", items: { type: "string" } },
        status: { type: "string" },
        createdAt: { type: "string", format: "date-time" },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

// Uptime honesty: no uptime history is persisted yet, so every value is null
// with reason "not-collected". `type: ["number","null"]` matters — a plain
// "number" schema would let the serializer coerce null into a fake 0.
export const uptimeSchema = {
  tags: ["Status"],
  operationId: "getUptime",
  summary: "Uptime over a fixed period (null until measurements are collected)",
  response: {
    200: {
      type: "object",
      required: ["period", "collected", "reason", "uptime"],
      additionalProperties: true,
      properties: {
        period: { type: "string" },
        collected: { type: "boolean" },
        reason: { type: "string" },
        uptime: {
          type: "object",
          additionalProperties: true,
          properties: {
            overall: { type: ["number", "null"] },
            byService: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                properties: {
                  name: { type: "string" },
                  uptime: { type: ["number", "null"] },
                  reason: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

export const opsAlertsOutboxSchema = {
  tags: ["Status"],
  operationId: "getOpsAlertsOutbox",
  summary: "Aggregate ops-alerts outbox state across services",
  response: {
    200: {
      type: "object",
      required: ["tiles", "checkedAt"],
      additionalProperties: true,
      properties: {
        tiles: {
          type: "array",
          items: { type: "object", additionalProperties: true },
        },
        thresholds: {
          type: "object",
          additionalProperties: true,
          properties: {
            warningAfter: { type: "integer" },
            shutdownStaleMinutes: { type: "integer" },
          },
        },
        checkedAt: { type: "string", format: "date-time" },
      },
    },
  },
} as const;

const healthResponseSchema = {
  type: "object",
  required: ["status", "service", "timestamp", "sha"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
    sha: { type: "string", nullable: true },
  },
} as const;

export const healthRootSchema = {
  tags: ["Health"],
  operationId: "statusPageHealthRoot",
  summary: "Service health probe (root)",
  response: { 200: healthResponseSchema },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "statusPageHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;
