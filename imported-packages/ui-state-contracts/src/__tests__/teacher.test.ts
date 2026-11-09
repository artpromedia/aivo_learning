import { test } from "node:test";
import assert from "node:assert/strict";
import { TEACHER_IDS, areaStateForError, deleteGateMode, ARM_DISARM_MS } from "../teacher.ts";

test("403 is denied (no retry); everything else on a read is unavailable (retry)", () => {
  assert.equal(areaStateForError("SVC_403"), "denied");
  for (const code of ["SVC_500", "SVC_502", "SVC_503", "NETWORK", undefined]) {
    assert.equal(areaStateForError(code), "unavailable");
  }
});

test("delete gate derives only from the server impact payload", () => {
  assert.equal(deleteGateMode({ canDelete: false, status: "published", submissionCount: 3 }), "blocked");
  assert.equal(deleteGateMode({ canDelete: true, status: "draft", submissionCount: 0 }), "two-stage");
  assert.equal(deleteGateMode({ canDelete: true, status: "archived", submissionCount: 0 }), "type-to-confirm");
  assert.equal(deleteGateMode({ canDelete: true, status: "draft", submissionCount: 1 }), "type-to-confirm");
});

test("area root grammar and the 5s disarm constant", () => {
  assert.equal(TEACHER_IDS.rootFor("quizzes", "denied"), "teacher-quizzes-root-denied");
  assert.equal(TEACHER_IDS.rootFor("gradebook", "loading"), "teacher-gradebook-root-loading");
  assert.equal(ARM_DISARM_MS, 5000);
});
