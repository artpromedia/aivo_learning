import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isSessionExperienceV2,
  learnerProjectors,
  resolveExperienceVersion,
} from "@aivo/lesson-shell";
import {
  LESSON_PROMPT_VERSION,
  LESSON_PROMPT_VERSION_V2,
  lessonPromptVersionFor,
} from "../src/services/lesson-script-versions.js";

test("D7-B2: prepare pins v2 only when tenant flag is on AND client advertises learner_experience_v2; older clients fail closed to v1", () => {
  assert.deepEqual(
    resolveExperienceVersion({
      tenantEnabled: true,
      killSwitchActive: false,
      clientCapabilities: { learner_experience_v2: true },
    }),
    { experienceVersion: "v2", activityContractVersion: "generated-activity/v2" },
  );

  // Older client omitting capability fails closed to v1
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
      clientCapabilities: { learner_experience_v2: true },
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

  // Verify learnerProjectors uses the pinned boolean cleanly
  assert.equal(typeof learnerProjectors(isSessionExperienceV2(pinnedV2Session)).lesson, "function");
});

test("D7-B7: V2 prompt version is isolated from V1 LESSON_PROMPT_VERSION", () => {
  assert.equal(LESSON_PROMPT_VERSION, "lesson-shell/2.7.0");
  assert.notEqual(LESSON_PROMPT_VERSION_V2, LESSON_PROMPT_VERSION);
  assert.equal(lessonPromptVersionFor("v1"), LESSON_PROMPT_VERSION);
  assert.equal(lessonPromptVersionFor("v2"), LESSON_PROMPT_VERSION_V2);
});
