const uuid = { type: "string", format: "uuid" } as const;
const timestamp = { type: "string", format: "date-time" } as const;
const presets = ["kept-going", "used-a-strategy", "great-effort", "finished-practice"] as const;

export const stampResponseSchema = {
  type: "object", additionalProperties: false,
  required: ["stampId", "completionId", "preset", "senderRole", "createdAt"],
  properties: {
    stampId: uuid, completionId: uuid, preset: { type: "string", enum: presets },
    senderRole: { type: "string", enum: ["family", "teacher"] }, createdAt: timestamp,
  },
} as const;

export const sendStampBodySchema = {
  type: "object", additionalProperties: false, required: ["completionId", "preset", "commandId"],
  properties: { completionId: uuid, preset: { type: "string", enum: presets }, commandId: uuid },
} as const;

export const knowledgeCollectionResponseSchema = {
  type: "object", additionalProperties: false, required: ["cards", "avatarUnlocks", "stamps"],
  properties: {
    cards: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["cardId", "catalogVersion", "completionId", "earnedAt"],
      properties: { cardId: { type: "string" }, catalogVersion: { type: "string" }, completionId: uuid, earnedAt: timestamp },
    } },
    avatarUnlocks: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["unlockId", "completionId", "acquiredAt"],
      properties: { unlockId: { type: "string" }, completionId: uuid, acquiredAt: timestamp },
    } },
    stamps: { type: "array", items: stampResponseSchema },
  },
} as const;

export const stampTargetsResponseSchema = {
  type: "object", additionalProperties: false, required: ["learnerId", "targets"],
  properties: {
    learnerId: uuid,
    targets: { type: "array", maxItems: 10, items: {
      type: "object", additionalProperties: false, required: ["completionId", "sessionId", "grantedAt", "alreadySent"],
      properties: { completionId: uuid, sessionId: uuid, grantedAt: timestamp, alreadySent: { type: "boolean" } },
    } },
  },
} as const;
