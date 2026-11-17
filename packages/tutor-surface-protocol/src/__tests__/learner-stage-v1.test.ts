import { describe, expect, it } from "vitest";
import { AttemptEvidenceSchema, LearnerSnapshotV1Schema, LearnerStageEnvelopeSchema, ScaffoldPatchV1Schema, StageAssetSchema, StageCommandSchema, StageReceiptSchema, WorkspaceDraftSchema, parseLearnerStageEnvelope } from "../learner-stage-v1.js";
import { LEARNER_STAGE_PARITY_PATCH as patch, LEARNER_STAGE_PARITY_SNAPSHOT as snapshot } from "../learner-stage-fixtures.js";

describe("learner-stage/v1 boundary", () => {
  it.each(["unknown", "__proto__", "constructor", "fraction-bar"])("rejects unregistered Studio key %s at all wire boundaries", (rendererKey) => {
    const workspace = { kind: "registered-studio", surfaceId: "studio", rendererKey, rendererVersion: 1 };
    expect(LearnerSnapshotV1Schema.safeParse({ ...snapshot, workspace }).success).toBe(false);
    expect(WorkspaceDraftSchema.safeParse({ kind: "registered-studio", surfaceId: "studio", rendererKey, operations: [] }).success).toBe(false);
    expect(ScaffoldPatchV1Schema.safeParse({ ...patch, workspace }).success).toBe(false);
    expect(parseLearnerStageEnvelope({ kind: "snapshot", snapshot: { ...snapshot, workspace }, capabilities: { version: 1, rendererVersions: [1], inputKinds: ["manipulation"], responseModes: ["tap"], scopedAttemptReceipts: true, scopedCompletionReceipts: false } })).toBeNull();
  });
  it("accepts the shared public snapshot, commands, receipts and semantic drafts", () => {
    expect(LearnerSnapshotV1Schema.parse(snapshot)).toEqual(snapshot);
    expect(WorkspaceDraftSchema.parse({ kind: "selection", surfaceId: "number-choices", ids: [] }).ids).toEqual([]);
    const command = { commandId: "operation-1", ref: snapshot.ref, payload: { kind: "attempt", response: { kind: "selection", surfaceId: "number-choices", ids: ["option:0"] } } };
    expect(StageCommandSchema.safeParse(command).success).toBe(true);
    expect(StageReceiptSchema.safeParse({ kind: "attempt", result: { ref: snapshot.ref, commandId: "operation-1", receiptId: "receipt-1", verdict: "accepted-unscored", advance: true } }).success).toBe(true);
    expect(ScaffoldPatchV1Schema.parse(patch)).toEqual(patch);
  });
  it.each([{}, null, { ...snapshot, version: 2 }, { ...snapshot, expectedAnswer: "secret" }, { ...snapshot, ref: { ...snapshot.ref, revision: -1 } }, { ...snapshot, prompt: [{ id: "p", lang: "en", text: "<script>run()</script>" }] }, { ...snapshot, workspace: { kind: "html", html: "<svg/>" } }])("rejects invalid/unknown/private content %#", (value) => {
    expect(LearnerSnapshotV1Schema.safeParse(value).success).toBe(false);
  });
  it("rejects answer/rubric keys on workspace options and oversized generated copy", () => {
    expect(LearnerSnapshotV1Schema.safeParse({ ...snapshot, workspace: { kind: "choices", surfaceId: "s", options: [{ id: "a", label: "A", correct: true }, { id: "b", label: "B" }] } }).success).toBe(false);
    expect(LearnerSnapshotV1Schema.safeParse({ ...snapshot, prompt: [{ id: "p", lang: "en", text: "x".repeat(8001) }] }).success).toBe(false);
    expect(parseLearnerStageEnvelope({ kind: "unsupported", reason: "renderer", compatibleFallback: "lesson-shell", padding: "x".repeat(65536) })).toBeNull();
  });
  it.each(["https://outside.example/child.png", "//outside.example/x", "data:image/svg+xml,<svg/>", "/api/lesson-shell/assets/../private", "javascript:run()"])("refuses unsafe asset references %s", (path) => {
    expect(StageAssetSchema.safeParse({ assetId: "asset", format: "image/png", path }).success).toBe(false);
  });
  it("allows only scoped asset IDs/types and server-approved compatible fallback", () => {
    expect(StageAssetSchema.safeParse({ assetId: "asset", format: "image/png", path: "/api/lesson-shell/assets/asset_1" }).success).toBe(true);
    expect(StageAssetSchema.safeParse({ assetId: "asset", format: "image/svg+xml", path: "/api/lesson-shell/assets/asset_1" }).success).toBe(false);
    expect(LearnerStageEnvelopeSchema.safeParse({ kind: "unsupported", reason: "renderer", compatibleFallback: "remote-code" }).success).toBe(false);
    expect(parseLearnerStageEnvelope({ kind: "unsupported", reason: "renderer", compatibleFallback: "lesson-shell" })?.kind).toBe("unsupported");
  });
  it("bounds coordinates and references, never transports raw pen/audio samples", () => {
    expect(AttemptEvidenceSchema.safeParse({ kind: "manipulation", surfaceId: "s", operations: [{ kind: "place", objectId: "o", targetId: "t", x: 1.1 }] }).success).toBe(false);
    expect(AttemptEvidenceSchema.safeParse({ kind: "ink-ref", surfaceId: "s", attemptId: "ink", digest: "a".repeat(64), points: [] }).success).toBe(false);
    expect(WorkspaceDraftSchema.safeParse({ kind: "text", surfaceId: "s", value: "x".repeat(8001) }).success).toBe(false);
    expect(ScaffoldPatchV1Schema.safeParse({ ...patch, draftPolicy: "map" }).success).toBe(false);
    expect(ScaffoldPatchV1Schema.safeParse({ ...patch, revision: 0 }).success).toBe(false);
  });
});
