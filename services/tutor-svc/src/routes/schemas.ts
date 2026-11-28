/**
 * Per-route Fastify JSON Schema definitions for `tutor-svc`.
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
  required: ["status", "service", "timestamp"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
  },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "tutorHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;

export const sessionStartSchema = {
  tags: ["Tutor"],
  operationId: "sessionStart",
  summary: "POST /api/tutor/session/start",
  body: passthroughObject,
  // 409: the discovery release hold (discovery_review_required); 503: the gate could not be read.
  response: { 200: passthroughObject, 400: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const sessionBySessionIdMessageSchema = {
  tags: ["Tutor"],
  operationId: "sessionBySessionIdMessage",
  summary: "POST /api/tutor/session/:sessionId/message",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const sessionBySessionIdCompleteSchema = {
  tags: ["Tutor"],
  operationId: "sessionBySessionIdComplete",
  summary: "POST /api/tutor/session/:sessionId/complete",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string" } },
  },
  body: passthroughObject,
  // 409: the discovery release hold (discovery_review_required); 503: the gate could not be read.
  response: { 200: passthroughObject, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const getSessionsByLearnerIdSchema = {
  tags: ["Tutor"],
  operationId: "getSessionsByLearnerId",
  summary: "GET /api/tutor/sessions/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughArray },
} as const;

export const getSessionBySessionIdSchema = {
  tags: ["Tutor"],
  operationId: "getSessionBySessionId",
  summary: "GET /api/tutor/session/:sessionId",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

export const sessionBySessionIdCoLearnSchema = {
  tags: ["Tutor"],
  operationId: "sessionBySessionIdCoLearn",
  summary: "POST /api/tutor/session/:sessionId/co-learn",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const tutorsCurriculumParsePreviewSchema = {
  tags: ["Tutor"],
  operationId: "tutorsCurriculumParsePreview",
  summary: "POST /api/tutors/curriculum/parse-preview",
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    413: errorResponse,
    415: errorResponse,
    502: errorResponse,
  },
} as const;

export const tutorsCurriculumUploadSchema = {
  tags: ["Tutor"],
  operationId: "tutorsCurriculumUpload",
  summary: "POST /api/tutors/curriculum/upload",
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    413: errorResponse,
    415: errorResponse,
    502: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTutorsCurriculumLearnerByLearnerIdSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsCurriculumLearnerByLearnerId",
  summary: "GET /api/tutors/curriculum/learner/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

export const getTutorsCurriculumMineSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsCurriculumMine",
  summary: "GET /api/tutors/curriculum/mine",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 401: errorResponse },
} as const;

export const getTutorsCurriculumLearnerByLearnerIdActiveSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsCurriculumLearnerByLearnerIdActive",
  summary: "GET /api/tutors/curriculum/learner/:learnerId/active",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

export const deleteTutorsCurriculumByIdSchema = {
  tags: ["Tutor"],
  operationId: "deleteTutorsCurriculumById",
  summary: "DELETE /api/tutors/curriculum/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const tutorHealthRootSchema = {
  tags: ["Tutor"],
  operationId: "tutorHealthRoot",
  summary: "GET /health",
  response: { 200: passthroughObject },
} as const;

export const getTutorsHealthSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHealth",
  summary: "GET /api/tutors/health",
  response: { 200: passthroughObject },
} as const;

export const tutorsHomeworkUploadSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkUpload",
  summary: "POST /api/tutors/homework/upload",
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    402: errorResponse,
    403: errorResponse,
    409: errorResponse,
    // HW-1 e: the tenant budget refusal ai-svc answers for an OCR call.
    429: errorResponse,
    500: errorResponse,
    502: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTutorsHomeworkCapabilitiesSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkCapabilities",
  summary: "GET /api/tutors/homework/capabilities",
  querystring: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

export const tutorsHomeworkCorrectionSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkCorrection",
  summary: "POST /api/tutors/homework/:assignmentId/correction",
  params: {
    type: "object",
    required: ["assignmentId"],
    additionalProperties: true,
    properties: { assignmentId: { type: "string", maxLength: 128 } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      learnerId: { type: "string", maxLength: 128 },
      expectedVersion: { type: "integer", minimum: 1, maximum: 10000 },
      subject: { type: "string", maxLength: 64 },
      questionIndex: { type: "integer", minimum: 0, maximum: 500 },
      typedCorrection: { type: "string", maxLength: 8000 },
      choices: {
        type: "array",
        maxItems: 12,
        items: { type: "string", maxLength: 1000 },
      },
      questionEdits: {
        type: "array",
        maxItems: 100,
        items: {
          type: "object",
          additionalProperties: true,
          properties: {
            questionIndex: { type: "integer", minimum: 0, maximum: 500 },
            text: { type: "string", maxLength: 8000 },
            choices: {
              type: "array",
              maxItems: 12,
              items: { type: "string", maxLength: 1000 },
            },
            visualSupports: {
              type: "array",
              maxItems: 20,
              items: { type: "string", maxLength: 1000 },
            },
          },
        },
      },
      supportChoice: { type: "string", maxLength: 200 },
    },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTutorsHomeworkRecognitionSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkRecognition",
  summary: "GET /api/tutors/homework/:assignmentId/recognition",
  params: {
    type: "object",
    required: ["assignmentId"],
    additionalProperties: true,
    properties: { assignmentId: { type: "string", maxLength: 128 } },
  },
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { version: { type: "integer", minimum: 1 } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const getTutorsHomeworkArtifactSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkArtifact",
  summary: "GET /api/tutors/homework/:assignmentId/artifact",
  params: {
    type: "object",
    required: ["assignmentId"],
    additionalProperties: true,
    properties: { assignmentId: { type: "string", maxLength: 128 } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const getTutorsHomeworkOversightSchema = {
  ...getTutorsHomeworkArtifactSchema,
  operationId: "getTutorsHomeworkOversight",
  summary: "GET /api/tutors/homework/:assignmentId/oversight",
} as const;

export const patchTutorsHomeworkSharingSchema = {
  ...getTutorsHomeworkArtifactSchema,
  operationId: "patchTutorsHomeworkSharing",
  summary: "PATCH /api/tutors/homework/:assignmentId/teacher-sharing",
  body: { type: "object", additionalProperties: false, required: ["shared"], properties: { shared: { type: "boolean" } } },
} as const;

export const tutorsHomeworkCancelSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkCancel",
  summary: "POST /api/tutors/homework/:assignmentId/cancel",
  params: {
    type: "object",
    required: ["assignmentId"],
    additionalProperties: true,
    properties: { assignmentId: { type: "string", maxLength: 128 } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const getTutorsHomeworkLearnerByLearnerIdSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkLearnerByLearnerId",
  summary: "GET /api/tutors/homework/learner/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string", maxLength: 128 } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

export const getTutorsHomeworkByAssignmentIdSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkByAssignmentId",
  summary: "GET /api/tutors/homework/:assignmentId",
  params: {
    type: "object",
    required: ["assignmentId"],
    additionalProperties: true,
    properties: { assignmentId: { type: "string", maxLength: 128 } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const tutorsHomeworkSessionStartSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkSessionStart",
  summary: "POST /api/tutors/homework/session/start",
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      assignmentId: { type: "string", maxLength: 128 },
      learnerId: { type: "string", maxLength: 128 },
      expectedVersion: { type: "integer", minimum: 1, maximum: 10000 },
      questionIndex: { type: "integer", minimum: 0, maximum: 500 },
      forceNew: { type: "boolean" },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    402: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTutorsHomeworkSessionBySessionIdStateSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkSessionBySessionIdState",
  summary: "GET /api/tutors/homework/session/:sessionId/state",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string", maxLength: 128 } },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable"). 409: the discovery
  // release hold (discovery_review_required); 503 also covers an unreadable gate.
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const patchTutorsHomeworkSessionBySessionIdStateSchema = {
  tags: ["Tutor"],
  operationId: "patchTutorsHomeworkSessionBySessionIdState",
  summary: "PATCH /api/tutors/homework/session/:sessionId/state",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string", maxLength: 128 } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      currentProblemNumber: { anyOf: [{ type: "integer", minimum: 1, maximum: 500 }, { type: "string", maxLength: 64 }] },
      studioPhase: { type: "string", enum: ["model", "guided", "attempt"] },
      clientRevision: { type: "integer", minimum: 0, maximum: 1000000 },
      clientEventId: { type: "string", maxLength: 200 },
      drafts: passthroughObject,
      studioPhases: passthroughObject,
    },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not
  // served (routes/homework.ts "Audit trail unavailable").
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const tutorsHomeworkSessionBySessionIdMessageSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkSessionBySessionIdMessage",
  summary: "POST /api/tutors/homework/session/:sessionId/message",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string", maxLength: 128 } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      message: { type: "string", maxLength: 4000 },
      locale: { type: "string", maxLength: 32 },
      currentProblemNumber: { anyOf: [{ type: "integer" }, { type: "string", maxLength: 64 }, { type: "null" }] },
      studioPhase: { type: "string", maxLength: 32 },
      clientEventId: { type: "string", maxLength: 200 },
      // C18 (all optional): the question the client is showing and the saved
      // work a check is about. A stale one is a 409 `stale_question_revision`
      // / `stale_work_revision`; an unconfirmed question is a 409
      // `unconfirmed_question` whether or not these are sent.
      questionId: { type: "string", maxLength: 200 },
      questionRevision: { type: "integer", minimum: 1, maximum: 10000 },
      workId: { type: "string", maxLength: 200 },
      workRevision: { type: "integer", minimum: 0, maximum: 1000000 },
      selectedStepId: { type: "string", maxLength: 160 },
      // HW-05 (optional): the learner's explicit action and the plan step they picked.
      // Unknown values are ignored (the turn is classified from its text).
      intent: { type: "string", maxLength: 32 },
      stepPhase: { type: "string", maxLength: 32 },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    // `homework_helper_exhausted`: this month's Homework Helper allowance is
    // used. The body carries `resetsAt` and `homeworkHelper`; the session and
    // its work are kept.
    402: errorResponse,
    // Also `homework_helper_unavailable` (the plan has no Homework Helper).
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    // Also `homework_helper_meter_unavailable` (retryable): the meter could
    // not be reached, so the turn was not answered.
    503: errorResponse,
  },
} as const;

export const tutorsHomeworkSessionBySessionIdCompleteSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkSessionBySessionIdComplete",
  summary: "POST /api/tutors/homework/session/:sessionId/complete",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string", maxLength: 128 } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    // C1: both counts are the client's SELF-REPORT ("tried" / "marked done").
    // They are stored as such and change no persisted counter, completion
    // quality or XP. The 200 body adds `evidence` (verified attempts,
    // revisions, supported / independent demonstrations, the self-reports)
    // next to the unchanged `xpEarned`.
    properties: {
      problemsAttempted: { type: "integer", minimum: 0, maximum: 500 },
      problemsCompleted: { type: "integer", minimum: 0, maximum: 500 },
    },
  },
  // 503: the completion transaction (session + assignment + IX04 LMS outbox
  // row) did not commit; nothing was written and the client may retry.
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const getTutorsHomeworkParentByParentIdSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkParentByParentId",
  summary: "GET /api/tutors/homework/parent/:parentId",
  params: {
    type: "object",
    required: ["parentId"],
    additionalProperties: true,
    properties: { parentId: { type: "string" } },
  },
  // 503: an audited support read could not append its audit row, so the
  // homework is not returned (routes/homework.ts "Audit trail unavailable").
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

// ---- C18: the confirmed question and the learner's work (routes/homework-work.ts) ----

const homeworkItemNumber = {
  anyOf: [
    { type: "integer", minimum: 1, maximum: 500 },
    { type: "string", minLength: 1, maxLength: 64 },
  ],
} as const;

const homeworkSessionParams = {
  type: "object",
  required: ["sessionId"],
  additionalProperties: true,
  properties: { sessionId: { type: "string", maxLength: 128 } },
} as const;

export const tutorsHomeworkConfirmationSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkConfirmation",
  summary: "POST /api/tutors/homework/:assignmentId/confirmation",
  params: {
    type: "object",
    required: ["assignmentId"],
    additionalProperties: true,
    properties: { assignmentId: { type: "string", maxLength: 128 } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      learnerId: { type: "string", maxLength: 128 },
      // The assignment version the confirming client is showing. A stale
      // version is a 409 `stale_version`: nobody confirms a reading they did
      // not see.
      expectedVersion: { type: "integer", minimum: 1, maximum: 10000 },
      // The uploaded page the client is showing (photo entry); must be the assignment's own.
      artifactId: { type: "string", maxLength: 128 },
      // One question: by its 0-based index or its item number.
      itemIndex: { type: "integer", minimum: 0, maximum: 500 },
      itemNumber: homeworkItemNumber,
      // Or several, or every question of the assignment.
      all: { type: "boolean" },
      items: {
        type: "array",
        maxItems: 500,
        items: {
          type: "object",
          additionalProperties: true,
          properties: {
            itemIndex: { type: "integer", minimum: 0, maximum: 500 },
            itemNumber: homeworkItemNumber,
          },
        },
      },
    },
  },
  // 503 (X30): an admin drilldown whose audit row could not be written is not served.
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTutorsHomeworkSessionBySessionIdWorkSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkSessionBySessionIdWork",
  summary: "GET /api/tutors/homework/session/:sessionId/work",
  params: homeworkSessionParams,
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { itemNumber: { type: "string", maxLength: 64 } },
  },
  // 409: the discovery release hold (discovery_review_required).
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const putTutorsHomeworkSessionBySessionIdWorkSchema = {
  tags: ["Tutor"],
  operationId: "putTutorsHomeworkSessionBySessionIdWork",
  summary: "PUT /api/tutors/homework/session/:sessionId/work",
  params: homeworkSessionParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      itemNumber: homeworkItemNumber,
      // The question the work was written for (its forward-only revision, and optionally its id).
      questionRevision: { type: "integer", minimum: 1, maximum: 10000 },
      questionId: { type: "string", maxLength: 200 },
      // Optimistic concurrency: the work revision the client last saw (0 = none).
      baseRevision: { type: "integer", minimum: 0, maximum: 1000000 },
      // A learner-work/v1 envelope (@aivo/lesson-shell `learnerWorkSchema`), validated by the handler.
      value: passthroughObject,
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    413: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const putTutorsHomeworkSessionBySessionIdInkSchema = {
  tags: ["Tutor"],
  operationId: "putTutorsHomeworkSessionBySessionIdInk",
  summary: "PUT /api/tutors/homework/session/:sessionId/ink",
  params: homeworkSessionParams,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["itemNumber", "questionRevision", "baseRevision", "ink"],
    properties: {
      itemNumber: homeworkItemNumber,
      // The confirmed question the ink was drawn for (its forward-only revision, and optionally its id).
      questionRevision: { type: "integer", minimum: 1, maximum: 10000 },
      questionId: { type: "string", maxLength: 300 },
      // Optimistic concurrency: the ink revision the client last saw (0 = none).
      baseRevision: { type: "integer", minimum: 0, maximum: 1000000 },
      // homework-ink/1: { contract, width, height, strokes[{ points[[x, y(, t)]], tool?, color?, size? }] }, validated by the handler.
      ink: passthroughObject,
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    413: errorResponse,
    415: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTutorsHomeworkSessionBySessionIdInkSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkSessionBySessionIdInk",
  summary: "GET /api/tutors/homework/session/:sessionId/ink",
  params: homeworkSessionParams,
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { itemNumber: { type: "string", maxLength: 64 } },
  },
  // 409: the discovery release hold (discovery_review_required).
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const tutorsHomeworkSessionBySessionIdWorkRebindSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkSessionBySessionIdWorkRebind",
  summary: "POST /api/tutors/homework/session/:sessionId/work/rebind",
  params: homeworkSessionParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      itemNumber: homeworkItemNumber,
      questionRevision: { type: "integer", minimum: 1, maximum: 10000 },
      questionId: { type: "string", maxLength: 200 },
      baseRevision: { type: "integer", minimum: 0, maximum: 1000000 },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

// ---- CR-F: the authorized solution reveal (routes/homework-solution.ts) ----

export const tutorsHomeworkSessionBySessionIdSolutionRevealSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkSessionBySessionIdSolutionReveal",
  summary: "POST /api/tutors/homework/session/:sessionId/solution-reveal",
  params: homeworkSessionParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      // The item whose worked solution is asked for.
      itemNumber: homeworkItemNumber,
      // The question the client is showing (both optional). A stale one is a
      // 409 `stale_question_revision`.
      questionRevision: { type: "integer", minimum: 1, maximum: 10000 },
      questionId: { type: "string", maxLength: 200 },
      locale: { type: "string", maxLength: 32 },
    },
  },
  response: {
    // `solutionReveal.revealed`: the stored solution, how far it was checked
    // (`verification`, `basis`, `statement`) and `replayed`.
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    // `homework_helper_exhausted`, as on the message route.
    402: errorResponse,
    403: errorResponse,
    404: errorResponse,
    // `solution_reveal_not_eligible`, `unconfirmed_question`,
    // `stale_question_revision`, `session_already_completed`,
    // `assignment_cancelled`, `solution_reveal_in_progress` (retryable),
    // `solution_reveal_verification_required` (an operator restriction;
    // retryable), `profile_authority_withdrawn`.
    409: errorResponse,
    // `invalid_problem_number`; `solution_reveal_blocked` (a safety or
    // privacy policy refused the content).
    422: errorResponse,
    // `solution_reveal_unavailable` (retryable: the model could not make a
    // solution right now; nothing was recorded), the meter and audit 503s.
    503: errorResponse,
  },
} as const;

export const speechBuddySessionsSchema = {
  tags: ["Tutor"],
  operationId: "speechBuddySessions",
  summary: "POST /speech-buddy/sessions",
  body: passthroughObject,
  // 409: the discovery release hold (discovery_review_required); 503: the gate could not be read.
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 409: errorResponse, 502: errorResponse, 503: errorResponse },
} as const;

export const speechBuddySessionsByIdTurnSchema = {
  tags: ["Tutor"],
  operationId: "speechBuddySessionsByIdTurn",
  summary: "POST /speech-buddy/sessions/:id/turn",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: passthroughObject,
  // 409: the discovery release hold (discovery_review_required) or profile_changed; 503: the gate could not be read.
  response: { 200: passthroughObject, 400: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const speechBuddySessionsByIdEndSchema = {
  tags: ["Tutor"],
  operationId: "speechBuddySessionsByIdEnd",
  summary: "POST /speech-buddy/sessions/:id/end",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject },
} as const;

export const getSpeechBuddySessionsByIdStreamSchema = {
  tags: ["Tutor"],
  operationId: "getSpeechBuddySessionsByIdStream",
  summary: "GET /speech-buddy/sessions/:id/stream",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject },
} as const;

export const getTutorsCatalogSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsCatalog",
  summary: "GET /api/tutors/catalog",
  response: { 200: passthroughObject },
} as const;

export const getTutorsActiveByUserIdSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsActiveByUserId",
  summary: "GET /api/tutors/active/:userId",
  params: {
    type: "object",
    required: ["userId"],
    additionalProperties: true,
    properties: { userId: { type: "string" } },
  },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getTutorsEntitlementsByLearnerIdSchema = {
  tags: ["Tutor"],
  operationId: "getTutorsEntitlementsByLearnerId",
  summary: "GET /api/tutors/entitlements/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const tutorsSubscribeSchema = {
  tags: ["Tutor"],
  operationId: "tutorsSubscribe",
  summary: "POST /api/tutors/subscribe",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 409: errorResponse },
} as const;

export const tutorsSubscribeBundleSchema = {
  tags: ["Tutor"],
  operationId: "tutorsSubscribeBundle",
  summary: "POST /api/tutors/subscribe-bundle",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const tutorsUnsubscribeSchema = {
  tags: ["Tutor"],
  operationId: "tutorsUnsubscribe",
  summary: "POST /api/tutors/unsubscribe",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse },
} as const;

export const getTutorsSchema = {
  tags: ["Tutor"],
  operationId: "getTutors",
  summary: "GET /api/tutors",
  response: { 200: passthroughObject },
} as const;

export const getTutorsByTutorKeySchema = {
  tags: ["Tutor"],
  operationId: "getTutorsByTutorKey",
  summary: "GET /api/tutors/:tutorKey",
  params: {
    type: "object",
    required: ["tutorKey"],
    additionalProperties: true,
    properties: { tutorKey: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

export const tutorsByTutorKeyPlanSchema = {
  tags: ["Tutor"],
  operationId: "tutorsByTutorKeyPlan",
  summary: "POST /api/tutors/:tutorKey/plan",
  params: {
    type: "object",
    required: ["tutorKey"],
    additionalProperties: true,
    properties: { tutorKey: { type: "string" } },
  },
  body: passthroughObject,
  // 409: the discovery release hold (discovery_review_required); 503: the gate could not be read.
  response: { 200: passthroughObject, 400: errorResponse, 404: errorResponse, 409: errorResponse, 500: errorResponse, 503: errorResponse },
} as const;

// ── Wave E (S9): tutor agent session routes ─────────────────────────────────

export const agentSessionOpenSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentSessionOpen",
  summary: "POST /api/tutor/agent/session/open",
  body: {
    type: "object",
    required: ["learnerId", "tutorKey"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      tutorKey: { type: "string" },
      lessonRunId: { type: "string" },
      functioningLevel: { type: "string" },
      gradeBand: { type: "string" },
      deliveryLevel: { type: "string" },
      // Which of the tutor's OWN subjects the session is for (Sage: reading
      // or writing; Compass: executive-function or life). Ignored unless the
      // tutor owns it; absent means the tutor's first subject.
      subject: { type: "string" },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    503: errorResponse,
  },
} as const;

export const agentSessionTurnSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentSessionTurn",
  summary: "POST /api/tutor/agent/session/:sessionId/turn",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string" } },
  },
  body: {
    type: "object",
    required: ["learnerId", "observation"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      observation: passthroughObject,
    },
  },
  response: {
    200: passthroughObject,
    // C05: another delivery of the same receipt holds the decision claim —
    // explicit in-progress state, nothing to apply.
    202: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    // Also: the governing authority was withdrawn mid-session, or a required
    // support cannot be delivered (typed body, work preserved).
    409: errorResponse,
    422: errorResponse,
    // The governing profile could not be read (retryable, work preserved).
    503: errorResponse,
  },
} as const;

export const agentSessionCloseSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentSessionClose",
  summary: "POST /api/tutor/agent/session/:sessionId/close",
  params: {
    type: "object",
    required: ["sessionId"],
    additionalProperties: true,
    properties: { sessionId: { type: "string" } },
  },
  body: passthroughObject,
  // 409: the discovery release hold (discovery_review_required); 503: the gate could not be read.
  response: { 200: passthroughObject, 404: errorResponse, 409: errorResponse, 503: errorResponse },
} as const;

export const agentMemoriesListSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentMemoriesList",
  summary: "GET /api/tutor/agent/memories/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject },
} as const;

export const agentMemoryDeleteSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentMemoryDelete",
  summary: "DELETE /api/tutor/agent/memories/:learnerId/:memoryId",
  params: {
    type: "object",
    required: ["learnerId", "memoryId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, memoryId: { type: "string" } },
  },
  response: { 200: passthroughObject, 404: errorResponse },
} as const;

// ---- LJ WS5: homework reveal policy (LJ-D3) and work turn-in (WS7 shape) ----

const learnerIdParams = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string", maxLength: 128 } },
} as const;

export const getTutorsHomeworkRevealPolicySchema = {
  tags: ["Tutor"],
  operationId: "getTutorsHomeworkRevealPolicy",
  summary: "GET /api/tutors/homework/learner/:learnerId/reveal-policy",
  params: learnerIdParams,
  // homework-reveal-policy/1. Adults only (the learner's parent or a linked teacher).
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const putTutorsHomeworkRevealPolicySchema = {
  tags: ["Tutor"],
  operationId: "putTutorsHomeworkRevealPolicy",
  summary: "PUT /api/tutors/homework/learner/:learnerId/reveal-policy",
  params: learnerIdParams,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["enabled"],
    properties: { enabled: { type: "boolean" } },
  },
  // 503 `reveal_policy_storage_unavailable`: the policy store is not there yet; nothing changed.
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const tutorsHomeworkSessionBySessionIdInkTurnInSchema = {
  tags: ["Tutor"],
  operationId: "tutorsHomeworkSessionBySessionIdInkTurnIn",
  summary: "POST /api/tutors/homework/session/:sessionId/ink/turn-in",
  params: homeworkSessionParams,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["itemNumber", "questionRevision", "turnIn"],
    properties: {
      itemNumber: homeworkItemNumber,
      questionRevision: { type: "integer", minimum: 1, maximum: 10000 },
      questionId: { type: "string", maxLength: 300 },
      clientEventId: { type: "string", maxLength: 200 },
      // work-turn-in/1 (lib/homework-contracts.ts `workTurnInJsonSchema`), validated by the handler.
      turnIn: passthroughObject,
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;
