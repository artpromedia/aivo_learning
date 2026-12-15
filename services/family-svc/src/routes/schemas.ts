import { knowledgeCollectionResponseSchema } from "./recognition-schemas.js";

/**
 * Per-route Fastify JSON Schema definitions for `family-svc`.
 *
 * Generated via /tmp/wire_schemas.py to give every route a typed
 * envelope for the api-client drift gate. Response payloads are
 * passthrough objects (`additionalProperties: true`) because handlers
 * mostly return drizzle row shapes that vary across queries; capturing
 * every column per route would explode the file without meaningfully
 * improving client typing.
 */

export const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;
/**
 * 429 ONLY. @fastify/rate-limit's pre-handler refusal is
 * {statusCode, error, message}; Fastify serializes it through the route's 429
 * schema, and one naming only `error` reduced it to {"error":"Too Many
 * Requests"}, which the staging fixture controller cannot tell from a
 * handler's own 429 (so it never replayed a genuine pre-handler refusal).
 * Deliberately NOT errorResponse: that one also covers 5xx, where the
 * serializer must keep stripping internal error messages.
 */
export const rateLimitedResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" }, message: { type: "string" }, statusCode: { type: "integer" } },
} as const;


export const passthroughObject = {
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
  operationId: "familyHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;

export const getCollaborationByLearnerIdContributionsSchema = {
  tags: ["Family"],
  operationId: "getCollaborationByLearnerIdContributions",
  summary: "GET /api/family/collaboration/:learnerId/contributions",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const collaborationContributionOptOutSchema = {
  tags: ["Family"],
  operationId: "collaborationContributionOptOut",
  summary: "POST /api/family/collaboration/invites/:kind/:id/contribution-opt-out",
  params: {
    type: "object",
    required: ["kind", "id"],
    additionalProperties: true,
    properties: { kind: { type: "string" }, id: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 404: errorResponse },
} as const;

export const getCollaborationByLearnerIdMembersSchema = {
  tags: ["Family"],
  operationId: "getCollaborationByLearnerIdMembers",
  summary: "GET /api/family/collaboration/:learnerId/members",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const collaborationByLearnerIdInviteTeacherSchema = {
  tags: ["Family"],
  operationId: "collaborationByLearnerIdInviteTeacher",
  summary: "POST /api/family/collaboration/:learnerId/invite/teacher",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    402: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const collaborationByLearnerIdInviteCaregiverSchema = {
  tags: ["Family"],
  operationId: "collaborationByLearnerIdInviteCaregiver",
  summary: "POST /api/family/collaboration/:learnerId/invite/caregiver",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    402: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const collaborationByLearnerIdInviteTherapistSchema = {
  tags: ["Family"],
  operationId: "collaborationByLearnerIdInviteTherapist",
  summary: "POST /api/family/collaboration/:learnerId/invite/therapist",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    402: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const deleteCollaborationByLearnerIdMemberByMemberIdSchema = {
  tags: ["Family"],
  operationId: "deleteCollaborationByLearnerIdMemberByMemberId",
  summary: "DELETE /api/family/collaboration/:learnerId/member/:memberId",
  params: {
    type: "object",
    required: ["learnerId", "memberId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, memberId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const collaborationByLearnerIdInsightSchema = {
  tags: ["Family"],
  operationId: "collaborationByLearnerIdInsight",
  summary: "POST /api/family/collaboration/:learnerId/insight",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    403: errorResponse,
  },
} as const;

export const getCollaborationByLearnerIdBrainTeacherSchema = {
  tags: ["Family"],
  operationId: "getCollaborationByLearnerIdBrainTeacher",
  summary: "GET /api/family/collaboration/:learnerId/brain/teacher",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 503: errorResponse },
} as const;

export const getCollaborationByLearnerIdBrainCaregiverSchema = {
  tags: ["Family"],
  operationId: "getCollaborationByLearnerIdBrainCaregiver",
  summary: "GET /api/family/collaboration/:learnerId/brain/caregiver",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 503: errorResponse },
} as const;

export const getCollaborationByLearnerIdBrainTherapistSchema = {
  tags: ["Family"],
  operationId: "getCollaborationByLearnerIdBrainTherapist",
  summary: "GET /api/family/collaboration/:learnerId/brain/therapist",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 503: errorResponse },
} as const;

export const getCollaborationConnectedLearnersSchema = {
  tags: ["Family"],
  operationId: "getCollaborationConnectedLearners",
  summary: "GET /api/family/collaboration/connected-learners",
  response: { 200: passthroughArray },
} as const;

export const collaborationAcceptInviteSchema = {
  tags: ["Family"],
  operationId: "collaborationAcceptInvite",
  summary: "POST /api/family/collaboration/accept-invite",
  // Optional single-use token from the emailed accept link; absent ⇒ claim all
  // still-valid pending invites for the caller's verified address. Body is not
  // required (the discovery flow POSTs none), so it is intentionally loose.
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 409: errorResponse },
} as const;

export const getCollaborationPendingInvitesSchema = {
  tags: ["Family"],
  operationId: "getCollaborationPendingInvites",
  summary: "GET /api/family/collaboration/pending-invites",
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const collaborationDeclineInviteSchema = {
  tags: ["Family"],
  operationId: "collaborationDeclineInvite",
  summary: "POST /api/family/collaboration/decline-invite",
  // Optional single-use token (decline one invite); absent ⇒ decline every
  // pending invite for the caller's verified address. Body is not required.
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

// Sprint 3 (invite-flows): teacher → parent invites.
export const collaborationInviteParentSchema = {
  tags: ["Family"],
  operationId: "collaborationInviteParent",
  summary: "POST /api/family/collaboration/invite-parent",
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    402: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const collaborationInviteParentResendSchema = {
  tags: ["Family"],
  operationId: "collaborationInviteParentResend",
  summary: "POST /api/family/collaboration/invite-parent/:id/resend",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const collaborationInviteParentRevokeSchema = {
  tags: ["Family"],
  operationId: "collaborationInviteParentRevoke",
  summary: "DELETE /api/family/collaboration/invite-parent/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

export const getCollaborationInviteParentByTeacherSchema = {
  tags: ["Family"],
  operationId: "getCollaborationInviteParentByTeacher",
  summary: "GET /api/family/collaboration/invite-parent (teacher's outgoing invites)",
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

// Sprint 5 (invite-flows): generic resend/revoke for any of the four
// invite kinds (teacher, caregiver, therapist, teacher_parent). The
// :kind param picks the table; :id picks the row.
export const collaborationInviteResendSchema = {
  tags: ["Family"],
  operationId: "collaborationInviteResend",
  summary: "POST /api/family/collaboration/invites/:kind/:id/resend",
  params: {
    type: "object",
    required: ["kind", "id"],
    additionalProperties: true,
    properties: { kind: { type: "string" }, id: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const collaborationInviteRevokeSchema = {
  tags: ["Family"],
  operationId: "collaborationInviteRevoke",
  summary: "DELETE /api/family/collaboration/invites/:kind/:id",
  params: {
    type: "object",
    required: ["kind", "id"],
    additionalProperties: true,
    properties: { kind: { type: "string" }, id: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse },
} as const;

// Sprint 4 (invite-flows): unified teacher roster.
export const getTeacherRosterSchema = {
  tags: ["Family"],
  operationId: "getTeacherRoster",
  summary: "GET /api/teacher/roster",
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const enrollLearnerSchema = {
  tags: ["Family"],
  operationId: "teacherEnrollLearner",
  summary: "POST /api/teacher/enroll",
  body: passthroughObject,
  response: {
    201: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

const exportedIepRecords = {
  type: "object",
  required: ["profile", "goals"],
  properties: {
    profile: { ...passthroughObject, nullable: true },
    goals: passthroughArray,
  },
} as const;

export const getDataExportByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getDataExportByLearnerId",
  summary: "GET /api/family/data-export/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: {
      ...passthroughObject,
      required: ["iep"],
      properties: {
        iep: {
          ...exportedIepRecords,
          properties: {
            ...exportedIepRecords.properties,
            legacyHistory: {
              ...exportedIepRecords,
              description: "Previously exported legacy IEP records retained for portability after canonical cutover.",
            },
          },
        },
      },
    },
    401: errorResponse, 403: errorResponse, 404: errorResponse, 503: errorResponse,
  },
} as const;

export const getIepGoalsSchema = {
  tags: ["Family"],
  operationId: "getIepGoals",
  summary: "GET /api/family/iep-goals",
  response: {
    200: {
      type: "object",
      required: ["goals"],
      properties: {
        goals: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "learnerId", "title", "progressPct", "status"],
            properties: {
              id: { type: "string" },
              learnerId: { type: "string" },
              title: { type: "string" },
              progressPct: {
                type: "number",
                nullable: true,
                description: "Recorded percentage, or null when unmeasured.",
              },
              targetDate: { type: "string" },
              status: { type: "string" },
            },
          },
        },
      },
    },
    503: errorResponse,
  },
} as const;

export const getTherapyGoalsSchema = {
  tags: ["Family"],
  operationId: "getTherapyGoals",
  summary: "GET /api/family/therapy-goals",
  response: { 200: passthroughObject },
} as const;

export const createTherapyGoalSchema = {
  tags: ["Family"],
  operationId: "createTherapyGoal",
  summary: "POST /api/family/therapy-goals",
  body: {
    type: "object",
    required: ["learnerId", "goalText"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      goalText: { type: "string", minLength: 1 },
      domain: { type: "string" },
    },
  },
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse },
} as const;

export const createTherapySessionSchema = {
  tags: ["Family"],
  operationId: "createTherapySession",
  summary: "POST /api/family/therapy-sessions",
  body: {
    type: "object",
    required: ["learnerId", "outcome"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      // SOAP-ish capture from the mobile/web therapist note form.
      outcome: { type: "string", minLength: 1 },
      skillTargeted: { type: "string" },
      method: { type: "string" },
      recommendations: { type: "string" },
      durationMinutes: { type: "number" },
      sessionDate: { type: "string" },
      goalIds: { type: "array", items: { type: "string" } },
    },
  },
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const createTeacherInsightSchema = {
  tags: ["Family"],
  operationId: "createTeacherInsight",
  summary: "POST /api/family/teacher-insights",
  body: {
    type: "object",
    required: ["learnerId", "insightText"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      insightText: { type: "string", minLength: 1 },
      domain: { type: "string" },
    },
  },
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const familyHealthRootSchema = {
  tags: ["Family"],
  operationId: "familyHealthRoot",
  summary: "GET /health",
  response: { 200: passthroughObject },
} as const;

export const getHealth2Schema = {
  tags: ["Family"],
  operationId: "getHealth2",
  summary: "GET /api/family/health",
  response: { 200: passthroughObject },
} as const;

export const getIepByLearnerIdGoalsSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdGoals",
  summary: "GET /api/family/iep/:learnerId/goals",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepByLearnerIdGoalsByGoalIdSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdGoalsByGoalId",
  summary: "GET /api/family/iep/:learnerId/goals/:goalId",
  params: {
    type: "object",
    required: ["learnerId", "goalId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, goalId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepByLearnerIdProfileSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdProfile",
  summary: "GET /api/family/iep/:learnerId/profile",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepByLearnerIdDocumentsSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdDocuments",
  summary: "GET /api/family/iep/:learnerId/documents",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getIepByLearnerIdProgressSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdProgress",
  summary: "GET /api/family/iep/:learnerId/progress",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepByLearnerIdReportSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdReport",
  summary: "GET /api/family/iep/:learnerId/report",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepByLearnerIdDapeProfileSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdDapeProfile",
  summary: "GET /api/family/iep/:learnerId/dape/profile",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getIepByLearnerIdDapeActivitySchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdDapeActivity",
  summary: "GET /api/family/iep/:learnerId/dape/activity",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getIepByLearnerIdDapeProgressSchema = {
  tags: ["Family"],
  operationId: "getIepByLearnerIdDapeProgress",
  summary: "GET /api/family/iep/:learnerId/dape/progress",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getInterestsByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getInterestsByLearnerId",
  summary: "GET /api/family/interests/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const interestsByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "interestsByLearnerId",
  summary: "POST /api/family/interests/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    201: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const deleteInterestsByLearnerIdBySignalIdSchema = {
  tags: ["Family"],
  operationId: "deleteInterestsByLearnerIdBySignalId",
  summary: "DELETE /api/family/interests/:learnerId/:signalId",
  params: {
    type: "object",
    required: ["learnerId", "signalId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, signalId: { type: "string" } },
  },
  response: { 200: passthroughObject, 204: errorResponse, 403: errorResponse, 429: rateLimitedResponse },
} as const;

export const languageProfileByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "languageProfileByLearnerId",
  summary: "POST /api/family/language-profile/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const getLanguageProfileByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getLanguageProfileByLearnerId",
  summary: "GET /api/family/language-profile/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const languageProfileByLearnerIdCoughdropSyncSchema = {
  tags: ["Family"],
  operationId: "languageProfileByLearnerIdCoughdropSync",
  summary: "POST /api/family/language-profile/:learnerId/coughdrop-sync",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    422: errorResponse,
    500: errorResponse,
    502: errorResponse,
  },
} as const;

export const getLanguageProfileByLearnerIdCoughdropSyncStatusSchema = {
  tags: ["Family"],
  operationId: "getLanguageProfileByLearnerIdCoughdropSyncStatus",
  summary: "GET /api/family/language-profile/:learnerId/coughdrop-sync/status",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getObservationsSchema = {
  tags: ["Family"],
  operationId: "getObservations",
  summary: "GET /api/family/observations",
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const observationsSchema = {
  tags: ["Family"],
  operationId: "observations",
  summary: "POST /api/family/observations",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
} as const;

export const updateObservationSchema = {
  tags: ["Family"],
  operationId: "updateObservation",
  summary: "PATCH /api/family/observations/:id",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

export const getLearnerSettingsByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getLearnerSettingsByLearnerId",
  summary: "GET /api/family/learner-settings/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const updateLearnerSettingsByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "updateLearnerSettingsByLearnerId",
  summary: "PUT /api/family/learner-settings/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  // 400: BX06 closed-key alignmentPreferences validation.
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const getInboxByParentIdSchema = {
  tags: ["Family"],
  operationId: "getInboxByParentId",
  summary: "GET /api/family/inbox/:parentId",
  params: {
    type: "object",
    required: ["parentId"],
    additionalProperties: true,
    properties: { parentId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const updateInboxByNotificationIdReadSchema = {
  tags: ["Family"],
  operationId: "updateInboxByNotificationIdRead",
  summary: "PUT /api/family/inbox/:notificationId/read",
  params: {
    type: "object",
    required: ["notificationId"],
    additionalProperties: true,
    properties: { notificationId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const updateInboxByNotificationIdDismissSchema = {
  tags: ["Family"],
  operationId: "updateInboxByNotificationIdDismiss",
  summary: "PUT /api/family/inbox/:notificationId/dismiss",
  params: {
    type: "object",
    required: ["notificationId"],
    additionalProperties: true,
    properties: { notificationId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getActivityFeedByParentIdSchema = {
  tags: ["Family"],
  operationId: "getActivityFeedByParentId",
  summary: "GET /api/family/activity-feed/:parentId",
  params: {
    type: "object",
    required: ["parentId"],
    additionalProperties: true,
    properties: { parentId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      properties: {
        activities: passthroughArray,
        // D10: owned learners (`relationship: "owner"`) and live co-parent
        // seats (`relationship: "co_parent"`, with the seat's own
        // `permissions`). A co-parent entry is never a full guardian.
        learners: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name", "relationship"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              relationship: { type: "string", enum: ["owner", "co_parent"] },
              permissions: { type: "array", items: { type: "string" } },
            },
          },
        },
      },
    },
    403: errorResponse,
    // D10: the roster read failed — never a 200 with an empty roster.
    503: {
      type: "object",
      required: ["error", "code", "source", "retryable"],
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        code: { type: "string" },
        source: { type: "string" },
        retryable: { type: "boolean" },
      },
    },
  },
} as const;

export const getMilestonesByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getMilestonesByLearnerId",
  summary: "GET /api/family/milestones/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getStreaksByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getStreaksByLearnerId",
  summary: "GET /api/family/streaks/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getSummaryByParentIdSchema = {
  tags: ["Family"],
  operationId: "getSummaryByParentId",
  summary: "GET /api/family/summary/:parentId",
  params: {
    type: "object",
    required: ["parentId"],
    additionalProperties: true,
    properties: { parentId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getRecommendationsByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getRecommendationsByLearnerId",
  summary: "GET /api/family/recommendations/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const recommendationsByLearnerIdByRecIdRespondSchema = {
  tags: ["Family"],
  operationId: "recommendationsByLearnerIdByRecIdRespond",
  summary: "POST /api/family/recommendations/:learnerId/:recId/respond",
  params: {
    type: "object",
    required: ["learnerId", "recId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, recId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    401: errorResponse,
    422: errorResponse,
    500: errorResponse,
    502: errorResponse,
    503: errorResponse,
  },
} as const;

export const getRecommendationsByLearnerIdHistorySchema = {
  tags: ["Family"],
  operationId: "getRecommendationsByLearnerIdHistory",
  summary: "GET /api/family/recommendations/:learnerId/history",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getRecommendationsByLearnerIdConflictsSchema = {
  tags: ["Family"],
  operationId: "getRecommendationsByLearnerIdConflicts",
  summary: "GET /api/family/recommendations/:learnerId/conflicts",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const internalSpeechBuddyConsentVerifySchema = {
  tags: ["Family"],
  operationId: "internalSpeechBuddyConsentVerify",
  summary: "POST /api/family/internal/speech-buddy/consent/verify",
  body: passthroughObject,
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 404: errorResponse },
} as const;

const learnerIdParam = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" } },
} as const;

export const getSpeechBuddyConsentSchema = {
  tags: ["Family"],
  operationId: "getSpeechBuddyConsent",
  summary: "GET /api/family/speech-buddy/consent/:learnerId",
  params: learnerIdParam,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const grantSpeechBuddyConsentSchema = {
  tags: ["Family"],
  operationId: "grantSpeechBuddyConsent",
  summary: "POST /api/family/speech-buddy/consent/:learnerId",
  params: learnerIdParam,
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const revokeSpeechBuddyConsentSchema = {
  tags: ["Family"],
  operationId: "revokeSpeechBuddyConsent",
  summary: "POST /api/family/speech-buddy/consent/:learnerId/revoke",
  params: learnerIdParam,
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const transitionByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "transitionByLearnerId",
  summary: "POST /api/family/transition/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getTransitionByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getTransitionByLearnerId",
  summary: "GET /api/family/transition/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getWhatsWorkingByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getWhatsWorkingByLearnerId",
  summary: "GET /api/family/whats-working/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 403: errorResponse, 429: rateLimitedResponse },
} as const;

export const getTeacherWhatsWorkingByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getTeacherWhatsWorkingByLearnerId",
  summary: "GET /api/family/teacher/whats-working/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: { type: "object", additionalProperties: true, properties: {} },
  response: { 200: passthroughObject, 403: errorResponse, 429: rateLimitedResponse },
} as const;

export const whatsWorkingByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "whatsWorkingByLearnerId",
  summary: "POST /api/family/whats-working/:learnerId",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 403: errorResponse, 413: errorResponse, 429: rateLimitedResponse },
} as const;

// ---------- parent-flow learner reads (engagement.ts + reports-recs.ts) ----------
// Phase 2/3 OpenAPI completeness: these dashboard/mastery/brain/report reads were registered
// without a `schema`, so they were under-described in the generated spec. Passthrough responses
// match the rest of this file (handlers return varying drizzle row shapes).
export const getLearnersByLearnerIdEngagementSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdEngagement",
  summary: "GET /api/family/learners/:learnerId/engagement",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse, 503: errorResponse },
} as const;

export const getLearnersByLearnerIdMasterySchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdMastery",
  summary: "GET /api/family/learners/:learnerId/mastery",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getLearnersByLearnerIdBrainSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdBrain",
  summary: "GET /api/family/learners/:learnerId/brain",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getLearnersByLearnerIdReportsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdReports",
  summary: "GET /api/family/learners/:learnerId/reports",
  params: learnerIdParam,
  response: { 200: passthroughArray, 403: errorResponse, 503: errorResponse },
} as const;

// Learner-scoped guardian gradebook (ADR 0015 / P-16): the teacher-graded
// assignment rows + weighted summary shared by the web and mobile gradebooks.
export const getLearnersByLearnerIdGradebookSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdGradebook",
  summary: "GET /api/family/learners/:learnerId/gradebook",
  params: learnerIdParam,
  response: { 200: passthroughObject, 400: errorResponse, 403: errorResponse },
} as const;

export const postLearnersByLearnerIdReportsRequestSchema = {
  tags: ["Family"],
  operationId: "postLearnersByLearnerIdReportsRequest",
  summary: "POST /api/family/learners/:learnerId/reports/request",
  params: learnerIdParam,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      type: { type: "string", maxLength: 64 },
      note: { type: "string", maxLength: 2000 },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["requested", "ticketId"],
      additionalProperties: false,
      properties: {
        requested: { type: "boolean" },
        ticketId: { type: "string" },
        deduped: { type: "boolean" },
      },
    },
    403: errorResponse,
    404: errorResponse,
  },
} as const;

/**
 * Cursor-paged session list (services/family-svc/src/lib/session-page.ts).
 * The query values carry no JSON-Schema `type` on purpose: Fastify would
 * otherwise reject a malformed or repeated value BEFORE the handler, i.e.
 * before the learner-read decision and with its own body. The handler
 * validates them AFTER that decision (a refused caller is refused exactly as
 * before) and answers malformed values with the service's typed 400
 * `{ error, code, message }` (code invalid_session_page_limit /
 * invalid_session_page_cursor).
 */
export const getLearnersByLearnerIdSessionsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdSessions",
  summary: "GET /api/family/learners/:learnerId/sessions",
  description:
    "The learner's lesson sessions, newest first in the total order (startsAt desc, id desc) at millisecond precision. " +
    "With no query parameters: the 20 most recent. To page, send the startsAt and id of the oldest row held as before + beforeId " +
    "(both or neither); rows strictly older than that cursor come back. Ask for limit = pageSize + 1: more rows exist iff the extra row is returned. " +
    "endsAt is the recorded completion time, or null when the session never completed (its end is unknown).",
  params: learnerIdParam,
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      limit: { description: "Integer 1..51 (default 20)." },
      before: { description: "ISO-8601 timestamp with offset: startsAt of the oldest row the client holds. Requires beforeId." },
      beforeId: { description: "uuid: id of that row. Requires before." },
    },
  },
  response: { 200: passthroughArray, 400: errorResponse, 403: errorResponse },
} as const;

export const getLearnersByLearnerIdDetailSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdDetail",
  summary: "GET /api/family/learners/:learnerId/detail",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const getLearnersByLearnerIdLessonRunsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdLessonRuns",
  summary: "GET /api/family/learners/:learnerId/lesson-runs",
  params: learnerIdParam,
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

/** Navigation-badge counters. Both return a single non-negative integer the
 *  clients render as a badge; the shape is pinned so a client can rely on
 *  `count` rather than probing the payload. */
const countResponse = {
  type: "object",
  required: ["count"],
  properties: { count: { type: "integer", minimum: 0 } },
  additionalProperties: false,
} as const;

/**
 * The teacher attention badge, which carries more than a count (GL-F09).
 *
 * `additionalProperties: false` on a response schema makes Fastify STRIP
 * anything not listed, so the two D03 attention lists and the partial flag
 * have to be declared here or they would be silently dropped on the way out
 * — a count that quietly claimed to cover the whole roster is exactly the
 * defect CC-06 set out to fix.
 */
const teacherAttentionCountResponse = {
  type: "object",
  required: ["count", "measuredDifficulty", "needsFirstEvidence", "partial"],
  properties: {
    count: { type: "integer", minimum: 0 },
    /** A CURRENT measurement below the threshold. */
    measuredDifficulty: { type: "integer", minimum: 0 },
    /** No mastery observation yet — needs an assessment, not an intervention. */
    needsFirstEvidence: { type: "integer", minimum: 0 },
    /** True when the roster exceeded the server's scan bound, so the count is partial. */
    partial: { type: "boolean" },
  },
  additionalProperties: false,
} as const;

export const getTeacherAttentionCountSchema = {
  tags: ["Family"],
  operationId: "getTeacherAttentionCount",
  summary: "GET /api/family/teacher/attention-count",
  response: { 200: teacherAttentionCountResponse, 401: errorResponse },
} as const;

export const getTeacherTodaySchema = {
  tags: ["Family"],
  operationId: "getTeacherToday",
  summary: "GET /api/family/teacher/today",
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: { limit: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    401: errorResponse,
    403: errorResponse,
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const getTherapistNotesDueCountSchema = {
  tags: ["Family"],
  operationId: "getTherapistNotesDueCount",
  summary: "GET /api/family/therapist/notes-due-count",
  response: { 200: countResponse, 401: errorResponse },
} as const;

export const getTherapistTodaySchema = {
  tags: ["Family"],
  operationId: "getTherapistToday",
  summary: "GET /api/family/therapist/today",
  response: { 200: passthroughArray, 401: errorResponse },
} as const;

export const getLearnersByLearnerIdDashboardSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdDashboard",
  summary: "GET /api/family/learners/:learnerId/dashboard",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const getLearnersByLearnerIdCalendarSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdCalendar",
  summary: "GET /api/family/learners/:learnerId/calendar",
  params: learnerIdParam,
  // D2: `month=YYYY-MM` (UTC) answers that month, bounded at 500 sessions,
  // as an object; without it, the newest 20 as a bare array (old clients).
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { month: { type: "string", description: "YYYY-MM (UTC)" } },
  },
  response: {
    200: {
      oneOf: [
        passthroughArray,
        {
          type: "object",
          required: ["month", "events", "truncated"],
          additionalProperties: true,
          properties: {
            month: { type: "string" },
            events: passthroughArray,
            truncated: { type: "boolean" },
          },
        },
      ],
    },
    400: errorResponse,
    403: errorResponse,
  },
} as const;

export const getLearnersByLearnerIdRewardsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdRewards",
  summary: "GET /api/family/learners/:learnerId/rewards",
  params: learnerIdParam,
  response: {
    200: {
      type: "object",
      required: ["learnerId", "stars", "currentStreakDays", "badges", "milestones"],
      additionalProperties: true,
      properties: {
        learnerId: { type: "string" },
        stars: { type: "number" },
        currentStreakDays: { type: "number" },
        longestStreakDays: { type: "number" },
        lessonsCompleted: { type: "number" },
        badges: {
          type: "array",
          items: {
            type: "object",
            required: ["key"],
            additionalProperties: true,
            properties: { key: { type: "string" }, earnedAt: { type: "string" } },
          },
        },
        milestones: passthroughArray,
      },
    },
    403: errorResponse,
  },
} as const;

export const getLearnersByLearnerIdAssessmentSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdAssessment",
  summary: "GET /api/family/learners/:learnerId/assessment",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse },
} as const;

export const patchLearnersByLearnerIdAssessmentSectionSchema = {
  tags: ["Family"],
  operationId: "patchLearnersByLearnerIdAssessmentSection",
  summary: "PATCH /api/family/learners/:learnerId/assessment/:sectionId",
  params: {
    type: "object",
    required: ["learnerId", "sectionId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, sectionId: { type: "string" } },
  },
  body: passthroughObject,
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getLearnersByLearnerIdActivitySchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdActivity",
  summary: "GET /api/family/learners/:learnerId/activity",
  params: learnerIdParam,
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const getLearnersByLearnerIdTutorsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdTutors",
  summary: "GET /api/family/learners/:learnerId/tutors",
  params: learnerIdParam,
  response: { 200: passthroughArray, 403: errorResponse },
} as const;

export const postLearnersByLearnerIdBrainApprovalSchema = {
  tags: ["Family"],
  operationId: "postLearnersByLearnerIdBrainApproval",
  summary: "POST /api/family/learners/:learnerId/brain-approval",
  description:
    "Mirror a parent's web-BFF brain approval into the SHARED brain_states row (create it if the " +
    "learner was onboarded web-locally) so learning-svc's teach gates open in the microservices " +
    "topology. Parent-owner or PLATFORM_ADMIN only.",
  params: learnerIdParam,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      approvalStatus: { type: "string", enum: ["approved", "amended"] },
      functioningLevel: { type: "string" },
      masteryLevels: { type: "object", additionalProperties: true },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["learnerId", "approvalStatus", "version", "created"],
      additionalProperties: true,
      properties: {
        learnerId: { type: "string" },
        approvalStatus: { type: "string" },
        version: { type: "number" },
        created: { type: "boolean" },
      },
    },
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    // ADR 0012 retirement (GL-A1-6): with AIVO_BRAIN_CANONICAL_WRITES
    // enforced this workaround route is gone on purpose — 410 names the
    // canonical writer so callers migrate instead of retrying.
    410: {
      type: "object",
      required: ["error", "code", "canonical"],
      additionalProperties: false,
      properties: {
        error: { type: "string" },
        code: { type: "string" },
        canonical: { type: "string" },
      },
    },
  },
} as const;

export const getLearnerQuizzesSchema = {
  tags: ["Family"],
  operationId: "getLearnerQuizzes",
  summary: "GET /api/family/learner/quizzes",
  description:
    "PUBLISHED teacher quizzes available to the AUTHENTICATED learner (LEARNER token only). Scope: " +
    "quizzes authored by a teacher with an ACCEPTED learner_teachers link to this learner OR whose " +
    "classroom actively enrolls the learner — the same relationships the submit endpoint authorizes. " +
    "Each row carries the learner's own submission status (submitted + score) so the client never " +
    "fabricates a 'done' state.",
  response: {
    200: {
      type: "object",
      required: ["quizzes"],
      additionalProperties: true,
      properties: {
        quizzes: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "title", "questionCount", "submitted"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              subject: { type: ["string", "null"] },
              description: { type: ["string", "null"] },
              questionCount: { type: "number" },
              submitted: { type: "boolean" },
              score: { type: ["number", "null"] },
              maxScore: { type: ["number", "null"] },
              pctCorrect: { type: ["number", "null"] },
              submittedAt: { type: ["string", "null"] },
            },
          },
        },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

// ---------- teacher syllabus list (teacher.ts) ----------

const syllabusAlignmentEntry = {
  type: "object",
  required: ["subject", "tutorId", "tutorName", "confidence", "matchedTerms"],
  additionalProperties: true,
  properties: {
    subject: { type: "string" },
    tutorId: { type: "string" },
    tutorName: { type: "string" },
    confidence: { type: "number" },
    matchedTerms: { type: "array", items: { type: "string" } },
  },
} as const;

export const getTeacherSyllabusSchema = {
  tags: ["Family"],
  operationId: "getTeacherSyllabus",
  summary: "GET /api/family/teacher/syllabus",
  description: "The authenticated teacher's own syllabus uploads (newest first) with alignment + status.",
  response: {
    200: {
      type: "object",
      required: ["uploads", "alignedSubjects"],
      additionalProperties: true,
      properties: {
        uploads: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "filename", "contentType", "bytes", "uploadedAt", "status", "alignment"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              filename: { type: "string" },
              contentType: { type: "string" },
              bytes: { type: "number" },
              uploadedAt: { type: "string" },
              status: { type: "string", enum: ["aligned", "stored"] },
              alignment: { type: "array", items: syllabusAlignmentEntry },
            },
          },
        },
        alignedSubjects: { type: "array", items: { type: "string" } },
      },
    },
    401: errorResponse,
  },
} as const;

// ---------------------------------------------------------------------------
// GEN-ED Curriculum Alignment (ADR 0013): parent requests, teacher workspace,
// and the parent hub. Passthrough envelopes (same rationale as above — the
// handlers return composed row shapes); params are typed so the api-client
// drift gate sees the full path contract.
// ---------------------------------------------------------------------------

const learnerIdParams = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" } },
} as const;

const requestIdParams = {
  type: "object",
  required: ["requestId"],
  additionalProperties: true,
  properties: { requestId: { type: "string" } },
} as const;

const documentIdParams = {
  type: "object",
  required: ["documentId"],
  additionalProperties: true,
  properties: { documentId: { type: "string" } },
} as const;

const versionIdParams = {
  type: "object",
  required: ["versionId"],
  additionalProperties: true,
  properties: { versionId: { type: "string" } },
} as const;

export const createCurriculumRequestSchema = {
  tags: ["Curriculum"],
  operationId: "createCurriculumRequest",
  summary: "POST /api/learners/:learnerId/curriculum-requests",
  params: learnerIdParams,
  response: {
    200: passthroughObject, // idempotent duplicate merge
    201: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const listLearnerCurriculumRequestsSchema = {
  tags: ["Curriculum"],
  operationId: "listLearnerCurriculumRequests",
  summary: "GET /api/learners/:learnerId/curriculum-requests",
  params: learnerIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const listTeacherCurriculumRequestsSchema = {
  tags: ["Curriculum"],
  operationId: "listTeacherCurriculumRequests",
  summary: "GET /api/teacher/curriculum-requests",
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const actOnCurriculumRequestSchema = {
  tags: ["Curriculum"],
  operationId: "actOnCurriculumRequest",
  summary: "PATCH /api/curriculum-requests/:requestId",
  params: requestIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

export const resendCurriculumRequestSchema = {
  tags: ["Curriculum"],
  operationId: "resendCurriculumRequest",
  summary: "POST /api/curriculum-requests/:requestId/resend",
  params: requestIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const cancelCurriculumRequestSchema = {
  tags: ["Curriculum"],
  operationId: "cancelCurriculumRequest",
  summary: "POST /api/curriculum-requests/:requestId/cancel",
  params: requestIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

export const getLearnerCurriculumHubSchema = {
  tags: ["Curriculum"],
  operationId: "getLearnerCurriculumHub",
  summary: "GET /api/family/learners/:learnerId/curriculum",
  params: learnerIdParams,
  response: {
    200: {
      ...passthroughObject,
      required: ["parentHomeCurriculum"],
      properties: {
        parentHomeCurriculum: {
          type: "object",
          required: ["enabled", "eligible", "reason"],
          additionalProperties: false,
          properties: {
            enabled: { type: "boolean" },
            eligible: { type: "boolean" },
            reason: {
              anyOf: [
                { type: "string", enum: ["flag_off", "not_owner", "school_enrolled"] },
                { type: "null" },
              ],
            },
          },
        },
        subjects: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: true,
            required: ["honesty"],
            properties: {
              state: { type: "string" },
              honesty: {
                type: "object",
                required: ["state", "standardsStandIn"],
                additionalProperties: false,
                properties: {
                  state: {
                    anyOf: [
                      { type: "string", enum: ["aligned", "label_only", "stand_in", "fallback"] },
                      { type: "null" },
                    ],
                  },
                  standardsStandIn: {
                    anyOf: [
                      {
                        type: "object",
                        required: ["framework", "reason"],
                        additionalProperties: false,
                        properties: {
                          framework: { type: "string" },
                          reason: { type: "string" },
                        },
                      },
                      { type: "null" },
                    ],
                  },
                },
              },
            },
          },
        },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const uploadCurriculumDocumentSchema = {
  tags: ["Curriculum"],
  operationId: "uploadCurriculumDocument",
  summary: "POST /api/teacher/curriculum/documents",
  response: {
    201: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    413: errorResponse,
    422: errorResponse,
  },
} as const;

export const listCurriculumDocumentsSchema = {
  tags: ["Curriculum"],
  operationId: "listCurriculumDocuments",
  summary: "GET /api/teacher/curriculum/documents",
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const downloadCurriculumDocumentSchema = {
  tags: ["Curriculum"],
  operationId: "downloadCurriculumDocument",
  summary: "GET /api/teacher/curriculum/documents/:documentId/download",
  params: documentIdParams,
  // 200 streams the stored bytes (serialization is bypassed for streams);
  // declared as an object so the spec carries a content entry.
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    410: errorResponse,
  },
} as const;

export const parseCurriculumDocumentSchema = {
  tags: ["Curriculum"],
  operationId: "parseCurriculumDocument",
  summary: "POST /api/teacher/curriculum/documents/:documentId/parse",
  params: documentIdParams,
  response: {
    200: passthroughObject,
    202: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
  },
} as const;

/**
 * D13: DELETE /api/teacher/curriculum/documents/:documentId — the uploading
 * teacher removes their own document while no version was ever published
 * from it (drafts only; published evidence stays). Refusals carry a code.
 */
const curriculumDocumentDeleteRefusal = {
  type: "object",
  required: ["error", "code"],
  additionalProperties: true,
  properties: {
    error: { type: "string" },
    code: {
      type: "string",
      enum: [
        "invalid_document_id",
        "document_not_found",
        "document_has_published_version",
        "document_in_use",
        "document_parse_in_progress",
        "audit_unavailable",
        "document_delete_failed",
      ],
    },
    versionIds: { type: "array", items: { type: "string" } },
    references: { type: "array", items: { type: "string" } },
  },
} as const;

export const deleteCurriculumDocumentSchema = {
  tags: ["Curriculum"],
  operationId: "deleteCurriculumDocument",
  summary: "DELETE /api/teacher/curriculum/documents/:documentId",
  description:
    "Removes the caller's own uploaded curriculum document, its parse jobs and its never-published draft " +
    "versions, then the stored file. Refused (409) once any version was published from the document, or " +
    "while a version is referenced by an assignment, weekly plan, curriculum request, classroom alignment, " +
    "source sync, pacing plan or receipt, holiday plan item, superseding version or planning-assistant " +
    "session, or while a parse is running. 503 audit_unavailable (retryable): the audit write failed and " +
    "nothing changed. 500 document_delete_failed: any other failure; nothing changed, a retry fails the same way.",
  params: documentIdParams,
  response: {
    200: {
      type: "object",
      required: ["deleted", "documentId", "deletedVersionIds", "storedObjectRemoved"],
      additionalProperties: false,
      properties: {
        deleted: { type: "boolean" },
        documentId: { type: "string" },
        deletedVersionIds: { type: "array", items: { type: "string" } },
        /** false: the rows are gone but the store refused the object delete (logged for cleanup). */
        storedObjectRemoved: { type: "boolean" },
      },
    },
    400: curriculumDocumentDeleteRefusal,
    401: errorResponse,
    403: errorResponse,
    404: curriculumDocumentDeleteRefusal,
    409: curriculumDocumentDeleteRefusal,
    500: curriculumDocumentDeleteRefusal,
    503: curriculumDocumentDeleteRefusal,
  },
} as const;

export const listCurriculumVersionsSchema = {
  tags: ["Curriculum"],
  operationId: "listCurriculumVersions",
  summary: "GET /api/teacher/curriculum/versions",
  // D13: without `status`, ARCHIVED versions are left out.
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { status: { type: "string", description: "One version status; without it, every status but ARCHIVED" } },
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

export const getCurriculumVersionSchema = {
  tags: ["Curriculum"],
  operationId: "getCurriculumVersion",
  summary: "GET /api/teacher/curriculum/versions/:versionId",
  params: versionIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

// SG05 (contract §1): a 409 from these routes is either the plain
// "version is immutable" error or a `RevisionConflict`
// ({ code: "revision_conflict", currentRevision, diff, version, units }) —
// passthrough so the conflict payload is never stripped.
export const getCurriculumObjectiveSourceSchema = {
  tags: ["Curriculum"],
  operationId: "getCurriculumObjectiveSource",
  summary: "GET /api/teacher/curriculum/versions/:versionId/objectives/:objectiveId/source",
  params: {
    type: "object",
    required: ["versionId", "objectiveId"],
    additionalProperties: true,
    properties: { versionId: { type: "string" }, objectiveId: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: passthroughObject,
  },
} as const;

export const saveCurriculumVersionContentSchema = {
  tags: ["Curriculum"],
  operationId: "saveCurriculumVersionContent",
  summary: "PUT /api/teacher/curriculum/versions/:versionId/content",
  params: versionIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: passthroughObject,
    428: passthroughObject,
  },
} as const;

const pacingApplicationStatusEnum = { type: "string", enum: ["applied", "pending", "failed", "unknown"] } as const;

export const getCurriculumApplicationStatusSchema = {
  tags: ["Curriculum"],
  operationId: "getCurriculumApplicationStatus",
  summary: "GET /api/teacher/curriculum/versions/:versionId/application-status",
  params: versionIdParams,
  response: {
    200: {
      type: "object",
      required: ["versionId", "pacing", "scopes"],
      additionalProperties: false,
      properties: {
        versionId: { type: "string" },
        pacing: {
          type: "object",
          required: ["status", "receiptId", "appliedAt"],
          additionalProperties: false,
          properties: {
            status: pacingApplicationStatusEnum,
            receiptId: { type: ["string", "null"] },
            appliedAt: { type: ["string", "null"] },
          },
        },
        scopes: {
          type: "array",
          items: {
            type: "object",
            required: ["scopeType", "scopeId", "status", "receiptId"],
            additionalProperties: false,
            properties: {
              scopeType: { type: "string" },
              scopeId: { type: "string" },
              status: pacingApplicationStatusEnum,
              receiptId: { type: ["string", "null"] },
              detail: { type: ["string", "null"] },
            },
          },
        },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const updateCurriculumVersionMetaSchema = {
  tags: ["Curriculum"],
  operationId: "updateCurriculumVersionMeta",
  summary: "PATCH /api/teacher/curriculum/versions/:versionId",
  params: versionIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: passthroughObject,
  },
} as const;

export const saveCurriculumVersionUnitsSchema = {
  tags: ["Curriculum"],
  operationId: "saveCurriculumVersionUnits",
  summary: "PUT /api/teacher/curriculum/versions/:versionId/units",
  params: versionIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: passthroughObject,
  },
} as const;

export const validateCurriculumStandardsSchema = {
  tags: ["Curriculum"],
  operationId: "validateCurriculumStandards",
  summary: "POST /api/teacher/curriculum/versions/:versionId/validate-standards",
  params: versionIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: passthroughObject,
    503: errorResponse,
  },
} as const;

export const publishCurriculumVersionSchema = {
  tags: ["Curriculum"],
  operationId: "publishCurriculumVersion",
  summary: "POST /api/teacher/curriculum/versions/:versionId/publish",
  params: versionIdParams,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: passthroughObject,
    422: errorResponse,
    428: passthroughObject,
  },
} as const;

export const archiveCurriculumVersionSchema = {
  tags: ["Curriculum"],
  operationId: "archiveCurriculumVersion",
  summary: "POST /api/teacher/curriculum/versions/:versionId/archive",
  params: versionIdParams,
  // D13: `onlyIfUnassigned: true` refuses (409 version_has_assignments) a
  // version that has ever been assigned, instead of ending its assignments.
  body: {
    type: ["object", "null"],
    additionalProperties: true,
    properties: { onlyIfUnassigned: { type: "boolean" } },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

/**
 * DV3 parent homeschool curriculum workspace:
 * /api/parent/curriculum/learners/:learnerId/*. The parent gate answers 404
 * as `{ error: { code: "learner_not_found" } }` (the flag-off shape the web
 * client reads), which the string-typed `errorResponse` would mangle, so
 * every status passes its body through unchanged.
 */
const parentCurriculumLearnerParams = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" } },
} as const;

const parentCurriculumDocumentParams = {
  type: "object",
  required: ["learnerId", "documentId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, documentId: { type: "string" } },
} as const;

const parentCurriculumVersionParams = {
  type: "object",
  required: ["learnerId", "versionId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, versionId: { type: "string" } },
} as const;

/** The refusals every parent route can give (gate, eligibility lookup, body). */
const parentCurriculumRefusals = {
  400: passthroughObject,
  401: passthroughObject,
  403: passthroughObject,
  404: passthroughObject,
  409: passthroughObject,
  503: passthroughObject,
} as const;

export const parentUploadCurriculumDocumentSchema = {
  tags: ["Curriculum"],
  operationId: "parentUploadCurriculumDocument",
  summary: "POST /api/parent/curriculum/learners/:learnerId/documents",
  params: parentCurriculumLearnerParams,
  response: { 201: passthroughObject, ...parentCurriculumRefusals, 413: passthroughObject, 422: passthroughObject },
} as const;

export const parentParseCurriculumDocumentSchema = {
  tags: ["Curriculum"],
  operationId: "parentParseCurriculumDocument",
  summary: "POST /api/parent/curriculum/learners/:learnerId/documents/:documentId/parse",
  params: parentCurriculumDocumentParams,
  response: { 200: passthroughObject, 202: passthroughObject, ...parentCurriculumRefusals, 422: passthroughObject },
} as const;

export const parentGetCurriculumVersionSchema = {
  tags: ["Curriculum"],
  operationId: "parentGetCurriculumVersion",
  summary: "GET /api/parent/curriculum/learners/:learnerId/versions/:versionId",
  params: parentCurriculumVersionParams,
  response: { 200: passthroughObject, ...parentCurriculumRefusals },
} as const;

export const parentSaveCurriculumVersionUnitsSchema = {
  tags: ["Curriculum"],
  operationId: "parentSaveCurriculumVersionUnits",
  summary: "PUT /api/parent/curriculum/learners/:learnerId/versions/:versionId/units",
  params: parentCurriculumVersionParams,
  response: { 200: passthroughObject, ...parentCurriculumRefusals, 422: passthroughObject },
} as const;

export const parentPublishCurriculumVersionSchema = {
  tags: ["Curriculum"],
  operationId: "parentPublishCurriculumVersion",
  summary: "POST /api/parent/curriculum/learners/:learnerId/versions/:versionId/publish",
  params: parentCurriculumVersionParams,
  response: { 200: passthroughObject, ...parentCurriculumRefusals, 422: passthroughObject, 428: passthroughObject },
} as const;

export const parentArchiveCurriculumVersionSchema = {
  tags: ["Curriculum"],
  operationId: "parentArchiveCurriculumVersion",
  summary: "POST /api/parent/curriculum/learners/:learnerId/versions/:versionId/archive",
  params: parentCurriculumVersionParams,
  response: { 200: passthroughObject, ...parentCurriculumRefusals },
} as const;

export const listAssignableCurriculumLearnersSchema = {
  tags: ["Curriculum"],
  operationId: "listAssignableCurriculumLearners",
  summary: "GET /api/teacher/curriculum/assignable-learners",
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// Teacher gradebook policy + quiz deletion impact (web parity, boards 1b/1c).
// Typed response envelopes: both payloads are small, fully known shapes the
// web gate dialogs render verbatim — no passthrough needed.
// ---------------------------------------------------------------------------

export const getTeacherGradePolicySchema = {
  tags: ["Family"],
  operationId: "getTeacherGradePolicy",
  summary: "GET /api/family/teacher/grade-policy",
  response: {
    200: {
      type: "object",
      required: ["weightMode", "source"],
      additionalProperties: true,
      properties: {
        weightMode: { type: "string", enum: ["relative", "percent_100"] },
        source: { type: "string" },
      },
    },
    401: errorResponse,
  },
} as const;

const quizIdParams = {
  type: "object",
  required: ["id"],
  additionalProperties: true,
  properties: { id: { type: "string" } },
} as const;

export const getTeacherQuizImpactSchema = {
  tags: ["Family"],
  operationId: "getTeacherQuizImpact",
  summary: "GET /api/family/teacher/quizzes/:id/impact",
  params: quizIdParams,
  response: {
    200: {
      type: "object",
      required: [
        "canDelete",
        "status",
        "questionCount",
        "submissionCount",
        "learnerCount",
        "shareLinkActive",
        "updatedAt",
        "version",
      ],
      additionalProperties: true,
      properties: {
        canDelete: { type: "boolean" },
        reason: { type: "string", enum: ["published"] },
        status: { type: "string" },
        questionCount: { type: "integer", minimum: 0 },
        submissionCount: { type: "integer", minimum: 0 },
        learnerCount: { type: "integer", minimum: 0 },
        shareLinkActive: { type: "boolean" },
        updatedAt: { type: "string" },
        version: { type: "string" },
      },
    },
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

/**
 * Round 3 — atomic caseload rebalance (end + create under
 * uniq_caseload_active). New routes ship WITH a schema so the
 * check:openapi-coverage ratchet never regresses past its baseline.
 */
export const reassignCaseloadSchema = {
  tags: ["Access"],
  operationId: "reassignCaseload",
  summary: "POST /api/access/caseload/:id/reassign",
  params: {
    type: "object",
    required: ["id"],
    additionalProperties: true,
    properties: { id: { type: "string" } },
  },
  body: {
    type: "object",
    required: ["toTherapistUserId", "reason"],
    additionalProperties: true,
    properties: {
      toTherapistUserId: { type: "string" },
      reason: { type: "string", minLength: 3, maxLength: 500 },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["ended", "assignment"],
      additionalProperties: true,
      properties: {
        ended: { type: "string" },
        assignment: passthroughObject,
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    422: errorResponse,
  },
} as const;

/**
 * Parent field-level corrections on the learning-brain profile (parent lens).
 * A correction is an append-only review request — the response carries the
 * derived "under_review" | "applied" status, never a mutated profile.
 */
export const getLearnersByLearnerIdBrainCorrectionsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdBrainCorrections",
  summary: "GET /api/family/learners/:learnerId/brain/corrections",
  params: learnerIdParam,
  response: {
    200: {
      type: "object",
      required: ["learnerId", "corrections"],
      additionalProperties: true,
      properties: {
        learnerId: { type: "string" },
        profile: { ...passthroughObject, nullable: true },
        approval: { ...passthroughObject, nullable: true },
        corrections: passthroughArray,
      },
    },
    403: errorResponse,
  },
} as const;

export const postLearnersByLearnerIdBrainCorrectionsSchema = {
  tags: ["Family"],
  operationId: "postLearnersByLearnerIdBrainCorrections",
  summary: "POST /api/family/learners/:learnerId/brain/corrections",
  params: learnerIdParam,
  body: {
    type: "object",
    required: ["fieldPath", "correctedValue"],
    additionalProperties: true,
    properties: {
      fieldPath: { type: "string", maxLength: 128 },
      correctedValue: { type: "string", minLength: 1, maxLength: 500 },
      originalValue: { type: "string", maxLength: 500 },
      note: { type: "string", maxLength: 2000 },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["submitted", "correction"],
      additionalProperties: true,
      properties: {
        submitted: { type: "boolean" },
        correction: passthroughObject,
      },
    },
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
    // P3: a denied queued write (X-Aivo-Queued-At) is 409 reauthorization_failed.
    409: errorResponse,
  },
} as const;

/* ── GL-A6-2/3 goal-progress + rubric routes (OpenAPI coverage) ────── */

const goalLearnerIdParams = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: false,
  properties: { learnerId: { type: "string", minLength: 1 } },
} as const;

export const postGoalMeasurementSchema = {
  params: {
    type: "object",
    required: ["goalId"],
    additionalProperties: false,
    properties: { goalId: { type: "string", minLength: 1 } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      domain: { type: "string" },
      measureKind: { type: "string" },
      value: { type: "number" },
      unit: { type: "string" },
      direction: { type: "string" },
      evidenceChannel: { type: "string" },
      isBaseline: { type: "boolean" },
      isTarget: { type: "boolean" },
      occurredAt: { type: "string" },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["measurement"],
      additionalProperties: true,
      properties: { measurement: passthroughObject },
    },
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const getGoalProgressSchema = {
  params: goalLearnerIdParams,
  response: {
    200: {
      type: "object",
      required: ["states", "excluded"],
      additionalProperties: true,
      properties: {
        states: passthroughArray,
        // Rows outside the closed vocabularies are excluded AND reported.
        excluded: passthroughArray,
      },
    },
    403: errorResponse,
  },
} as const;

export const postRubricAssessmentSchema = {
  params: goalLearnerIdParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      rubricId: { type: "string" },
      artifactId: { type: "string" },
      dimensionId: { type: "string" },
      level: { type: "number" },
      levelMax: { type: "number" },
      evidenceChannel: { type: "string" },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["assessment"],
      additionalProperties: true,
      properties: { assessment: passthroughObject },
    },
    400: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const getRubricStateSchema = {
  params: goalLearnerIdParams,
  response: {
    200: {
      type: "object",
      required: ["states", "excluded"],
      additionalProperties: true,
      properties: {
        states: passthroughArray,
        excluded: passthroughArray,
      },
    },
    403: errorResponse,
  },
} as const;

// ---------------------------------------------------------------------------
// Teacher will-teach preview (syllabus-sync S3): per-learner resolved
// instructional targets through the SAME canonical resolver lessons use.
// ---------------------------------------------------------------------------
export const teacherWillTeachSchema = {
  tags: ["Curriculum"],
  operationId: "getTeacherWillTeach",
  summary: "GET /api/teacher/will-teach",
  querystring: {
    type: "object",
    properties: {
      subject: { type: "string", minLength: 1, maxLength: 64 },
      on: { type: "string", maxLength: 10 },
    },
    required: ["subject"],
    additionalProperties: false,
  },
  response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 409: passthroughObject, 503: errorResponse },
} as const;

// ---------------------------------------------------------------------------
// Learner self-service surfaces (design handoff D3/D4/D5/D6). These are the
// first family-svc routes a LEARNER token calls to CHANGE something, so their
// bodies are closed enums rather than passthrough objects: the schema is the
// first place a free-text field would have to appear, and it does not.
// ---------------------------------------------------------------------------

const learnerInterestEntry = {
  type: "object",
  required: ["slug", "state", "active"],
  additionalProperties: true,
  properties: {
    slug: { type: "string" },
    state: { type: "string", enum: ["active", "paused", "stopped"] },
    pausedUntil: { type: ["string", "null"] },
    active: { type: "boolean" },
    reasonCode: { type: ["string", "null"] },
  },
} as const;

const learnerInterestsResponse = {
  type: "object",
  required: ["learnerId", "interests", "scored"],
  additionalProperties: true,
  properties: {
    learnerId: { type: "string" },
    interests: { type: "array", items: learnerInterestEntry },
    scored: passthroughArray,
    topTheme: {
      anyOf: [
        {
          type: "object",
          required: ["slug", "label"],
          additionalProperties: true,
          properties: {
            slug: { type: "string" },
            label: { type: "string" },
            reasonCode: { type: ["string", "null"] },
          },
        },
        { type: "null" },
      ],
    },
  },
} as const;

export const getLearnerInterestsSchema = {
  tags: ["Family"],
  operationId: "getLearnerInterests",
  summary: "GET /api/family/learner/interests",
  response: { 200: learnerInterestsResponse, 401: errorResponse, 403: errorResponse },
} as const;

export const learnerInterestActionBySlugSchema = {
  tags: ["Family"],
  operationId: "learnerInterestActionBySlug",
  summary: "POST /api/family/learner/interests/:slug/action",
  params: {
    type: "object",
    required: ["slug"],
    additionalProperties: true,
    properties: { slug: { type: "string" } },
  },
  body: {
    type: "object",
    required: ["action"],
    additionalProperties: true,
    properties: { action: { type: "string", enum: ["use", "not_today", "swap", "stop"] } },
  },
  response: {
    200: learnerInterestsResponse,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    429: rateLimitedResponse,
  },
} as const;

export const accommodationChangeRequestSchema = {
  tags: ["Family"],
  operationId: "accommodationChangeRequest",
  summary: "POST /api/family/accommodation-change-request",
  body: {
    type: "object",
    required: ["learnerId", "kind", "field"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      kind: { type: "string", enum: ["remove_support", "change_method", "other"] },
      field: { type: "string" },
      detailKey: { type: ["string", "null"] },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["id", "status"],
      additionalProperties: true,
      properties: {
        id: { type: "string" },
        status: { type: "string" },
        requestedAt: { type: ["string", "null"] },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const getAccommodationChangeRequestsByLearnerIdSchema = {
  tags: ["Family"],
  operationId: "getAccommodationChangeRequestsByLearnerId",
  summary: "GET /api/family/accommodation-change-requests/:learnerId",
  params: learnerIdParam,
  response: {
    200: {
      type: "object",
      required: ["requests"],
      additionalProperties: true,
      properties: {
        requests: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "kind", "field", "status"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              kind: { type: "string" },
              field: { type: "string" },
              detailKey: { type: ["string", "null"] },
              status: { type: "string" },
              requestedAt: { type: ["string", "null"] },
              resolvedAt: { type: ["string", "null"] },
              approverName: { type: ["string", "null"] },
            },
          },
        },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

const accommodationRequestIdParams = {
  type: "object",
  required: ["learnerId", "id"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, id: { type: "string" } },
} as const;

export const cancelAccommodationChangeRequestByIdSchema = {
  tags: ["Family"],
  operationId: "cancelAccommodationChangeRequestById",
  summary: "POST /api/family/accommodation-change-requests/:learnerId/:id/cancel",
  params: accommodationRequestIdParams,
  response: {
    200: passthroughObject,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

export const respondAccommodationChangeRequestByIdSchema = {
  tags: ["Family"],
  operationId: "respondAccommodationChangeRequestById",
  summary: "POST /api/family/accommodation-change-requests/:learnerId/:id/respond",
  params: accommodationRequestIdParams,
  body: {
    type: "object",
    required: ["action"],
    additionalProperties: true,
    properties: { action: { type: "string", enum: ["approve", "decline"] } },
  },
  response: {
    200: {
      type: "object",
      required: ["id", "status", "applied"],
      additionalProperties: true,
      properties: {
        id: { type: "string" },
        status: { type: "string" },
        resolvedAt: { type: ["string", "null"] },
        field: { type: "string" },
        applied: { type: "boolean" },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
  },
} as const;

/**
 * D18 Proposal 12: the customer's decision on a case-bound Support View
 * request. The path parameter carries no format on purpose: the handler
 * answers a malformed id with its own `invalid_request_id`, and it validates
 * `decision` itself so that the refusal can list the allowed values.
 */
export const supportConsentDecisionSchema = {
  tags: ["Family"],
  operationId: "decideSupportConsentRequest",
  summary: "POST /api/family/support-consent/:requestId/decision",
  params: {
    type: "object",
    required: ["requestId"],
    properties: { requestId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["consentRequest"],
      additionalProperties: true,
      properties: {
        consentRequest: {
          type: "object",
          required: ["id", "caseId", "subjectUserId", "status"],
          additionalProperties: true,
          properties: {
            id: { type: "string" },
            caseId: { type: "string" },
            tenantId: { type: ["string", "null"] },
            subjectUserId: { type: "string" },
            status: { type: "string" },
            scopeSummary: { type: ["string", "null"] },
            expiresAt: { type: "string" },
            decidedAt: { type: ["string", "null"] },
            revokedAt: { type: ["string", "null"] },
          },
        },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    410: errorResponse,
  },
} as const;

export const learnerNotifySchema = {
  tags: ["Family"],
  operationId: "learnerNotify",
  summary: "POST /api/family/notify",
  body: {
    type: "object",
    required: ["learnerId", "reason"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      reason: {
        type: "string",
        enum: ["get_my_adult", "need_help", "pin_help", "unresponsive", "feel_sick", "break", "too_hard", "too_loud", "i_feel_bad", "quiet"],
      },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["requestId", "accepted"],
      additionalProperties: true,
      properties: {
        requestId: { type: "string" },
        accepted: { type: "boolean" },
        reason: { type: "string" },
        urgency: { type: "string" },
        deliveredTo: {
          type: "array",
          items: {
            type: "object",
            required: ["role"],
            additionalProperties: false,
            properties: {
              role: { type: "string", enum: ["parent", "teacher", "case_manager", "school_contact"] },
              name: { type: ["string", "null"] },
            },
          },
        },
        createdAt: { type: ["string", "null"] },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
    503: errorResponse,
  },
} as const;

export const getLearnersByLearnerIdRecognitionSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdRecognition",
  summary: "GET /api/family/learners/:learnerId/recognition",
  params: learnerIdParam,
  response: {
    200: {
      type: "object",
      required: ["learnerId", "wins", "quietMode", "collection"],
      additionalProperties: true,
      properties: {
        learnerId: { type: "string" },
        wins: {
          type: "array",
          items: {
            type: "object",
            required: ["kind", "evidenceKey"],
            additionalProperties: true,
            properties: {
              kind: {
                type: "string",
                enum: [
                  "effort",
                  "revision",
                  "self_advocacy",
                  "support_use",
                  "persistence",
                  "independence",
                  "mastery",
                  "personal_goal",
                ],
              },
              evidenceKey: { type: "string" },
              at: { type: ["string", "null"] },
            },
          },
        },
        quietMode: { type: "boolean" },
        collection: knowledgeCollectionResponseSchema,
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

/* ------------------------------------------------------------------ */
/* Role task feeds + unified therapy session notes (GL-F08 / GL-F06)  */
/* ------------------------------------------------------------------ */

/**
 * One action on a task card. `href` is the web route to the EXACT record and
 * `native` the registered mobile screen plus params, so both platforms open
 * the same thing rather than a role landing page.
 */
const roleTaskActionSchema = {
  type: "object",
  required: ["id", "href"],
  properties: {
    id: { type: "string" },
    href: { type: "string" },
    native: {
      type: "object",
      required: ["screen"],
      properties: {
        screen: { type: "string" },
        params: { type: "object", additionalProperties: { type: "string" } },
      },
      additionalProperties: false,
    },
    primary: { type: "boolean" },
  },
  additionalProperties: false,
} as const;

/**
 * A real obligation the database already records. Every nullable field here
 * is nullable because the fact may genuinely not exist — `dueAt` in
 * particular is null when nothing records a deadline, never a guess.
 */
const roleTaskSchema = {
  type: "object",
  required: [
    "id",
    "kind",
    "learnerId",
    "learnerName",
    "subjectId",
    "subjectType",
    "dueAt",
    "observedAt",
    "source",
    "labelKey",
    "actions",
  ],
  properties: {
    id: { type: "string" },
    kind: { type: "string" },
    learnerId: { type: ["string", "null"] },
    learnerName: { type: ["string", "null"] },
    subjectId: { type: ["string", "null"] },
    subjectType: { type: ["string", "null"] },
    dueAt: { type: ["string", "null"] },
    observedAt: { type: "string" },
    source: { type: "string" },
    labelKey: { type: "string" },
    labelParams: { type: "object", additionalProperties: true },
    actions: { type: "array", items: roleTaskActionSchema },
  },
  additionalProperties: false,
} as const;

/**
 * Per-kind coverage. This is the load-bearing half of the payload: a client
 * may only render "nothing to do" for a kind whose verdict is `available`.
 * `unavailable` means the read failed and `no_producer` that nothing writes
 * the fact yet — neither is an empty list.
 */
const roleTaskCoverageSchema = {
  type: "object",
  required: ["kind", "verdict"],
  properties: {
    kind: { type: "string" },
    verdict: { type: "string", enum: ["available", "unavailable", "no_producer"] },
    reason: { type: "string" },
    complete: { type: "boolean" },
    returnedCount: { type: "integer", minimum: 0 },
    totalCount: { type: ["integer", "null"], minimum: 0 },
    nextCursor: { type: ["string", "null"] },
  },
  additionalProperties: false,
} as const;

const roleTaskFeedResponse = {
  type: "object",
  required: ["role", "viewerUserId", "generatedAt", "tasks", "coverage"],
  properties: {
    role: { type: "string", enum: ["teacher", "therapist", "caregiver", "intervener", "school_nurse"] },
    viewerUserId: { type: "string" },
    generatedAt: { type: "string" },
    contractVersion: { type: "string", enum: ["role-tasks/2"] },
    scope: { type: "object", required: ["learnerId"], properties: { learnerId: { type: ["string", "null"] } }, additionalProperties: false },
    pagination: { type: "object", required: ["consistency", "pageSize"], properties: { consistency: { type: "string", enum: ["live-keyset"] }, pageSize: { type: "integer", minimum: 1, maximum: 200 } }, additionalProperties: false },
    tasks: { type: "array", items: roleTaskSchema },
    coverage: { type: "array", items: roleTaskCoverageSchema },
  },
  additionalProperties: false,
} as const;

export const getRoleTasksSchema = {
  tags: ["Family"],
  operationId: "getRoleTasks",
  summary: "GET /api/family/tasks",
  querystring: {
    type: "object",
    properties: {
      /**
       * A hint only. The role is taken from the VERIFIED claims; this may
       * narrow to a role the caller actually holds and nothing else.
       */
      role: { type: "string", enum: ["teacher", "therapist", "caregiver", "intervener", "school_nurse"] },
      tz: { type: "string" },
      learnerId: { type: "string", format: "uuid" },
      kind: { type: "string", enum: ["grading_due", "access_exception", "session_within_hour", "session_note_due", "goal_review_due", "shared_assignment_today", "upcoming_session", "class_starting_soon", "observation_requested", "iep_input_requested", "health_check_requested"] },
      limit: { type: "integer", minimum: 1, maximum: 200 },
      cursor: { type: "string", maxLength: 2048 },
    },
    additionalProperties: false,
  },
  response: { 200: roleTaskFeedResponse, 400: errorResponse, 401: errorResponse, 403: errorResponse, 503: errorResponse },
} as const;

/**
 * One canonical therapy session note. Append-only: an amendment is a NEW
 * row carrying `supersedesId` and a higher `version`, so the chain is the
 * clinical record rather than a mutated cell.
 */
const sessionNoteEntrySchema = {
  type: "object",
  required: [
    "id",
    "sessionId",
    "learnerId",
    "authorUserId",
    "authorLinkId",
    "state",
    "visibility",
    "body",
    "structured",
    "version",
    "supersedesId",
    "createdAt",
    "updatedAt",
  ],
  properties: {
    id: { type: "string" },
    sessionId: { type: "string" },
    learnerId: { type: "string" },
    authorUserId: { type: "string" },
    authorLinkId: { type: ["string", "null"] },
    state: { type: "string", enum: ["draft", "final", "amended"] },
    visibility: { type: "string", enum: ["care_team", "parent_visible"] },
    body: { type: "string" },
    structured: { type: "object", additionalProperties: true },
    version: { type: "integer", minimum: 1 },
    supersedesId: { type: ["string", "null"] },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
  },
  additionalProperties: false,
} as const;

const sessionNoteListResponse = { type: "array", items: sessionNoteEntrySchema } as const;

export const getTherapistSessionNotesSchema = {
  tags: ["Family"],
  operationId: "getTherapistSessionNotes",
  summary: "GET /api/family/therapist/session-notes",
  querystring: {
    type: "object",
    properties: {
      learnerId: { type: "string" },
      sessionId: { type: "string" },
      limit: { type: "string" },
    },
    additionalProperties: false,
  },
  // 400: conflicting learner/session filters fail closed (R13).
  response: {
    200: sessionNoteListResponse,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const getTherapistSessionNoteHistorySchema = {
  tags: ["Family"],
  operationId: "getTherapistSessionNoteHistory",
  summary: "GET /api/family/therapist/session-notes/:sessionId/history",
  params: {
    type: "object",
    required: ["sessionId"],
    properties: { sessionId: { type: "string" } },
    additionalProperties: false,
  },
  response: {
    200: sessionNoteListResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

/**
 * The save result. `clearedNotesDue` is true only when the note was mirrored
 * onto the session, i.e. the notes-due obligation actually cleared;
 * `deduped` is true when the idempotency key matched an existing note, which
 * is what makes a retry safe on a clinical record.
 */
const saveSessionNoteResponse = {
  type: "object",
  required: ["note", "clearedNotesDue", "deduped"],
  properties: {
    note: sessionNoteEntrySchema,
    clearedNotesDue: { type: "boolean" },
    deduped: { type: "boolean" },
  },
  additionalProperties: false,
} as const;

/**
 * The refusals carry the facts a client needs to recover: which learner the
 * session really belongs to (so a draft that followed a learner switch can
 * be re-targeted), and the current version + body on a concurrent amendment
 * (so nothing is silently overwritten).
 */
const sessionNoteConflictResponse = {
  type: "object",
  required: ["error"],
  properties: {
    error: { type: "string" },
    detail: { type: "string" },
    sessionLearnerId: { type: "string" },
    currentVersion: { type: "integer" },
    currentBody: { type: "string" },
  },
  additionalProperties: true,
} as const;

export const postTherapistSessionNoteSchema = {
  tags: ["Family"],
  operationId: "postTherapistSessionNote",
  summary: "POST /api/family/therapist/session-notes",
  body: {
    type: "object",
    required: ["sessionId", "body"],
    properties: {
      sessionId: { type: "string" },
      /** Sent for VERIFICATION against the session's own learner, not as authority. */
      learnerId: { type: "string" },
      body: { type: "string" },
      state: { type: "string", enum: ["draft", "final"] },
      visibility: { type: "string", enum: ["care_team", "parent_visible"] },
      structured: { type: "object", additionalProperties: true },
      /**
       * Idempotency key: the same key never creates a second clinical record.
       * Keys wider than the stored column are kept as a fixed-width digest
       * (lib/session-notes.ts normalizeClientRequestId); the bound here only
       * refuses absurd input with a 400 instead of hashing megabytes.
       */
      clientRequestId: { type: "string", maxLength: 256 },
      baseVersion: { type: "integer", minimum: 1 },
    },
    additionalProperties: false,
  },
  response: {
    200: saveSessionNoteResponse,
    201: saveSessionNoteResponse,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: sessionNoteConflictResponse,
    // Typed, sanitized storage failure (`session_note_write_failed` + ref) —
    // never the driver's query text.
    500: errorResponse,
  },
} as const;

/**
 * POST /api/access/invitations/resolve — recipient-scoped resolution of the
 * exact invitation an emailed link names, live or consumed (Deploy — Staging
 * journey evidence: lost-success recovery + revoked-link state). The token
 * travels in the body, never in the URL. Anyone but the recipient receives the
 * same 404 an unknown token gets.
 */
export const resolveAccessInvitationSchema = {
  tags: ["Access"],
  operationId: "resolveAccessInvitation",
  summary: "POST /api/access/invitations/resolve",
  body: {
    type: "object",
    required: ["token"],
    additionalProperties: true,
    properties: { token: { type: "string", minLength: 1, maxLength: 512 } },
  },
  response: {
    200: {
      type: "object",
      required: ["invitation", "grant"],
      additionalProperties: true,
      properties: {
        invitation: {
          type: "object",
          required: ["id", "learnerId", "relationship", "status", "matchedBy"],
          additionalProperties: true,
          properties: {
            id: { type: "string" },
            learnerId: { type: "string" },
            relationship: { type: "string" },
            invitationSource: { type: "string" },
            recipientEmail: { type: ["string", "null"] },
            status: { type: "string" },
            preset: { type: ["string", "null"] },
            permissions: { type: "array", items: { type: "string" } },
            expiresAt: { type: ["string", "null"] },
            publicRef: { type: ["string", "null"] },
            invitedBy: { type: "string" },
            createdAt: { type: "string" },
            acceptedAt: { type: ["string", "null"] },
            /** The grant an ACCEPTED invitation produced (null otherwise) — load-bearing for lease hygiene. */
            grantId: { type: ["string", "null"] },
            matchedBy: { type: "string", enum: ["token", "consumed_token"] },
          },
        },
        grant: {
          type: ["object", "null"],
          additionalProperties: true,
          properties: {
            id: { type: "string" },
            status: { type: "string" },
            relationship: { type: "string" },
            learnerId: { type: "string" },
          },
        },
      },
    },
    400: { type: "object", additionalProperties: true, properties: { error: { type: "string" }, code: { type: "string" } } },
    401: { type: "object", additionalProperties: true, properties: { error: { type: "string" } } },
    404: { type: "object", additionalProperties: true, properties: { error: { type: "string" } } },
  },
} as const;

export const getLearnersByLearnerIdBrainLensSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdBrainLens",
  summary: "GET /api/family/learners/:learnerId/brain/lens",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse },
} as const;

/**
 * F2 — learner continuity (docs/product-success/feature-contracts.md § F2).
 * Success bodies carry `source: { service, contract }` + `asOf`; errors are
 * the contract envelope `{ error: { code, message, retryable, fields? } }`
 * (401 keeps the service's pinned `{ error: string }` from authenticateRequest).
 */
export const continuityErrorResponse = {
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
        fields: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: true,
            properties: { field: { type: "string" }, message: { type: "string" } },
          },
        },
      },
    },
  },
} as const;

const continuitySource = {
  type: "object",
  required: ["service", "contract"],
  additionalProperties: true,
  properties: { service: { type: "string" }, contract: { type: "string" } },
} as const;

const continuityTransitionView = {
  type: "object",
  required: ["id", "kind", "status", "learnerId", "version", "previewVersion"],
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    idempotencyKey: { type: "string" },
    kind: { type: "string" },
    status: { type: "string" },
    learnerId: { type: "string" },
    sourceTenantId: { type: "string" },
    destinationTenantId: { type: ["string", "null"] },
    destinationSchoolId: { type: ["string", "null"] },
    request: passthroughObject,
    preview: passthroughObject,
    previewVersion: { type: "integer" },
    requiredDecisions: passthroughArray,
    version: { type: "integer" },
    requestedBy: { type: "string" },
    requestedByRole: { type: "string" },
    cancelledBy: { type: ["string", "null"] },
    cancelReason: { type: ["string", "null"] },
    committedAt: { type: ["string", "null"] },
    compensatedAt: { type: ["string", "null"] },
    compensationReason: { type: ["string", "null"] },
    lastError: { type: ["string", "null"] },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
  },
} as const;

const continuityReceiptView = {
  type: "object",
  required: ["id", "effectKey", "effectKind", "outcome"],
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    transitionId: { type: "string" },
    effectKey: { type: "string" },
    effectKind: { type: "string" },
    outcome: {
      type: "string",
      enum: ["applied", "skipped_already_applied", "compensated", "not_compensable", "failed"],
    },
    targetKind: { type: ["string", "null"] },
    targetId: { type: ["string", "null"] },
    detail: passthroughObject,
    createdAt: { type: "string" },
  },
} as const;

const continuityDecisionView = {
  type: "object",
  required: ["id", "party", "decision", "previewVersion"],
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    transitionId: { type: "string" },
    party: { type: "string" },
    decision: { type: "string" },
    actorId: { type: "string" },
    actorRole: { type: "string" },
    actorTenantId: { type: ["string", "null"] },
    verificationMethod: { type: "string" },
    previewVersion: { type: "integer" },
    note: { type: ["string", "null"] },
    createdAt: { type: "string" },
  },
} as const;

const continuityPreviewView = {
  type: "object",
  required: [
    "willLink",
    "willTransfer",
    "staysPrivate",
    "requiresReview",
    "unavailable",
    "evidence",
    "reassessmentRouted",
    "irreversibleExternal",
  ],
  additionalProperties: true,
  properties: {
    willLink: { type: "array", items: { type: "string" } },
    willTransfer: { type: "array", items: { type: "string" } },
    staysPrivate: { type: "array", items: { type: "string" } },
    requiresReview: { type: "array", items: { type: "string" } },
    unavailable: { type: "array", items: { type: "string" } },
    evidence: {
      type: "object",
      additionalProperties: true,
      properties: {
        compatible: { type: "array", items: { type: "string" } },
        incompatible: { type: "array", items: { type: "string" } },
        stale: { type: "array", items: { type: "string" } },
      },
    },
    reassessmentRouted: { type: "boolean" },
    irreversibleExternal: { type: "array", items: { type: "string" } },
    willGrant: passthroughArray,
    willEnd: { type: "array", items: { type: "string" } },
    willRevoke: { type: "array", items: { type: "string" } },
    reasons: passthroughObject,
    framework: passthroughObject,
  },
} as const;

const continuityErrors = {
  400: continuityErrorResponse,
  401: errorResponse,
  403: continuityErrorResponse,
  404: continuityErrorResponse,
  409: continuityErrorResponse,
  429: rateLimitedResponse,
  500: errorResponse,
} as const;

const continuityIdParams = {
  type: "object",
  required: ["id"],
  additionalProperties: true,
  properties: { id: { type: "string" } },
} as const;

const expectedVersionBody = {
  type: "object",
  required: ["expectedVersion"],
  additionalProperties: true,
  properties: { expectedVersion: { type: "integer", minimum: 1 } },
} as const;

const transitionEnvelope = {
  type: "object",
  required: ["transition", "source", "asOf"],
  additionalProperties: true,
  properties: {
    transition: continuityTransitionView,
    decisions: { type: "array", items: continuityDecisionView },
    receipts: { type: "array", items: continuityReceiptView },
    replayed: { type: "boolean" },
    source: continuitySource,
    asOf: { type: "string" },
  },
} as const;

export const createContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "createContinuityTransition",
  summary: "POST /api/family/continuity/transitions",
  body: {
    type: "object",
    required: ["idempotencyKey", "kind", "learnerId"],
    additionalProperties: true,
    properties: {
      idempotencyKey: { type: "string", minLength: 1, maxLength: 200 },
      kind: {
        type: "string",
        enum: [
          "family_to_school_link",
          "school_programme_exit",
          "school_change",
          "payer_change",
          "duplicate_review",
          "account_manager_recovery",
        ],
      },
      learnerId: { type: "string" },
      destinationTenantId: { type: ["string", "null"] },
      destinationSchoolId: { type: ["string", "null"] },
      request: passthroughObject,
    },
  },
  response: { 200: transitionEnvelope, 201: transitionEnvelope, ...continuityErrors },
} as const;

export const previewContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "previewContinuityTransition",
  summary: "POST /api/family/continuity/transitions/:id/preview",
  params: continuityIdParams,
  body: expectedVersionBody,
  response: {
    200: {
      type: "object",
      required: ["transition", "preview", "previewVersion", "source", "asOf"],
      additionalProperties: true,
      properties: {
        transition: continuityTransitionView,
        preview: continuityPreviewView,
        previewVersion: { type: "integer" },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const decideContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "decideContinuityTransition",
  summary: "POST /api/family/continuity/transitions/:id/decisions",
  params: continuityIdParams,
  body: {
    type: "object",
    required: ["expectedVersion", "party", "decision", "previewVersion"],
    additionalProperties: true,
    properties: {
      expectedVersion: { type: "integer", minimum: 1 },
      party: { type: "string" },
      decision: { type: "string", enum: ["approve", "reject"] },
      previewVersion: { type: "integer", minimum: 0 },
      verification: {
        type: "object",
        additionalProperties: true,
        properties: { method: { type: "string" }, ref: { type: "string", maxLength: 256 } },
      },
      note: { type: "string", maxLength: 1000 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["transition", "decisions", "source", "asOf"],
      additionalProperties: true,
      properties: {
        transition: continuityTransitionView,
        decisions: { type: "array", items: continuityDecisionView },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const commitContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "commitContinuityTransition",
  summary: "POST /api/family/continuity/transitions/:id/commit",
  params: continuityIdParams,
  body: expectedVersionBody,
  response: {
    202: {
      type: "object",
      required: ["transition", "receipts", "source", "asOf"],
      additionalProperties: true,
      properties: {
        transition: continuityTransitionView,
        receipts: { type: "array", items: continuityReceiptView },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

const reasonBody = {
  type: "object",
  required: ["expectedVersion", "reason"],
  additionalProperties: true,
  properties: {
    expectedVersion: { type: "integer", minimum: 1 },
    reason: { type: "string", minLength: 1, maxLength: 1000 },
  },
} as const;

export const cancelContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "cancelContinuityTransition",
  summary: "POST /api/family/continuity/transitions/:id/cancel",
  params: continuityIdParams,
  body: reasonBody,
  response: { 200: transitionEnvelope, ...continuityErrors },
} as const;

export const compensateContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "compensateContinuityTransition",
  summary: "POST /api/family/continuity/transitions/:id/compensate",
  params: continuityIdParams,
  body: reasonBody,
  response: {
    200: {
      type: "object",
      required: ["transition", "receipts", "source", "asOf"],
      additionalProperties: true,
      properties: {
        transition: continuityTransitionView,
        receipts: { type: "array", items: continuityReceiptView },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const getContinuityTransitionSchema = {
  tags: ["Continuity"],
  operationId: "getContinuityTransition",
  summary: "GET /api/family/continuity/transitions/:id",
  params: continuityIdParams,
  response: { 200: transitionEnvelope, ...continuityErrors },
} as const;

export const listContinuityTransitionsSchema = {
  tags: ["Continuity"],
  operationId: "listContinuityTransitions",
  summary: "GET /api/family/continuity/transitions?learnerId=",
  querystring: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["transitions", "source", "asOf"],
      additionalProperties: true,
      properties: {
        transitions: {
          type: "array",
          items: {
            type: "object",
            required: ["transition", "decisions", "receipts"],
            additionalProperties: true,
            properties: {
              transition: continuityTransitionView,
              decisions: { type: "array", items: continuityDecisionView },
              receipts: { type: "array", items: continuityReceiptView },
            },
          },
        },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const listContinuityInboxSchema = {
  tags: ["Continuity"],
  operationId: "listContinuityInbox",
  summary: "GET /api/family/continuity/inbox",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      status: {
        type: "string",
        enum: ["previewed", "awaiting_decisions", "authorized", "committed", "cancelled"],
      },
      kind: { type: "string" },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["transitions", "source", "asOf"],
      additionalProperties: true,
      properties: {
        transitions: {
          type: "array",
          items: {
            type: "object",
            required: ["transition", "decisions", "receipts", "pendingDecision", "requestedAt"],
            additionalProperties: true,
            properties: {
              transition: continuityTransitionView,
              decisions: { type: "array", items: continuityDecisionView },
              receipts: { type: "array", items: continuityReceiptView },
              pendingDecision: {
                anyOf: [
                  {
                    type: "object",
                    required: ["party", "role"],
                    properties: { party: { type: "string" }, role: { type: "string" } },
                  },
                  { type: "null" },
                ],
              },
              requestedAt: { type: "string" },
            },
          },
        },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const listContinuityLinksSchema = {
  tags: ["Continuity"],
  operationId: "listContinuityLinks",
  summary: "GET /api/family/continuity/links?learnerId=",
  querystring: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["links", "source", "asOf"],
      additionalProperties: true,
      properties: {
        links: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "learnerId", "tenantId", "linkedTenantId", "scope", "status"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              learnerId: { type: "string" },
              tenantId: { type: "string" },
              linkedTenantId: { type: "string" },
              linkedSchoolId: { type: ["string", "null"] },
              scope: { type: "array", items: { type: "string" } },
              status: { type: "string" },
              sourceTransitionId: { type: ["string", "null"] },
              endedTransitionId: { type: ["string", "null"] },
              provenance: passthroughObject,
              startedAt: { type: "string" },
              endedAt: { type: ["string", "null"] },
            },
          },
        },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const listContinuityDestinationsSchema = {
  tags: ["Continuity"],
  operationId: "listContinuityDestinations",
  summary: "GET /api/family/continuity/destinations?learnerId=&q=&kind=",
  querystring: {
    type: "object",
    required: ["learnerId", "q"],
    additionalProperties: true,
    // Shape only: the handler answers every bad value with the typed
    // `400 VALIDATION_FAILED { fields }` envelope (q 2–120 chars, kind in
    // {family_to_school_link, school_change}, cursor minted here); `limit`
    // is clamped to 1–20 rather than refused.
    properties: {
      learnerId: { type: "string" },
      q: { type: "string" },
      kind: { type: "string" },
      limit: { type: "integer" },
      cursor: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["destinations", "kind", "hasMore", "nextCursor", "source", "asOf"],
      additionalProperties: true,
      properties: {
        destinations: {
          type: "array",
          items: {
            type: "object",
            required: ["tenantId", "name", "kind", "current", "schools"],
            additionalProperties: false,
            properties: {
              tenantId: { type: "string" },
              name: { type: "string" },
              kind: { type: "string", enum: ["district", "school"] },
              current: { type: "boolean" },
              schools: {
                type: "array",
                items: {
                  type: "object",
                  required: ["id", "name"],
                  additionalProperties: false,
                  properties: {
                    id: { type: "string" },
                    name: { type: "string" },
                    city: { type: ["string", "null"] },
                    state: { type: ["string", "null"] },
                  },
                },
              },
            },
          },
        },
        kind: { type: "string", enum: ["family_to_school_link", "school_change"] },
        hasMore: { type: "boolean" },
        nextCursor: { type: ["string", "null"] },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

export const discoverContinuityDuplicatesSchema = {
  tags: ["Continuity"],
  operationId: "discoverContinuityDuplicates",
  summary: "POST /api/family/continuity/duplicates/discover",
  body: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      signals: {
        type: "object",
        additionalProperties: true,
        properties: {
          externalId: { type: "string" },
          guardianEmailHash: { type: "string" },
          dobHash: { type: "string" },
          nameHash: { type: "string" },
        },
      },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["outcome", "source", "asOf"],
      additionalProperties: true,
      properties: {
        outcome: { type: "string", enum: ["none", "ambiguous", "candidate"] },
        candidateId: { type: "string" },
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

const duplicateCandidateView = {
  type: "object",
  required: ["id", "status", "verificationLevel"],
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    pairKey: { type: "string" },
    learnerAId: { type: "string" },
    learnerBId: { type: "string" },
    tenantAId: { type: "string" },
    tenantBId: { type: "string" },
    signals: passthroughArray,
    verificationLevel: { type: "string" },
    status: { type: "string" },
    resolvedTransitionId: { type: ["string", "null"] },
    resolvedBy: { type: ["string", "null"] },
    resolvedAt: { type: ["string", "null"] },
    resolutionReason: { type: ["string", "null"] },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
  },
} as const;

export const resolveContinuityDuplicateSchema = {
  tags: ["Continuity"],
  operationId: "resolveContinuityDuplicate",
  summary: "POST /api/family/continuity/duplicates/:id/resolve",
  params: continuityIdParams,
  body: {
    type: "object",
    required: ["resolution", "reason"],
    additionalProperties: true,
    properties: {
      resolution: { type: "string", enum: ["link", "dismiss", "escalate"] },
      reason: { type: "string", minLength: 1, maxLength: 1000 },
      transitionId: { type: "string" },
      scope: { type: "array", items: { type: "string" } },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["candidate", "source", "asOf"],
      additionalProperties: true,
      properties: {
        candidate: duplicateCandidateView,
        transition: continuityTransitionView,
        source: continuitySource,
        asOf: { type: "string" },
      },
    },
    ...continuityErrors,
  },
} as const;

/**
 * C8 (mobile TherapistGoals): receipted, Idempotency-Key-required goal
 * writes. Bodies are validated closed-shape in the route (422 with a typed
 * code); responses stay open so the serializer never drops a contract field.
 */
const therapistGoalWriteErrors = {
  400: errorResponse,
  401: errorResponse,
  403: errorResponse,
  404: errorResponse,
  409: errorResponse,
  422: errorResponse,
  503: errorResponse,
} as const;

export const postTherapistGoalSchema = {
  tags: ["Family"],
  operationId: "postTherapistGoal",
  summary: "Create a therapy goal (OperationReceipt; Idempotency-Key required)",
  params: learnerIdParam,
  body: { type: "object", additionalProperties: true },
  response: { 201: passthroughObject, ...therapistGoalWriteErrors },
} as const;

export const patchTherapistGoalSchema = {
  tags: ["Family"],
  operationId: "patchTherapistGoal",
  summary: "Update a therapy goal against expectedUpdatedAt (OperationReceipt; 409 goal_version_conflict)",
  params: {
    type: "object",
    required: ["learnerId", "goalId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" }, goalId: { type: "string" } },
  },
  body: { type: "object", additionalProperties: true },
  response: { 200: passthroughObject, ...therapistGoalWriteErrors },
} as const;

/**
 * Whole-learner (health & SEL) district policy — the parent's per-topic
 * consent view/decision and the PPRA inspection view
 * (routes/whole-learner-consents.ts). Typed `consent.*` / `policy.*` errors
 * use the client's nested envelope `{ error: { code, message, …fields } }`,
 * so every 4xx/503 is a passthrough object (an `error: string` schema would
 * flatten the envelope to "[object Object]"); the plain 401 from
 * authenticateRequest and the policy 403 `{ error, code }` still fit.
 */
const wholeLearnerConsentErrors = {
  400: passthroughObject,
  401: passthroughObject,
  403: passthroughObject,
  409: passthroughObject,
  503: passthroughObject,
} as const;

export const getWholeLearnerConsentsSchema = {
  tags: ["Family"],
  operationId: "getWholeLearnerConsents",
  summary: "GET /api/family/learners/:learnerId/whole-learner/consents — per-topic consent view for the six sensitive topics",
  params: learnerIdParam,
  response: { 200: passthroughObject, ...wholeLearnerConsentErrors },
} as const;

export const putWholeLearnerConsentSchema = {
  tags: ["Family"],
  operationId: "putWholeLearnerConsent",
  summary: "PUT /api/family/learners/:learnerId/whole-learner/consents — grant or revoke one topic against the policy version shown",
  params: learnerIdParam,
  body: { type: "object", additionalProperties: true },
  response: { 200: passthroughObject, ...wholeLearnerConsentErrors },
} as const;

export const getWholeLearnerMaterialsSchema = {
  tags: ["Family"],
  operationId: "getWholeLearnerMaterials",
  summary: "GET /api/family/learners/:learnerId/whole-learner/materials?topic= — PPRA inspection of approved instruments and materials (no answer keys)",
  params: learnerIdParam,
  querystring: { type: "object", additionalProperties: true, properties: { topic: { type: "string" } } },
  response: { 200: passthroughObject, ...wholeLearnerConsentErrors },
} as const;

// ── parent IEP progress report bundles (family offer) ───────────────────────
// A parent-facing bundle per learner per reporting period (monthly on Pro,
// weekly on Premium). NOT the school-issued IEP document. Every route is
// gated on the learner's family plan; a plan without parent IEP access
// answers 403 `parent_iep_access_unavailable`.

const parentIepBundleParams = {
  type: "object",
  required: ["learnerId", "bundleId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, bundleId: { type: "string" } },
} as const;

export const getLearnersByLearnerIdIepAccessSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdIepAccess",
  summary: "GET /api/family/learners/:learnerId/iep-access",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getLearnersByLearnerIdIepReportsSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdIepReports",
  summary: "GET /api/family/learners/:learnerId/iep-reports",
  params: learnerIdParam,
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const getLearnersByLearnerIdIepReportsByBundleIdSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdIepReportsByBundleId",
  summary: "GET /api/family/learners/:learnerId/iep-reports/:bundleId",
  params: parentIepBundleParams,
  response: { 200: passthroughObject, 403: errorResponse, 404: errorResponse },
} as const;

export const getLearnersByLearnerIdIepReportsByBundleIdExportSchema = {
  tags: ["Family"],
  operationId: "getLearnersByLearnerIdIepReportsByBundleIdExport",
  summary: "GET /api/family/learners/:learnerId/iep-reports/:bundleId/export",
  params: parentIepBundleParams,
  response: { 200: { type: "string" }, 403: errorResponse, 404: errorResponse },
} as const;


const learnerSupportErrors = {
  400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse,
} as const;

function learnerSupportRouteSchema(operationId: string, summary: string, params: readonly string[]) {
  return {
    tags: ["Learner support"],
    operationId,
    summary,
    ...(params.length > 0 ? {
      params: {
        type: "object",
        required: [...params],
        additionalProperties: true,
        properties: Object.fromEntries(params.map((name) => [name, { type: "string" }])),
      },
    } : {}),
    response: { 200: passthroughObject, 201: passthroughObject, ...learnerSupportErrors },
  } as const;
}

export const listLearnerContentExclusionsSchema = learnerSupportRouteSchema(
  "listLearnerContentExclusions", "GET /api/family/learners/:learnerId/content-exclusions", ["learnerId"]);
export const setLearnerContentExclusionSchema = learnerSupportRouteSchema(
  "setLearnerContentExclusion", "PUT /api/family/learners/:learnerId/content-exclusions/:topic", ["learnerId", "topic"]);
export const clearLearnerContentExclusionSchema = learnerSupportRouteSchema(
  "clearLearnerContentExclusion", "DELETE /api/family/learners/:learnerId/content-exclusions/:topic", ["learnerId", "topic"]);
export const putLearnerDailySheetSchema = learnerSupportRouteSchema(
  "putLearnerDailySheet", "PUT /api/family/learners/:learnerId/daily-sheets/:sheetDate", ["learnerId", "sheetDate"]);
export const listLearnerDailySheetsSchema = learnerSupportRouteSchema(
  "listLearnerDailySheets", "GET /api/family/learners/:learnerId/daily-sheets", ["learnerId"]);
export const confirmTherapistDisciplineSchema = learnerSupportRouteSchema(
  "confirmTherapistDiscipline", "PUT /api/family/learners/:learnerId/therapists/:assignmentId/discipline", ["learnerId", "assignmentId"]);
export const getDisciplineTemplateSchema = learnerSupportRouteSchema(
  "getDisciplineTemplate", "GET /api/family/discipline-templates/:discipline", ["discipline"]);
export const getOwnTransitionPlanSchema = learnerSupportRouteSchema(
  "getOwnTransitionPlan", "GET /api/family/learner/me/transition-plan", []);
