/**
 * Per-route Fastify JSON Schema definitions for `admin-svc`.
 *
 * Generated via /tmp/wire_schemas.py to give every route a typed
 * envelope for the api-client drift gate. Response payloads are
 * passthrough objects (`additionalProperties: true`) because handlers
 * mostly return drizzle row shapes that vary across queries; capturing
 * every column per route would explode the file without meaningfully
 * improving client typing.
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

const passthroughArray = {
  type: "array",
  items: passthroughObject,
} as const;

const healthResponseSchema = {
  type: "object",
  required: ["status", "service", "timestamp", "sha"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
    sha: { type: ["string", "null"] },
  },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "adminHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;

export const getAdminSvcApiKeysSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcApiKeys",
  summary: "GET /api/admin-svc/api-keys",
  response: { 200: passthroughObject, 503: errorResponse },
} as const;

export const adminSvcApiKeysSchema = {
  tags: ["Admin"],
  operationId: "adminSvcApiKeys",
  summary: "POST /api/admin-svc/api-keys",
  body: passthroughObject,
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse },
} as const;

export const adminSvcApiKeysByIdRotateSchema = {
  tags: ["Admin"],
  operationId: "adminSvcApiKeysByIdRotate",
  summary: "POST /api/admin-svc/api-keys/:id/rotate",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    404: errorResponse,
  },
} as const;

export const adminSvcApiKeysByIdRevokeSchema = {
  tags: ["Admin"],
  operationId: "adminSvcApiKeysByIdRevoke",
  summary: "POST /api/admin-svc/api-keys/:id/revoke",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

export const getAdminSvcAuditLogVerifySchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcAuditLogVerify",
  summary: "GET /api/admin-svc/audit-log/verify",
  // Round 2 D1: bounded verification over an explicit seq range. Values
  // are validated in the handler (typed 422s).
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      table: { type: "string" },
      fromSeq: { type: "string" },
      toSeq: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 422: passthroughObject, 503: passthroughObject },
} as const;

export const getAdminSvcAuditLogSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcAuditLog",
  summary: "GET /api/admin-svc/audit-log",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcAuditLogReceiptSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcAuditLogReceipt",
  summary: "GET /api/admin-svc/audit-log/receipts/:operationId",
  params: {
    type: "object",
    required: ["operationId"],
    additionalProperties: true,
    properties: { operationId: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: passthroughObject, 503: passthroughObject },
} as const;

export const getAdminSvcAuditLogExportSchema = {
  ...getAdminSvcAuditLogSchema,
  operationId: "getAdminSvcAuditLogExport",
  summary: "GET /api/admin-svc/audit-log/export.csv",
} as const;

export const postAdminSvcAuditLogReadEventsSchema = {
  tags: ["Admin"],
  operationId: "postAdminSvcAuditLogReadEvents",
  summary: "POST /api/admin-svc/audit-log/read-events",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const getAdminSvcActivitySchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcActivity",
  summary: "GET /api/admin-svc/activity",
  response: { 200: passthroughArray },
} as const;

export const getAdminSvcComplianceControlsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcComplianceControls",
  summary: "GET /api/admin-svc/compliance/controls",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcComplianceVendorRiskSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcComplianceVendorRisk",
  summary: "GET /api/admin-svc/compliance/vendor-risk",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcComplianceVulnerabilitiesSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcComplianceVulnerabilities",
  summary: "GET /api/admin-svc/compliance/vulnerabilities",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcComplianceEvidenceSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcComplianceEvidence",
  summary: "GET /api/admin-svc/compliance/evidence",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcComplianceEvidenceByDateSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcComplianceEvidenceByDate",
  summary: "GET /api/admin-svc/compliance/evidence/:date",
  params: {
    type: "object",
    required: ["date"],
    additionalProperties: true,
    properties: { date: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 404: errorResponse, 410: errorResponse },
} as const;

export const adminSvcComplianceEvidenceRunSchema = {
  tags: ["Admin"],
  operationId: "adminSvcComplianceEvidenceRun",
  summary: "POST /api/admin-svc/compliance/evidence/run",
  response: { 200: passthroughObject },
} as const;

export const adminHealthRootSchema = {
  tags: ["Admin"],
  operationId: "adminHealthRoot",
  summary: "GET /health",
  response: { 200: healthResponseSchema },
} as const;

export const getAdminSvcHealthSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcHealth",
  summary: "GET /api/admin-svc/health",
  response: { 200: healthResponseSchema },
} as const;

export const internalJobsByJobNameRunNowSchema = {
  tags: ["Admin"],
  operationId: "internalJobsByJobNameRunNow",
  summary: "POST /internal/jobs/:jobName/run-now",
  params: {
    type: "object",
    required: ["jobName"],
    additionalProperties: true,
    properties: { jobName: { type: "string" } },
  },
  // 503: AIVO_INTERNAL_SECRET is not configured — the route fails closed.
  response: { 200: passthroughObject, 401: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const getAdminSvcJobsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcJobs",
  summary: "GET /api/admin-svc/jobs",
  querystring: { type: "object", additionalProperties: true, properties: { tab: { type: "string" }, q: { type: "string" } } },
  response: { 200: passthroughObject, 422: passthroughObject },
} as const;

export const getAdminSvcJobsByJobNameRunsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcJobsByJobNameRuns",
  summary: "GET /api/admin-svc/jobs/:jobName/runs",
  params: {
    type: "object",
    required: ["jobName"],
    additionalProperties: true,
    properties: { jobName: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcJobsByJobNameRunsCsvSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcJobsByJobNameRunsCsv",
  summary: "GET /api/admin-svc/jobs/:jobName/runs.csv",
  params: {
    type: "object",
    required: ["jobName"],
    additionalProperties: true,
    properties: { jobName: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcJobsRunsCsvSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcJobsRunsCsv",
  summary: "GET /api/admin-svc/jobs/runs.csv",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const adminSvcJobsByJobNameRunNowSchema = {
  tags: ["Admin"],
  operationId: "adminSvcJobsByJobNameRunNow",
  summary: "POST /api/admin-svc/jobs/:jobName/run-now",
  params: {
    type: "object",
    required: ["jobName"],
    additionalProperties: true,
    properties: { jobName: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse, 502: errorResponse, 503: errorResponse },
} as const;

export const getAdminSvcJobsRunRequestsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcJobsRunRequests",
  summary: "GET /api/admin-svc/jobs/run-requests",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcJobsFreshnessSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcJobsFreshness",
  summary: "GET /api/admin-svc/jobs/freshness",
  response: { 200: passthroughObject },
} as const;

export const deleteAdminSvcJobsDiscoveryByJobNameSchema = {
  tags: ["Admin"],
  operationId: "deleteAdminSvcJobsDiscoveryByJobName",
  summary: "DELETE /api/admin-svc/jobs/discovery/:jobName",
  params: {
    type: "object",
    required: ["jobName"],
    additionalProperties: true,
    properties: { jobName: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

export const adminSvcLeadsSchema = {
  tags: ["Admin"],
  operationId: "adminSvcLeads",
  summary: "POST /api/admin-svc/leads",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const adminSvcNewsletterSchema = {
  tags: ["Admin"],
  operationId: "adminSvcNewsletter",
  summary: "POST /api/admin-svc/newsletter",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const adminSvcInternalModerationSchema = {
  tags: ["Admin"],
  operationId: "adminSvcInternalModeration",
  summary: "POST /api/admin-svc/internal/moderation",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const getAdminSvcModerationSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcModeration",
  summary: "GET /api/admin-svc/moderation",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcModerationByIdSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcModerationById",
  summary: "GET /api/admin-svc/moderation/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

export const patchAdminSvcModerationByIdSchema = {
  tags: ["Admin"],
  operationId: "patchAdminSvcModerationById",
  summary: "PATCH /api/admin-svc/moderation/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 404: errorResponse },
} as const;

export const getAdminSvcModerationStatsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcModerationStats",
  summary: "GET /api/admin-svc/moderation/stats",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcStatsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcStats",
  summary: "GET /api/admin-svc/stats",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcPlatformSystemHealthSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcPlatformSystemHealth",
  summary: "GET /api/admin-svc/platform/system-health",
  // 503 = every source read failed (DB-wide outage); partial failures still
  // return 200 with `degraded: true` and per-source `issues`.
  response: { 200: passthroughObject, 503: errorResponse },
} as const;

export const getAdminSvcPlatformUsageTrendsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcPlatformUsageTrends",
  summary: "GET /api/admin-svc/platform/usage-trends",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcPlatformAiActivitySchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcPlatformAiActivity",
  summary: "GET /api/admin-svc/platform/ai-activity",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcPlatformAiCostsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcPlatformAiCosts",
  summary: "GET /api/admin-svc/platform/ai-costs",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcUsersSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcUsers",
  summary: "GET /api/admin-svc/users",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcUsersExportSchema = {
  ...getAdminSvcUsersSchema,
  operationId: "getAdminSvcUsersExport",
  summary: "GET /api/admin-svc/users/export.csv",
} as const;

export const getAdminSvcUsersByIdSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcUsersById",
  summary: "GET /api/admin-svc/users/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcLearnersSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcLearners",
  summary: "GET /api/admin-svc/learners",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcLearnersExportSchema = {
  ...getAdminSvcLearnersSchema,
  operationId: "getAdminSvcLearnersExport",
  summary: "GET /api/admin-svc/learners/export.csv",
} as const;

export const getAdminSvcLearnersByIdSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcLearnersById",
  summary: "GET /api/admin-svc/learners/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcTenantsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcTenants",
  summary: "GET /api/admin-svc/tenants",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcTenantsExportSchema = {
  ...getAdminSvcTenantsSchema,
  operationId: "getAdminSvcTenantsExport",
  summary: "GET /api/admin-svc/tenants/export.csv",
} as const;

export const getAdminSvcTenantsByIdSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcTenantsById",
  summary: "GET /api/admin-svc/tenants/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcBillingAccountsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcBillingAccounts",
  summary: "GET /api/admin-svc/billing/accounts",
  response: { 200: passthroughObject },
} as const;

export const adminSvcAiPlaygroundSchema = {
  tags: ["Admin"],
  operationId: "adminSvcAiPlayground",
  summary: "POST /api/admin-svc/ai/playground",
  body: passthroughObject,
  response: { 200: passthroughObject, 502: errorResponse },
} as const;

export const getAdminSvcConfigSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcConfig",
  summary: "GET /api/admin-svc/config",
  response: { 200: passthroughObject },
} as const;

export const updateAdminSvcConfigSchema = {
  tags: ["Admin"],
  operationId: "updateAdminSvcConfig",
  summary: "PUT /api/admin-svc/config",
  body: passthroughObject,
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcConfigHistorySchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcConfigHistory",
  summary: "GET /api/admin-svc/config/history",
  response: { 200: passthroughObject },
} as const;

export const getAdminSvcScimTokensSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcScimTokens",
  summary: "GET /api/admin-svc/scim-tokens",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const adminSvcScimTokensSchema = {
  tags: ["Admin"],
  operationId: "adminSvcScimTokens",
  summary: "POST /api/admin-svc/scim-tokens",
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    403: errorResponse,
  },
} as const;

export const adminSvcScimTokensByIdRotateSchema = {
  tags: ["Admin"],
  operationId: "adminSvcScimTokensByIdRotate",
  summary: "POST /api/admin-svc/scim-tokens/:id/rotate",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    201: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const adminSvcScimTokensByIdRevokeSchema = {
  tags: ["Admin"],
  operationId: "adminSvcScimTokensByIdRevoke",
  summary: "POST /api/admin-svc/scim-tokens/:id/revoke",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const getAdminSvcScimUnmappedGroupsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcScimUnmappedGroups",
  summary: "GET /api/admin-svc/scim-unmapped-groups",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const adminSvcScimUnmappedGroupsByIdResolveSchema = {
  tags: ["Admin"],
  operationId: "adminSvcScimUnmappedGroupsByIdResolve",
  summary: "POST /api/admin-svc/scim-unmapped-groups/:id/resolve",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getAdminSvcScimActivitySchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcScimActivity",
  summary: "GET /api/admin-svc/scim-activity",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const getAdminSvcScimActivityRowsSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcScimActivityRows",
  summary: "GET /api/admin-svc/scim-activity/rows",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

// ── Platform-config domains (admin design doc 05 §C) ──────────────────────

export const getAdminSvcPlatformConfigSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcPlatformConfig",
  summary: "GET /api/admin-svc/platform-config",
  response: { 200: passthroughObject },
} as const;

const platformConfigDomainParams = {
  type: "object",
  required: ["domain"],
  additionalProperties: true,
  properties: { domain: { type: "string" } },
} as const;

export const adminSvcPlatformConfigValidateSchema = {
  tags: ["Admin"],
  operationId: "adminSvcPlatformConfigValidate",
  summary: "POST /api/admin-svc/platform-config/:domain/validate",
  params: platformConfigDomainParams,
  body: passthroughObject,
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

export const adminSvcPlatformConfigApplySchema = {
  tags: ["Admin"],
  operationId: "adminSvcPlatformConfigApply",
  summary: "POST /api/admin-svc/platform-config/:domain/apply",
  params: platformConfigDomainParams,
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    404: errorResponse,
    409: errorResponse,
    503: errorResponse,
  },
} as const;

export const adminSvcPlatformConfigRollbackSchema = {
  tags: ["Admin"],
  operationId: "adminSvcPlatformConfigRollback",
  summary: "POST /api/admin-svc/platform-config/:domain/rollback",
  params: platformConfigDomainParams,
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    404: errorResponse,
    409: errorResponse,
    503: errorResponse,
  },
} as const;

export const getAdminSvcSearchSchema = {
  tags: ["Admin"],
  operationId: "getAdminSvcSearch",
  summary: "GET /api/admin-svc/search",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

// ---------------------------------------------------------------------------
// Sprint 6: Learner Import schemas
// ---------------------------------------------------------------------------

const schoolIdParam = {
  type: "object",
  required: ["schoolId"],
  additionalProperties: true,
  properties: { schoolId: { type: "string" } },
} as const;

export const postAdminSchoolsLearnerImportValidateSchema = {
  tags: ["LearnerImport"],
  operationId: "postAdminSchoolsLearnerImportValidate",
  summary: "POST /admin/schools/:schoolId/learners/import/validate",
  params: schoolIdParam,
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse },
} as const;

export const postAdminSchoolsLearnerImportRunSchema = {
  tags: ["LearnerImport"],
  operationId: "postAdminSchoolsLearnerImportRun",
  summary: "POST /admin/schools/:schoolId/learners/import/run",
  params: schoolIdParam,
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse },
} as const;

export const getAdminSchoolsLearnerImportJobSchema = {
  tags: ["LearnerImport"],
  operationId: "getAdminSchoolsLearnerImportJob",
  summary: "GET /admin/schools/:schoolId/learners/import/:jobId",
  params: {
    type: "object",
    required: ["schoolId", "jobId"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, jobId: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const getAdminSchoolsLearnerImportTemplateSchema = {
  tags: ["LearnerImport"],
  operationId: "getAdminSchoolsLearnerImportTemplate",
  summary: "GET /admin/schools/:schoolId/learners/import/template",
  params: schoolIdParam,
  response: { 200: { type: "string" }, 401: errorResponse, 403: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// Sprint 6: Classroom schemas
// ---------------------------------------------------------------------------

export const getAdminSchoolsClassroomsSchema = {
  tags: ["Classrooms"],
  operationId: "getAdminSchoolsClassrooms",
  summary: "GET /admin/schools/:schoolId/classrooms",
  params: schoolIdParam,
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const postAdminSchoolsClassroomsSchema = {
  tags: ["Classrooms"],
  operationId: "postAdminSchoolsClassrooms",
  summary: "POST /admin/schools/:schoolId/classrooms",
  params: schoolIdParam,
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const getAdminSchoolsClassroomByIdSchema = {
  tags: ["Classrooms"],
  operationId: "getAdminSchoolsClassroomById",
  summary: "GET /admin/schools/:schoolId/classrooms/:id",
  params: {
    type: "object",
    required: ["schoolId", "id"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, id: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const patchAdminSchoolsClassroomByIdSchema = {
  tags: ["Classrooms"],
  operationId: "patchAdminSchoolsClassroomById",
  summary: "PATCH /admin/schools/:schoolId/classrooms/:id",
  params: {
    type: "object",
    required: ["schoolId", "id"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, id: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 409: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const deleteAdminSchoolsClassroomByIdSchema = {
  tags: ["Classrooms"],
  operationId: "deleteAdminSchoolsClassroomById",
  summary: "DELETE /admin/schools/:schoolId/classrooms/:id",
  params: {
    type: "object",
    required: ["schoolId", "id"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, id: { type: "string" } },
  },
  response: { 200: passthroughObject, 409: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const getAdminSchoolsClassroomRosterSchema = {
  tags: ["Classrooms"],
  operationId: "getAdminSchoolsClassroomRoster",
  summary: "GET /admin/schools/:schoolId/classrooms/:id/roster",
  params: {
    type: "object",
    required: ["schoolId", "id"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, id: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;
export const postAdminSchoolsClassroomRosterSchema = {
  tags: ["Classrooms"],
  operationId: "postAdminSchoolsClassroomRoster",
  summary: "POST /admin/schools/:schoolId/classrooms/:id/roster",
  params: {
    type: "object",
    required: ["schoolId", "id"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, id: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 409: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// Contract C-8: operation receipt schemas (admin-estate Prompt 4)
// ---------------------------------------------------------------------------

export const getAdminReceiptSchema = {
  tags: ["Receipts"],
  operationId: "getAdminReceipt",
  summary: "GET /admin/receipts/:operationId",
  params: {
    type: "object",
    required: ["operationId"],
    additionalProperties: true,
    properties: { operationId: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

export const listAdminReceiptsSchema = {
  tags: ["Receipts"],
  operationId: "listAdminReceipts",
  summary: "GET /admin/receipts",
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: {
      cursor: { type: "string" },
      limit: { type: "string" },
      status: { type: "string" },
      kind: { type: "string" },
      actorId: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      schoolId: { type: "string" },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const postAdminReceiptRetrySchema = {
  tags: ["Receipts"],
  operationId: "postAdminReceiptRetry",
  summary: "POST /admin/receipts/:operationId/retry",
  params: {
    type: "object",
    required: ["operationId"],
    additionalProperties: true,
    properties: { operationId: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// Sprint 6: Reports schemas
// ---------------------------------------------------------------------------

export const getAdminSchoolsReportsSchema = {
  tags: ["Reports"],
  operationId: "getAdminSchoolsReports",
  summary: "GET /admin/schools/:schoolId/reports",
  params: schoolIdParam,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const postAdminSchoolsReportRunSchema = {
  tags: ["Reports"],
  operationId: "postAdminSchoolsReportRun",
  summary: "POST /admin/schools/:schoolId/reports/:reportId/run",
  params: {
    type: "object",
    required: ["schoolId", "reportId"],
    additionalProperties: true,
    properties: { schoolId: { type: "string" }, reportId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  body: passthroughObject,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// Sprint 6: Notifications schemas
// ---------------------------------------------------------------------------

export const getAdminSchoolsNotificationsSchema = {
  tags: ["Notifications"],
  operationId: "getAdminSchoolsNotifications",
  summary: "GET /admin/schools/:schoolId/notifications",
  params: schoolIdParam,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const putAdminSchoolsNotificationsSchema = {
  tags: ["Notifications"],
  operationId: "putAdminSchoolsNotifications",
  summary: "PUT /admin/schools/:schoolId/notifications",
  params: schoolIdParam,
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// F3 — content sufficiency (product-success/f3@1). Error bodies on these
// routes use the programme envelope `{ error: { code, message, retryable,
// fields? } }`; the 401/403 bodies come from the shared capability guard and
// keep its string `error` shape.
// ---------------------------------------------------------------------------

const f3ErrorResponse = {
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
        fields: { type: "array", items: passthroughObject },
      },
    },
  },
} as const;

const f3IdParams = {
  type: "object",
  required: ["id"],
  additionalProperties: true,
  properties: { id: { type: "string" } },
} as const;

const f3ScenarioSchema = {
  type: "object",
  additionalProperties: true,
  properties: {
    learners: { type: "number" },
    sessionsPerWeek: { type: "number" },
    itemsPerSession: {
      type: "object",
      additionalProperties: true,
      properties: {
        teaching: { type: "number" },
        practice: { type: "number" },
        independent_check: { type: "number" },
        delayed_transfer_probe: { type: "number" },
      },
    },
    maxExposuresPerItem: { type: "number" },
    spacedRepetitionShare: { type: "number" },
    note: { type: "string" },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
} as const;

const f3ScopeFields = {
  name: { type: "string" },
  tenantId: { type: ["string", "null"] },
  targetSkills: {
    type: "array",
    items: {
      type: "object",
      additionalProperties: true,
      properties: {
        skillId: { type: "string" },
        subject: { type: "string" },
        gradeBand: { type: "string" },
      },
    },
  },
  prerequisiteBand: { type: ["string", "null"] },
  language: { type: "string" },
  responseModes: { type: "array", items: { type: "string" } },
  requiredAccommodations: { type: "array", items: { type: "string" } },
  scenario: f3ScenarioSchema,
} as const;

export const postContentSufficiencyScopeSchema = {
  tags: ["Content sufficiency"],
  operationId: "postContentSufficiencyScope",
  summary: "POST /api/admin-svc/platform/content-sufficiency/scopes",
  body: {
    type: "object",
    additionalProperties: true,
    properties: { scopeKey: { type: "string" }, ...f3ScopeFields },
  },
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: f3ErrorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const patchContentSufficiencyScopeSchema = {
  tags: ["Content sufficiency"],
  operationId: "patchContentSufficiencyScope",
  summary: "PATCH /api/admin-svc/platform/content-sufficiency/scopes/:id",
  params: f3IdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      expectedVersion: { type: "number" },
      status: { type: "string", enum: ["draft", "active", "archived"] },
      ...f3ScopeFields,
    },
  },
  response: {
    200: passthroughObject,
    400: f3ErrorResponse,
    401: errorResponse,
    403: errorResponse,
    404: f3ErrorResponse,
    409: f3ErrorResponse,
  },
} as const;

export const getContentSufficiencyScopeSchema = {
  tags: ["Content sufficiency"],
  operationId: "getContentSufficiencyScope",
  summary: "GET /api/admin-svc/platform/content-sufficiency/scopes/:id",
  params: f3IdParams,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: f3ErrorResponse },
} as const;

export const getContentSufficiencyScopesSchema = {
  tags: ["Content sufficiency"],
  operationId: "getContentSufficiencyScopes",
  summary: "GET /api/admin-svc/platform/content-sufficiency/scopes",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { tenantId: { type: "string" }, status: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const postContentSufficiencyForecastSchema = {
  tags: ["Content sufficiency"],
  operationId: "postContentSufficiencyForecast",
  summary: "POST /api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts",
  params: f3IdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: { scopeVersion: { type: "number" } },
  },
  response: {
    201: passthroughObject,
    400: f3ErrorResponse,
    401: errorResponse,
    403: errorResponse,
    404: f3ErrorResponse,
    409: f3ErrorResponse,
  },
} as const;

export const getContentSufficiencyForecastsSchema = {
  tags: ["Content sufficiency"],
  operationId: "getContentSufficiencyForecasts",
  summary: "GET /api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts",
  params: f3IdParams,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: f3ErrorResponse },
} as const;

export const getContentSufficiencyForecastSchema = {
  tags: ["Content sufficiency"],
  operationId: "getContentSufficiencyForecast",
  summary: "GET /api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts/:forecastId",
  params: {
    type: "object",
    required: ["id", "forecastId"],
    additionalProperties: true,
    properties: { id: { type: "string" }, forecastId: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: f3ErrorResponse },
} as const;

export const getContentSufficiencyTasksSchema = {
  tags: ["Content sufficiency"],
  operationId: "getContentSufficiencyTasks",
  summary: "GET /api/admin-svc/platform/content-sufficiency/tasks",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { scopeId: { type: "string" }, reviewState: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: f3ErrorResponse, 401: errorResponse, 403: errorResponse },
} as const;

export const postContentSufficiencyTaskReviewSchema = {
  tags: ["Content sufficiency"],
  operationId: "postContentSufficiencyTaskReview",
  summary: "POST /api/admin-svc/platform/content-sufficiency/tasks/:id/review",
  params: f3IdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      reviewState: {
        type: "string",
        enum: ["in_review", "approved", "rejected", "fulfilled", "routed_alternative", "unavailable"],
      },
      ownerId: { type: ["string", "null"] },
      approvedSupply: { type: ["number", "null"] },
      expectedConfidence: { type: ["number", "null"] },
      alternative: { type: ["object", "null"], additionalProperties: true },
      note: { type: "string" },
    },
  },
  response: {
    200: passthroughObject,
    400: f3ErrorResponse,
    401: errorResponse,
    403: errorResponse,
    404: f3ErrorResponse,
    409: f3ErrorResponse,
  },
} as const;

// ── F7 — school deployments (product-success/f7@1) ──────────────────────

const f7Responses = {
  200: passthroughObject,
  400: f3ErrorResponse,
  401: errorResponse,
  403: errorResponse,
  404: f3ErrorResponse,
  409: f3ErrorResponse,
} as const;

const f7DeploymentFields = {
  schoolId: { type: ["string", "null"] },
  enterpriseContractId: { type: ["string", "null"] },
  subscriptionId: { type: ["string", "null"] },
  schoolContact: {
    type: "object",
    additionalProperties: true,
    properties: { name: { type: "string" }, email: { type: "string" }, role: { type: "string" } },
  },
  aivoOwnerUserId: { type: "string" },
  aivoOwnerRole: { type: "string" },
  launchScope: { type: "object", additionalProperties: true },
  objectives: { type: "array", items: { type: "object", additionalProperties: true } },
  milestonePlan: { type: "object", additionalProperties: true },
  reviewSchedule: { type: "array", items: { type: "object", additionalProperties: true } },
} as const;

export const postDeploymentSchema = {
  tags: ["School deployments"],
  operationId: "postSchoolDeployment",
  summary: "POST /api/admin-svc/platform/deployments",
  body: { type: "object", additionalProperties: true, properties: { tenantId: { type: "string" }, ...f7DeploymentFields } },
  response: { ...f7Responses, 201: passthroughObject },
} as const;

export const getDeploymentsSchema = {
  tags: ["School deployments"],
  operationId: "getSchoolDeployments",
  summary: "GET /api/admin-svc/platform/deployments",
  querystring: { type: "object", additionalProperties: true, properties: { tenantId: { type: "string" }, status: { type: "string" } } },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const deploymentHistorySchema = {
  tags: ["School deployments"],
  operationId: "getSchoolDeploymentHistory",
  summary: "GET /api/admin-svc/platform/deployments/:id/history",
  params: f3IdParams,
  response: f7Responses,
} as const;

export const deploymentDeviceSignalSchema = {
  tags: ["School deployments"],
  operationId: "getSchoolDeploymentDeviceSignal",
  summary: "GET /api/admin-svc/platform/deployments/:id/device-signal",
  params: f3IdParams,
  response: f7Responses,
} as const;

export const deploymentIdSchema = {
  tags: ["School deployments"],
  operationId: "getSchoolDeployment",
  summary: "GET /api/admin-svc/platform/deployments/:id",
  params: f3IdParams,
  response: f7Responses,
} as const;

export const patchDeploymentSchema = {
  tags: ["School deployments"],
  operationId: "patchSchoolDeployment",
  summary: "PATCH /api/admin-svc/platform/deployments/:id",
  params: f3IdParams,
  body: { type: "object", additionalProperties: true, properties: { expectedVersion: { type: "number" }, status: { type: "string" }, ...f7DeploymentFields } },
  response: f7Responses,
} as const;

export const deploymentMilestoneSchema = {
  tags: ["School deployments"],
  operationId: "postSchoolDeploymentMilestone",
  summary: "POST /api/admin-svc/platform/deployments/:id/milestones/:key/{attest|block|unblock}",
  params: { type: "object", required: ["id", "key"], additionalProperties: true, properties: { id: { type: "string" }, key: { type: "string" } } },
  body: {
    type: "object",
    additionalProperties: true,
    properties: { expectedVersion: { type: "number" }, evidenceRefs: { type: "array", items: { type: "string" } }, note: { type: "string" }, blocker: { type: "string" } },
  },
  response: f7Responses,
} as const;

export const postDeploymentTaskSchema = {
  tags: ["School deployments"],
  operationId: "postSchoolDeploymentTask",
  summary: "POST /api/admin-svc/platform/deployments/:id/tasks",
  params: f3IdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      kind: { type: "string" },
      title: { type: "string" },
      ownerUserId: { type: ["string", "null"] },
      ownerRole: { type: ["string", "null"] },
      dueAt: { type: ["string", "null"] },
      evidence: { type: "object", additionalProperties: true },
    },
  },
  response: { ...f7Responses, 201: passthroughObject },
} as const;

export const deploymentTaskIdSchema = {
  tags: ["School deployments"],
  operationId: "patchSchoolDeploymentTask",
  summary: "PATCH /api/admin-svc/platform/deployments/:id/tasks/:taskId",
  params: { type: "object", required: ["id", "taskId"], additionalProperties: true, properties: { id: { type: "string" }, taskId: { type: "string" } } },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      status: { type: "string", enum: ["open", "in_progress", "done", "dismissed"] },
      evidence: { type: "object", additionalProperties: true },
      note: { type: "string" },
      ownerUserId: { type: ["string", "null"] },
      dueAt: { type: ["string", "null"] },
    },
  },
  response: f7Responses,
} as const;

export const postDeploymentReviewPreviewSchema = {
  tags: ["School deployments"],
  operationId: "postSchoolDeploymentReviewPreview",
  summary: "POST /api/admin-svc/platform/deployments/:id/reviews/preview",
  params: f3IdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      outcome: { type: "string", enum: ["expand", "revise", "extend", "pause", "end"] },
      proposedEntitlement: { type: "object", additionalProperties: true },
    },
  },
  response: { ...f7Responses, 502: f3ErrorResponse },
} as const;

export const postDeploymentReviewSchema = {
  tags: ["School deployments"],
  operationId: "postSchoolDeploymentReview",
  summary: "POST /api/admin-svc/platform/deployments/:id/reviews",
  params: f3IdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      reviewId: { type: "string" },
      expectedVersion: { type: "number" },
      kind: { type: "string", enum: ["midpoint", "final", "renewal"] },
      outcome: { type: "string", enum: ["expand", "revise", "extend", "pause", "end"] },
      reasons: { type: "array", items: { type: "string" } },
      evidence: { type: "object", additionalProperties: true },
      entitlementPreviewDigest: { type: ["string", "null"] },
      execute: { type: "boolean" },
      proposedEntitlement: { type: "object", additionalProperties: true },
    },
  },
  response: { ...f7Responses, 201: passthroughObject },
} as const;
