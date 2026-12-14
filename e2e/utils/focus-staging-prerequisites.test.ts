import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LESSON_PREREQUISITE_PREFIX,
  LESSON_SERVABLE_ALIAS,
  awaitLessonPrepare,
  formatLessonPrerequisiteError,
  hasVerifiedManifestAlias,
  hasVerifiedServableLesson,
  resolveServableTutorSlug,
  resumeChoiceTestId,
} from "./focus-staging-prerequisites.ts";

describe("focus-staging-prerequisites", () => {
  it("recognizes verified lesson.servable manifest entries and rejects unverified or missing ones", () => {
    const verified = {
      entries: [
        {
          alias: LESSON_SERVABLE_ALIAS,
          resolvedIds: { tutorSlug: "nova" },
          expectedState: {},
          fingerprints: {},
          verification: { status: "verified" as const, detail: "ok" },
          action: "reused" as const,
        },
      ],
    };
    const failed = {
      entries: [
        {
          alias: LESSON_SERVABLE_ALIAS,
          resolvedIds: {},
          expectedState: {},
          fingerprints: {},
          verification: { status: "failed" as const, detail: "lesson_gate_failed" },
          action: "reused" as const,
        },
      ],
    };
    const notSelected = {
      entries: [
        {
          alias: LESSON_SERVABLE_ALIAS,
          resolvedIds: {},
          expectedState: {},
          fingerprints: {},
          verification: { status: "not-selected" as const, reason: "skipped" },
          action: "reused" as const,
        },
      ],
    };

    assert.equal(hasVerifiedServableLesson(verified), true);
    assert.equal(hasVerifiedServableLesson(failed), false);
    assert.equal(hasVerifiedServableLesson(notSelected), false);
    assert.equal(hasVerifiedServableLesson(null), false);
    assert.equal(hasVerifiedManifestAlias(verified, "focus.entitlement"), false);
  });

  it("reads tutorSlug from the lesson.servable alias and throws when missing", () => {
    const calls: Array<[string, string]> = [];
    const slug = resolveServableTutorSlug((alias, key) => {
      calls.push([alias, key]);
      return "orion";
    });
    assert.equal(slug, "orion");
    assert.deepEqual(calls, [[LESSON_SERVABLE_ALIAS, "tutorSlug"]]);

    assert.throws(
      () => resolveServableTutorSlug(() => null),
      (err: unknown) =>
        err instanceof Error &&
        err.message.startsWith(LESSON_PREREQUISITE_PREFIX) &&
        err.message.includes(LESSON_SERVABLE_ALIAS),
    );
  });

  it("prefixes prepare failure messages with lesson prerequisite, not the Focus lock: once", () => {
    const msg = formatLessonPrerequisiteError("the stage's lesson-shell prepare answered HTTP 503");
    assert.equal(
      msg,
      "lesson prerequisite, not the Focus lock: the stage's lesson-shell prepare answered HTTP 503",
    );
    assert.equal(formatLessonPrerequisiteError(msg), msg);
  });

  it("re-prefixes rejected prepare promises while preserving cause", async () => {
    const rootCause = new Error("stage prepare timed out after 60000ms");
    await assert.rejects(
      () => awaitLessonPrepare(Promise.reject(rootCause)),
      (err: unknown) =>
        err instanceof Error &&
        err.message === `${LESSON_PREREQUISITE_PREFIX} stage prepare timed out after 60000ms` &&
        err.cause === rootCause,
    );
  });

  it("reuses the offered session on serial-block retry instead of opening another fresh lesson (FC-10)", () => {
    assert.equal(resumeChoiceTestId(false), "lesson-resume-start-fresh");
    assert.equal(resumeChoiceTestId(true), "lesson-resume-keep-going");
  });
});
