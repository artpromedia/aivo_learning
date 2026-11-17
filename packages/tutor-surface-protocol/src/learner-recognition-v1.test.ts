import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CeremonyStateSchema, CompletionReceiptSchema, EncouragementPresetSchema, KnowledgeCollectionSchema,
  LearnerRecognitionProjectionSchema, RecognitionEventSchema, RecognitionGrantSchema, SendStampSchema,
  StampDtoSchema, COMPLETION_ID_NAMESPACE, deriveCompletionId, deriveUuidV5,
} from "./learner-recognition-v1.js";

const completionId = deriveCompletionId("tenant", "learner", "session");
const date = "2026-11-17T12:00:00Z";
const receipt = { completionId, sessionId: "session", completedAt: date, masteryStatus: "mastered" };
const grant = { completionId, grantedAt: date, effortStars: 3, earnedCardIds: [], avatarUnlockIds: [] };
const stamp = { stampId: completionId, completionId, preset: "great-effort", senderRole: "family", createdAt: date };

describe("recognition wire contracts", () => {
  it("accepts all receipt outcomes and grant states without inventing rewards", () => {
    for (const masteryStatus of ["mastered", "practice-completed", "pending"]) {
      expect(CompletionReceiptSchema.parse({ ...receipt, masteryStatus }).masteryStatus).toBe(masteryStatus);
    }
    for (const value of [grant, "pending", "ineligible"]) {
      expect(LearnerRecognitionProjectionSchema.parse({ receipt, grant: value }).grant).toEqual(value);
    }
    expect(RecognitionGrantSchema.parse(grant)).not.toHaveProperty("xpAwarded");
    expect(KnowledgeCollectionSchema.parse({ cards: [], avatarUnlocks: [], stamps: [] })).toEqual({ cards: [], avatarUnlocks: [], stamps: [] });
  });
  it("accepts populated collections and only the four encouragement presets", () => {
    expect(KnowledgeCollectionSchema.safeParse({
      cards: [{ cardId: "fractions", catalogVersion: "recognition-catalog@1", completionId, earnedAt: date }],
      avatarUnlocks: [{ unlockId: "hat", completionId, acquiredAt: date }], stamps: [stamp],
    }).success).toBe(true);
    for (const preset of EncouragementPresetSchema.options) {
      expect(SendStampSchema.safeParse({ completionId, preset, commandId: completionId }).success).toBe(true);
    }
    expect(StampDtoSchema.safeParse({ ...stamp, senderRole: "teacher" }).success).toBe(true);
  });
  it("strictly validates every ceremony and event variant", () => {
    const states = [
      { kind: "saving", sessionId: "session", queued: true }, { kind: "resume-needed", sessionId: "session" },
      { kind: "received", receipt, grant: "pending" }, { kind: "received", receipt, grant: "ineligible" },
      { kind: "granted", receipt, grant },
    ];
    for (const state of states) {
      expect(CeremonyStateSchema.safeParse(state).success).toBe(true);
      expect(CeremonyStateSchema.safeParse({ ...state, telemetry: true }).success).toBe(false);
    }
    for (const event of [
      { type: "RECOGNITION_READ", completionId, grant }, { type: "RECOGNITION_DISMISSED", completionId },
      { type: "STAMP_RECEIVED", completionId, stampId: completionId },
    ]) {
      expect(RecognitionEventSchema.safeParse(event).success).toBe(true);
      expect(RecognitionEventSchema.safeParse({ ...event, xp: 100 }).success).toBe(false);
    }
  });
  it("rejects invalid boundaries, free text, identity leakage and mismatched grants", () => {
    for (const effortStars of [-1, 4, 1.5]) expect(RecognitionGrantSchema.safeParse({ ...grant, effortStars }).success).toBe(false);
    for (const xpAwarded of [-1, 0.5]) expect(RecognitionGrantSchema.safeParse({ ...grant, xpAwarded }).success).toBe(false);
    expect(RecognitionGrantSchema.safeParse({ ...grant, xpAwarded: 0, effortStars: 0 }).success).toBe(true);
    expect(CompletionReceiptSchema.safeParse({ ...receipt, completedAt: "yesterday" }).success).toBe(false);
    expect(CompletionReceiptSchema.safeParse({ ...receipt, sessionId: "" }).success).toBe(false);
    expect(CompletionReceiptSchema.safeParse({ ...receipt, completionId: "not-uuid" }).success).toBe(false);
    expect(SendStampSchema.safeParse({ completionId, commandId: completionId, preset: "custom", text: "Hi" }).success).toBe(false);
    expect(StampDtoSchema.safeParse({ ...stamp, senderId: "parent" }).success).toBe(false);
    expect(KnowledgeCollectionSchema.safeParse({ cards: [{ cardId: "" }], avatarUnlocks: [], stamps: [] }).success).toBe(false);
    const other = { ...grant, completionId: deriveCompletionId("tenant", "learner", "other") };
    expect(LearnerRecognitionProjectionSchema.safeParse({ receipt, grant: other }).success).toBe(false);
    expect(CeremonyStateSchema.safeParse({ kind: "granted", receipt, grant: other }).success).toBe(false);
    expect(RecognitionEventSchema.safeParse({ type: "RECOGNITION_READ", completionId, grant: other }).success).toBe(false);
    for (const [schema, value] of [[CompletionReceiptSchema, receipt], [RecognitionGrantSchema, grant],
      [LearnerRecognitionProjectionSchema, { receipt, grant }], [SendStampSchema, { completionId, commandId: completionId, preset: "great-effort" }],
      [KnowledgeCollectionSchema, { cards: [], avatarUnlocks: [], stamps: [] }]] as const) {
      expect(schema.safeParse({ ...value, extra: true }).success).toBe(false);
    }
  });
});

describe("portable UUIDv5 completion identity", () => {
  it("matches the RFC DNS vector", () => {
    expect(deriveUuidV5("www.widgets.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8")).toBe("21f7f8de-8051-5b89-8680-0195ef798b6a");
  });
  it.each(["", "é漢字🌟", "a".repeat(500)])("matches native SHA-1 for UTF-8 and multiple blocks: %s", (name) => {
    const bytes = createHash("sha1").update(Buffer.from(COMPLETION_ID_NAMESPACE.replace(/-/g, ""), "hex")).update(name).digest();
    bytes[6] = (bytes[6]! & 15) | 0x50; bytes[8] = (bytes[8]! & 63) | 0x80;
    const hex = bytes.subarray(0, 16).toString("hex");
    expect(deriveUuidV5(name, COMPLETION_ID_NAMESPACE).replace(/-/g, "")).toBe(hex);
  });
  it("binds every identity component and the versioned name", () => {
    expect(deriveCompletionId("tenant", "learner", "session")).toBe(completionId);
    expect(completionId).toBe(deriveUuidV5("lesson-completion:v1:tenant:learner:session", COMPLETION_ID_NAMESPACE));
    expect(new Set([completionId, deriveCompletionId("other", "learner", "session"),
      deriveCompletionId("tenant", "other", "session"), deriveCompletionId("tenant", "learner", "other")]).size).toBe(4);
    expect(() => deriveCompletionId("", "learner", "session")).toThrow();
    expect(() => deriveCompletionId("tenant:learner", "session", "other")).toThrow();
    expect(() => deriveUuidV5("name", "invalid")).toThrow();
  });
});
