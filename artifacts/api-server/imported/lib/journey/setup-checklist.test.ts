import { describe, expect, it } from "vitest";
import type {
  AdaptiveOnboardingProjectionV1,
  OnboardingReadinessEntry,
  OnboardingStage,
} from "@/lib/api/onboarding-projection";
import { ONBOARDING_STAGE_IDS } from "@/lib/api/onboarding-projection";
import { buildSetupChecklist, resumeItemFor } from "./setup-checklist";

// ---------------------------------------------------------------------------
// Fixtures — shaped exactly like the wire contract, never hand-waved
// ---------------------------------------------------------------------------

function readinessEntry(over: Partial<OnboardingReadinessEntry> = {}): OnboardingReadinessEntry {
  return {
    requirementId: "req-1",
    evidenceType: "parent_report",
    scope: "member",
    relationshipId: "rel-1",
    member: { id: "u-devon", displayName: "Devon Carter", role: "co_parent", discipline: null },
    relationshipStatus: "active",
    assessmentStatus: "invited",
    syncStatus: "none",
    completionStatus: "pending",
    dueAt: null,
    waiverAllowed: true,
    source: "parent",
    blockingReason: null,
    ...over,
  };
}

function stages(over: Partial<Record<string, OnboardingStage["status"]>> = {}): OnboardingStage[] {
  const defaults: Record<string, OnboardingStage["status"]> = {
    add_learner: "complete",
    parent_assessment: "active",
    contributors: "pending",
    official_record: "optional",
    baseline: "blocked",
    profile_review: "pending",
    brain_approval: "pending",
  };
  return ONBOARDING_STAGE_IDS.map((id) => ({
    id,
    status: over[id] ?? defaults[id],
    blockers: [],
  }));
}

function projection(over: Partial<AdaptiveOnboardingProjectionV1> = {}): AdaptiveOnboardingProjectionV1 {
  const required = over.requiredInputs ?? [];
  const optional = over.optionalInputs ?? [];
  return {
    projectionVersion: "adaptive-onboarding-1.0",
    learnerId: "l-jordan",
    exactEnrolledGrade: "6",
    normalizedAssessmentBand: "6-8",
    currentStage: "parent_assessment",
    nextAction: "complete_parent_assessment",
    stages: stages(),
    primaryParentAssessment: { status: "in_progress", completedAt: null, assessmentId: "pa-1" },
    contributors: [],
    importedOfficialRecord: { status: "none", reviewedEvidenceCount: 0 },
    requiredInputs: required,
    optionalInputs: optional,
    blockers: [],
    canStartBaseline: false,
    canFinalizeBaseline: false,
    activeBaselineSession: null,
    baselineSourceMode: null,
    baselinePersonalizationProvenance: null,
    currentProfileRevisionId: null,
    currentProfileVersion: null,
    guardianReviewStatus: "pending",
    professionalReviewStatus: "not_required",
    brainTeachGateStatus: "no_brain",
    readiness: {
      learnerId: "l-jordan",
      requirementSetId: "rs-1",
      requirementSetVersion: 3,
      policyHash: "hash",
      canStart: over.canStartBaseline ?? false,
      canFinalize: false,
      status: "waiting_for_required_inputs",
      required,
      optional,
      blockers: [],
      nextActions: [],
      evaluatedAt: "2026-06-03T14:00:00.000Z",
      readinessVersion: "baseline-readiness-2.0",
    },
    evaluatedAt: "2026-06-03T14:00:00.000Z",
    ...over,
  };
}

// ---------------------------------------------------------------------------

describe("setup checklist — one server-derived truth", () => {
  it("copies canStartBaseline verbatim and never re-derives the gate", () => {
    const blocked = buildSetupChecklist(projection({ canStartBaseline: false }));
    expect(blocked.canStartBaseline).toBe(false);
    expect(blocked.gate.locked).toBe(true);

    // Even with EVERY row complete, a server that says "no" keeps the gate shut.
    const contradictory = buildSetupChecklist(
      projection({
        canStartBaseline: false,
        requiredInputs: [readinessEntry({ completionStatus: "completed", assessmentStatus: "completed" })],
      }),
    );
    expect(contradictory.required).toHaveLength(0);
    expect(contradictory.gate.locked).toBe(true);

    // And a server that says "yes" opens it even while optional rows are pending.
    const open = buildSetupChecklist(
      projection({ canStartBaseline: true, optionalInputs: [readinessEntry({ requirementId: "req-opt" })] }),
    );
    expect(open.gate.locked).toBe(false);
    expect(open.optional.map((i) => i.requirementId)).toContain("req-opt");
  });

  it("computes progress once, over the same rows the groups render", () => {
    const checklist = buildSetupChecklist(
      projection({
        requiredInputs: [
          readinessEntry({ requirementId: "r1" }),
          readinessEntry({ requirementId: "r2", completionStatus: "completed", assessmentStatus: "completed" }),
        ],
        optionalInputs: [readinessEntry({ requirementId: "r3", evidenceType: "teacher_report" })],
      }),
    );
    const rendered = checklist.required.length + checklist.optional.length + checklist.complete.length;
    expect(checklist.progress.total).toBe(rendered);
    expect(checklist.progress.complete).toBe(checklist.complete.length);
    expect(checklist.progress.complete).toBeLessThanOrEqual(checklist.progress.total);
  });

  it("puts a guardian's requirement in the required group as a PARENT, never a caregiver", () => {
    const checklist = buildSetupChecklist(
      projection({
        requiredInputs: [
          readinessEntry({
            member: { id: "u-devon", displayName: "Devon Carter", role: "co_parent", discipline: null },
          }),
        ],
      }),
    );
    const row = checklist.required.find((i) => i.memberName === "Devon Carter");
    expect(row).toBeDefined();
    expect(row!.role).toBe("parent");
    expect(row!.required).toBe(true);
    expect(checklist.optional).not.toContainEqual(expect.objectContaining({ memberName: "Devon Carter" }));
  });

  it("never emits a row the projection has no source for", () => {
    const checklist = buildSetupChecklist(projection());
    const ids = [...checklist.required, ...checklist.optional, ...checklist.complete].map((i) => i.id);
    // The artboard also draws "Account & consent" and "device check"; the
    // projection carries neither, so neither is fabricated here.
    expect(ids.some((id) => /consent|device/.test(id))).toBe(false);
    for (const id of ids) {
      expect(id).toMatch(/^(stage:|req:|record$)/);
    }
  });

  it("surfaces an imported record awaiting review as a family DECISION, not a wait", () => {
    const checklist = buildSetupChecklist(
      projection({ importedOfficialRecord: { status: "in_review", reviewedEvidenceCount: 0 } }),
    );
    const row = checklist.required.find((i) => i.id === "record");
    expect(row).toBeDefined();
    expect(row!.status).toBe("decision");
    expect(row!.actions[0]).toBe("review");
  });

  it("keeps a reviewed record out of the checklist entirely", () => {
    const checklist = buildSetupChecklist(
      projection({ importedOfficialRecord: { status: "reviewed", reviewedEvidenceCount: 4 } }),
    );
    expect(checklist.required.find((i) => i.id === "record")).toBeUndefined();
  });

  it("carries the server blocker codes through and anchors them to their row", () => {
    const req = readinessEntry({ requirementId: "req-devon" });
    const base = projection({ requiredInputs: [req] });
    const checklist = buildSetupChecklist({
      ...base,
      readiness: {
        ...base.readiness,
        blockers: [{ code: "required_invite_pending", requirementId: "req-devon", role: "co_parent" }],
      },
    });
    expect(checklist.gate.blockers).toHaveLength(1);
    const [blocker] = checklist.gate.blockers;
    expect(blocker.code).toBe("required_invite_pending");
    expect(blocker.role).toBe("parent");
    expect(blocker.itemId).toBe(checklist.required.find((i) => i.requirementId === "req-devon")!.id);
  });

  it("counts the gate's waitingOn from unmet REQUIRED rows only", () => {
    const checklist = buildSetupChecklist(
      projection({
        requiredInputs: [
          readinessEntry({ requirementId: "r1" }),
          readinessEntry({ requirementId: "r2", completionStatus: "completed" }),
          readinessEntry({ requirementId: "r3", completionStatus: "waived" }),
        ],
        optionalInputs: [readinessEntry({ requirementId: "r4" })],
      }),
    );
    expect(checklist.gate.waitingOn).toBe(1);
  });

  it("offers no waive action on an org-policy row the family cannot clear", () => {
    const checklist = buildSetupChecklist(
      projection({ requiredInputs: [readinessEntry({ source: "district", waiverAllowed: false })] }),
    );
    const row = checklist.required[0];
    expect(row.status).toBe("blocked");
    expect(row.actions).toHaveLength(0);
  });

  it("resumes the top-most actionable required row", () => {
    const checklist = buildSetupChecklist(
      projection({
        requiredInputs: [
          readinessEntry({
            requirementId: "own",
            scope: "primary_parent",
            member: null,
            assessmentStatus: "in_progress",
          }),
          readinessEntry({ requirementId: "devon" }),
        ],
      }),
    );
    const resume = resumeItemFor(checklist);
    expect(resume).not.toBeNull();
    expect(resume!.requirementId).toBe("own");
    expect(resume!.actions[0]).toBe("resume");
  });

  it("returns no resume target rather than a fabricated one", () => {
    // Every emitted row is either done or blocked-and-actionless: the optional
    // records station is already complete and the one required row is an
    // org-policy row the family cannot clear.
    const checklist = buildSetupChecklist(
      projection({
        stages: stages({ official_record: "complete", parent_assessment: "complete" }),
        requiredInputs: [readinessEntry({ source: "district", waiverAllowed: false })],
      }),
    );
    expect(checklist.optional).toHaveLength(0);
    expect(resumeItemFor(checklist)).toBeNull();
  });

  it("mirrors every projection stage into the stepper with a grammar status", () => {
    const checklist = buildSetupChecklist(projection());
    expect(checklist.stages.map((s) => s.id)).toEqual([...ONBOARDING_STAGE_IDS]);
    expect(checklist.stages.find((s) => s.id === "add_learner")!.status).toBe("complete");
    expect(checklist.stages.find((s) => s.id === "parent_assessment")!.status).toBe("progress");
    expect(checklist.stages.find((s) => s.id === "baseline")!.status).toBe("blocked");
  });

it("keeps a way into the care team when nobody has been invited yet", () => {
    // No contributor requirements at all: without the care-team stage row the
    // Optional group is empty, ChecklistGroup renders nothing, and the family
    // has no route to /onboarding/contributors from the setup home.
    const checklist = buildSetupChecklist(projection());
    const careTeam = checklist.optional.find((i) => i.id === "stage:contributors");
    expect(careTeam).toBeDefined();
    expect(careTeam!.required).toBe(false);
    expect(careTeam!.group).toBe("optional");
  });

  it("drops the care-team stage row once real contributor rows exist", () => {
    const checklist = buildSetupChecklist(
      projection({ optionalInputs: [readinessEntry({ requirementId: "teacher", evidenceType: "teacher_report" })] }),
    );
    const rows = [...checklist.required, ...checklist.optional, ...checklist.complete];
    expect(rows.filter((r) => r.id === "stage:contributors")).toHaveLength(0);
    expect(checklist.optional.map((i) => i.requirementId)).toContain("teacher");
  });

  it("never marks the care team required — just you is enough", () => {
    const checklist = buildSetupChecklist(projection({ stages: stages({ contributors: "blocked" }) }));
    const careTeam = [...checklist.required, ...checklist.optional].find((i) => i.id === "stage:contributors");
    expect(careTeam).toBeDefined();
    expect(checklist.required.map((i) => i.id)).not.toContain("stage:contributors");
  });

    it("does not double-count a stage that its requirement row already represents", () => {
    const withRequirement = buildSetupChecklist(
      projection({
        requiredInputs: [readinessEntry({ evidenceType: "parent_report", scope: "primary_parent", member: null })],
      }),
    );
    const rows = [...withRequirement.required, ...withRequirement.optional, ...withRequirement.complete];
    expect(rows.filter((r) => r.id === "stage:parent_assessment")).toHaveLength(0);
    expect(rows.filter((r) => r.evidenceType === "parent_report")).toHaveLength(1);

    const withoutRequirement = buildSetupChecklist(projection());
    const fallbackRows = [
      ...withoutRequirement.required,
      ...withoutRequirement.optional,
      ...withoutRequirement.complete,
    ];
    expect(fallbackRows.filter((r) => r.id === "stage:parent_assessment")).toHaveLength(1);
  });
});

describe("checklist action routing", () => {
  it("routes every emitted action to a real surface, never to nothing", async () => {
    const { checklistActionHref } = await import("./routes");
    const checklist = buildSetupChecklist(
      projection({
        importedOfficialRecord: { status: "in_review", reviewedEvidenceCount: 0 },
        requiredInputs: [
          readinessEntry({ requirementId: "own", scope: "primary_parent", member: null }),
          readinessEntry({ requirementId: "devon" }),
        ],
        optionalInputs: [
          readinessEntry({
            requirementId: "teacher",
            evidenceType: "teacher_report",
            assessmentStatus: "not_invited",
            member: { id: "u-riv", displayName: "Ms. Rivera", role: "teacher", discipline: null },
          }),
        ],
      }),
    );
    const rows = [...checklist.required, ...checklist.optional, ...checklist.complete];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      for (const action of row.actions) {
        const href = checklistActionHref(action, row, "l-jordan", "Jordan");
        expect(href, `${row.id} → ${action}`).toBeTypeOf("string");
        expect(href!.startsWith("/"), `${row.id} → ${action}`).toBe(true);
      }
    }
  });

  it("sends every requirement-policy action to the one surface that owns the write", async () => {
    const { checklistActionHref } = await import("./routes");
    const checklist = buildSetupChecklist(projection({ requiredInputs: [readinessEntry({ requirementId: "devon" })] }));
    const row = checklist.required[0];
    for (const action of ["remind", "resend", "waive", "replace", "remove_requirement"] as const) {
      expect(checklistActionHref(action, row, "l-jordan", "Jordan")).toBe("/parent/learners/l-jordan/readiness");
    }
  });
});
