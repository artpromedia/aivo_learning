/**
 * GL-F12 regression suite: a case manager never edits patch syntax.
 *
 * The recommendation review's "modified" outcome opened a monospace textarea
 * containing `JSON.stringify(patches, null, 2)`, labelled "Modified patches
 * (JSON array of typed patches)". To change a legally binding plan for a
 * child, a case manager had to hand-write patch JSON — and `JSON.parse` was
 * the only guard, so a typo'd key, a string where a number belonged, or a
 * dropped `from` base-version binding all parsed cleanly and went to the
 * server. Anyone not fluent in the schema could not use the outcome at all.
 *
 * These pin the typed-editor contract from design pack D06:
 *   "The UI edits typed fields; canonical IepPatch is serialized behind the
 *    interface."
 *   "Unknown patch types render a safe explanatory state — never raw
 *    editable JSON."
 */
import { describe, it, expect } from "vitest";
import type { IepPatch } from "@aivo/iep-contracts";
import { iepPatchSchema } from "@aivo/iep-contracts/schema";
import {
  applyEdits,
  editorSpecFor,
  humanizeKind,
  isEdited,
  readValue,
  validateFields,
  writeValue,
  type PatchEditorSpec,
} from "../patch-editors";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

const goalTarget: IepPatch = {
  kind: "update_goal_target",
  goalId: UUID_A,
  from: { targetStatement: "produce /r/ in drills with 60% accuracy" },
  to: { targetStatement: "produce /r/ blends in conversation with 80% accuracy" },
};

const service: IepPatch = {
  kind: "update_service_prescription",
  servicePrescriptionId: UUID_B,
  from: { frequency: { count: 2, period: "weekly" }, sessionMinutes: 30 },
  to: {
    frequency: { count: 3, period: "weekly" },
    sessionMinutes: 45,
    location: "Resource room",
    groupSize: "small_group",
  },
};

const fields = (p: IepPatch) => {
  const spec = editorSpecFor(p);
  if (spec.kind !== "fields") throw new Error(`expected a field editor for ${p.kind}`);
  return spec as PatchEditorSpec;
};

describe("editorSpecFor — typed fields, not JSON", () => {
  it("describes a goal-target change as one long-text field", () => {
    const spec = fields(goalTarget);
    expect(spec.fields).toHaveLength(1);
    expect(spec.fields[0]).toMatchObject({
      path: "to.targetStatement",
      kind: "longtext",
      required: true,
    });
  });

  it("describes a service change as number, enum and text controls", () => {
    const spec = fields(service);
    const byPath = Object.fromEntries(spec.fields.map((f) => [f.path, f]));
    expect(byPath["to.frequency.count"]).toMatchObject({ kind: "number", min: 1 });
    expect(byPath["to.frequency.period"]).toMatchObject({ kind: "enum" });
    expect(byPath["to.sessionMinutes"]).toMatchObject({ kind: "number", unit: "minutes" });
    expect(byPath["to.groupSize"]!.options?.map((o) => o.value)).toEqual([
      "individual",
      "small_group",
      "class",
    ]);
  });

  it("NEVER offers the `from` base-version binding as editable", () => {
    // `from` is the exact base state the proposal was computed against; it is
    // what the server's staleness check compares. Editing it would let a plan
    // be rewritten against a version nobody reviewed.
    for (const patch of [goalTarget, service]) {
      for (const field of fields(patch).fields) {
        expect(field.path.startsWith("from")).toBe(false);
      }
    }
  });

  it("does not offer a field the patch does not carry", () => {
    // `location` and `groupSize` are optional on the service `to` shape.
    const minimal: IepPatch = {
      kind: "update_service_prescription",
      servicePrescriptionId: UUID_B,
      from: { frequency: { count: 2, period: "weekly" }, sessionMinutes: 30 },
      to: { frequency: { count: 3, period: "weekly" }, sessionMinutes: 45 },
    };
    const spec = fields(minimal);
    const paths = spec.fields.map((f) => f.path);
    expect(paths).not.toContain("to.location");
    expect(paths).not.toContain("to.groupSize");
    // Inventing a key the patch never had would CHANGE the proposal rather
    // than edit it, so the omission is reported instead.
    expect(spec.readOnlyNote).toContain("cannot be edited here");
  });
});

describe("editorSpecFor — unknown and unrepresentable kinds", () => {
  it("REGRESSION: an unknown patch kind is read-only with a plain summary, never JSON", () => {
    // A kind added to the server after this client shipped — D06's exact
    // "service-minutes-split" scenario.
    const future = {
      kind: "service_minutes_split",
      servicePrescriptionId: UUID_B,
      reason: "Split the weekly minutes across two providers.",
    } as unknown as IepPatch;
    const spec = editorSpecFor(future);
    expect(spec.kind).toBe("unsupported");
    if (spec.kind !== "unsupported") throw new Error("unreachable");
    // Readable prose, and no storage syntax anywhere in it.
    expect(spec.label).toBe("Service minutes split");
    expect(spec.summary).toContain("Split the weekly minutes");
    expect(spec.summary).not.toContain("{");
    expect(spec.summary).not.toContain('"kind"');
  });

  it("a nested-draft kind is read-only rather than flattened into wrong fields", () => {
    // A measurement plan carries decision rules and metric definitions that
    // no flat field list represents faithfully. Read-only is the honest
    // answer; a JSON box was not.
    const measurement = {
      kind: "update_measurement_plan",
      goalId: UUID_A,
      measurementPlanId: UUID_B,
      from: { planVersion: 3 },
      to: { metricType: "percent_accuracy", unit: "percent", decisionRule: { kind: "trend" } },
    } as unknown as IepPatch;
    expect(editorSpecFor(measurement).kind).toBe("unsupported");
  });

  it("humanizeKind turns a machine kind into a sentence, not a token", () => {
    expect(humanizeKind("service_minutes_split")).toBe("Service minutes split");
    expect(humanizeKind("service-minutes-split")).toBe("Service minutes split");
  });
});

describe("writeValue — edits never disturb the rest of the patch", () => {
  it("preserves ids, the `from` binding and every untouched field", () => {
    const next = writeValue(service, "to.sessionMinutes", 60);
    expect(readValue(next, "to.sessionMinutes")).toBe(60);
    // Everything else is byte-identical.
    expect((next as typeof service).servicePrescriptionId).toBe(UUID_B);
    expect((next as typeof service).from).toEqual(service.from);
    expect((next as typeof service).to.location).toBe("Resource room");
    expect((next as typeof service).to.frequency).toEqual({ count: 3, period: "weekly" });
  });

  it("does not mutate the original — the AI's proposal survives for the record", () => {
    const before = JSON.stringify(service);
    writeValue(service, "to.sessionMinutes", 60);
    expect(JSON.stringify(service)).toBe(before);
  });

  it("writes a nested path", () => {
    const next = writeValue(service, "to.frequency.count", 5);
    expect(readValue(next, "to.frequency.count")).toBe(5);
    expect(readValue(next, "to.frequency.period")).toBe("weekly");
  });

  it("refuses a path that does not exist rather than inventing structure", () => {
    const next = writeValue(service, "to.nonexistent.deep", "x");
    expect(next).toBe(service);
  });

  it("applyEdits applies several edits at once", () => {
    const next = applyEdits(service, {
      "to.sessionMinutes": 60,
      "to.frequency.count": 4,
      "to.location": "Speech room",
    });
    expect(readValue(next, "to.sessionMinutes")).toBe(60);
    expect(readValue(next, "to.frequency.count")).toBe(4);
    expect(readValue(next, "to.location")).toBe("Speech room");
    expect(isEdited(service, next)).toBe(true);
    expect(isEdited(service, service)).toBe(false);
  });
});

describe("validateFields — problems point at the control that caused them", () => {
  it("a cleared required field is reported, not silently submitted", () => {
    const cleared = writeValue(goalTarget, "to.targetStatement", "   ");
    const problems = validateFields(fields(cleared), cleared);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ path: "to.targetStatement" });
    expect(problems[0]!.message).toContain("required");
  });

  it("REGRESSION: a number field rejects a string", () => {
    // The JSON textarea accepted `"sessionMinutes": "45"` without complaint —
    // valid JSON, wrong type, straight to the server.
    const wrong = writeValue(service, "to.sessionMinutes", "45" as unknown as number);
    const problems = validateFields(fields(wrong), wrong);
    expect(problems.some((p) => p.path === "to.sessionMinutes")).toBe(true);
    expect(iepPatchSchema.safeParse(wrong).success).toBe(false);
  });

  it("a number outside its bounds is reported with the bound and unit", () => {
    const tooLong = writeValue(service, "to.sessionMinutes", 900);
    const problems = validateFields(fields(tooLong), tooLong);
    const problem = problems.find((p) => p.path === "to.sessionMinutes");
    expect(problem?.message).toContain("480");
    expect(problem?.message).toContain("minutes");

    const tooFew = writeValue(service, "to.frequency.count", 0);
    expect(
      validateFields(fields(tooFew), tooFew).some((p) => p.path === "to.frequency.count"),
    ).toBe(true);
  });

  it("an enum value outside the vocabulary is reported", () => {
    const bad = writeValue(service, "to.frequency.period", "fortnightly");
    expect(
      validateFields(fields(bad), bad).some((p) => p.path === "to.frequency.period"),
    ).toBe(true);
  });

  it("a date field rejects a non-date", () => {
    const end = {
      kind: "end_service_prescription",
      servicePrescriptionId: UUID_B,
      from: { endDate: "2026-06-30" },
      to: { endDate: "2026-06-30" },
      reason: "Service goal met.",
    } as unknown as IepPatch;
    const bad = writeValue(end, "to.endDate", "next June");
    expect(validateFields(fields(bad), bad).some((p) => p.path === "to.endDate")).toBe(true);

    const good = writeValue(end, "to.endDate", "2026-12-18");
    expect(validateFields(fields(good), good)).toHaveLength(0);
  });

  it("a valid edit has no problems and still satisfies the CANONICAL schema", () => {
    const edited = applyEdits(service, {
      "to.sessionMinutes": 60,
      "to.frequency.count": 4,
      "to.frequency.period": "weekly",
    });
    expect(validateFields(fields(edited), edited)).toHaveLength(0);
    // The guarantee the JSON textarea never offered: what this UI assembles
    // is a valid canonical patch.
    expect(iepPatchSchema.safeParse(edited).success).toBe(true);
  });

  it("every editable field on a valid patch round-trips through the schema", () => {
    for (const patch of [goalTarget, service]) {
      const spec = fields(patch);
      for (const field of spec.fields) {
        const current = readValue(patch, field.path);
        const next =
          field.kind === "number"
            ? writeValue(patch, field.path, Math.max(field.min ?? 1, 7))
            : field.kind === "boolean"
              ? writeValue(patch, field.path, !current)
              : field.kind === "enum"
                ? writeValue(patch, field.path, field.options![0]!.value)
                : writeValue(patch, field.path, "A revised statement from the case manager.");
        expect(iepPatchSchema.safeParse(next).success, `${patch.kind}.${field.path}`).toBe(true);
      }
    }
  });

  it("set_effective_start marks to.effectiveStart required, explains base-start/plan-end bounds, and validates dates", () => {
    const effPatch: IepPatch = {
      kind: "set_effective_start",
      from: { effectiveStart: "2026-09-01" },
      to: { effectiveStart: "2027-01-15" },
    };
    const spec = fields(effPatch);
    expect(spec.fields).toHaveLength(1);
    expect(spec.fields[0]).toMatchObject({
      path: "to.effectiveStart",
      kind: "date",
      required: true,
    });
    expect(spec.fields[0]!.hint).toMatch(/cannot precede the base/i);
    expect(spec.fields[0]!.hint).toMatch(/after the plan/i);
    expect(spec.fields.some((f) => f.path.startsWith("from"))).toBe(false);

    // Cleared value is rejected as required.
    const cleared = writeValue(effPatch, "to.effectiveStart", "");
    expect(validateFields(fields(cleared), cleared).some((p) => p.path === "to.effectiveStart" && /required/i.test(p.message))).toBe(true);

    // Date preceding base effectiveStart is rejected.
    const tooEarly = writeValue(effPatch, "to.effectiveStart", "2026-08-15");
    expect(validateFields(fields(tooEarly), tooEarly).some((p) => p.path === "to.effectiveStart" && /precede/i.test(p.message))).toBe(true);

    // Valid future date passes both validateFields and the canonical schema.
    const valid = writeValue(effPatch, "to.effectiveStart", "2027-02-01");
    expect(validateFields(fields(valid), valid)).toHaveLength(0);
    expect(iepPatchSchema.safeParse(valid).success).toBe(true);
  });
});
