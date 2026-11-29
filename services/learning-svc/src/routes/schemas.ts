/**
 * Per-route Fastify JSON Schema definitions for `learning-svc`.
 *
 * Phase 5.2 reference implementation: every public route declares its
 * `body` / `querystring` / `params` shape *and* a typed response 200
 * envelope plus the shared error envelope. The dump shim
 * (`scripts/dump-openapi.mjs`) re-emits these via `app.swagger()` so the
 * generated client at `packages/api-client/src/learning-svc.ts` exposes
 * concrete `paths[...]['responses']['200']['content']['application/json']`
 * types instead of `unknown`.
 *
 * Conventions:
 *   - Every schema sets `tags: ["Learning"]` so the surface groups
 *     under one heading in the swagger UI.
 *   - Every schema sets a stable `operationId` so generated clients
 *     name things deterministically.
 *   - Every response object declares `additionalProperties: true` so
 *     `fast-json-stringify` does not silently strip fields the handler
 *     legitimately returns (drizzle row spreads, sessionData blobs,
 *     etc.). The declared `properties` document the minimum guaranteed
 *     shape.
 *   - The standard error envelope is `{ error: string, ... }`. Routes
 *     that surface extra diagnostic fields (e.g. `qualityScore`,
 *     `topicSequence`) declare them as optional on top of the envelope.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

// Drizzle-shaped row for a lesson session. Declared loosely with
// additionalProperties:true so any column we don't list here still
// flows through to the client. The properties listed are the ones
// callers actually consume in apps/web + apps/mobile.
const sessionRow = {
  type: "object",
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    tenantId: { type: "string" },
    learnerId: { type: "string" },
    tutorSku: { type: "string" },
    subject: { type: "string" },
    status: { type: "string" },
    contentType: { type: "string" },
    functioningLevel: { type: ["string", "null"] },
    durationSeconds: { type: "integer" },
    xpEarned: { type: ["number", "null"] },
    startedAt: { type: "string", format: "date-time" },
    completedAt: { type: ["string", "null"], format: "date-time" },
    sessionData: { type: ["object", "null"], additionalProperties: true },
    masteryAfter: { type: ["object", "null"], additionalProperties: true },
    brainContextSnapshot: { type: ["object", "null"], additionalProperties: true },
  },
} as const;

const gradebookEntryRow = {
  type: "object",
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    tenantId: { type: "string" },
    learnerId: { type: "string" },
    subject: { type: "string" },
    skill: { type: "string" },
    masteryScore: { type: ["number", "null"] },
    attemptsCount: { type: ["integer", "null"] },
    trend: { type: ["string", "null"] },
    lastAssessedAt: { type: ["string", "null"], format: "date-time" },
    updatedAt: { type: ["string", "null"], format: "date-time" },
  },
} as const;

const learningPathRow = {
  type: "object",
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    tenantId: { type: "string" },
    learnerId: { type: "string" },
    subject: { type: "string" },
    topicSequence: { type: "array", items: { type: "string" } },
    completedTopics: { type: "array", items: { type: "string" } },
    currentTopic: { type: ["string", "null"] },
    masteryMap: { type: "object", additionalProperties: true },
    updatedAt: { type: ["string", "null"], format: "date-time" },
  },
} as const;

export const createSessionSchema = {
  tags: ["Learning"],
  operationId: "createLearningSession",
  summary: "Start a learning session",
  description:
    "Creates a lesson session for a learner. When `contentType` is `THERAPY_SESSION` the row is short-circuited as a manual therapist log; otherwise content generation is invoked and the response carries the generated lesson body.",
  body: {
    type: "object",
    required: ["learnerId", "tutorSku"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      tutorSku: { type: "string" },
      topic: { type: "string", maxLength: 200 },
      contentType: { type: "string" },
      sessionDate: { type: "string" },
      durationMinutes: { type: ["number", "string"] },
      /**
       * GEN-ED Curriculum Alignment: when an authoritative curriculum is
       * synced for the learner, a client-supplied topic is ignored unless
       * this is true — the run is then an off-plan supplemental exploration
       * and carries no published-objective provenance.
       */
      supplemental: { type: "boolean" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["sessionId", "status"],
      additionalProperties: true,
      properties: {
        sessionId: { type: "string" },
        status: { type: "string" },
        content: { type: ["string", "null"] },
        qualityScore: { type: ["number", "null"] },
        /**
         * Weekly-quota snapshot, present only for usage-limited (Free)
         * learners: the reservation opened for this session plus the
         * remaining pooled seconds and reset instant.
         */
        usage: {
          type: "object",
          additionalProperties: true,
          properties: {
            usageLimited: { type: "boolean" },
            usageSessionId: { type: ["string", "null"] },
            reservedSeconds: { type: "integer" },
            weeklyLimitSeconds: { type: ["integer", "null"] },
            remainingSeconds: { type: ["integer", "null"] },
            resetsAt: { type: ["string", "null"] },
          },
        },
      },
    },
    400: errorResponse,
    // F1: the generated content version is under an active quarantine.
    409: {
      type: "object",
      required: ["error", "reasonCode"],
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        reasonCode: { type: "string" },
        incidentId: { type: "string" },
        replacementRef: { type: ["object", "null"], additionalProperties: true },
        detail: { type: "string" },
      },
    },
    422: {
      type: "object",
      required: ["error"],
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        qualityScore: { type: ["number", "null"] },
        qualityGateLog: { type: ["object", "array", "null"], additionalProperties: true },
      },
    },
    503: errorResponse,
  },
} as const;

/**
 * CC-08: session completion accepts OBSERVATIONS, never mastery. The legacy
 * count-only body (beats/correct/attempted) stays accepted; the versioned
 * v2 body (`contractVersion: "2"`) carries item responses, timings, the
 * attempt id, the served content version and a tamper-evident evidence
 * hash. `masteryUpdates` (and every other client-mastery key) is refused
 * with 400 CLIENT_MASTERY_REJECTED by the handler — it is deliberately NOT
 * listed here so no generated client is ever taught to send it.
 */
export const completeSessionSchema = {
  tags: ["Learning"],
  operationId: "completeLearningSession",
  summary: "Complete a learning session",
  description:
    "Marks a lesson session COMPLETED and computes XP and completion quality from server-validated observations (item responses, timings, attempt id, content version, evidence hash). Mastery is recomputed server-side by the owning services; client-supplied mastery values are rejected with 400 CLIENT_MASTERY_REJECTED.",
  params: {
    type: "object",
    required: ["sessionId"],
    properties: { sessionId: { type: "string" } },
  },
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      xpEarned: { type: "number" },
      beatsCompleted: { type: "integer" },
      beatsTotal: { type: "integer" },
      // DEPRECATED (CC-08): client-claimed counts — XP / completion-quality
      // signals only. They never move mastery; AIVO_LEGACY_COMPLETION_COUNTS=deny
      // refuses a body that carries only these (no contractVersion).
      correctAnswers: { type: "integer", description: "Deprecated client-claimed count (XP/quality only; never a mastery input)." },
      attemptedAnswers: { type: "integer", description: "Deprecated client-claimed count (XP/quality only; never a mastery input)." },
      engagementBeats: { type: "integer" },
      breaksUsed: { type: "integer" },
      // ── v2 observation contract (@aivo/aivo-intelligence-contracts) ──
      contractVersion: { type: "string", enum: ["2"] },
      attemptId: { type: "string", minLength: 8, maxLength: 128 },
      sessionId: { type: "string" },
      learnerId: { type: "string" },
      tenantId: { type: "string" },
      contentVersion: { type: "string" },
      curriculumVersionId: { type: ["string", "null"] },
      skillGraphVersion: { type: "string" },
      timings: {
        type: "object",
        additionalProperties: false,
        required: ["startedAt", "completedAt", "activeMs"],
        properties: {
          startedAt: { type: "string" },
          completedAt: { type: "string" },
          activeMs: { type: "integer", minimum: 0 },
        },
      },
      observations: {
        type: "array",
        maxItems: 500,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["itemId", "responseKind", "responseMs", "capturedAt"],
          properties: {
            itemId: { type: "string" },
            skillId: { type: "string" },
            responseKind: {
              type: "string",
              enum: ["choice", "math", "number_line", "free_text", "voice", "scratch_pad", "none"],
            },
            responseKey: { type: "string", maxLength: 256 },
            correct: { type: "boolean" },
            responseMs: { type: "integer", minimum: 0 },
            capturedAt: { type: "string" },
            supported: { type: "boolean" },
            hintsUsed: { type: "integer", minimum: 0 },
          },
        },
      },
      evidenceHash: { type: "string", pattern: "^[0-9a-f]{64}$" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "sessionId"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        sessionId: { type: "string" },
        xpEarned: { type: "number" },
        completionQuality: { type: ["number", "null"] },
        /** v2: server verdict on the observations (never a mastery value). */
        observation: {
          type: "object",
          additionalProperties: true,
          properties: {
            contractVersion: { type: "string" },
            attemptId: { type: "string" },
            accepted: { type: "boolean" },
            replay: { type: "boolean" },
            verifiedItems: { type: "integer" },
            unverifiableItems: { type: "integer" },
            clientDisagreements: { type: "integer" },
          },
        },
      },
    },
    400: {
      type: "object",
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        reasonCode: { type: "string" },
        detail: { type: "string" },
      },
    },
    409: {
      type: "object",
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        reasonCode: { type: "string" },
        detail: { type: "string" },
      },
    },
    404: errorResponse,
  },
} as const;

export const updateGradebookSchema = {
  tags: ["Learning"],
  operationId: "updateGradebook",
  summary: "Upsert a single gradebook skill (owning-service callers only)",
  description:
    "CC-08: gradebook mastery is a projection derived by owning services (tutor-svc homework, learning-svc completion). Only a verified internal service identity may call this route; a learner/adult JWT is refused with 403 CLIENT_MASTERY_REJECTED.",
  body: {
    type: "object",
    required: ["learnerId", "skill"],
    additionalProperties: true,
    properties: {
      learnerId: { type: "string" },
      skill: { type: "string" },
      masteryScore: { type: "number" },
      sessionType: { type: "string" },
      xpEarned: { type: "number" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "skill"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        skill: { type: "string" },
        masteryScore: { type: ["number", "null"] },
      },
    },
    400: errorResponse,
    403: {
      type: "object",
      additionalProperties: true,
      properties: { error: { type: "string" }, reasonCode: { type: "string" } },
    },
  },
} as const;

export const listSessionsSchema = {
  tags: ["Learning"],
  operationId: "listLearningSessions",
  summary: "List recent sessions for a learner",
  querystring: {
    type: "object",
    required: ["learnerId"],
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: { type: "array", items: sessionRow },
    400: errorResponse,
  },
} as const;

export const getSessionByIdSchema = {
  tags: ["Learning"],
  operationId: "getLearningSessionById",
  summary: "Get a single learning session including its stage plan",
  params: {
    type: "object",
    required: ["sessionId"],
    properties: { sessionId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      required: ["sessionId", "learnerId", "tutorSku", "stagePlan"],
      properties: {
        sessionId: { type: "string" },
        learnerId: { type: "string" },
        tutorSku: { type: "string" },
        subject: { type: "string" },
        functioningLevel: { type: ["string", "null"] },
        status: { type: ["string", "null"] },
        startedAt: { type: ["string", "null"], format: "date-time" },
        completedAt: { type: ["string", "null"], format: "date-time" },
        xpEarned: { type: ["integer", "null"] },
        // P2 (D02): persisted serve pins for the plan's gradable surfaces —
        // the client joins by REAL surface id and submits pinned. Absent on
        // sessions served before pin persistence.
        servedSurfaces: {
          type: "array",
          items: {
            type: "object",
            required: ["surfaceId", "servedSurfaceId"],
            properties: {
              surfaceId: { type: "string" },
              servedSurfaceId: { type: "string" },
            },
          },
        },
        stagePlan: {
          type: "object",
          additionalProperties: true,
          required: ["beats"],
          properties: {
            beats: { type: "array", items: { type: "object", additionalProperties: true } },
          },
        },
        /** CC-08: served-content digest the completion contract echoes. */
        contentVersion: { type: "string" },
        curriculumVersionId: { type: ["string", "null"] },
      },
    },
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const getGradebookSchema = {
  tags: ["Learning"],
  operationId: "getGradebook",
  summary: "Fetch gradebook entries for a learner",
  params: {
    type: "object",
    required: ["learnerId"],
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: { type: "array", items: gradebookEntryRow },
  },
} as const;

export const getLearningPathSchema = {
  tags: ["Learning"],
  operationId: "getLearningPath",
  summary: "Get (or initialize) a subject learning path",
  params: {
    type: "object",
    required: ["learnerId", "subject"],
    properties: {
      learnerId: { type: "string" },
      subject: { type: "string" },
    },
  },
  response: {
    200: learningPathRow,
  },
} as const;

export const initLearningPathSchema = {
  tags: ["Learning"],
  operationId: "initLearningPath",
  summary: "Initialize a subject learning path",
  description:
    'Idempotent: returns the existing path with `status: "already_exists"` if one is present, otherwise creates one with default topics and best-effort upgrades to LLM-personalized topics.',
  params: {
    type: "object",
    required: ["learnerId", "subject"],
    properties: {
      learnerId: { type: "string" },
      subject: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "path"],
      additionalProperties: true,
      properties: {
        status: { type: "string", enum: ["already_exists", "created"] },
        path: learningPathRow,
        personalized: { type: "boolean" },
      },
    },
  },
} as const;

export const refreshLearningPathTopicsSchema = {
  tags: ["Learning"],
  operationId: "refreshLearningPathTopics",
  summary: "Refresh a learning path's topic sequence from the curriculum engine",
  params: {
    type: "object",
    required: ["learnerId", "subject"],
    properties: {
      learnerId: { type: "string" },
      subject: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "path", "topicCount"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        path: learningPathRow,
        topicCount: { type: "integer" },
      },
    },
    404: errorResponse,
    503: {
      type: "object",
      required: ["error"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        error: { type: "string" },
        topicSequence: { type: "array", items: { type: "string" } },
      },
    },
  },
} as const;

export const advanceLearningPathSchema = {
  tags: ["Learning"],
  operationId: "advanceLearningPath",
  summary: "Advance a learner along their subject learning path",
  description:
    "Returns one of `advanced`, `path_complete`, or `needs_practice` based on the learner's current mastery vs. the functioning-level threshold for the next topic.",
  params: {
    type: "object",
    required: ["learnerId", "subject"],
    properties: {
      learnerId: { type: "string" },
      subject: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        previousTopic: { type: ["string", "null"] },
        nextTopic: { type: ["string", "null"] },
        currentTopic: { type: ["string", "null"] },
        masteryScore: { type: "number" },
        thresholdRequired: { type: "number" },
        functioningLevel: { type: "string" },
        subject: { type: "string" },
        completedCount: { type: "integer" },
      },
    },
    404: errorResponse,
  },
} as const;

/**
 * Learner mission (D2): the ONE next thing for the learner home.
 *
 * Every optional-looking field is declared `["<type>", "null"]` rather than
 * omitted: the contract is that the server ALWAYS answers, and "null" is the
 * answer when the server has no evidence. A client that receives null renders
 * nothing there: no due chip, no progress bar, no minute estimate. That is
 * why nothing in here is `required` beyond the fields the server can always
 * derive (`kind`, `nextExpectedAction`, `offlineAvailability`).
 */
const missionSchema = {
  type: "object",
  required: ["kind", "nextExpectedAction", "offlineAvailability"],
  additionalProperties: true,
  properties: {
    kind: { type: "string", enum: ["continue", "homeworkFirst", "start", "chooseTutor"] },
    /** Lesson TEMPLATE id of the resumable run; null when nothing is mid-flight. */
    lessonId: { type: ["string", "null"] },
    tutorSlug: { type: ["string", "null"] },
    title: { type: ["string", "null"] },
    currentStepIndex: { type: ["integer", "null"] },
    totalSteps: { type: ["integer", "null"] },
    /** Null unless the lesson itself carries timing. Never a per-step guess. */
    estimatedMinutesRemaining: { type: ["number", "null"] },
    lastActivityAt: { type: ["string", "null"], format: "date-time" },
    resumeSessionId: { type: ["string", "null"] },
    nextExpectedAction: {
      type: "string",
      enum: ["resume_step", "start_lesson", "open_homework", "choose_tutor"],
    },
    offlineAvailability: { type: "string", enum: ["cached", "requires_network", "unknown"] },
    dueAt: { type: ["string", "null"], format: "date-time" },
    /** "teacher_assignment" | "external_classwork" | null (closed set in mission.ts). */
    dueSource: { type: ["string", "null"] },
    recommendationReasonCode: { type: ["string", "null"] },
    /** Closed i18n key the client translates; never server prose. */
    whyKey: { type: ["string", "null"] },
    whyParams: { type: ["object", "null"], additionalProperties: { type: "string" } },
  },
} as const;

export const getLearnerMissionSchema = {
  tags: ["Learning"],
  operationId: "getLearnerMission",
  summary: "The learner's single next thing, derived from server evidence only",
  description:
    "Assembles the learner-home mission from the resumable lesson-shell run (same isResumable predicate the prepare route uses), the earliest upcoming due date across teacher assignments and synced classwork, and the latest adaptive next-action decision. Fields the server cannot know are null, never guessed.",
  params: {
    type: "object",
    required: ["learnerId"],
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["mission"],
      additionalProperties: true,
      properties: {
        mission: missionSchema,
        breakMode: {
          type: ["object", "null"],
          additionalProperties: false,
          required: ["onBreak", "breakKind", "upcoming"],
          properties: {
            onBreak: { type: "boolean" },
            breakKind: { type: ["string", "null"], enum: ["break", "summer", null] },
            upcoming: { type: ["string", "null"], enum: ["next_term", "next_year", null] },
          },
        },
      },
    },
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

/**
 * Response method (D1): the learner's session-scoped choice of how to answer.
 * Adding or switching a method is always allowed; the method never changes
 * the lesson, the objective or the scoring.
 */
export const setLessonShellResponseMethodSchema = {
  tags: ["LessonShell"],
  operationId: "setLessonShellResponseMethod",
  summary: "Set the response method for a lesson-shell session",
  params: {
    type: "object",
    required: ["sessionId"],
    properties: { sessionId: { type: "string" } },
  },
  body: {
    type: "object",
    required: ["method"],
    additionalProperties: true,
    properties: {
      method: {
        type: "string",
        enum: ["tap", "voice", "type", "move", "aac", "switch", "partner", "look"],
      },
      /**
       * Offline-replay idempotency key, same convention as the event route.
       * C04: it shares the (session, client_event_id) namespace with every
       * answer receipt row, so the attempt-key rule applies here too — `:`
       * is reserved for the runtime's `<attemptKey>:verdict|scaffold|stage|
       * adjust` rows (ATTEMPT_KEY_PATTERN in @aivo/lesson-shell). Refused
       * at the wire before anything is written.
       */
      clientEventId: { type: "string", minLength: 1, maxLength: 128, pattern: "^[^\\s:]{1,128}$" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["accepted", "method"],
      additionalProperties: true,
      properties: {
        accepted: { type: "boolean" },
        method: { type: "string" },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    409: errorResponse,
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
    sha: { type: ["string", "null"] },
  },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "learningHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;

export const healthRootSchema = {
  tags: ["Health"],
  operationId: "learningHealthRoot",
  summary: "Service health probe (root)",
  response: { 200: healthResponseSchema },
} as const;

const readyResponseSchema = {
  type: "object",
  required: ["status", "service", "timestamp", "database", "capabilities"],
  additionalProperties: false,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
    sha: { type: ["string", "null"] },
    database: { type: "boolean" },
    capabilities: {
      type: "object",
      additionalProperties: false,
      required: [
        "projectMediaS3Configured",
        "projectMediaStorageReady",
        "explainerMediaS3Configured",
        "explainerMediaStorageReady",
        "offlineManifestSigningConfigured",
        "offlineManifestSigningReady",
        "offlineManifestKeyRotationActive",
        "portfolioLinkSigningConfigured",
        "portfolioLinkSigningReady",
        "portfolioKeyRotationActive",
        "malwareScannerConfigured",
      ],
      properties: {
        projectMediaS3Configured: { type: "boolean" },
        projectMediaStorageReady: { type: "boolean" },
        explainerMediaS3Configured: { type: "boolean" },
        explainerMediaStorageReady: { type: "boolean" },
        offlineManifestSigningConfigured: { type: "boolean" },
        offlineManifestSigningReady: { type: "boolean" },
        offlineManifestKeyRotationActive: { type: "boolean" },
        portfolioLinkSigningConfigured: { type: "boolean" },
        portfolioLinkSigningReady: { type: "boolean" },
        portfolioKeyRotationActive: { type: "boolean" },
        malwareScannerConfigured: { type: "boolean" },
      },
    },
  },
} as const;

export const readySchema = {
  tags: ["Health"],
  operationId: "learningReady",
  summary: "Service readiness probe with safe boolean capability metadata",
  response: { 200: readyResponseSchema, 503: readyResponseSchema },
} as const;

export const readyRootSchema = {
  tags: ["Health"],
  operationId: "learningReadyRoot",
  summary: "Service readiness probe (root)",
  response: { 200: readyResponseSchema, 503: readyResponseSchema },
} as const;
