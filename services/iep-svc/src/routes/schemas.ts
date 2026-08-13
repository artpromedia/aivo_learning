/**
 * Per-route Fastify JSON Schema definitions for iep-svc.
 *
 * Every route registers a schema const with an `operationId` + `summary`
 * here (assessment-svc `routes/schemas.ts` convention) — this file is the
 * inventory that drives generated OpenAPI + parity checks. Response bodies
 * are passthrough objects (`additionalProperties: true`): handlers return
 * drizzle row shapes and assembled aggregates that vary per route: request
 * BODIES are fully specified because those are the actual wire contract
 * this service enforces on writers of the legal record.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" }, code: { type: "string" } },
} as const;

const passthroughObject = { type: "object", additionalProperties: true } as const;
const passthroughArray = { type: "array", items: passthroughObject } as const;

const uuidString = { type: "string", minLength: 1 } as const;
const isoDate = { type: "string" } as const;
const isoDateTime = { type: "string" } as const;

const evidenceRef = {
  type: "object",
  required: ["evidenceId", "kind"],
  additionalProperties: false,
  properties: {
    evidenceId: uuidString,
    kind: { type: "string" },
    anchor: { type: "string" },
  },
} as const;

const skillRef = {
  type: "object",
  required: ["skillGraphId", "skillId"],
  additionalProperties: false,
  properties: { skillGraphId: { type: "string" }, skillId: { type: "string" } },
} as const;

const standardRef = {
  type: "object",
  required: ["framework", "code"],
  additionalProperties: false,
  properties: { framework: { type: "string" }, code: { type: "string" }, description: { type: "string" } },
} as const;

const effectivePeriod = {
  type: "object",
  required: ["start"],
  additionalProperties: false,
  properties: { start: isoDate, end: isoDate },
} as const;

/* -------------------------------- Health --------------------------------- */

const healthResponse = {
  type: "object",
  required: ["status", "service", "timestamp"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
  },
} as const;

export const iepHealthSchema = {
  tags: ["Health"],
  operationId: "iepHealth",
  summary: "Liveness probe",
  response: { 200: healthResponse },
} as const;

export const iepReadinessSchema = {
  tags: ["Health"],
  operationId: "iepReadiness",
  summary: "Readiness probe — includes sped_outbox backlog",
  response: { 200: passthroughObject, 503: passthroughObject },
} as const;

/* -------------------------------- Plans ----------------------------------- */

export const createIepPlanSchema = {
  tags: ["Plans"],
  operationId: "createIepPlan",
  summary: "Create an IEP plan head for a learner (evidence_collecting)",
  security: [{ bearerAuth: [] }],
  body: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: false,
    properties: {
      learnerId: uuidString,
      effectivePeriod,
      annualReviewDue: isoDate,
      reevaluationDue: isoDate,
      compliancePackVersionId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 409: errorResponse },
} as const;

export const listLearnerIepPlansSchema = {
  tags: ["Plans"],
  operationId: "listLearnerIepPlans",
  summary: "List IEP plans for a learner",
  security: [{ bearerAuth: [] }],
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: uuidString },
  },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepPlanSchema = {
  tags: ["Plans"],
  operationId: "getIepPlan",
  summary: "Get one IEP plan by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const transitionIepPlanSchema = {
  tags: ["Plans"],
  operationId: "transitionIepPlan",
  summary: "Move a plan's lifecycle state (ADR 0010 whitelist)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["toState", "reason"],
    additionalProperties: false,
    properties: {
      toState: { type: "string" },
      reason: { type: "string", minLength: 1 },
      expectedFromState: { type: "string" },
      versionId: uuidString,
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* ------------------------------- Versions ---------------------------------- */

const versionReasonEnum = {
  type: "string",
  enum: ["initial", "annual_review", "reevaluation", "amendment", "correction", "migration"],
} as const;

export const createIepVersionSchema = {
  tags: ["Versions"],
  operationId: "createIepVersion",
  summary: "Create the next immutable draft version on a plan",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["reason"],
    additionalProperties: false,
    properties: {
      reason: versionReasonEnum,
      effectivePeriod,
      amendmentOfVersionId: uuidString,
      evidenceSnapshotId: uuidString,
      evidenceSnapshotHash: { type: "string" },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepVersionSchema = {
  tags: ["Versions"],
  operationId: "getIepVersion",
  summary: "Get one immutable IEP version by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepPlanVersionsSchema = {
  tags: ["Versions"],
  operationId: "listIepPlanVersions",
  summary: "List every version on a plan, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const activateIepPlanSchema = {
  tags: ["Versions"],
  operationId: "activateIepPlan",
  summary: "Activation gate: evaluate + (if passing) activate the plan's latest version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: { meetingId: uuidString, dryRun: { type: "boolean" } },
  },
  response: {
    200: {
      type: "object",
      required: ["canActivate", "checks"],
      additionalProperties: true,
      properties: {
        canActivate: { type: "boolean" },
        checks: passthroughArray,
        plan: passthroughObject,
        version: passthroughObject,
      },
    },
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

/* --------------------------------- Goals ------------------------------------ */

export const createIepGoalSchema = {
  tags: ["Goals"],
  operationId: "createIepGoal",
  summary: "Create a goal on a DRAFT version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["statement", "domain", "baselineStatement", "targetStatement"],
    additionalProperties: false,
    properties: {
      statement: { type: "string", minLength: 1 },
      domain: { type: "string", minLength: 1 },
      standardRefs: { type: "array", items: standardRef },
      skillRefs: { type: "array", items: skillRef },
      baselineStatement: { type: "string", minLength: 1 },
      targetStatement: { type: "string", minLength: 1 },
      objectivesRequired: { type: "boolean" },
      evidence: { type: "array", items: evidenceRef },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionGoalsSchema = {
  tags: ["Goals"],
  operationId: "listIepVersionGoals",
  summary: "List goals on a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepGoalSchema = {
  tags: ["Goals"],
  operationId: "getIepGoal",
  summary: "Get one goal by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepGoalSchema = {
  tags: ["Goals"],
  operationId: "updateIepGoal",
  summary: "Update a goal — only while its version is DRAFT",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      statement: { type: "string", minLength: 1 },
      domain: { type: "string", minLength: 1 },
      standardRefs: { type: "array", items: standardRef },
      skillRefs: { type: "array", items: skillRef },
      baselineStatement: { type: "string", minLength: 1 },
      targetStatement: { type: "string", minLength: 1 },
      objectivesRequired: { type: "boolean" },
      evidence: { type: "array", items: evidenceRef },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const createIepObjectiveSchema = {
  tags: ["Goals"],
  operationId: "createIepObjective",
  summary: "Create a benchmark/short-term objective under a goal",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  body: {
    type: "object",
    required: ["statement", "sequence", "criterion"],
    additionalProperties: false,
    properties: {
      statement: { type: "string", minLength: 1 },
      sequence: { type: "integer", minimum: 0 },
      criterion: { type: "string", minLength: 1 },
      targetDate: isoDate,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepGoalObjectivesSchema = {
  tags: ["Goals"],
  operationId: "listIepGoalObjectives",
  summary: "List objectives under a goal, in sequence",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const createIepMeasurementPlanSchema = {
  tags: ["Goals"],
  operationId: "createIepMeasurementPlan",
  summary: "Create/supersede the team-approved measurement plan for a goal",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  body: {
    type: "object",
    required: [
      "instrument",
      "metricType",
      "unit",
      "direction",
      "baseline",
      "target",
      "decisionRule",
      "cadence",
      "responsibleCollector",
      "minimumObservations",
      "channels",
      "effectivePeriod",
    ],
    additionalProperties: false,
    properties: {
      objectiveId: uuidString,
      skillRefs: { type: "array", items: skillRef },
      standardRefs: { type: "array", items: standardRef },
      instrument: { type: "string", minLength: 1 },
      metricType: { type: "string" },
      unit: { type: "string", minLength: 1 },
      direction: { type: "string", enum: ["increase", "decrease", "maintain"] },
      baseline: {
        type: "object",
        required: ["value", "asOf"],
        additionalProperties: false,
        properties: { value: { type: "number" }, asOf: isoDate, note: { type: "string" } },
      },
      target: {
        type: "object",
        required: ["value", "by"],
        additionalProperties: false,
        properties: { value: { type: "number" }, by: isoDate, note: { type: "string" } },
      },
      expectedTrajectory: {
        type: "array",
        items: {
          type: "object",
          required: ["at", "value"],
          additionalProperties: false,
          properties: { at: isoDate, value: { type: "number" } },
        },
      },
      decisionRule: {
        type: "object",
        required: ["kind", "params"],
        additionalProperties: false,
        properties: { kind: { type: "string", minLength: 1 }, params: passthroughObject },
      },
      cadence: {
        type: "object",
        required: ["period", "perPeriod"],
        additionalProperties: false,
        properties: {
          period: { type: "string", enum: ["daily", "weekly", "biweekly", "monthly", "quarterly"] },
          perPeriod: { type: "integer", minimum: 1 },
        },
      },
      settings: { type: "array", items: { type: "string" } },
      responsibleCollector: {
        type: "object",
        required: ["role"],
        additionalProperties: false,
        properties: { personId: uuidString, role: { type: "string", minLength: 1 } },
      },
      minimumObservations: { type: "integer", minimum: 1 },
      channels: { type: "array", items: { type: "string", enum: ["independent", "supported"] }, minItems: 1 },
      generalizationSettings: { type: "array", items: { type: "string" } },
      maintenanceIntervalDays: { type: "integer", minimum: 1 },
      dataQualityRules: { type: "array", items: { type: "string" } },
      approvedByTeamAt: isoDateTime,
      effectivePeriod,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepGoalMeasurementPlansSchema = {
  tags: ["Goals"],
  operationId: "listIepGoalMeasurementPlans",
  summary: "List measurement-plan versions for a goal, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

/* ----------------------------- Observations ---------------------------------- */

export const createIepObservationSchema = {
  tags: ["Observations"],
  operationId: "createIepObservation",
  summary: "Ingest one goal observation (idempotent on tenant + sourceEventId)",
  security: [{ bearerAuth: [] }],
  body: {
    type: "object",
    required: ["learnerId", "sourceKind", "instrument", "observerRole", "setting", "channel", "value", "quality", "observedAt", "sourceEventId"],
    additionalProperties: false,
    properties: {
      learnerId: uuidString,
      planId: uuidString,
      versionId: uuidString,
      goalId: uuidString,
      objectiveId: uuidString,
      skillRefs: { type: "array", items: skillRef },
      sourceKind: {
        type: "string",
        enum: ["probe", "teacher_entry", "provider_entry", "tutor_session", "mastery_evidence", "cbm", "work_sample", "external_assessment"],
      },
      instrument: { type: "string", minLength: 1 },
      observerId: uuidString,
      observerRole: { type: "string", minLength: 1 },
      setting: { type: "string", minLength: 1 },
      channel: { type: "string", enum: ["independent", "supported"] },
      supportDetail: { type: "string" },
      accessBarriers: { type: "array", items: { type: "string" } },
      value: {
        type: "object",
        required: ["raw"],
        additionalProperties: false,
        properties: { raw: { type: "number" }, numerator: { type: "number" }, denominator: { type: "number" } },
      },
      normalizedValue: { type: "number" },
      quality: { type: "string", enum: ["high", "medium", "low"] },
      observedAt: isoDateTime,
      evidenceArtifact: evidenceRef,
      sourceEventId: { type: "string", minLength: 1 },
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const listIepGoalObservationsSchema = {
  tags: ["Observations"],
  operationId: "listIepGoalObservations",
  summary: "List observations linked to a goal",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { includeExcluded: { type: "boolean" } },
  },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const excludeIepObservationSchema = {
  tags: ["Observations"],
  operationId: "excludeIepObservation",
  summary: "Exclude an observation from progress computation (reason kept, row preserved)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["reason"],
    additionalProperties: false,
    properties: { reason: { type: "string", minLength: 1 } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const correctIepObservationSchema = {
  tags: ["Observations"],
  operationId: "correctIepObservation",
  summary: "Create a corrected observation row (original preserved, correction_of_id set)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["reason", "value"],
    additionalProperties: false,
    properties: {
      reason: { type: "string", minLength: 1 },
      value: {
        type: "object",
        required: ["raw"],
        additionalProperties: false,
        properties: { raw: { type: "number" }, numerator: { type: "number" }, denominator: { type: "number" } },
      },
      normalizedValue: { type: "number" },
      quality: { type: "string", enum: ["high", "medium", "low"] },
      observedAt: isoDateTime,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

/* ------------------------------- Progress ------------------------------------- */

export const getIepGoalProgressSchema = {
  tags: ["Progress"],
  operationId: "getIepGoalProgress",
  summary: "Compute (and persist a snapshot of) one goal's measurement-grade progress",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["goalId"], additionalProperties: true, properties: { goalId: uuidString } },
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { asOf: isoDateTime },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const createIepProgressReportSchema = {
  tags: ["Progress"],
  operationId: "createIepProgressReport",
  summary: "Assemble an immutable progress report from current snapshots",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["reportingPeriod", "goals"],
    additionalProperties: false,
    properties: {
      reportingPeriod: {
        type: "object",
        required: ["start", "end", "label"],
        additionalProperties: false,
        properties: { start: isoDate, end: isoDate, label: { type: "string", minLength: 1 } },
      },
      // Wave 1 carries no AI narrative drafting — `narrative` is always
      // team-authored text supplied by the caller (narrativeProvenance is
      // hard-coded "team" server-side; see routes/progress.ts).
      goals: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["goalId", "narrative"],
          additionalProperties: false,
          properties: { goalId: uuidString, narrative: { type: "string", minLength: 1 } },
        },
      },
      language: { type: "string" },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepProgressReportsSchema = {
  tags: ["Progress"],
  operationId: "listIepProgressReports",
  summary: "List progress reports for a plan, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepProgressReportSchema = {
  tags: ["Progress"],
  operationId: "getIepProgressReport",
  summary: "Get one progress report by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const releaseIepProgressReportSchema = {
  tags: ["Progress"],
  operationId: "releaseIepProgressReport",
  summary: "Release a progress report to the family (authorized human act)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: { deliveryMethod: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* ----------------------------- Internal ingestion ------------------------------ */

export const ingestIepInternalEventSchema = {
  tags: ["Internal"],
  operationId: "ingestIepInternalEvent",
  summary: "Internal evidence-event ingestion (x-service-token) — see workers/consumers.ts for the supported event types",
  body: {
    type: "object",
    required: ["eventType", "idempotencyKey", "payload"],
    additionalProperties: true,
    properties: {
      eventType: { type: "string" },
      tenantId: { type: "string" },
      learnerId: { type: "string" },
      idempotencyKey: { type: "string" },
      payload: passthroughObject,
    },
  },
  response: { 200: passthroughObject, 401: errorResponse, 400: errorResponse },
} as const;
