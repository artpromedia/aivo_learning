import { describe, expect, it } from "vitest";
import { LEARNER_ADAPTATION_PATCHES, LEARNER_ADAPTATION_SNAPSHOTS, LEARNER_FRACTION_WALKTHROUGH } from "../learner-stage-fixtures.js";
import { LearnerSnapshotV1Schema, ScaffoldPatchV1Schema, StageReceiptSchema, WorkspaceSchema, WorkspaceDraftSchema, REGISTERED_STUDIO_RENDERER_KEYS } from "../learner-stage-v1.js";

describe("adaptation fixtures", () => {
  it("keeps known teaching owners disabled without negotiated Stage implementations", () => {
    for (const rendererKey of REGISTERED_STUDIO_RENDERER_KEYS) {
      const workspace = { kind: "registered-studio", surfaceId: "studio", rendererKey, rendererVersion: 1 };
      expect(WorkspaceSchema.safeParse(workspace).success).toBe(false);
      expect(WorkspaceDraftSchema.safeParse({ kind: "registered-studio", surfaceId: "studio", rendererKey, operations: [] }).success).toBe(false);
      expect(ScaffoldPatchV1Schema.safeParse({ ...LEARNER_FRACTION_WALKTHROUGH, workspace }).success).toBe(false);
    }
    for (const rendererKey of ["remote-html", "", "__proto__", "constructor", "NOVA"]) {
      const workspace = { kind: "registered-studio", surfaceId: "studio", rendererKey, rendererVersion: 1 };
      expect(WorkspaceSchema.safeParse(workspace).success).toBe(false);
      expect(WorkspaceDraftSchema.safeParse({ kind: "registered-studio", surfaceId: "studio", rendererKey, operations: [] }).success).toBe(false);
      expect(ScaffoldPatchV1Schema.safeParse({ ...LEARNER_FRACTION_WALKTHROUGH, workspace }).success).toBe(false);
    }
  });
  it("accepts only boolean original-view permission", () => {
    expect(ScaffoldPatchV1Schema.parse({ ...LEARNER_FRACTION_WALKTHROUGH, originalViewRestorable: true }).originalViewRestorable).toBe(true);
    expect(ScaffoldPatchV1Schema.safeParse({ ...LEARNER_FRACTION_WALKTHROUGH, originalViewRestorable: "true" }).success).toBe(false);
    expect(ScaffoldPatchV1Schema.parse(LEARNER_FRACTION_WALKTHROUGH).originalViewRestorable).toBeUndefined();
  });
  it("validates strict display-only equal-whole fraction models", () => {
    const model = { kind: "fraction-bars", wholeId: "whole", bars: [{ id: "left", den: 4, fill: 3 }, { id: "right", den: 3, fill: 2 }] };
    const value = { ...LEARNER_FRACTION_WALKTHROUGH, walkthrough: [{ ...LEARNER_FRACTION_WALKTHROUGH.walkthrough![0], model }] };
    expect(ScaffoldPatchV1Schema.safeParse(value).success).toBe(true);
    for (const changed of [{ ...model, unexpected: true }, { ...model, bars: [] }, { ...model, bars: Array(5).fill(model.bars[0]) }, { ...model, bars: [{ id: "left", den: 13, fill: 1 }] }, { ...model, bars: [{ id: "left", den: 4, fill: 5 }] }, { ...model, bars: [{ id: "left", den: 4, fill: -1 }] }, { ...model, bars: [{ ...model.bars[0], correct: true }] }]) {
      expect(ScaffoldPatchV1Schema.safeParse({ ...value, walkthrough: [{ ...value.walkthrough[0], model: changed }] }).success).toBe(false);
    }
  });
  it("allows equal-revision advisory overlays only with explicit nonstructural provenance", () => {
    const advisory = { ...LEARNER_ADAPTATION_PATCHES[2], revision: 0, provenance: { ...LEARNER_FRACTION_WALKTHROUGH.provenance!, structural: false } };
    expect(ScaffoldPatchV1Schema.safeParse(advisory).success).toBe(true);
    for (const invalid of [
      { ...advisory, workspace: LEARNER_ADAPTATION_SNAPSHOTS[0].workspace },
      { ...advisory, provenance: { ...advisory.provenance, structural: true } },
      { ...advisory, provenance: undefined }, { ...advisory, support: "representation" },
      { ...advisory, baseRevision: 1 },
    ]) expect(ScaffoldPatchV1Schema.safeParse(invalid).success).toBe(false);
  });
  it.each(LEARNER_ADAPTATION_SNAPSHOTS)("parses snapshot $ref.problemId", (snapshot) => {
    expect(LearnerSnapshotV1Schema.parse(snapshot)).toEqual(snapshot);
  });
  it.each(LEARNER_ADAPTATION_PATCHES)("parses patch $patchId", (patch) => {
    expect(ScaffoldPatchV1Schema.parse(patch)).toEqual(patch);
  });
  it.each([...LEARNER_ADAPTATION_SNAPSHOTS, ...LEARNER_ADAPTATION_PATCHES])("isolates public copy %#", (fixture) => {
    const json = JSON.stringify(fixture);
    expect(json).not.toMatch(/"correct"|"answerKey"|"expectedAnswer"|"rubric"|<[^>]+>/i);
    const copy = [
      ...(fixture.prompt ?? []).map((cue) => cue.text),
      ...("walkthrough" in fixture ? fixture.walkthrough ?? [] : []).map((step) => step.cue.text),
      ...(fixture.workspace?.kind === "choices" ? fixture.workspace.options.map((option) => option.label) : []),
    ];
    for (const text of copy) expect(text).not.toMatch(/correct\s*(?:index|answer)|answer\s*key|option:[01]|<|>/i);
  });
  it("accepts exposed advisory hints only with authored walkthrough copy", () => {
    const patch = { ...LEARNER_FRACTION_WALKTHROUGH, support: "hint", workspace: undefined, revision: LEARNER_FRACTION_WALKTHROUGH.baseRevision, provenance: { ...LEARNER_FRACTION_WALKTHROUGH.provenance!, structural: false }, exposesAnswer: true };
    expect(ScaffoldPatchV1Schema.safeParse(patch).success).toBe(true);
    expect(ScaffoldPatchV1Schema.safeParse({ ...patch, walkthrough: undefined }).success).toBe(false);
    expect(ScaffoldPatchV1Schema.safeParse({ ...patch, support: "access" }).success).toBe(false);
  });
  it("requires advancing revisions, explicit maps, and unique authored steps", () => {
    const patch = LEARNER_FRACTION_WALKTHROUGH;
    for (const invalid of [
      { ...patch, revision: patch.baseRevision }, { ...patch, draftPolicy: "map" },
      { ...patch, walkthrough: undefined }, { ...patch, walkthrough: [] },
      { ...patch, walkthrough: [patch.walkthrough![0], patch.walkthrough![0]] },
      { ...patch, support: "hint", exposesAnswer: true },
      { ...patch, workspace: { kind: "unknown-surface", surfaceId: "x" } },
      { ...patch, workspace: { kind: "unknown-renderer", rendererKey: "remote-html", surfaceId: "x" } },
      { ...patch, provenance: { ...patch.provenance, internalProfile: {} } },
    ]) expect(ScaffoldPatchV1Schema.safeParse(invalid).success).toBe(false);
  });
  it("parses scoped unavailable receipts and refuses extra internal data", () => {
    const receipt = { kind: "support-unavailable", commandId: "help", ref: LEARNER_ADAPTATION_SNAPSHOTS[0].ref, reason: "offline", practiceOnly: true };
    expect(StageReceiptSchema.safeParse(receipt).success).toBe(true);
    expect(StageReceiptSchema.safeParse({ ...receipt, profile: {} }).success).toBe(false);
  });
});
