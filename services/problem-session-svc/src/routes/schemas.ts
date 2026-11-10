/**
 * Request schemas for problem-session-svc (G-074). Every body, param and
 * querystring is bounded: ids and labels have a maxLength, free-form objects
 * a maxProperties, counters a range. Handlers keep their own required-field
 * checks and messages; these schemas reject malformed or oversized input
 * before it reaches the store.
 */

const id = { type: "string", minLength: 1, maxLength: 128 } as const;
const label = { type: "string", maxLength: 256 } as const;
const count = { type: "integer", minimum: 0, maximum: 1_000_000 } as const;

function freeObject(maxProperties: number) {
  return { type: "object", maxProperties, additionalProperties: true } as const;
}

const sessionParams = {
  type: "object",
  required: ["id"],
  properties: { id },
} as const;

export const createSessionSchema = {
  body: {
    type: "object",
    maxProperties: 20,
    properties: {
      tenantId: id,
      learnerId: id,
      subject: { type: "string", maxLength: 64 },
      skillCode: label,
      standardCode: label,
      source: { type: "string", enum: ["baseline", "lesson", "homework", "tutor_chat", "practice"] },
      sourceSessionId: id,
      tutorSku: { type: "string", maxLength: 64 },
      metadata: freeObject(50),
    },
  },
} as const;

export const getSessionSchema = { params: sessionParams } as const;

export const appendAttemptSchema = {
  params: sessionParams,
  body: {
    type: "object",
    maxProperties: 20,
    properties: {
      response: freeObject(50),
      correct: { type: "boolean" },
      score: { type: "number", minimum: 0, maximum: 1_000_000 },
      latencyMs: count,
      hintCount: count,
      eraserCount: count,
      toolChangeCount: count,
    },
  },
} as const;

export const appendSnapshotSchema = {
  params: sessionParams,
  body: {
    type: "object",
    maxProperties: 20,
    properties: {
      surfaceId: id,
      snapshotType: { type: "string", enum: ["ink", "diagram", "annotation", "text", "answer"] },
      snapshot: freeObject(50),
      storageUrl: { type: "string", maxLength: 2048 },
      strokeCount: count,
    },
  },
} as const;

export const completeSessionSchema = { params: sessionParams } as const;

export const recentSessionsSchema = {
  params: {
    type: "object",
    required: ["learnerId"],
    properties: { learnerId: id },
  },
  querystring: {
    type: "object",
    maxProperties: 5,
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    },
  },
} as const;

export const bySourceSessionSchema = {
  querystring: {
    type: "object",
    required: ["learnerId", "source", "sourceSessionId"],
    maxProperties: 5,
    properties: {
      learnerId: id,
      source: { type: "string", enum: ["baseline", "lesson", "homework", "tutor_chat", "practice"] },
      sourceSessionId: id,
    },
  },
} as const;

export const appendEventSchema = {
  params: sessionParams,
  body: {
    type: "object",
    maxProperties: 10,
    properties: {
      eventType: { type: "string", maxLength: 128 },
      payload: freeObject(100),
    },
  },
} as const;
