import { PLAN_TYPES } from "@aivo/iep-contracts";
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
  required: ["status", "service", "sha", "timestamp"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    sha: { type: "string", nullable: true },
    timestamp: { type: "string", format: "date-time" },
  },
} as const;

export const iepHealthSchema = {
  tags: ["Health"],
  operationId: "iepHealth",
  summary: "Liveness probe",
  response: { 200: healthResponse },
} as const;

// Two path aliases for the SAME liveness handler. Every OpenAPI operationId
// must be unique across the whole document (a repeated id is otherwise a
// valid Fastify route registration but breaks any generated client that
// keys operations by id — openapi-typescript emits one `operations` map
// keyed on operationId, so three routes sharing "iepHealth" collided as a
// duplicate TS identifier the moment packages/api-client started compiling
// the generated output). Same response shape, distinct id per path.
export const iepHealthRootSchema = {
  tags: ["Health"],
  operationId: "iepHealthRoot",
  summary: "Liveness probe (bare /health alias)",
  response: { 200: healthResponse },
} as const;

export const iepHealthZSchema = {
  tags: ["Health"],
  operationId: "iepHealthZ",
  summary: "Liveness probe (/healthz alias)",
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
      planType: { type: "string", enum: [...PLAN_TYPES] },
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

export const recordIepRightsTransferSchema = {
  tags: ["Plans"],
  operationId: "recordIepRightsTransfer",
  summary: "Record IDEA rights transfer at the age of majority (34 C.F.R. §300.520) — moves consent-decision authority to the eligible student",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["noticeId"],
    additionalProperties: false,
    properties: { noticeId: uuidString },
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
    properties: {
      meetingId: uuidString,
      dryRun: { type: "boolean" },
      /** The exact draft the caller reviewed; a different current draft is a 409, never an activation. */
      expectedVersionId: uuidString,
      expectedContentHash: { type: "string", minLength: 1, maxLength: 128 },
    },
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
      expectedVersion: { anyOf: [{ type: "string" }, { type: "number" }] },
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
      standardRefs: { type: "array", items: standardRef },
      skillRefs: { type: "array", items: skillRef },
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
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse, 409: errorResponse, 422: errorResponse },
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
      /** A retried request with the same key returns the correction its first attempt created. */
      idempotencyKey: { type: "string", minLength: 1, maxLength: 120 },
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const assignIepObservationGoalSchema = {
  tags: ["Observations"],
  operationId: "assignIepObservationGoal",
  summary: "Human link-assignment: bind an unlinked observation to a goal (goal must have an active measurement plan)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["goalId"],
    additionalProperties: false,
    properties: { goalId: uuidString, objectiveId: uuidString },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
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

/* ================================ Wave 2 ================================= */

/* -------------------------------- Meetings -------------------------------- */

const meetingLocation = {
  type: "object",
  required: ["kind", "detail"],
  additionalProperties: false,
  properties: { kind: { type: "string", enum: ["physical", "virtual", "hybrid"] }, detail: { type: "string" } },
} as const;

const meetingInterpreter = {
  type: "object",
  required: ["language", "status"],
  additionalProperties: false,
  properties: {
    language: { type: "string" },
    status: { type: "string", enum: ["not_required", "requested", "booked", "confirmed"] },
  },
} as const;

const meetingAgendaItem = {
  type: "object",
  required: ["item", "decisionNeeded"],
  additionalProperties: false,
  properties: { item: { type: "string", minLength: 1 }, decisionNeeded: { type: "boolean" } },
} as const;

export const createIepMeetingSchema = {
  tags: ["Meetings"],
  operationId: "createIepMeeting",
  summary: "Schedule a new IEP team meeting on a plan",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["meetingType", "purpose", "timezone"],
    additionalProperties: false,
    properties: {
      meetingType: { type: "string" },
      purpose: { type: "string", minLength: 1 },
      proposedTimes: { type: "array", items: isoDateTime },
      timezone: { type: "string", minLength: 1 },
      location: meetingLocation,
      requiredRoles: { type: "array", items: { type: "string" } },
      interpreter: meetingInterpreter,
      parentLanguage: { type: "string" },
      communicationMode: { type: "string" },
      agenda: { type: "array", items: meetingAgendaItem },
      documentIds: { type: "array", items: uuidString },
      /** Binds an amendment meeting to the ONE recommendation it is held for (F11). */
      linkedRecommendationId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepPlanMeetingsSchema = {
  tags: ["Meetings"],
  operationId: "listIepPlanMeetings",
  summary: "List meetings on a plan, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepMeetingSchema = {
  tags: ["Meetings"],
  operationId: "getIepMeeting",
  summary: "Get one meeting by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepMeetingSchema = {
  tags: ["Meetings"],
  operationId: "updateIepMeeting",
  summary: "Update scheduling/status/notes on a meeting (agree a time, cancel, reschedule, hold)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      agreedTime: isoDateTime,
      location: meetingLocation,
      interpreter: meetingInterpreter,
      parentLanguage: { type: "string" },
      communicationMode: { type: "string" },
      agenda: { type: "array", items: meetingAgendaItem },
      documentIds: { type: "array", items: uuidString },
      notes: { type: "string" },
      unresolvedIssues: { type: "array", items: { type: "string" } },
      recordingPolicy: { type: "string" },
      status: { type: "string", enum: ["proposed", "scheduled", "held", "cancelled", "rescheduled"] },
      /** Retro-link a meeting to the ONE recommendation it was held for (F11). */
      linkedRecommendationId: uuidString,
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const addIepMeetingParticipantSchema = {
  tags: ["Meetings"],
  operationId: "addIepMeetingParticipant",
  summary: "Invite/add one participant to a meeting",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["displayRole"],
    additionalProperties: false,
    properties: {
      personId: uuidString,
      displayRole: { type: "string", minLength: 1 },
      required: { type: "boolean" },
      attendance: { type: "string", enum: ["invited", "confirmed", "declined", "attended", "absent", "excused"] },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepMeetingParticipantSchema = {
  tags: ["Meetings"],
  operationId: "updateIepMeetingParticipantAttendance",
  summary: "Update a participant's attendance / written-input receipt",
  security: [{ bearerAuth: [] }],
  params: {
    type: "object",
    required: ["meetingId", "participantId"],
    additionalProperties: true,
    properties: { meetingId: uuidString, participantId: uuidString },
  },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      attendance: { type: "string", enum: ["invited", "confirmed", "declined", "attended", "absent", "excused"] },
      writtenInputDocumentId: uuidString,
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const requestIepExcusalSchema = {
  tags: ["Meetings"],
  operationId: "requestIepExcusal",
  summary: "Request excusal of a required team member (never the parent seat)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["meetingId"], additionalProperties: true, properties: { meetingId: uuidString } },
  body: {
    type: "object",
    required: ["participantId", "role", "areaDiscussed"],
    additionalProperties: false,
    properties: {
      participantId: uuidString,
      role: { type: "string", minLength: 1 },
      areaDiscussed: { type: "boolean" },
      writtenInputDocumentId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const decideIepExcusalSchema = {
  tags: ["Meetings"],
  operationId: "decideIepExcusal",
  summary: "Decide an excusal request (parent_agreed requires written agreement; never for the parent seat)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["state"],
    additionalProperties: false,
    properties: {
      state: { type: "string", enum: ["parent_agreed", "denied", "withdrawn"] },
      parentAgreementDocumentId: uuidString,
      parentConsentId: uuidString,
      writtenInputDocumentId: uuidString,
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const recordParentParticipationAttemptSchema = {
  tags: ["Meetings"],
  operationId: "recordParentParticipationAttempt",
  summary: "Document an attempt to secure parent participation",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  body: {
    type: "object",
    required: ["method", "attemptedAt", "outcome"],
    additionalProperties: false,
    properties: {
      meetingId: uuidString,
      method: { type: "string", enum: ["phone", "email", "mail", "in_app", "home_visit", "other"] },
      attemptedAt: isoDateTime,
      outcome: { type: "string", enum: ["reached", "no_answer", "declined", "rescheduled", "message_left"] },
      detail: { type: "string" },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const recordIepMeetingDecisionSchema = {
  tags: ["Meetings"],
  operationId: "recordIepMeetingDecision",
  summary: "Record a human team decision made at a meeting (never a service/agent actor)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["subject", "decision"],
    additionalProperties: false,
    properties: { subject: { type: "string", minLength: 1 }, decision: { type: "string", minLength: 1 } },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepMeetingReadinessSchema = {
  tags: ["Meetings"],
  operationId: "getIepMeetingReadiness",
  summary: "Evaluate required-role readiness for a meeting against the active compliance pack",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: {
    200: {
      type: "object",
      required: ["meetingId", "meetingType", "ready", "checks"],
      additionalProperties: true,
      properties: { meetingId: uuidString, meetingType: { type: "string" }, ready: { type: "boolean" }, checks: passthroughArray },
    },
    403: errorResponse,
    404: errorResponse,
  },
} as const;

/* -------------------------------- Notices ---------------------------------- */

export const createIepNoticeSchema = {
  tags: ["Notices"],
  operationId: "createIepNotice",
  summary: "Create a typed notice head (meeting notice, PWN carrier, procedural safeguards, …)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  body: {
    type: "object",
    required: ["noticeType"],
    additionalProperties: false,
    properties: {
      noticeType: {
        type: "string",
        enum: ["meeting_notice", "prior_written_notice", "procedural_safeguards", "age_of_majority", "progress_report_delivery", "records_delivery"],
      },
      planId: uuidString,
      meetingId: uuidString,
      language: { type: "string" },
      translation: { type: "string", enum: ["not_required", "pending", "machine_translated", "human_reviewed", "not_feasible"] },
      translationNotFeasibleReason: { type: "string", minLength: 1, maxLength: 2000 },
      linkedRecommendationId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const setIepParentNoticeLanguageSchema = {
  tags: ["Notices"],
  operationId: "setIepParentNoticeLanguage",
  summary: "Record (or clear) the language the parent receives notices in for this plan (34 CFR 300.503(c))",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["language"],
    additionalProperties: false,
    properties: { language: { type: ["string", "null"], minLength: 2, maxLength: 30, pattern: "^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepLearnerNoticesSchema = {
  tags: ["Notices"],
  operationId: "listIepLearnerNotices",
  summary: "List notices for a learner, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepNoticeSchema = {
  tags: ["Notices"],
  operationId: "getIepNotice",
  summary: "Get one notice by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

const pwnOptionConsidered = {
  type: "object",
  required: ["option", "rejectedReason"],
  additionalProperties: false,
  properties: { option: { type: "string", minLength: 1 }, rejectedReason: { type: "string", minLength: 1 } },
} as const;

const pwnFields = {
  planId: uuidString,
  linkedVersionId: uuidString,
  linkedRecommendationId: uuidString,
  actionKind: { type: "string", enum: ["proposed", "refused"] },
  actionDescription: { type: "string" },
  explanation: { type: "string" },
  evidenceReliedUpon: { type: "array", items: evidenceRef },
  proceduralSafeguardsStatement: { type: "string" },
  assistanceResources: { type: "array", items: { type: "string" } },
  optionsConsidered: { type: "array", items: pwnOptionConsidered },
  otherRelevantFactors: { type: "string" },
  effectiveDate: isoDate,
  issuingAgency: { type: "string" },
  language: { type: "string" },
} as const;

export const createIepPwnSchema = {
  tags: ["Notices"],
  operationId: "createIepPwn",
  summary: "Create the typed PWN detail row under a prior_written_notice notice",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["noticeId"], additionalProperties: true, properties: { noticeId: uuidString } },
  body: {
    type: "object",
    required: ["actionKind", "actionDescription", "explanation", "issuingAgency"],
    additionalProperties: false,
    properties: pwnFields,
  },
  /** 200 = a PWN already exists for this notice (returned, never duplicated). */
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepMeetingParticipantsSchema = {
  tags: ["Meetings"],
  operationId: "listIepMeetingParticipants",
  summary: "List a meeting's participants",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepMeetingExcusalsSchema = {
  tags: ["Meetings"],
  operationId: "listIepMeetingExcusals",
  summary: "List a meeting's excusal requests",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepPwnByNoticeSchema = {
  tags: ["Notices"],
  operationId: "getIepPwnByNotice",
  summary: "Get the PWN attached to a notice, if one exists",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["noticeId"], additionalProperties: true, properties: { noticeId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepPwnSchema = {
  tags: ["Notices"],
  operationId: "getIepPwn",
  summary: "Get one PWN by id",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepPwnSchema = {
  tags: ["Notices"],
  operationId: "updateIepPwn",
  summary: "Update PWN typed fields — only before the carrying notice is issued",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: { type: "object", additionalProperties: false, properties: pwnFields },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const draftIepPwnNarrativeSchema = {
  tags: ["Notices"],
  operationId: "draftIepPwnNarrative",
  summary: "Assemble the deterministic narrative from typed PWN fields (never AI-drafted here)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: {
    200: passthroughObject,
    403: errorResponse,
    404: errorResponse,
    409: {
      type: "object",
      required: ["error", "issues"],
      additionalProperties: true,
      properties: { error: { type: "string" }, issues: { type: "array", items: { type: "string" } } },
    },
  },
} as const;

export const countersignIepPwnSchema = {
  tags: ["Notices"],
  operationId: "countersignIepPwn",
  summary: "Reviewer countersign — the reviewer must differ from the author",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const issueIepNoticeSchema = {
  tags: ["Notices"],
  operationId: "issueIepNotice",
  summary: "Issue a notice — 409 unless PWN issuance issues are empty for PWN notices",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: {
    200: passthroughObject,
    403: errorResponse,
    404: errorResponse,
    409: {
      type: "object",
      required: ["error"],
      additionalProperties: true,
      properties: { error: { type: "string" }, issues: { type: "array", items: { type: "string" } } },
    },
  },
} as const;

export const acknowledgeFamilyNoticeSchema = {
  tags: ["Notices"], operationId: "acknowledgeOwnReleasedNotice",
  summary: "Record the signed-in guardian's receipt of one released notice",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId", "noticeId"], properties: {
    learnerId: { type: "string", format: "uuid" }, noticeId: { type: "string", format: "uuid" },
  } },
  body: { type: "object", additionalProperties: false, required: ["noticeType"], properties: {
    noticeType: { type: "string", enum: ["procedural_safeguards", "prior_written_notice"] },
  } },
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const deliverIepNoticeSchema = {
  tags: ["Notices"],
  operationId: "recordIepNoticeDelivery",
  summary: "Record a delivery-state transition (delivered/viewed/acknowledged/delivery_failed)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["state"],
    additionalProperties: false,
    properties: {
      state: { type: "string", enum: ["delivered", "viewed", "acknowledged", "delivery_failed"] },
      method: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* -------------------------------- Consents --------------------------------- */

export const requestIepConsentSchema = {
  tags: ["Consents"],
  operationId: "requestIepConsent",
  summary: "Request consent from the guardian (or eligible student post rights-transfer)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  body: {
    type: "object",
    required: ["kind", "consentText"],
    additionalProperties: false,
    properties: {
      kind: {
        type: "string",
        enum: ["initial_evaluation", "reevaluation", "initial_services", "amendment", "records_release", "excusal", "medicaid_billing"],
      },
      consentText: { type: "string", minLength: 1 },
      planId: uuidString,
      versionId: uuidString,
      language: { type: "string" },
      /** Binds an amendment consent to the ONE recommendation the family is asked about (F11). */
      linkedRecommendationId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

/**
 * `boundChange` on a consent READ (routes/consents.ts `attachBoundChanges`):
 * the recommendation the consent was collected for, or `null` when unbound
 * or when the linked row is not this learner's. Declared field by field
 * rather than left to the passthrough, because the guardian's exact-change
 * view (D03 §2) is built on exactly these fields: no evidence refs and no
 * requesting user id travel here, and the serializer drops anything else.
 */
const consentBoundChange = {
  type: ["object", "null"],
  required: ["recommendationId", "title", "rationale", "origin", "state", "materiality", "impact", "baseVersionId", "baseVersionNumber", "patches", "evidenceCount", "createdAt"],
  additionalProperties: false,
  properties: {
    recommendationId: uuidString,
    title: { type: "string" },
    rationale: { type: "string" },
    origin: { type: "string", enum: ["iep_agent", "brain_engine", "team_member", "parent_request"] },
    state: { type: "string", enum: ["open", "in_review", "decided", "applied", "expired", "withdrawn"] },
    materiality: { type: "string", enum: ["material", "minor"] },
    impact: { type: "string" },
    baseVersionId: uuidString,
    baseVersionNumber: { type: ["integer", "null"] },
    /** The recommendation's own IepPatch[] — unchanged shape. */
    patches: { type: "array", items: passthroughObject },
    evidenceCount: { type: "integer", minimum: 0 },
    createdAt: isoDateTime,
  },
} as const;

/**
 * `binding` on a consent READ (C07 — routes/consents.ts `attachBoundChanges`
 * via `lib/consent-binding.ts#describeConsentBinding`): the server's verdict
 * on the stored plan/version reference. `null` when the consent carries no
 * plan, and ALSO `null` when the stored reference does not resolve inside
 * the consent's own tenant + learner (+ plan) — nothing about a foreign
 * record travels. `state` is `waiting` (bound version current, decision or
 * its effect outstanding), `stale` (the plan moved past the bound version;
 * a grant is refused with `CONSENT_BINDING_STALE`) or `null` (nothing
 * outstanding). Declared field by field: the family surface renders these
 * and nothing else.
 */
const consentBinding = {
  type: ["object", "null"],
  required: ["planId", "versionId", "versionNumber", "activeVersionId", "activeVersionNumber", "state"],
  additionalProperties: false,
  properties: {
    planId: uuidString,
    versionId: { type: ["string", "null"] },
    versionNumber: { type: ["integer", "null"] },
    activeVersionId: { type: ["string", "null"] },
    activeVersionNumber: { type: ["integer", "null"] },
    state: { type: ["string", "null"], enum: ["waiting", "stale", null] },
  },
} as const;

/**
 * A `sped_consents` row (passthrough, like every row-shaped response here)
 * plus the declared `boundChange` and `binding` — the one response shape of
 * the request (201), the list, the single read, the decision and the revoke,
 * so a decided row carries exactly what the listed row did.
 */
const consentRecord = {
  type: "object",
  additionalProperties: true,
  properties: { boundChange: consentBoundChange, binding: consentBinding },
} as const;

export const listIepLearnerConsentsSchema = {
  tags: ["Consents"],
  operationId: "listIepLearnerConsents",
  summary: "List consent records for a learner, newest first — each with the bound change it decides (`boundChange`, null when unbound)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: { type: "array", items: consentRecord }, 403: errorResponse },
} as const;

export const getIepConsentSchema = {
  tags: ["Consents"],
  operationId: "getIepConsent",
  summary: "Get one consent record by id, with the bound change it decides (`boundChange`, null when unbound)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: consentRecord, 403: errorResponse, 404: errorResponse },
} as const;

export const decideIepConsentSchema = {
  tags: ["Consents"],
  operationId: "decideIepConsent",
  summary: "Grant or decline consent — GUARDIAN-ONLY; grant and decline are equal, frictionless paths",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["decision"],
    additionalProperties: false,
    properties: {
      decision: { type: "string", enum: ["granted", "declined"] },
      decisionMethod: { type: "string" },
      linkedSignatureId: uuidString,
    },
  },
  response: { 200: consentRecord, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const revokeIepConsentSchema = {
  tags: ["Consents"],
  operationId: "revokeIepConsent",
  summary: "Revoke a previously granted consent — GUARDIAN-ONLY",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["reason"],
    additionalProperties: false,
    properties: { reason: { type: "string", minLength: 1 } },
  },
  response: { 200: consentRecord, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* ------------------------------- Signatures --------------------------------- */

export const createIepSignatureSchema = {
  tags: ["Signatures"],
  operationId: "createIepSignature",
  summary: "Capture a signature bound to the version's EXACT current content hash",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["signerRole", "intent", "signedText", "signatureKind", "versionHash"],
    additionalProperties: false,
    properties: {
      signerRole: { type: "string", minLength: 1 },
      intent: { type: "string", enum: ["agreement", "attendance", "receipt", "consent"] },
      consentEstablishing: { type: "boolean" },
      signedText: { type: "string", minLength: 1 },
      signatureKind: { type: "string", enum: ["typed", "drawn", "external_esign"] },
      typedName: { type: "string" },
      drawnSignatureDocumentId: uuidString,
      externalEnvelopeId: { type: "string" },
      versionHash: { type: "string", minLength: 1 },
      stepUpVerified: { type: "boolean" },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const listIepVersionSignaturesSchema = {
  tags: ["Signatures"],
  operationId: "listIepVersionSignatures",
  summary: "List signatures bound to a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepVersionSignatureStatusSchema = {
  tags: ["Signatures"],
  operationId: "getIepVersionSignatureStatus",
  summary: "Required signers (team memberships with signatureRequired) vs collected valid signatures",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepVersionFamilySignatureStatusSchema = {
  tags: ["Signatures"],
  operationId: "getIepVersionFamilySignatureStatus",
  summary: "Guardian/eligible-student signing projection: the version hash and the caller's own signing facts only (B06)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

/* ---------------------------- Recommendations ------------------------------- */

export const createIepRecommendationSchema = {
  tags: ["Recommendations"],
  operationId: "createIepRecommendation",
  summary: "Submit a typed-patch recommendation (team_member via JWT, brain_engine via service token, iep_agent via the agent path only)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["baseVersionId", "title", "rationale", "sufficiency", "materiality", "patches", "impact", "idempotencyKey"],
    additionalProperties: false,
    properties: {
      baseVersionId: uuidString,
      origin: { type: "string", enum: ["team_member", "brain_engine"] },
      title: { type: "string", minLength: 1 },
      rationale: { type: "string", minLength: 1 },
      reasonCodes: { type: "array", items: { type: "string" } },
      evidence: { type: "array", items: evidenceRef },
      sufficiency: { type: "string", minLength: 1 },
      materiality: { type: "string", enum: ["material", "minor"] },
      patches: { type: "array", minItems: 1, items: passthroughObject },
      impact: { type: "string", minLength: 1 },
      expiresAt: isoDateTime,
      idempotencyKey: { type: "string", minLength: 1 },
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepPlanRecommendationsSchema = {
  tags: ["Recommendations"],
  operationId: "listIepPlanRecommendations",
  summary: "List recommendations for a plan with server-computed requiredChain, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepRecommendationSchema = {
  tags: ["Recommendations"],
  operationId: "getIepRecommendation",
  summary: "Get one recommendation with server-computed requiredChain",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const decideIepRecommendationSchema = {
  tags: ["Recommendations"],
  operationId: "decideIepRecommendation",
  summary: "Team-authority decision (approve/modify/reject/defer). Approved + chain-complete runs the apply saga.",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["outcome", "reason"],
    additionalProperties: false,
    properties: {
      outcome: { type: "string", enum: ["approved", "modified", "deferred", "rejected"] },
      reason: { type: "string", minLength: 1 },
      modifiedPatches: { type: "array", items: passthroughObject },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const resumeIepApplySagaSchema = {
  tags: ["Recommendations"],
  operationId: "resumeIepApplySaga",
  summary: "Resume a saga waiting on re-signatures; completes it once signatures are satisfied",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* ------------------------------ Agent sessions ------------------------------ */

const agentModeEnum = {
  type: "string",
  enum: [
    "learner_summary",
    "progress_review",
    "missing_evidence_review",
    "iep_section_drafting",
    "goal_drafting",
    "progress_report_drafting",
    "meeting_preparation",
    "parent_explanation",
    "provider_implementation_summary",
    "recommendation_review",
    "amendment_drafting",
    "pwn_drafting",
    "transition_planning",
    "compliance_check",
    "migration_review",
  ],
} as const;

export const createIepAgentSessionSchema = {
  tags: ["Agent"],
  operationId: "createIepAgentSession",
  summary: "Open a governed agent session — audience is derived server-side from the caller's relationship, never client-chosen",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  body: {
    type: "object",
    required: ["mode"],
    additionalProperties: false,
    properties: { mode: agentModeEnum, planId: uuidString, language: { type: "string" } },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepAgentSessionsSchema = {
  tags: ["Agent"],
  operationId: "listIepAgentSessions",
  summary: "List the caller's agent sessions for a learner (audience-projected)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepAgentSessionSchema = {
  tags: ["Agent"],
  operationId: "getIepAgentSession",
  summary: "Get one agent session plus its turn history (audience-projected)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const createIepAgentTurnSchema = {
  tags: ["Agent"],
  operationId: "createIepAgentTurn",
  summary: "Run one governed turn (idempotent on requestKey within the session)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["input", "requestKey", "baseVersionId", "mode"],
    additionalProperties: false,
    properties: {
      input: { type: "string", minLength: 1 },
      requestKey: { type: "string", minLength: 1 },
      baseVersionId: uuidString,
      mode: agentModeEnum,
      language: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const createIepAgentArtifactSchema = {
  tags: ["Agent"],
  operationId: "createIepAgentArtifact",
  summary:
    "Typed artifact action (F09): build a durable draft/task/recommendation from an immutable validated source turn + content hash + exact plan/version — transactional, idempotent on requestKey, stable id only after commit",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["kind", "planId", "baseVersionId", "requestKey"],
    additionalProperties: false,
    properties: {
      kind: { type: "string", enum: ["draft", "task", "recommendation"] },
      /** The stored turn row id (AgentTurnResponse.turnId) — or reference by turnRequestKey. */
      turnId: uuidString,
      /** The source turn's own requestKey — alternative reference the client already holds. */
      turnRequestKey: { type: "string", minLength: 1 },
      /** SHA-256 hex of the turn's validated {answer, proposal} (AgentTurnResponse.contentHash). Required for draft/recommendation. */
      proposalHash: { type: "string", minLength: 64, maxLength: 64 },
      planId: uuidString,
      baseVersionId: uuidString,
      /** Idempotency key for THIS action — concurrent identical requests commit one entity. */
      requestKey: { type: "string", minLength: 1, maxLength: 160 },
      /** Optional presentation title for drafts/tasks (content itself always comes from the stored turn). */
      title: { type: "string", maxLength: 200 },
    },
  },
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    502: errorResponse,
  },
} as const;

export const getIepAgentDraftSchema = {
  tags: ["Agent"],
  operationId: "getIepAgentDraft",
  summary: "Read one committed agent draft (non-authoritative workspace entity; audience-projected)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

/* -------------------------------- Read models -------------------------------- */

export const getIepStaffCaseloadSchema = {
  tags: ["ReadModels"],
  operationId: "getIepStaffCaseload",
  summary: "Case-manager caseload: learner id + display name, lifecycle, next deadline, open tasks, report status",
  security: [{ bearerAuth: [] }],
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepLearnerImplementationSchema = {
  tags: ["ReadModels"],
  operationId: "getIepLearnerImplementation",
  summary: "Implementation projection for a staff member: their responsibilities, goals, accommodations only",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  querystring: { type: "object", additionalProperties: true, properties: { role: { type: "string" } } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepProviderServicesSchema = {
  tags: ["ReadModels"],
  operationId: "getIepProviderServices",
  summary: "A provider's own prescriptions, sessions for the week, and make-up ledger",
  security: [{ bearerAuth: [] }],
  querystring: { type: "object", additionalProperties: true, properties: { week: isoDate } },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepFamilyOverviewSchema = {
  tags: ["ReadModels"],
  operationId: "getIepFamilyOverview",
  summary: "Plain-language family projection — learner display name, active version summary, worded goal progress, consents, notices, meetings; no internal notes",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepDistrictSummarySchema = {
  tags: ["ReadModels"],
  operationId: "getIepDistrictSummary",
  summary: "District operational aggregates only — counts by lifecycle, overdue deadlines, unsigned, consent-pending; small cohorts suppressed",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["districtId"], additionalProperties: true, properties: { districtId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

/* ------------------------------ Migration runs ------------------------------- */

const migrationSource = {
  type: "object",
  required: ["kind"],
  additionalProperties: false,
  properties: {
    kind: { type: "string", enum: ["platform_legacy", "snapshot"] },
    snapshot: { type: "object", additionalProperties: true },
  },
} as const;

export const createIepMigrationRunSchema = {
  tags: ["Migration"],
  operationId: "createIepMigrationRun",
  summary: "Create a migration run (dry_run defaults true) for one source system",
  security: [{ bearerAuth: [] }],
  body: {
    type: "object",
    required: ["sourceSystem"],
    additionalProperties: false,
    properties: {
      sourceSystem: { type: "string", minLength: 1 },
      districtId: uuidString,
      dryRun: { type: "boolean" },
      sourceFiles: { type: "array", items: { type: "object", additionalProperties: true } },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const getIepMigrationRunSchema = {
  tags: ["Migration"],
  operationId: "getIepMigrationRun",
  summary: "Get one migration run with its tallies and conflicts",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepMigrationRunsSchema = {
  tags: ["Migration"],
  operationId: "listIepMigrationRuns",
  summary: "List migration runs for the caller's district scope",
  security: [{ bearerAuth: [] }],
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const dryRunIepMigrationRunSchema = {
  tags: ["Migration"],
  operationId: "dryRunIepMigrationRun",
  summary: "Dry run. With `source`, the service inventories the legacy store (or a supplied snapshot), transforms it and queues the conflicts it finds, writing nothing canonical; without it, externally supplied tallies/conflicts are recorded",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      source: migrationSource,
      tallies: {
        type: "object",
        additionalProperties: false,
        properties: {
          inventoried: { type: "integer", minimum: 0 },
          mapped: { type: "integer", minimum: 0 },
          imported: { type: "integer", minimum: 0 },
          rejected: { type: "integer", minimum: 0 },
          conflicts: { type: "integer", minimum: 0 },
          reconciled: { type: "integer", minimum: 0 },
        },
      },
      conflicts: {
        type: "array",
        items: {
          type: "object",
          required: ["kind", "description"],
          additionalProperties: false,
          properties: {
            kind: { type: "string" },
            sourceTable: { type: "string" },
            sourceId: { type: "string" },
            description: { type: "string", minLength: 1 },
            detail: { type: "object", additionalProperties: true },
          },
        },
      },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const resolveIepMigrationConflictSchema = {
  tags: ["Migration"],
  operationId: "resolveIepMigrationConflict",
  summary: "Resolve one conflict — a chooser and a reason are always recorded, never a silent auto-pick",
  security: [{ bearerAuth: [] }],
  params: {
    type: "object",
    required: ["id", "cid"],
    additionalProperties: true,
    properties: { id: uuidString, cid: uuidString },
  },
  body: {
    type: "object",
    required: ["resolution", "reason"],
    additionalProperties: false,
    properties: { resolution: { type: "string", minLength: 1 }, reason: { type: "string", minLength: 1 } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const applyIepMigrationRunSchema = {
  tags: ["Migration"],
  operationId: "applyIepMigrationRun",
  summary: "Apply — 409 unless zero open conflicts, a dry run has passed, and a typed name from an authenticated district admin is presented. With `source`, writes the canonical rows (provenance on every row) and refuses a source that changed since the dry run",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["signedByName"],
    additionalProperties: false,
    properties: {
      signedByName: { type: "string", minLength: 1 },
      source: migrationSource,
      idMappings: {
        type: "array",
        items: {
          type: "object",
          required: ["sourceTable", "sourceId", "canonicalTable", "canonicalId"],
          additionalProperties: false,
          properties: {
            sourceTable: { type: "string", minLength: 1 },
            sourceId: { type: "string", minLength: 1 },
            canonicalTable: { type: "string", minLength: 1 },
            canonicalId: uuidString,
            sourceDigest: { type: "string" },
          },
        },
      },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const parityIepMigrationRunSchema = {
  tags: ["Migration"],
  operationId: "compareIepMigrationRunParity",
  summary: "Compare an applied run with its source as it is now: rows missing from the canonical record, migrated content that no longer matches, and source rows changed since apply (drift). Reports; never repairs",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: { type: "object", required: ["source"], additionalProperties: false, properties: { source: migrationSource } },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const cutoverReadinessIepMigrationSchema = {
  tags: ["Migration"],
  operationId: "getIepCutoverReadiness",
  summary: "Whether the tenant can retire its legacy IEP writers: an applied run in place, clean parity, nothing half-run, and every IEP that was in force in the legacy store in force in the canonical one",
  security: [{ bearerAuth: [] }],
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const rollbackIepMigrationRunSchema = {
  tags: ["Migration"],
  operationId: "rollbackIepMigrationRun",
  summary: "Roll back an applied run — removes the canonical rows and id mappings the run wrote and records a rollback receipt. Refused while the cutover flag is on, and when people have built on the migrated records",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["reason"],
    additionalProperties: false,
    properties: { reason: { type: "string", minLength: 1 } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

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
      /** Producer's ORIGINAL event time — receipt time is only a labeled last resort. */
      occurredAt: isoDateTime,
      payload: passthroughObject,
    },
  },
  response: { 200: passthroughObject, 401: errorResponse, 400: errorResponse },
} as const;

/* --------------------------- Compliance packs -------------------------------- */

export const listIepCompliancePacksSchema = {
  tags: ["Compliance"],
  operationId: "listIepCompliancePacks",
  summary: "List compliance packs for the caller's tenant",
  security: [{ bearerAuth: [] }],
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { jurisdiction: { type: "string" }, layer: { type: "string" }, state: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepCompliancePackSchema = {
  tags: ["Compliance"],
  operationId: "getIepCompliancePack",
  summary: "Read one compliance pack",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const approveIepCompliancePackSchema = {
  tags: ["Compliance"],
  operationId: "approveIepCompliancePack",
  summary:
    "Legal-review gate: draft -> legal_review -> approved. Requires an authenticated human with DISTRICT_ADMIN role AND the compliance:manage permission — service tokens and agent actors are rejected.",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["approverName", "approverRole", "sourceDocuments", "effectivePeriod", "limitations"],
    additionalProperties: false,
    properties: {
      approverName: { type: "string", minLength: 1 },
      approverRole: { type: "string", minLength: 1 },
      sourceDocuments: { type: "array", items: { type: "string", minLength: 1 } },
      effectivePeriod: {
        type: "object",
        required: ["start"],
        additionalProperties: false,
        properties: { start: isoDate, end: isoDate },
      },
      limitations: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* ------------------------------- Exports -------------------------------------- */

export const exportIepPlanJsonSchema = {
  tags: ["Exports"],
  operationId: "exportIepPlanJson",
  summary: "Complete canonical export of one plan — contract-shaped, contractsVersion-stamped",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const exportIepTransferPacketSchema = {
  tags: ["Exports"],
  operationId: "exportIepTransferPacket",
  summary: "IEP history bundle for a receiving district (every plan/version for the learner)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const exportIepParentPackageSchema = {
  tags: ["Exports"],
  operationId: "exportIepParentPackage",
  summary: "Family projection export — excludes internal-only fields, plain-language progress statuses",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const exportIepServiceDeliveryCsvSchema = {
  tags: ["Exports"],
  operationId: "exportIepServiceDeliveryCsv",
  summary: "District-aggregate service-delivery CSV (permission-gated, no clinical notes)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["districtId"], additionalProperties: true, properties: { districtId: uuidString } },
  response: { 200: { type: "string" }, 403: errorResponse },
} as const;

export const exportIepGoalProgressCsvSchema = {
  tags: ["Exports"],
  operationId: "exportIepGoalProgressCsv",
  summary: "District-aggregate goal-progress CSV (permission-gated, no clinical notes)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["districtId"], additionalProperties: true, properties: { districtId: uuidString } },
  response: { 200: { type: "string" }, 403: errorResponse },
} as const;

/* ------------------------------- Team roster --------------------------------- */

const teamAuthorityFlags = {
  canReview: { type: "boolean" },
  canApprove: { type: "boolean" },
  canConsent: { type: "boolean" },
  signatureRequired: { type: "boolean" },
  advisory: { type: "boolean" },
} as const;

export const createIepTeamMembershipSchema = {
  tags: ["Team"],
  operationId: "createIepTeamMembership",
  summary: "Roster a standing team membership on a plan (case manager, named team member, invited specialist)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  body: {
    type: "object",
    required: ["personId", "role", "relationshipBasis"],
    additionalProperties: false,
    properties: {
      personId: uuidString,
      role: { type: "string", minLength: 1 },
      relationshipBasis: { type: "string", minLength: 1 },
      ...teamAuthorityFlags,
      expiresAt: isoDateTime,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepPlanTeamMembershipsSchema = {
  tags: ["Team"],
  operationId: "listIepPlanTeamMemberships",
  summary: "List every team membership on a plan (every state)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepTeamMembershipStateSchema = {
  tags: ["Team"],
  operationId: "updateIepTeamMembershipState",
  summary: "Change a team membership's state (revoke)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["state"],
    additionalProperties: false,
    properties: { state: { type: "string", enum: ["active", "revoked", "expired"] } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* --------------------------- Present levels / placements ---------------------- */

export const createIepPresentLevelSchema = {
  tags: ["Version sections"],
  operationId: "createIepPresentLevel",
  summary: "Create a present-levels (PLAAFP) entry on a DRAFT version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["area", "narrative"],
    additionalProperties: false,
    properties: {
      area: { type: "string", minLength: 1 },
      narrative: { type: "string", minLength: 1 },
      generalCurriculumImpact: { type: "string" },
      strengths: { type: "array", items: { type: "string" } },
      needs: { type: "array", items: { type: "string" } },
      parentInput: { type: "string" },
      learnerInput: { type: "string" },
      evidence: { type: "array", items: evidenceRef },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionPresentLevelsSchema = {
  tags: ["Version sections"],
  operationId: "listIepVersionPresentLevels",
  summary: "List present-levels entries on a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepPresentLevelSchema = {
  tags: ["Version sections"],
  operationId: "updateIepPresentLevel",
  summary: "Update a present-levels entry — only while its version is DRAFT",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      area: { type: "string", minLength: 1 },
      narrative: { type: "string", minLength: 1 },
      generalCurriculumImpact: { type: "string" },
      strengths: { type: "array", items: { type: "string" } },
      needs: { type: "array", items: { type: "string" } },
      parentInput: { type: "string" },
      learnerInput: { type: "string" },
      evidence: { type: "array", items: evidenceRef },
      expectedVersion: { anyOf: [{ type: "string" }, { type: "number" }] },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

const optionConsidered = {
  type: "object",
  required: ["option"],
  additionalProperties: false,
  properties: { option: { type: "string", minLength: 1 }, rejectedReason: { type: "string" } },
} as const;

export const createIepPlacementSchema = {
  tags: ["Version sections"],
  operationId: "createIepPlacement",
  summary: "Create the placement/LRE decision on a DRAFT version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["placementDescription", "lreStatement", "nonparticipationExplanation"],
    additionalProperties: false,
    properties: {
      placementDescription: { type: "string", minLength: 1 },
      lreStatement: { type: "string", minLength: 1 },
      generalEducationPercent: { type: "number", minimum: 0, maximum: 100 },
      nonparticipationExplanation: { type: "string", minLength: 1 },
      optionsConsidered: { type: "array", items: optionConsidered },
      decidedByMeetingId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionPlacementsSchema = {
  tags: ["Version sections"],
  operationId: "listIepVersionPlacements",
  summary: "List placement/LRE decisions on a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepPlacementSchema = {
  tags: ["Version sections"],
  operationId: "updateIepPlacement",
  summary: "Update a placement/LRE decision — only while its version is DRAFT",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      placementDescription: { type: "string", minLength: 1 },
      lreStatement: { type: "string", minLength: 1 },
      generalEducationPercent: { type: "number", minimum: 0, maximum: 100 },
      nonparticipationExplanation: { type: "string", minLength: 1 },
      optionsConsidered: { type: "array", items: optionConsidered },
      decidedByMeetingId: uuidString,
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

const assessmentParticipationEnum = { type: "string", enum: ["standard", "with_accommodations", "alternate_assessment"] } as const;

export const createIepAssessmentParticipationSchema = {
  tags: ["Version sections"],
  operationId: "createIepAssessmentParticipation",
  summary: "Create an assessment-participation decision on a DRAFT version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["assessmentProgram", "participation"],
    additionalProperties: false,
    properties: {
      assessmentProgram: { type: "string", minLength: 1 },
      participation: assessmentParticipationEnum,
      accommodations: { type: "array", items: { type: "string" } },
      alternateAssessmentRationale: { type: "string" },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionAssessmentParticipationSchema = {
  tags: ["Version sections"],
  operationId: "listIepVersionAssessmentParticipation",
  summary: "List assessment-participation decisions on a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepAssessmentParticipationSchema = {
  tags: ["Version sections"],
  operationId: "updateIepAssessmentParticipation",
  summary: "Update an assessment-participation decision — only while its version is DRAFT",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      assessmentProgram: { type: "string", minLength: 1 },
      participation: assessmentParticipationEnum,
      accommodations: { type: "array", items: { type: "string" } },
      alternateAssessmentRationale: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

const specialFactorProperties = {
  behaviorConsidered: { type: "boolean" },
  behaviorAddressedBy: { type: "string" },
  lepConsidered: { type: "boolean" },
  lepAddressedBy: { type: "string" },
  brailleConsidered: { type: "boolean" },
  brailleAddressedBy: { type: "string" },
  communicationConsidered: { type: "boolean" },
  communicationAddressedBy: { type: "string" },
  assistiveTechnologyConsidered: { type: "boolean" },
  assistiveTechnologyAddressedBy: { type: "string" },
} as const;

export const createIepSpecialFactorsSchema = {
  tags: ["Version sections"],
  operationId: "createIepSpecialFactors",
  summary: "Record the five IDEA special-factors considerations on a DRAFT version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: { type: "object", additionalProperties: false, properties: specialFactorProperties },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionSpecialFactorsSchema = {
  tags: ["Version sections"],
  operationId: "listIepVersionSpecialFactors",
  summary: "List special-factors entries on a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const updateIepSpecialFactorsSchema = {
  tags: ["Version sections"],
  operationId: "updateIepSpecialFactors",
  summary: "Update a special-factors entry — only while its version is DRAFT",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: { type: "object", additionalProperties: false, properties: specialFactorProperties },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* --------------------------- Service prescriptions ----------------------------- */

export const createIepServicePrescriptionSchema = {
  tags: ["Services"],
  operationId: "createIepServicePrescription",
  summary: "Create a prescribed service line on a DRAFT version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["serviceType", "category", "providerRole", "frequencyCount", "frequencyPeriod", "sessionMinutes", "location", "groupSize", "startDate", "endDate"],
    additionalProperties: false,
    properties: {
      serviceType: { type: "string", minLength: 1 },
      category: { type: "string", enum: ["special_education", "related_service", "supplementary"] },
      providerRole: { type: "string", minLength: 1 },
      providerId: uuidString,
      frequencyCount: { type: "integer", minimum: 1 },
      frequencyPeriod: { type: "string", enum: ["daily", "weekly", "biweekly", "monthly"] },
      sessionMinutes: { type: "integer", minimum: 1 },
      location: { type: "string", minLength: 1 },
      groupSize: { type: "string", enum: ["individual", "small_group", "class"] },
      startDate: isoDate,
      endDate: isoDate,
      goalIds: { type: "array", items: uuidString },
      evidence: { type: "array", items: evidenceRef },
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionServicePrescriptionsSchema = {
  tags: ["Services"],
  operationId: "listIepVersionServicePrescriptions",
  summary: "List prescribed service lines on a version",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

/* ---------------------------- Service deliveries -------------------------------- */

export const createIepServiceDeliverySchema = {
  tags: ["Services"],
  operationId: "createIepServiceDelivery",
  summary: "Log one delivered (or missed) session against a service prescription",
  security: [{ bearerAuth: [] }],
  body: {
    type: "object",
    required: ["servicePrescriptionId", "scheduledFor", "outcome", "learnerAttended", "providerAttended", "sourceEventId"],
    additionalProperties: false,
    properties: {
      servicePrescriptionId: uuidString,
      scheduledFor: isoDateTime,
      outcome: {
        type: "string",
        enum: ["delivered", "partial", "missed_learner_absent", "missed_provider_cancelled", "missed_school_closed", "missed_other"],
      },
      deliveredMinutes: { type: "integer", minimum: 0 },
      learnerAttended: { type: "boolean" },
      providerAttended: { type: "boolean" },
      cancellationReason: { type: "string" },
      makeupRequired: { type: "boolean" },
      makeupOfDeliveryId: uuidString,
      note: { type: "string" },
      goalIds: { type: "array", items: uuidString },
      sourceEventId: { type: "string", minLength: 1 },
    },
  },
  response: { 201: passthroughObject, 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const listIepLearnerServiceDeliveriesSchema = {
  tags: ["Services"],
  operationId: "listIepLearnerServiceDeliveries",
  summary: "List service deliveries for a learner (staff full view; provider sees their own assignments' sessions)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: { servicePrescriptionId: uuidString },
  },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

/* ------------------------------ IDEA events ----------------------------- */

const ideaEventTypeEnum = {
  type: "string",
  enum: [
    "referral",
    "initial_evaluation_request",
    "pwn_issued",
    "consent_requested",
    "consent_received",
    "consent_declined",
    "consent_revoked",
    "evaluation_completed",
    "eligibility_meeting",
    "eligibility_decision_recorded",
    "initial_iep_meeting",
    "initial_services_consent",
    "iep_activated",
    "annual_review",
    "reevaluation",
    "amendment",
    "transfer_in",
    "transfer_out",
    "parent_request",
    "dispute",
    "discipline_event",
    "manifestation_determination",
    "age_of_majority_notice",
    "esy_decision",
    "exit",
  ],
} as const;

export const createIepIdeaEventSchema = {
  tags: ["IdeaEvents"],
  operationId: "createIepIdeaEvent",
  summary: "Staff-authorized human entry of one discrete IDEA process event (IdeaEvent contract)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  body: {
    type: "object",
    required: ["eventType", "occurredAt"],
    additionalProperties: false,
    properties: {
      eventType: ideaEventTypeEnum,
      occurredAt: isoDateTime,
      note: { type: "string" },
      planId: uuidString,
    },
  },
  response: { 201: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const listIepLearnerIdeaEventsSchema = {
  tags: ["IdeaEvents"],
  operationId: "listIepLearnerIdeaEvents",
  summary: "List a learner's discrete IDEA process events, newest first",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepLearnerTimelineSchema = {
  tags: ["IdeaEvents"],
  operationId: "getIepLearnerTimeline",
  summary: "Evaluate the active compliance pack's timeline rules over a learner's IDEA event log — open + satisfied deadlines with day counts",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  querystring: { type: "object", additionalProperties: true, properties: { asOf: isoDateTime } },
  response: {
    200: {
      type: "object",
      required: ["learnerId", "asOf", "open", "satisfied"],
      additionalProperties: true,
      properties: { learnerId: uuidString, asOf: isoDateTime, open: passthroughArray, satisfied: passthroughArray },
    },
    403: errorResponse,
  },
} as const;

/* ------------------------ Read models — wave 2 additions ----------------- */

export const getIepEvidenceReadinessSchema = {
  tags: ["ReadModels"],
  operationId: "getIepEvidenceReadiness",
  summary: "Per-goal + per-requirement evidence status for a learner's active version — observation counts, freshness, exclusions, unlinked-evidence backlog, evidence-snapshot metadata. Counts are nullable with a stated reason; never invented.",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepSchoolQueuesSchema = {
  tags: ["ReadModels"],
  operationId: "getIepSchoolSpedQueues",
  summary: "SPED_LEAD/SCHOOL_ADMIN school workspace queues — one row per queue key, count nullable with unavailableReason when not computable from this service's schema",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["schoolId"], additionalProperties: true, properties: { schoolId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepCaseloadActionsSchema = {
  tags: ["ReadModels"],
  operationId: "getIepStaffCaseloadActions",
  summary: "Case-manager next-action list: learner id + display name, open timeline deadlines, pending consents, missing signatures, and open recommendation decisions across the caller's caseload",
  security: [{ bearerAuth: [] }],
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepSchoolCaseloadSchema = {
  tags: ["ReadModels"],
  operationId: "getIepSchoolSpedCaseload",
  summary:
    "School-wide SPED caseload enumeration — every learner at the school with an IEP plan: learner id + display name, case manager, lifecycle state, active-version dates, open-item counts (pending consents, unsigned required signatures, overdue timeline deadlines), evidence-gap count. SPED_LEAD/SCHOOL_ADMIN school-scoped (verified assignment); DISTRICT_ADMIN/PLATFORM_ADMIN require an audited support reason. Paginated with limit/offset (default limit 50).",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["schoolId"], additionalProperties: true, properties: { schoolId: uuidString } },
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { limit: { type: "string" }, offset: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepRecommendationPipelineSchema = {
  tags: ["ReadModels"],
  operationId: "getIepDistrictRecommendationPipeline",
  summary: "District recommendation-pipeline aggregate: counts by state/materiality with decision-latency percentiles; small cohorts suppressed like the district summary",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["districtId"], additionalProperties: true, properties: { districtId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

/* ------------------------- Case-manager assignment ------------------------- */

export const assignIepCaseManagerSchema = {
  tags: ["Team"],
  operationId: "assignIepCaseManager",
  summary: "Assign (or reassign) a learner's case manager — school-scoped oversight action (team.bootstrap_case_manager); creates the plan head when none is open",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  body: {
    type: "object",
    required: ["personId"],
    additionalProperties: false,
    properties: {
      personId: uuidString,
      effectiveAt: isoDateTime,
      reason: { type: "string", maxLength: 500 },
      planId: uuidString,
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const getIepCaseManagerSchema = {
  tags: ["Team"],
  operationId: "getIepCaseManager",
  summary: "Current and historical case-manager assignments on the learner's open plan",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepCaseManagerCaseloadSchema = {
  tags: ["Team"],
  operationId: "getIepCaseManagerCaseload",
  summary: "Learners on whose open plan the caller holds the ACTIVE case_manager membership",
  security: [{ bearerAuth: [] }],
  response: { 200: passthroughObject },
} as const;

/* ---------------------- Implementation responsibilities ------------------- */

const responsibilitySubjectKind = {
  type: "string",
  enum: ["accommodation", "modification", "supplementary_aid", "assistive_technology", "service_prescription", "goal_measure", "behavior_support", "transportation"],
} as const;

export const assignIepResponsibilitySchema = {
  tags: ["Implementation"],
  operationId: "assignIepResponsibility",
  summary: "Assign one implementation responsibility (a person to an item on a version) — case manager; idempotent on idempotencyKey",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  body: {
    type: "object",
    required: ["personId", "staffRole", "subjectKind", "subjectId"],
    additionalProperties: false,
    properties: {
      personId: uuidString,
      staffRole: { type: "string", minLength: 1, maxLength: 80 },
      subjectKind: responsibilitySubjectKind,
      subjectId: uuidString,
      subjectSummary: { type: "string", maxLength: 200 },
      classContext: { type: "string", maxLength: 200 },
      effectiveStart: isoDate,
      effectiveEnd: isoDate,
      idempotencyKey: { type: "string", minLength: 1, maxLength: 120 },
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const listIepVersionResponsibilitiesSchema = {
  tags: ["Implementation"],
  operationId: "listIepVersionResponsibilities",
  summary: "List implementation responsibilities on a version (staff read)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuidString } },
  response: { 200: passthroughArray, 403: errorResponse, 404: errorResponse },
} as const;

export const acknowledgeIepResponsibilitySchema = {
  tags: ["Implementation"],
  operationId: "acknowledgeIepResponsibility",
  summary: "Acknowledge RECEIPT of one's own responsibility (never consent or a compliance promise) — idempotent",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: { type: "object", additionalProperties: false, properties: { note: { type: "string", maxLength: 1000 } } },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const reassignIepResponsibilitySchema = {
  tags: ["Implementation"],
  operationId: "reassignIepResponsibility",
  summary: "Reassign a responsibility to another implementer — supersedes the prior row, keeps history",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["personId"],
    additionalProperties: false,
    properties: {
      personId: uuidString,
      staffRole: { type: "string", maxLength: 80 },
      classContext: { type: "string", maxLength: 200 },
      effectiveStart: isoDate,
      reason: { type: "string", maxLength: 500 },
      idempotencyKey: { type: "string", minLength: 1, maxLength: 120 },
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const raiseIepImplementationBlockerSchema = {
  tags: ["Implementation"],
  operationId: "raiseIepImplementationBlocker",
  summary: "\"I can't implement this\" — escalate one responsibility to the case manager; never pauses the plan",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["reasonCode", "reason", "urgency"],
    additionalProperties: false,
    properties: {
      reasonCode: { type: "string", enum: ["scheduling", "staffing", "materials", "training", "conflict", "safety", "other"] },
      reason: { type: "string", minLength: 1, maxLength: 2000 },
      urgency: { type: "string", enum: ["today", "this_week", "next_review"] },
      contextCode: { type: "string", enum: ["classroom", "testing", "transition", "related_service", "other"] },
      classContext: { type: "string", maxLength: 200 },
      temporaryMitigation: { type: "string", maxLength: 2000 },
      idempotencyKey: { type: "string", minLength: 1, maxLength: 120 },
    },
  },
  response: { 200: passthroughObject, 201: passthroughObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const respondIepImplementationBlockerSchema = {
  tags: ["Implementation"],
  operationId: "respondIepImplementationBlocker",
  summary: "Case manager responds to (and optionally resolves) an implementation blocker",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuidString } },
  body: {
    type: "object",
    required: ["response"],
    additionalProperties: false,
    properties: { response: { type: "string", minLength: 1, maxLength: 2000 }, resolve: { type: "boolean" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

/* ------------------------ Teacher implementation projection --------------- */

export const getIepTeacherImplementationSchema = {
  tags: ["Implementation"],
  operationId: "getIepTeacherImplementation",
  summary: "Classroom-teacher priority inbox: every rostered learner with an ACTIVE version, this person's responsibilities/measures/blockers only",
  security: [{ bearerAuth: [] }],
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepTeacherImplementationLearnerSchema = {
  tags: ["Implementation"],
  operationId: "getIepTeacherImplementationLearner",
  summary: "One learner's active-version implementation view in class context (accommodation cards, assigned measures, own responsibilities/blockers)",
  security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuidString } },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

/* ------------- Operations whose schemas live beside their handlers ------------ */

/**
 * Some route modules declare their request / response schemas next to the
 * handler (`drafts.ts`, `version-supports.ts`, `provider-contributions.ts`,
 * `progress-report-delivery.ts`, the observation readback). Their operation
 * ids are declared HERE and referenced there through `inlineOperation(...)`,
 * so this module stays the one list of what the service ships: an id a route
 * file invents that this list does not carry does not compile, and the
 * api-client drift gate reads `inlineRouteOperations` to compare the list
 * with the committed OpenAPI document in both directions.
 */
export const INLINE_ROUTE_OPERATION_IDS = [
  "getIepAccommodationConfirmation",
  "decideIepAccommodationConfirmation",
  "listTeamContentExclusions",
  "setTeamContentExclusion",
  "clearTeamContentExclusion",
  "writeSchoolDailySheet",
  "listDailySheets",
  "createBehaviorPlan",
  "getBehaviorPlan",
  "recordBehaviorEvent",
  "listBehaviorEvents",
  "recordBehaviorSession",
  "listBehaviorSessions",
  "recordBehaviorIncident",
  "listBehaviorIncidents",
  "createTaskAnalysis",
  "listTaskAnalyses",
  "retireTaskAnalysis",
  "recordLearnerTrials",
  "listLearnerTrials",
  "getIepObservationBySourceEvent",
  "getIepProgressReportSchedule",
  "getIepProgressReportDelivery",
  "listIepFamilyProgressReports",
  "getIepFamilyProgressReport",
  "acknowledgeIepFamilyProgressReport",
  "acknowledgeIepProgressReport",
  "downloadIepProgressReport",
  "resumeIepDraft",
  "saveIepDraft",
  "submitIepDraft",
  "reopenIepDraft",
  "materializeIepImport",
  "createIepProviderContribution",
  "listIepProviderContributions",
  "updateIepProviderContribution",
  "submitIepProviderContribution",
  "decideIepProviderContribution",
  "getIepGoalLessonContext",
] as const;
export type InlineRouteOperationId = (typeof INLINE_ROUTE_OPERATION_IDS)[number];

/** The id itself; typed so only an id on the list above can be used. */
export const inlineOperation = <T extends InlineRouteOperationId>(id: T): T => id;

/** Support sections that share one CRUD route shape (`version-supports.ts`). */
export const IEP_SUPPORT_NOUNS = [
  "Accommodation",
  "Modification",
  "SupplementaryAid",
  "AssistiveTechnology",
  "TransitionPlan",
  "BehaviorSupport",
  "EsyDecision",
  "Transportation",
] as const;
export type IepSupportNoun = (typeof IEP_SUPPORT_NOUNS)[number];

/** The four operation ids one support section's routes carry. */
export const supportOperationIds = (noun: IepSupportNoun) =>
  ({ create: `createIep${noun}`, list: `listIepVersion${noun}`, update: `updateIep${noun}`, remove: `removeIep${noun}` }) as const;

/** Every operation declared beside its handler, in the shape the drift gate reads. */
export const inlineRouteOperations: readonly { readonly operationId: string }[] = [
  ...INLINE_ROUTE_OPERATION_IDS,
  ...IEP_SUPPORT_NOUNS.flatMap((noun) => Object.values(supportOperationIds(noun))),
].map((operationId) => ({ operationId }));
