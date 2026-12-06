/**
 * Request schemas for homework-svc (G-074). Ids and labels have a maxLength,
 * free-form objects a maxProperties, arrays a maxItems, counters a range.
 * Handlers keep their own required-field checks and messages.
 */
import { OCR_TEXT_MAX_CHARS } from "../lib/ocr-input.js";

const id = { type: "string", minLength: 1, maxLength: 128 } as const;
const label = { type: "string", maxLength: 256 } as const;
const shortList = (maxItems: number, maxLength: number) =>
  ({ type: "array", maxItems, items: { type: "string", maxLength } }) as const;
const counter = { type: "number", minimum: 0, maximum: 86_400_000 } as const;

const sessionParams = {
  type: "object",
  required: ["id"],
  properties: { id },
} as const;

export const createHomeworkSessionSchema = {
  body: {
    type: "object",
    maxProperties: 20,
    properties: {
      learnerId: id,
      tenantId: id,
      subject: { type: "string", maxLength: 64 },
      topic: label,
      sourceItemId: id,
      // IX04 — optional LMS provenance for the completion-only LMS event.
      tutorSlug: { type: "string", maxLength: 64, pattern: "^[a-z0-9-]{1,64}$" },
      lmsAssignmentId: { type: "string", maxLength: 36 },
      profile: {
        type: "object",
        maxProperties: 10,
        properties: {
          functioningLevel: { type: "string", maxLength: 32 },
          accommodations: shortList(50, 128),
          sensoryProfile: { type: "object", maxProperties: 20, additionalProperties: true },
          preferredSurfaces: shortList(20, 64),
          speechOptional: { type: "boolean" },
          communicationMode: { type: "string", maxLength: 32 },
        },
      },
    },
  },
} as const;

export const sessionOnlySchema = { params: sessionParams } as const;

export const answerSchema = {
  params: sessionParams,
  body: {
    type: "object",
    maxProperties: 10,
    properties: {
      problemId: id,
      response: { type: "string", maxLength: 4000 },
      prompt: { type: "string", maxLength: 4000 },
      skill: label,
      subject: { type: "string", maxLength: 64 },
      correct: { type: "boolean" },
    },
  },
} as const;

export const focusCheckSchema = {
  params: sessionParams,
  body: {
    type: "object",
    maxProperties: 5,
    properties: {
      signals: {
        type: "object",
        maxProperties: 10,
        properties: {
          inactivityMs: counter,
          consecutiveWrongAttempts: counter,
          eraserCount: counter,
          latencyMs: counter,
          hintRequests: counter,
          abandonedSurface: { type: "boolean" },
          toolSwitchCount: counter,
        },
      },
    },
  },
} as const;

export const recentHomeworkSessionsSchema = {
  params: {
    type: "object",
    required: ["learnerId"],
    properties: { learnerId: id },
  },
} as const;

/**
 * OCR input: bytes are uploaded through the service (base64) or sent as
 * text. `base64` is bounded by the route bodyLimit and the decoded-size
 * check (413); `fileUrl` is refused by the route (400).
 */
export const ocrUploadSchema = {
  params: sessionParams,
  body: {
    type: "object",
    maxProperties: 8,
    properties: {
      mimeType: { type: "string", minLength: 1, maxLength: 100 },
      learnerId: id,
      base64: { type: "string" },
      text: { type: "string", maxLength: OCR_TEXT_MAX_CHARS },
    },
  },
} as const;
