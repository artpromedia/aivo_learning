import { describe, expect, it } from "vitest";

import { IEP_PATCH_KINDS } from "./patches.js";
import { iepPatchSchema } from "./schema.js";
import {
  addGoalPatchFixture,
  updateGoalTargetPatchFixture,
  updateServicePrescriptionPatchFixture,
} from "./fixtures.js";

const GOAL_ID = "00000000-0000-4000-8000-000000000008";

describe("the patch union is closed on the frozen kind list", () => {
  it("the schema's discriminator options are exactly IEP_PATCH_KINDS", () => {
    const schemaKinds = iepPatchSchema.options.map((option) => option.shape.kind.value);
    expect([...schemaKinds].sort()).toEqual([...IEP_PATCH_KINDS].sort());
  });

  it("accepts the golden patch fixtures", () => {
    for (const patch of [
      updateGoalTargetPatchFixture,
      updateServicePrescriptionPatchFixture,
      addGoalPatchFixture,
    ]) {
      const result = iepPatchSchema.safeParse(patch);
      if (!result.success) {
        throw new Error(`${patch.kind}: ${result.error.message}`);
      }
    }
  });

  it("rejects an unknown kind", () => {
    const bad = {
      kind: "update_goal_domain",
      goalId: GOAL_ID,
      from: { domain: "reading" },
      to: { domain: "math" },
    };
    expect(iepPatchSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects placement-shaped patches (human meeting workflow only)", () => {
    for (const kind of ["update_placement", "add_placement", "remove_placement"]) {
      const bad = {
        kind,
        placementId: GOAL_ID,
        from: { placementDescription: "resource room 40%" },
        to: { placementDescription: "separate classroom 80%" },
      };
      expect(iepPatchSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("rejects eligibility-shaped patches (human meeting workflow only)", () => {
    for (const kind of ["update_eligibility", "update_eligibility_decision", "set_eligibility"]) {
      const bad = {
        kind,
        planId: GOAL_ID,
        from: { primaryCategory: "Specific Learning Disability" },
        to: { primaryCategory: "Other Health Impairment" },
      };
      expect(iepPatchSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("rejects arbitrary field-path patches", () => {
    const bad = {
      kind: "set_field",
      path: "plan.eligibilityDecision.primaryCategory",
      value: "anything",
    };
    expect(iepPatchSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects extra fields on a known kind (strict shapes)", () => {
    const bad = { ...updateGoalTargetPatchFixture, alsoChange: "placement" };
    expect(iepPatchSchema.safeParse(bad).success).toBe(false);
  });
});

describe("optimistic binding: mutating kinds must carry exact from values", () => {
  it("every update_/remove_/end_/retire_ option declares a from field", () => {
    for (const option of iepPatchSchema.options) {
      const kind = option.shape.kind.value;
      if (/^(update_|remove_|end_|retire_)/.test(kind)) {
        expect(Object.keys(option.shape), `${kind} must carry from`).toContain("from");
      }
    }
  });

  it("rejects update_goal_target without from", () => {
    const { from: _omitted, ...rest } = updateGoalTargetPatchFixture;
    expect(iepPatchSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects update_service_prescription without from", () => {
    const { from: _omitted, ...rest } = updateServicePrescriptionPatchFixture;
    expect(iepPatchSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects retire_goal without the current statement binding", () => {
    const bad = { kind: "retire_goal", goalId: GOAL_ID, reason: "superseded by new goal" };
    expect(iepPatchSchema.safeParse(bad).success).toBe(false);
    const good = {
      kind: "retire_goal",
      goalId: GOAL_ID,
      from: { statement: "Jordan will answer comprehension questions with 80% accuracy." },
      reason: "superseded by new goal",
    };
    expect(iepPatchSchema.safeParse(good).success).toBe(true);
  });

  it("add_goal drafts cannot smuggle identity or scope fields", () => {
    const bad = {
      ...addGoalPatchFixture,
      goal: { ...addGoalPatchFixture.goal, id: GOAL_ID, tenantId: GOAL_ID },
    };
    expect(iepPatchSchema.safeParse(bad).success).toBe(false);
  });
});
