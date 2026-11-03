/**
 * Per-route Fastify JSON Schema definitions for the Classroom Sync surface
 * (ADR 0016). Follows the connectors-schemas convention: rows that come
 * straight from drizzle are declared as `additionalProperties: true`
 * objects so every column flows through to the typed client without
 * re-mapping each shape here, while the load-bearing envelope fields stay
 * pinned for serialization and the generated OpenAPI document.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

const passthroughObject = { type: "object", additionalProperties: true } as const;
const passthroughArray = { type: "array", items: passthroughObject } as const;

const capabilityState = {
  type: "object",
  required: ["capability", "status"],
  additionalProperties: true,
  properties: {
    capability: { type: "string" },
    status: {
      type: "string",
      enum: ["ACTIVE", "NOT_GRANTED", "NOT_SUPPORTED", "DISABLED_BY_POLICY", "DEGRADED", "REAUTH_REQUIRED"],
    },
    reason: { type: "string" },
    missingScopes: { type: "array", items: { type: "string" } },
  },
} as const;

const connectionIdParams = {
  type: "object",
  required: ["connectionId"],
  properties: { connectionId: { type: "string" } },
} as const;

const learnerParams = {
  type: "object",
  required: ["learnerId"],
  properties: { learnerId: { type: "string" } },
} as const;

const enqueueResponse = {
  type: "object",
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    syncId: { type: "string" },
    counts: passthroughObject,
    errors: passthroughArray,
  },
} as const;

export const listProvidersSchema = {
  response: {
    200: {
      type: "object",
      required: ["providers"],
      properties: {
        providers: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "instructional", "capabilities"],
            properties: {
              id: { type: "string" },
              instructional: { type: "boolean" },
              capabilities: { type: "array", items: capabilityState },
            },
          },
        },
      },
    },
  },
} as const;

export const getCapabilitiesSchema = {
  params: connectionIdParams,
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      properties: {
        connectionId: { type: "string" },
        provider: { type: "string" },
        rosterOnly: { type: "boolean" },
        probe: passthroughObject,
        capabilities: { type: "array", items: capabilityState },
      },
    },
    404: errorResponse,
  },
} as const;

export const triggerDiscoverySchema = {
  params: connectionIdParams,
  response: { 200: enqueueResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const listCoursesSchema = {
  params: connectionIdParams,
  querystring: {
    type: "object",
    properties: { state: { type: "string" }, q: { type: "string", maxLength: 200 } },
  },
  response: {
    200: {
      type: "object",
      required: ["connectionId", "courses"],
      properties: { connectionId: { type: "string" }, courses: passthroughArray },
    },
    404: errorResponse,
  },
} as const;

export const mappingActionSchema = {
  params: {
    type: "object",
    required: ["mappingId"],
    properties: { mappingId: { type: "string" } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: { aivoClassId: { type: "string" } },
  },
  response: {
    200: { type: "object", properties: { mapping: passthroughObject }, additionalProperties: true },
    404: errorResponse,
  },
} as const;

export const bulkAcceptSchema = {
  params: connectionIdParams,
  response: {
    200: {
      type: "object",
      required: ["accepted", "failed"],
      properties: {
        accepted: { type: "array", items: { type: "string" } },
        failed: passthroughArray,
      },
    },
    404: errorResponse,
  },
} as const;

export const updatePolicySchema = {
  params: connectionIdParams,
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      syncMode: { type: "string", enum: ["roster", "classwork", "classwork_submissions"] },
      includeArchivedCourses: { type: "boolean" },
      reviewPolicy: {
        type: "object",
        additionalProperties: false,
        properties: {
          autoApprove: { type: "boolean" },
          autoApproveThreshold: { type: "number", minimum: 0.5, maximum: 1 },
          autoMatchedIsAuthoritative: { type: "boolean" },
        },
      },
    },
  },
  response: {
    200: { type: "object", properties: { connection: passthroughObject }, additionalProperties: true },
    400: errorResponse,
    404: errorResponse,
  },
} as const;

export const triggerSyncSchema = {
  params: connectionIdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      domain: {
        type: "string",
        enum: [
          "instructional.full",
          "instructional.delta",
          "instructional.submissions",
          "instructional.reconcile",
          "instructional.notifications",
        ],
      },
      externalCourseRowId: { type: "string" },
    },
  },
  response: { 200: enqueueResponse, 400: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const connectionHealthSchema = {
  params: connectionIdParams,
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      properties: {
        connectionId: { type: "string" },
        provider: { type: "string" },
        status: { type: "string" },
        syncMode: { type: "string" },
        courses: { type: "number" },
        mappedCourses: { type: "number" },
        items: { type: "number" },
        reviewBacklog: { type: "number" },
        staleHours: { type: ["number", "null"] },
        cursors: passthroughArray,
        notificationRegistrations: passthroughArray,
        recentRuns: passthroughArray,
      },
    },
    404: errorResponse,
  },
} as const;

export const deleteImportedDataSchema = {
  params: connectionIdParams,
  response: { 200: enqueueResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const teacherCoursesSchema = {
  response: {
    200: { type: "object", required: ["courses"], properties: { courses: passthroughArray } },
  },
} as const;

export const teacherItemsSchema = {
  querystring: {
    type: "object",
    properties: {
      courseId: { type: "string" },
      filter: { type: "string", enum: ["pending", "approved", "conflicts", "deleted", "supplemental"] },
    },
  },
  response: {
    200: { type: "object", required: ["items"], properties: { items: passthroughArray } },
  },
} as const;

export const teacherItemDetailSchema = {
  params: { type: "object", required: ["itemId"], properties: { itemId: { type: "string" } } },
  response: {
    200: { type: "object", required: ["item"], properties: { item: passthroughObject } },
    404: errorResponse,
  },
} as const;

export const reviewAlignmentSchema = {
  params: {
    type: "object",
    required: ["alignmentId"],
    properties: { alignmentId: { type: "string" } },
  },
  body: {
    type: "object",
    required: ["action"],
    additionalProperties: true,
    properties: {
      action: {
        type: "string",
        enum: ["approve", "edit", "reject", "supplemental", "ignore", "pin", "unpin"],
      },
      edit: passthroughObject,
      note: { type: "string", maxLength: 2000 },
    },
  },
  response: {
    200: { type: "object", properties: { alignment: passthroughObject }, additionalProperties: true },
    400: errorResponse,
    404: errorResponse,
  },
} as const;

export const bulkReviewSchema = {
  body: {
    type: "object",
    required: ["alignmentIds", "action"],
    additionalProperties: true,
    properties: {
      alignmentIds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 100 },
      action: { type: "string", enum: ["approve", "supplemental", "ignore", "reject"] },
      note: { type: "string", maxLength: 2000 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["succeeded", "failed"],
      properties: {
        succeeded: { type: "array", items: { type: "string" } },
        failed: passthroughArray,
      },
    },
    400: errorResponse,
  },
} as const;

export const itemLearnersSchema = {
  params: { type: "object", required: ["itemId"], properties: { itemId: { type: "string" } } },
  response: {
    200: { type: "object", required: ["learners"], properties: { learners: passthroughArray } },
    404: errorResponse,
  },
} as const;

export const learnerFeedSchema = {
  params: learnerParams,
  querystring: {
    type: "object",
    properties: {
      tab: { type: "string", enum: ["today", "upcoming", "needs-attention", "completed"] },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["learnerId", "entries"],
      // Open so the additive C8 fields (providerConnection, providers,
      // readAt…) are never dropped by the serializer.
      additionalProperties: true,
      properties: {
        learnerId: { type: "string" },
        entries: passthroughArray,
        providerConnection: { type: "string", enum: ["connected", "disconnected", "unknown"] },
        providerConnectionReason: { type: ["string", "null"] },
        providers: passthroughArray,
        readAt: { type: "string" },
      },
    },
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const learnerItemDetailSchema = {
  params: {
    type: "object",
    required: ["learnerId", "itemId"],
    properties: { learnerId: { type: "string" }, itemId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["item", "dualStatus"],
      additionalProperties: true,
      properties: { item: passthroughObject, dualStatus: passthroughObject },
    },
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const learnerItemStateSchema = {
  params: {
    type: "object",
    required: ["learnerId", "itemId"],
    properties: { learnerId: { type: "string" }, itemId: { type: "string" } },
  },
  body: {
    type: "object",
    required: ["action"],
    properties: { action: { type: "string", enum: ["opened", "started", "completed"] } },
  },
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      properties: { entry: passthroughObject, provider: passthroughObject },
    },
    400: errorResponse,
    404: errorResponse,
  },
} as const;

export const parentClassworkSchema = {
  params: learnerParams,
  response: {
    200: {
      type: "object",
      required: ["learnerId", "entries"],
      additionalProperties: true,
      properties: {
        learnerId: { type: "string" },
        updatedAt: { type: ["string", "null"] },
        entries: passthroughArray,
      },
    },
    403: errorResponse,
    404: errorResponse,
  },
} as const;

const readinessRow = {
  type: "object",
  required: ["key", "state"],
  additionalProperties: true,
  properties: {
    key: { type: "string" },
    state: { type: "string" },
    detail: { type: "string" },
    actionTab: { type: "string" },
  },
} as const;

export const connectionReadinessSchema = {
  params: connectionIdParams,
  response: {
    200: {
      type: "object",
      required: ["connectionId", "rows", "overall"],
      additionalProperties: true,
      properties: {
        connectionId: { type: "string" },
        provider: { type: "string" },
        generatedAt: { type: "string" },
        rows: { type: "array", items: readinessRow },
        overall: {
          type: "object",
          required: ["ready", "total"],
          additionalProperties: true,
          properties: { ready: { type: "number" }, total: { type: "number" } },
        },
      },
    },
    404: errorResponse,
  },
} as const;

const convergenceDiffRow = {
  type: "object",
  required: ["kind", "ref", "label"],
  additionalProperties: true,
  properties: {
    kind: {
      type: "string",
      enum: [
        "added_unit",
        "removed_unit",
        "reordered_unit",
        "objective_added",
        "objective_removed",
        "pacing_changed",
        "source_tombstoned",
      ],
    },
    baseline: { type: "string", enum: ["previous_draft", "published"] },
    ref: { type: "string" },
    label: { type: "string" },
    detail: { type: "string" },
  },
} as const;

export const connectionConvergenceSchema = {
  params: connectionIdParams,
  response: {
    200: {
      type: "object",
      required: ["connectionId", "courses"],
      additionalProperties: true,
      properties: { connectionId: { type: "string" }, courses: passthroughArray },
    },
    404: errorResponse,
  },
} as const;

export const convergeCourseSchema = {
  params: {
    type: "object",
    required: ["connectionId", "externalCourseId"],
    properties: { connectionId: { type: "string" }, externalCourseId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["draftVersionId", "diff", "counts"],
      additionalProperties: true,
      properties: {
        draftVersionId: { type: "string" },
        sourceId: { type: "string" },
        diff: { type: "array", items: convergenceDiffRow },
        counts: passthroughObject,
        noop: { type: "boolean" },
      },
    },
    404: errorResponse,
    409: errorResponse,
  },
} as const;

export const retryFailedSchema = {
  params: connectionIdParams,
  response: {
    200: {
      type: "object",
      required: ["connectionId", "retried", "skipped"],
      additionalProperties: true,
      properties: {
        connectionId: { type: "string" },
        retried: passthroughArray,
        skipped: passthroughArray,
      },
    },
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const teacherModuleChangesSchema = {
  querystring: {
    type: "object",
    required: ["externalCourseId"],
    properties: { externalCourseId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["externalCourseId", "diff"],
      additionalProperties: true,
      properties: {
        externalCourseId: { type: "string" },
        courseName: { type: "string" },
        provider: { type: "string" },
        draftVersionId: { type: ["string", "null"] },
        status: { type: ["string", "null"] },
        convergedAt: { type: ["string", "null"] },
        diff: { type: "array", items: convergenceDiffRow },
        summary: { type: ["object", "null"], additionalProperties: true },
      },
    },
    400: errorResponse,
    404: errorResponse,
  },
} as const;

export const googlePushSchema = {
  // The Pub/Sub envelope is provider-shaped; the handler validates identity
  // and messageId itself, so the schema stays permissive by design.
  body: passthroughObject,
  response: {
    200: passthroughObject,
    204: { type: "null" },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    503: errorResponse,
  },
} as const;
