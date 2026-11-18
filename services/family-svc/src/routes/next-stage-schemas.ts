/** Learner-self read contracts. No actor or learner identifier is accepted in the query. */
const error = {
  type: "object",
  properties: { error: { type: "string" } },
  additionalProperties: true,
} as const;
const nullableString = {
  anyOf: [{ type: "string" }, { type: "null" }],
} as const;
const nullableNumber = {
  anyOf: [{ type: "number" }, { type: "null" }],
} as const;
const nullableInteger = {
  anyOf: [{ type: "integer" }, { type: "null" }],
} as const;

export const learnerCapturePolicySchema = {
  tags: ["Learner"],
  operationId: "getLearnerCapturePolicy",
  summary: "Check the current learner's speech-purpose and turn authorization",
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: {
      /** Which surface asks. `lesson` (the default) is the original sessionId/turnId contract. */
      context: {
        type: "string",
        enum: ["lesson", "homework", "homework_intake"],
        default: "lesson",
      },
      sessionId: { type: "string", maxLength: 64 },
      turnId: { type: "string", maxLength: 160 },
      legacy: { type: "string", enum: ["true", "false"] },
      /** context=homework only: the learner's open homework_sessions row. */
      homeworkSessionId: { type: "string", maxLength: 64 },
      /** context=homework only: 0-based index into that session's adapted problems. */
      problemIndex: { type: "integer", minimum: 0 },
    },
  },
  response: {
    200: {
      type: "object",
      additionalProperties: false,
      required: [
        "version",
        "allowed",
        "reason",
        "learnerId",
        "tenantId",
        "responseLanguage",
      ],
      properties: {
        version: {
          type: "string",
          enum: ["speech-capture/v1", "speech-capture/legacy-v1"],
        },
        allowed: { type: "boolean" },
        reason: { type: "string" },
        learnerId: { type: "string" },
        tenantId: nullableString,
        sessionId: { type: "string" },
        turnId: { type: "string" },
        responseLanguage: nullableString,
        context: { type: "string", enum: ["homework", "homework_intake"] },
        homeworkSessionId: { type: "string" },
        problemIndex: { type: "integer" },
      },
    },
    400: error,
    401: error,
    403: error,
    404: error,
  },
} as const;

export const learnerDayContextSchema = {
  tags: ["Learner"],
  operationId: "getLearnerDayContext",
  summary:
    "Read saved learner calendar capacity, outstanding assignments and completed work",
  response: {
    200: {
      type: "object",
      additionalProperties: false,
      required: [
        "version",
        "learnerId",
        "timezone",
        "timezoneSource",
        "availableMinutes",
        "restDays",
        "offlineDays",
        "asOf",
        "truncated",
        "assignments",
        "completed",
      ],
      properties: {
        version: { type: "string", const: "learner-day-context/v1" },
        learnerId: { type: "string" },
        timezone: { type: "string" },
        timezoneSource: {
          type: "string",
          enum: ["family_calendar", "user_preference", "unavailable"],
        },
        availableMinutes: nullableNumber,
        restDays: { type: "array", items: { type: "string" } },
        offlineDays: { type: "array", items: { type: "string" } },
        asOf: { type: "string" },
        truncated: { type: "boolean" },
        assignments: {
          type: "array",
          maxItems: 100,
          items: {
            type: "object",
            additionalProperties: false,
            required: [
              "id",
              "assignmentId",
              "version",
              "title",
              "subject",
              "objectiveSnapshot",
              "dueAt",
              "minutes",
              "required",
            ],
            properties: {
              id: { type: "string" },
              assignmentId: { type: "string" },
              version: { type: "integer" },
              title: { type: "string" },
              subject: { type: "string" },
              objectiveSnapshot: {},
              dueAt: nullableString,
              minutes: nullableNumber,
              required: { type: "boolean" },
            },
          },
        },
        // G2 (additive, optional for older readers): assignment versions the
        // learner finished in the last 48h, so Today can show them as done.
        completedAssignments: {
          type: "array",
          maxItems: 100,
          items: {
            type: "object",
            additionalProperties: false,
            required: [
              "id",
              "assignmentId",
              "version",
              "title",
              "subject",
              "sessionId",
              "completionId",
              "completedAt",
            ],
            properties: {
              id: { type: "string" },
              assignmentId: { type: "string" },
              version: { type: "integer" },
              title: { type: "string" },
              subject: { type: "string" },
              sessionId: nullableString,
              completionId: nullableString,
              completedAt: { type: "string" },
            },
          },
        },
        // E2 (additive, optional for older readers): one next milestone per
        // active learner project, keyed project-milestone:<project>:<milestone>.
        projectWork: {
          type: "array",
          maxItems: 50,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "projectId", "milestoneId", "projectTitle", "title", "minutes", "dueAt", "required"],
            properties: {
              id: { type: "string" },
              projectId: { type: "string" },
              milestoneId: { type: "string" },
              projectTitle: { type: "string" },
              title: { type: "string" },
              minutes: nullableNumber,
              dueAt: nullableString,
              required: { type: "boolean", const: false },
            },
          },
        },
        completed: {
          type: "array",
          maxItems: 200,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "completedAt", "minutes"],
            // G2 occurrence fields are optional for older readers.
            properties: {
              id: { type: "string" },
              completedAt: { type: "string" },
              minutes: nullableNumber,
              taskOccurrenceId: nullableString,
              assignmentId: nullableString,
              assignmentVersion: nullableInteger,
              tutorSlug: nullableString,
              objectiveId: nullableString,
              completionId: nullableString,
            },
          },
        },
      },
    },
    401: error,
    403: error,
    404: error,
  },
} as const;
