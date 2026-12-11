/** PLC-02: the model's audience, subject demand and available input methods are independent. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { GoverningProfileLookup } from "@aivo/db";
import { learnerRegisterForBirthDate, studioAudienceBand } from "../src/services/learner-audience.js";
import {
  resolveStudioPlan,
  studioProfileRevisionPin,
  studioScopeOf,
  type StudioAssignmentRow,
} from "../src/services/lesson-studio-plan.js";

test("the register changes on the UTC birthday, without disclosing the birth date or exact age", () => {
  const asOf = new Date("2026-06-30T23:59:59Z");
  for (const [dob, expected] of [
    ["2018-07-01", "early"], ["2018-06-30", "child"],
    ["2014-07-01", "child"], ["2014-06-30", "teen"],
    ["2011-06-30", "teen"], ["2030-01-01", null], ["bad-date", null], [null, null],
  ] as const) {
    assert.equal(learnerRegisterForBirthDate(dob, asOf), expected);
  }
  assert.equal(learnerRegisterForBirthDate(new Date("2014-06-30"), asOf), "teen");
  assert.equal(studioAudienceBand("teen", "Early elementary"), studioAudienceBand("teen"));
  assert.equal(studioAudienceBand(null, "Older adolescents"), "Older adolescents");
  assert.match(studioAudienceBand(null), /age-neutral/i);
});

// Same learner, different deliveries. Only storage and external IEP reads
// are fixtures. The production resolver builds the request and scope.
async function resolve(input: {
  age: number | null;
  subject: "reading" | "math";
  target: string;
  aac?: boolean;
  previousPin?: string;
  approvedAudience?: string;
}) {
  const dateOfBirth = input.age === null ? null : new Date(Date.UTC(new Date().getUTCFullYear() - input.age, 0, 1));
  const isMath = input.subject === "math";
  const alignment = {
    grade_band: "5", delivery_level: "5",
    delivery_levels: { reading: isMath ? "3" : input.target, math: "5" },
    delivery_levels_status: { reading: "placed", math: "placed" },
  };
  const rows = [
    { id: "learner", name: "Synthetic", dateOfBirth, gradeLevel: "5", curriculumAlignment: alignment, supportProfile: null },
    { id: "brain", version: 1, approvalStatus: "approved", curriculumAlignment: alignment, activeAccommodations: input.aac ? ["aac"] : [] },
    { baselineCompletedAt: new Date() },
  ];
  const db = {
    execute: async () => ({ rows: [{ managed: false, active_revision_id: null, active_profile_version: null, brain_id: null }] }),
    select: () => {
      const limit = async () => [rows.shift()];
      return { from: () => ({ where: () => ({ limit, orderBy: () => ({ limit }) }) }) };
    },
  };
  const assignment = {
    tenantId: "tenant", learnerId: "learner", tutorSlug: isMath ? "nova" : "sage",
    assignmentId: "assignment", occurrenceId: "occurrence", stepOccurrences: ["step-one"],
    ...(input.previousPin ? { authorizedGenerationId: "saved", profileRevisionPin: input.previousPin } : {}),
    objective: { id: "objective", version: "1", text: isMath ? "Share portions equally." : "Decode a word using its sounds.", graphSkillId: null, standardCodes: [] },
    rubric: { id: "rubric", version: "1", source: "host_authored", criteria: [{ id: "one", text: "Arrange the pieces." }], allowedModes: ["manipulate", "type", "aac"] },
    plan: { subject: isMath ? "Mathematics" : "Reading", subjectSlug: input.subject, targetGrade: input.target, stepCount: 1, allowedTools: ["model"], audienceBand: input.approvedAudience },
  } as unknown as StudioAssignmentRow;
  const result = await resolveStudioPlan(db, assignment, {
    recordPlacementMarker: false,
    lookupProfile: async () => ({
      status: "approved",
      revision: { id: "revision", profileVersion: 1, accessProfile: { responseMode: "touch" } },
      requiredAccommodations: [], requiredAccommodationSources: [],
    } as unknown as GoverningProfileLookup),
    readAccessibilityPrefs: async () => ({ readAloud: false, reducedMotion: false, highContrast: false, largeText: false, captions: false, dyslexiaFont: false } as never),
    resolveInterestTheme: async () => null,
    iepDeps: { readPlane: async () => "canonical", readCanonicalGoals: async () => ({ inForce: false, goals: [] }) },
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  return result;
}

test("one 10-year-old gets reading 3 and math 5 with the same audience, including with AAC", async () => {
  const reading = await resolve({ age: 10, subject: "reading", target: "3" });
  const math = await resolve({ age: 10, subject: "math", target: "5" });
  const board = await resolve({ age: 10, subject: "math", target: "5", aac: true });
  assert.equal(reading.server.deliveryLevel, "3");
  assert.equal(math.server.deliveryLevel, "5");
  assert.equal(board.server.deliveryLevel, "5");
  assert.equal(reading.context.instructionalLevel, "Grade 3");
  assert.equal(math.context.instructionalLevel, "Grade 5");
  assert.equal(board.context.instructionalLevel, math.context.instructionalLevel);
  assert.equal(math.presentation.presentation.inputModes.includes("aac"), false);
  assert.equal(board.presentation.presentation.inputModes.includes("aac"), true);
  for (const item of [reading, math, board]) assert.equal(item.context.audienceBand, studioAudienceBand("child"));
});

test("the teen register follows a decoding lesson through fresh planning, fallback scope and reopen", async () => {
  const input = { age: 15, subject: "reading", target: "2", approvedAudience: "Early elementary" } as const;
  const teen = await resolve(input);
  const unhinted = await resolve({ age: 15, subject: "reading", target: "2" });
  assert.equal(unhinted.context.audienceBand, teen.context.audienceBand);
  assert.equal(unhinted.plan.request.profileRevision, teen.plan.request.profileRevision);
  assert.equal(teen.plan.grade, "2");
  assert.equal(teen.context.instructionalLevel, "Grade 2");
  assert.equal(teen.context.audienceBand, studioAudienceBand("teen"));
  assert.doesNotMatch(JSON.stringify(teen.context), /dateOfBirth|\d{4}-\d{2}-\d{2}|\b15\b/);
  const reopened = await resolve({ ...input, previousPin: teen.plan.request.profileRevision });
  const younger = await resolve({ ...input, age: 11, previousPin: teen.plan.request.profileRevision });
  assert.equal(studioScopeOf(reopened.plan.request), studioScopeOf(teen.plan.request));
  assert.equal(reopened.context.audienceBand, teen.context.audienceBand);
  assert.notEqual(studioScopeOf(younger.plan.request), studioScopeOf(teen.plan.request));
  assert.equal(younger.context.instructionalLevel, teen.context.instructionalLevel);
  assert.equal(younger.context.audienceBand, studioAudienceBand("child"));
});

test("unknown age stays neutral across objectives and only unchanged accepted work retains a legacy pin", async () => {
  const input = { age: null, subject: "math", target: "5" } as const;
  const current = await resolve(input);
  const other = await resolve({ age: null, subject: "reading", target: "2" });
  assert.equal(current.context.audienceBand, studioAudienceBand(null));
  assert.equal(current.context.audienceBand, other.context.audienceBand);
  const legacy = studioProfileRevisionPin({
    tenantId: "tenant", learnerId: "learner", revision: { id: "revision", profileVersion: 1 },
    access: { presentation: current.presentation.presentation, access: current.presentation.access, maxChoices: null, supports: current.context.supports },
  });
  assert.notEqual(legacy, current.plan.request.profileRevision);
  assert.equal((await resolve({ ...input, previousPin: legacy })).plan.request.profileRevision, legacy);
  assert.notEqual((await resolve({ ...input, previousPin: legacy, aac: true })).plan.request.profileRevision, legacy);
});
