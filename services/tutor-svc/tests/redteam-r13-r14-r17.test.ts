import test from "node:test";
import assert from "node:assert/strict";
import { getSeededPack } from "@aivo/content-pack";
import { teachingContractIssues } from "@aivo/aivo-intelligence-contracts";
import { getTutorDefinition } from "../src/modes/registry.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { activityResponseMethods, composeLearningPlan } from "../src/agent/planner.js";
import { withTestAgentCheckedVariants } from "./helpers/honest-levels.js";
import { projectKStep, responseModeOf } from "../src/lib/k-lesson-steps.js";
import {
  normalizeOfferedResponseModes,
  resolveSessionTeaching,
  verifyTurnOutputAlignment,
  type ApprovedIepGoalRecord,
  type SessionTeaching,
} from "../src/lib/teaching-contract.js";
import type { BrainContextFetch } from "../src/lib/brain.js";

const VERIFY_NOW = new Date("2026-11-16T23:59:59Z");

const fakeBrain = (): ((learnerId: string) => Promise<BrainContextFetch>) => async () =>
  ({
    state: "usable",
    context: {
      grade_band: "6",
      functioning_level_profile: { level: "NON_VERBAL" },
    },
  }) as BrainContextFetch;

function makeApprovedLookup(required: Array<{ accommodation: string; authority: string }>) {
  return {
    status: "approved" as const,
    revision: {
      id: "rev-iep-001",
      profileVersion: 4,
      enrolledGrade: "6",
      targetCurriculumGrade: "6",
      academicPlacements: {
        reading: {
          targetGrade: "6",
          currentInstructionalLevel: "6",
          currentIndependentLevel: "6",
          currentSupportedLevel: "6",
          confidence: 0.9,
          evidenceSources: ["baseline"],
          lastUpdatedAt: "2026-11-01T00:00:00Z",
        },
        math: {
          targetGrade: "6",
          currentInstructionalLevel: "6",
          currentIndependentLevel: "6",
          currentSupportedLevel: "6",
          confidence: 0.9,
          evidenceSources: ["baseline"],
          lastUpdatedAt: "2026-11-01T00:00:00Z",
        },
      },
      accessProfile: {
        responseMode: "aac",
        supportedResponseModes: ["touch", "aac", "switch"],
        choiceCountMax: 3,
      },
      cognitiveProfile: {},
    },
    requiredAccommodations: required.map((r) => r.accommodation),
    requiredAccommodationSources: required.map((r) => ({
      accommodation: r.accommodation,
      authority: r.authority,
    })),
  } as any;
}

test("R13: projectKStep preserves full activity.stimulus and [Source note:] across all functioning levels", () => {
  const pack = getSeededPack("ela-6-8-loops-fall-2026")!;
  const sourceNoteAct = pack.activities.find((a) => /\[source note:/i.test(a.stimulus ?? ""));
  assert.ok(sourceNoteAct, "expected an ELA 6-8 activity with [Source note:] in stimulus");

  for (const level of ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const) {
    const step = projectKStep(
      { segmentId: "seg-1", skillId: sourceNoteAct.skillId, phase: "practice", activityRefs: [sourceNoteAct.id] } as any,
      sourceNoteAct,
      pack,
      level,
      1,
    );
    assert.ok(step.stimulus && /\[source note:/i.test(step.stimulus), `${level} must preserve step.stimulus`);
    assert.ok(/\[source note:/i.test(step.prompt), `${level} prompt must retain full stimulus and [Source note:]`);
    assert.equal(step.prompt.endsWith("…"), false, `${level} prompt must never truncate with ellipsis`);
  }
});

test("R14: presentational narration returns null response methods and AAC-only / switch-only learners bind complete K12-8 loops", () => {
  const seeded = getSeededPack("ela-6-8-loops-fall-2026")!;
  // R14 is about access methods, not level coverage: the starter pack's
  // NON_VERBAL variants are templates (not served under D4), so the loop
  // uses a test-only agent-checked variant that passes the floor checks.
  const pack = withTestAgentCheckedVariants(seeded, [seeded.activities[0]!.skillId]);
  const narration = pack.activities.find((a) => a.type === "narration")!;
  assert.equal(activityResponseMethods(narration, "NON_VERBAL"), null);
  assert.equal(responseModeOf(narration, "NON_VERBAL"), null);

  const def = getTutorDefinition("sage")!;
  const pedagogyPack = getPedagogyPack("sage")!;
  const skillId = pack.activities[0]!.skillId;

  for (const mode of ["aac_symbol", "switch_scan"] as const) {
    const state = buildAdaptiveStateV2({
      brainContext: {
        grade_band: pack.gradeBand,
        functioning_level_profile: { level: "NON_VERBAL", response_modes: [mode] },
      },
      functioningLevel: "NON_VERBAL",
      def,
      aiPersonalizationConsent: false,
      now: () => VERIFY_NOW,
    });
    const plan = composeLearningPlan({
      tutorKey: "sage",
      def,
      pedagogyPack,
      contentPack: pack,
      adaptiveState: state,
      tenantId: "t-r14",
      learnerId: "l-r14",
      tutorProfileVersion: "v1",
      allowScaffold: false,
      objectiveSkillIds: [skillId],
      draftSupplement: null,
      now: () => VERIFY_NOW,
      idFactory: () => "plan-r14",
    });
    assert.ok(plan.objective.skillIds.includes(skillId), `${mode} learner must bind ${skillId}`);
  }
});

const fakeDb = {
  select: () => ({
    from: () => ({
      where: () => ({
        limit: async () => [{ gradeLevel: "6" }],
      }),
    }),
  }),
};

test("R17: client offeredResponseModes refuses when an approved required input support (AAC/switch) is unavailable", async () => {
  assert.deepEqual(normalizeOfferedResponseModes(["aac_symbol", "switch_scan", "tap"]), [
    "aac",
    "switch",
    "touch",
  ]);

  const lookup = makeApprovedLookup([
    { accommodation: "aac", authority: "iep" },
    { accommodation: "switch_access", authority: "iep" },
  ]);

  // Surface offering only touch+keyboard CANNOT deliver required switch_access or aac -> 409 refusal!
  const refused = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup,
    offeredResponseModes: ["touch", "keyboard"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(refused.status, "refused");
  assert.equal(refused.code, "required_support_unavailable");
  assert.equal(refused.httpStatus, 409);
  assert.ok(refused.undeliverable?.includes("aac"));
  assert.ok(refused.undeliverable?.includes("switch_access"));

  // Surface offering touch+aac+switch succeeds and preserves exact allowed modes.
  const ok = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup,
    offeredResponseModes: ["touch", "aac", "switch"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(ok.status, "resolved");
  const teaching = (ok as { status: "resolved"; teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(teaching.contract), []);
  assert.ok(teaching.contract.communication.allowedResponseModes.includes("aac"));
  assert.ok(teaching.contract.communication.allowedResponseModes.includes("switch"));
});

test("R17: approved IEP goal binds kind=approved_individualized fail-closed and verifies turn output alignment", async () => {
  const goal: ApprovedIepGoalRecord = {
    id: "11111111-2222-3333-4444-555555555555",
    learnerId: "l-iep-1",
    iepProfileId: "iep-prof-1",
    goalText: "Identify main idea and two supporting text details in 4/5 trials using AAC.",
    domain: "reading",
    baseline: "2/5 trials with visual cues",
    targetCriteria: "4/5 trials independently with AAC board",
    status: "active",
  };
  const lookup = makeApprovedLookup([{ accommodation: "aac", authority: "iep" }]);

  // Without approved governing profile -> refused fail-closed!
  const unauth = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-iep-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    iepGoalId: goal.id,
    loadIepGoal: async () => goal,
    lookup: { status: "none_on_file" } as any,
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(unauth.status, "refused");
  assert.equal(unauth.code, "individualized_authority_required");

  // Inactive goal -> refused fail-closed!
  const inactive = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-iep-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    iepGoalId: goal.id,
    loadIepGoal: async () => ({ ...goal, status: "archived" }),
    lookup,
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(inactive.status, "refused");
  assert.equal(inactive.code, "iep_goal_not_found_or_inactive");

  // Approved governing profile + active goal -> binds approved_individualized + IEP metadata!
  const bound = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-iep-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    iepGoalId: goal.id,
    loadIepGoal: async () => goal,
    lookup,
    offeredResponseModes: ["touch", "aac"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(bound.status, "resolved");
  const teaching = (bound as { status: "resolved"; teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(teaching.contract), []);
  assert.equal(teaching.contract.objective.kind, "approved_individualized");
  assert.equal(teaching.contract.objective.individualizedAuthority, "iep");
  assert.equal(teaching.contract.objective.targetObjectiveId, `iep-goal:${goal.id}`);
  assert.equal(teaching.contract.objective.framework, "IDEA_IEP");
  assert.equal(teaching.iepGoalBinding?.goalId, goal.id);
  assert.equal(teaching.iepGoalBinding?.planRevisionId, "rev-iep-001");
  assert.equal(teaching.iepGoalBinding?.targetCriteria, goal.targetCriteria);

  // Output alignment guard: matching objective + permitted AAC mode passes; wrong objective or unpermitted speech mode fails!
  const goodOut = verifyTurnOutputAlignment(teaching.contract, {
    objectiveId: `iep-goal:${goal.id}`,
    responseModeUsed: "aac",
    creditClaimed: true,
  });
  assert.equal(goodOut.aligned, true);
  assert.equal(goodOut.creditAllowed, true);

  const badOut = verifyTurnOutputAlignment(teaching.contract, {
    objectiveId: "ccss.ela.unrelated",
    responseModeUsed: "speech",
    creditClaimed: true,
  });
  assert.equal(badOut.aligned, false);
  assert.equal(badOut.creditAllowed, false);
  assert.ok(badOut.reasons.some((r) => r.startsWith("objective_mismatch:")));
  assert.ok(badOut.reasons.some((r) => r.startsWith("unsupported_response_mode:")));
});

test("R2: none_on_file carries confirmed supports into contract.supports.required and refuses undeliverable switch_access", async () => {
  const noneOnFileLookup = {
    status: "none_on_file" as const,
    requiredAccommodations: ["switch_access", "read_aloud"],
    requiredAccommodationSources: [
      { accommodation: "switch_access", authority: "iep" as const },
      { accommodation: "read_aloud", authority: "parent" as const },
    ],
    confirmedSupports: ["switch_access", "read_aloud"],
  };

  // Surface does NOT offer switch -> must refuse fail-closed with required_support_unavailable
  const refused = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-none-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: noneOnFileLookup,
    offeredResponseModes: ["touch", "typing"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(refused.status, "refused");
  assert.equal(refused.code, "required_support_unavailable");
  assert.deepEqual(refused.undeliverable, ["switch_access"]);

  // Confirmed non-input supports on none_on_file resolve cleanly into contract.supports.required
  const deliverableNoneOnFileLookup = {
    status: "none_on_file" as const,
    requiredAccommodations: ["read_aloud", "visual_supports"],
    requiredAccommodationSources: [
      { accommodation: "read_aloud", authority: "parent" as const },
      { accommodation: "visual_supports", authority: "iep" as const },
    ],
    confirmedSupports: ["read_aloud", "visual_supports"],
  };
  const ok = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-none-2",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: deliverableNoneOnFileLookup,
    offeredResponseModes: ["touch", "typing"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(ok.status, "resolved");
  const teaching = (ok as { status: "resolved"; teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(teaching.contract), []);
  assert.equal(teaching.contract.plan.status, "none_on_file");
  assert.equal(teaching.contract.plan.revisionId, null);
  assert.equal(teaching.contract.plan.profileVersion, null);
  assert.deepEqual(
    teaching.contract.supports.required.map((s) => ({ key: s.key, authorities: s.authorities })),
    [
      { key: "read_aloud", authorities: ["parent"] },
      { key: "visual_supports", authorities: ["iep"] },
    ],
  );

  // R2 finding 1 (over-refusal): confirmed switch_access on none_on_file MUST be accepted
  // when the surface offers a compatible mode ("switch").
  const acceptedSwitch = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-none-3",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: noneOnFileLookup,
    offeredResponseModes: ["touch", "switch"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(acceptedSwitch.status, "resolved");
  const switchTeaching = (acceptedSwitch as { status: "resolved"; teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(switchTeaching.contract), []);
  assert.ok(switchTeaching.contract.communication.allowedResponseModes.includes("switch"));
  assert.deepEqual(
    switchTeaching.contract.supports.required.map((s) => ({ key: s.key, authorities: s.authorities })),
    [
      { key: "read_aloud", authorities: ["parent"] },
      { key: "switch_access", authorities: ["iep"] },
    ],
  );

  // R2 finding 2 (lost contract): confirmed unmapped supports (transition_warnings, confirm_before_submit)
  // (B6.7 catalogued visual_timer and first_then, so the case now uses two tokens the
  // catalogue still does not map) mixed with mapped supports on none_on_file MUST preserve the contract, never drop it.
  const mixedNoneOnFileLookup = {
    status: "none_on_file" as const,
    requiredAccommodations: ["read_aloud", "transition_warnings", "confirm_before_submit"],
    requiredAccommodationSources: [
      { accommodation: "read_aloud", authority: "iep" as const },
      { accommodation: "transition_warnings", authority: "iep" as const },
      { accommodation: "confirm_before_submit", authority: "parent" as const },
    ],
    confirmedSupports: ["read_aloud", "transition_warnings", "confirm_before_submit"],
  };
  const acceptedMixed = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-none-4",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: mixedNoneOnFileLookup,
    offeredResponseModes: ["touch", "typing"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(acceptedMixed.status, "resolved");
  const mixedTeaching = (acceptedMixed as { status: "resolved"; teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(mixedTeaching.contract), []);
  assert.equal(mixedTeaching.contract.supports.required.length, 1);
  assert.equal(mixedTeaching.contract.supports.required[0].key, "read_aloud");
  assert.equal(mixedTeaching.contract.supports.unmappedRequired.length, 2);

  // B6.7: confirmed visual_timer and first_then are catalogued, so they are required
  // supports on the contract, never unmapped.
  const regulationLookup = {
    status: "none_on_file" as const,
    requiredAccommodations: ["read_aloud", "visual_timer", "first_then"],
    requiredAccommodationSources: [
      { accommodation: "read_aloud", authority: "iep" as const },
      { accommodation: "visual_timer", authority: "iep" as const },
      { accommodation: "first_then", authority: "parent" as const },
    ],
    confirmedSupports: ["read_aloud", "visual_timer", "first_then"],
  };
  const acceptedRegulation = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-none-5",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: regulationLookup,
    offeredResponseModes: ["touch", "typing"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(acceptedRegulation.status, "resolved");
  const regulationTeaching = (acceptedRegulation as { status: "resolved"; teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(regulationTeaching.contract), []);
  assert.deepEqual(
    regulationTeaching.contract.supports.required.map((s) => ({ key: s.key, authorities: s.authorities })),
    [
      { key: "first_then", authorities: ["parent"] },
      { key: "read_aloud", authorities: ["iep"] },
      { key: "visual_timer", authorities: ["iep"] },
    ],
  );
  assert.deepEqual(regulationTeaching.contract.supports.unmappedRequired, []);
});

test("A3 caller audit: resolveSessionTeaching (open + rebind) and refreshSessionTeaching (turn) mode declaration", async () => {
  const noneOnFileSwitchLookup = {
    status: "none_on_file" as const,
    requiredAccommodations: ["switch_access"],
    requiredAccommodationSources: [{ accommodation: "switch_access", authority: "iep" as const }],
    confirmedSupports: ["switch_access"],
  };

  // Caller 1: agentSession.ts:1033 (session open) — omitting offeredResponseModes passes null -> refused.
  const openOmitted = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-a3-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: noneOnFileSwitchLookup,
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(openOmitted.status, "refused");
  assert.equal((openOmitted as { code: string }).code, "required_support_unavailable");

  // Caller 1 (declared): agentSession.ts:1033 with explicit compatible offeredResponseModes -> resolved.
  const openDeclared = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-a3-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: noneOnFileSwitchLookup,
    offeredResponseModes: ["touch", "switch"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(openDeclared.status, "resolved");
  const heldTeaching = (openDeclared as { status: "resolved"; teaching: SessionTeaching }).teaching;

  // Caller 2: agentSession.ts:1159 (curriculum objective rebind) inherits held.offeredResponseModes.
  const rebind = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-a3-1",
    tutorKey: "sage",
    subjectRequested: "reading",
    lookup: noneOnFileSwitchLookup,
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    held: heldTeaching,
    objective: {
      kind: "enrolled_curriculum",
      targetObjectiveId: "obj-a3",
      standardCode: "RL.6.1",
      framework: "CCSS",
      subjectId: "reading",
    },
    now: VERIFY_NOW,
  });
  assert.equal(rebind.status, "resolved");

  // Caller 3: agentSession.ts:662 -> refreshSessionTeaching -> resolveSessionTeaching (turn refresh)
  // inherits held.offeredResponseModes when unchanged, and refuses if the turn surface explicitly drops "switch".
  const turnInherited = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-a3-1",
    tutorKey: "sage",
    subjectRequested: heldTeaching.subjectRequested,
    held: heldTeaching,
    lookup: noneOnFileSwitchLookup,
    offeredResponseModes: heldTeaching.offeredResponseModes,
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(turnInherited.status, "resolved");

  const turnDroppedSwitch = await resolveSessionTeaching(fakeDb as any, {
    tenantId: "t-1",
    learnerId: "l-a3-1",
    tutorKey: "sage",
    subjectRequested: heldTeaching.subjectRequested,
    held: heldTeaching,
    lookup: noneOnFileSwitchLookup,
    offeredResponseModes: ["touch"],
    brainFetch: fakeBrain(),
    learnerGradeLevel: "6",
    now: VERIFY_NOW,
  });
  assert.equal(turnDroppedSwitch.status, "refused");
  assert.equal((turnDroppedSwitch as { code: string }).code, "required_support_unavailable");
});
