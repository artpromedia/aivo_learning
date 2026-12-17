import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isSessionExperienceV2,
  learnerProjectors,
  resolveExperienceVersion,
} from "@aivo/lesson-shell";
import { activityPlanForCell, effectiveExperienceVersionForCell, reserveCellForRequest } from "../src/services/generated-activity.js";
import {
  LESSON_PROMPT_V2_SUFFIX,
  LESSON_PROMPT_VERSION,
  LESSON_PROMPT_VERSION_V2,
  lessonPromptVersionFor,
} from "../src/services/lesson-script-versions.js";

test("D7-B2: prepare pins v2 only when tenant flag is on AND client advertises BOTH learner_experience_v2 and supported_activity_contract: v2", () => {
  assert.deepEqual(
    resolveExperienceVersion({
      tenantEnabled: true,
      killSwitchActive: false,
      clientCapabilities: { learner_experience_v2: true, supported_activity_contract: "v2" },
    }),
    { experienceVersion: "v2", activityContractVersion: "generated-activity/v2" },
  );

  // Only one key declared -> fails closed to v1
  assert.deepEqual(
    resolveExperienceVersion({
      tenantEnabled: true,
      killSwitchActive: false,
      clientCapabilities: { learner_experience_v2: true },
    }),
    { experienceVersion: "v1", activityContractVersion: "generated-activity/v1" },
  );
  assert.deepEqual(
    resolveExperienceVersion({
      tenantEnabled: true,
      killSwitchActive: false,
      clientCapabilities: { supported_activity_contract: "v2" },
    }),
    { experienceVersion: "v1", activityContractVersion: "generated-activity/v1" },
  );

  // Older client omitting capabilities fails closed to v1
  assert.deepEqual(
    resolveExperienceVersion({
      tenantEnabled: true,
      killSwitchActive: false,
      clientCapabilities: {},
    }),
    { experienceVersion: "v1", activityContractVersion: "generated-activity/v1" },
  );

  // Kill switch forces v1
  assert.deepEqual(
    resolveExperienceVersion({
      tenantEnabled: true,
      killSwitchActive: true,
      clientCapabilities: { learner_experience_v2: true, supported_activity_contract: "v2" },
    }),
    { experienceVersion: "v1", activityContractVersion: "generated-activity/v1" },
  );
});

test("D7-B2: mid-session flag flips do not alter pinned experienceVersion projection", () => {
  const pinnedV1Session = { lessonShell: { experienceVersion: "v1" as const } };
  const pinnedV2Session = { lessonShell: { experienceVersion: "v2" as const } };
  const legacyPrePinSession = { lessonShell: {} };

  assert.equal(isSessionExperienceV2(pinnedV1Session), false);
  assert.equal(isSessionExperienceV2(pinnedV2Session), true);
  assert.equal(isSessionExperienceV2(legacyPrePinSession), false);
  assert.equal(typeof learnerProjectors(isSessionExperienceV2(pinnedV2Session)).lesson, "function");
});

test("D7-B3/B7: activityPlanForCell uses generated-activity/v2 when cell.experienceVersion === v2 and isolates prompt version", () => {
  const baseCell = {
    tutorSlug: "nova",
    skillCode: "7.EE.B.4",
    topic: "Solve two-step equations",
    gradeTarget: "7",
    deliveryLevel: "7",
    accessPlanClass: "standard" as const,
  };
  const v1Plan = activityPlanForCell({ ...baseCell, experienceVersion: "v1" });
  const v2Plan = activityPlanForCell({ ...baseCell, experienceVersion: "v2" });
  assert.equal(v1Plan.contractVersion, "generated-activity/v1");
  assert.equal((v2Plan as { contractVersion: string }).contractVersion, "generated-activity/v2");

  assert.equal(LESSON_PROMPT_VERSION, "lesson-shell/2.7.0");
  assert.notEqual(LESSON_PROMPT_VERSION_V2, LESSON_PROMPT_VERSION);
  assert.equal(lessonPromptVersionFor("v1"), LESSON_PROMPT_VERSION);
  assert.equal(lessonPromptVersionFor("v2"), LESSON_PROMPT_VERSION_V2);
  // Reserve invalidation reads a row's experience version from this suffix.
  assert.ok(LESSON_PROMPT_VERSION_V2.endsWith(LESSON_PROMPT_V2_SUFFIX));
  assert.ok(!LESSON_PROMPT_VERSION.endsWith(LESSON_PROMPT_V2_SUFFIX));
});

test("the reserve keys on the version a cell's plan is realized under: an AAC-first V2 cell planned as V1 keys on V1", () => {
  const baseCell = {
    tutorSlug: "nova",
    skillCode: "7.EE.B.4",
    topic: "Solve two-step equations",
    gradeTarget: "7",
    deliveryLevel: "7",
  };
  const aacV2 = { ...baseCell, accessPlanClass: "aac_first" as const, experienceVersion: "v2" as const };
  // Without generated actions the V2 planner refuses this cell, so it is planned as V1.
  assert.equal(String(activityPlanForCell(aacV2).contractVersion), "generated-activity/v1");
  assert.equal(effectiveExperienceVersionForCell(aacV2), "v1");
  // With generated actions the same learner gets the V2 plan, and the V2 keys.
  const aacActions = { ...aacV2, accessibleActions: true };
  assert.equal(String(activityPlanForCell(aacActions).contractVersion), "generated-activity/v2");
  assert.equal(effectiveExperienceVersionForCell(aacActions), "v2");
  assert.equal(effectiveExperienceVersionForCell({ ...baseCell, accessPlanClass: "standard" as const, experienceVersion: "v2" as const }), "v2");
  // A V1 request never keys on V2.
  assert.equal(effectiveExperienceVersionForCell({ ...baseCell, accessPlanClass: "standard" as const, experienceVersion: "v1" as const }), "v1");
  assert.equal(effectiveExperienceVersionForCell({ ...baseCell, accessPlanClass: "standard" as const }), "v1");
});

test("the reserve cell applies the generated-actions capability before resolving the version", () => {
  const baseCell = {
    tutorSlug: "nova",
    skillCode: "7.EE.B.4",
    topic: "Solve two-step equations",
    gradeTarget: "7",
    deliveryLevel: "7",
  };
  const aac = { ...baseCell, accessPlanClass: "aac_first" as const };
  // An AAC-first client that declares generated actions keeps V2, and the
  // capability is on the cell the fill, claim and fresh generation key on.
  const declared = reserveCellForRequest(aac, "v2", true);
  assert.equal(declared.experienceVersion, "v2");
  assert.equal(declared.accessibleActions, true);
  assert.equal(String(activityPlanForCell(declared).contractVersion), "generated-activity/v2");
  // Without the capability the same learner is planned, and keyed, as V1.
  const undeclared = reserveCellForRequest(aac, "v2", false);
  assert.equal(undeclared.experienceVersion, "v1");
  assert.equal(undeclared.accessibleActions, undefined);
  // A V1 request keeps the V1 keys it had: no capability on the reserve cell.
  const v1 = reserveCellForRequest({ ...aac, accessibleActions: true as const }, "v1", true);
  assert.equal(v1.experienceVersion, "v1");
  assert.equal(v1.accessibleActions, undefined);
  // Idempotent: a cell that already went through it resolves the same way.
  assert.deepEqual(reserveCellForRequest(declared, "v2", true), declared);
  assert.deepEqual(reserveCellForRequest(undeclared, "v2", false), undeclared);
  // A standard learner on V2 keeps V2 with or without the capability.
  assert.equal(reserveCellForRequest({ ...baseCell, accessPlanClass: "standard" as const }, "v2", false).experienceVersion, "v2");
});
