/**
 * The upload's subject resolution (homeworkSubjectResolution): what tutor-svc
 * stores and tells the client from ai-svc's `detected_subject`. An unresolved
 * or low-confidence detection is OTHER and "unresolved"; it is never routed to
 * a subject, and never to math by default. No database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_UPLOAD_SUBJECTS,
  HOMEWORK_SUBJECT_RESOLVE_THRESHOLD,
  SUBJECT_TO_SUBJECT_ID,
  homeworkSubjectResolution,
  resolveHomeworkTutorSku,
} from "../src/routes/homework.js";

test("every canonical subject ai-svc resolves is routed as itself", () => {
  for (const subject of CANONICAL_UPLOAD_SUBJECTS) {
    const r = homeworkSubjectResolution({ subject, confidence: 0.75, resolved: true });
    assert.equal(r.state, "resolved", subject);
    assert.equal(r.detectedSubject, subject);
    assert.equal(r.subjectId, SUBJECT_TO_SUBJECT_ID[subject]);
    assert.equal(r.candidateSubjectId, null);
  }
});

test("ai-svc's abstention is unresolved, with its candidate offered but not routed", () => {
  const r = homeworkSubjectResolution({ subject: "OTHER", confidence: 0.25, resolved: false, candidate: "WORLD_LANGUAGES" });
  assert.deepEqual(r, {
    state: "unresolved",
    detectedSubject: "OTHER",
    subjectId: null,
    confidence: 0.25,
    candidateSubjectId: "world-languages",
  });
  assert.equal(resolveHomeworkTutorSku(r.detectedSubject, "other"), null);
});

test("a subject ai-svc marks unresolved is not routed, even when it names one", () => {
  const r = homeworkSubjectResolution({ subject: "MATH", confidence: 0.9, resolved: false });
  assert.equal(r.state, "unresolved");
  assert.equal(r.detectedSubject, "OTHER");
  assert.equal(r.candidateSubjectId, "math");
});

test("from an older ai-svc (no `resolved`), confidence below the threshold is unresolved", () => {
  assert.equal(homeworkSubjectResolution({ subject: "MATH", confidence: 0.08 }).state, "unresolved");
  assert.equal(homeworkSubjectResolution({ subject: "MATH" }).state, "unresolved");
  assert.equal(
    homeworkSubjectResolution({ subject: "SCIENCE", confidence: HOMEWORK_SUBJECT_RESOLVE_THRESHOLD }).state,
    "resolved",
  );
});

test("missing, malformed and unknown detections are unresolved", () => {
  for (const detected of [undefined, null, {}, "MATH", { subject: 7 }, { subject: "ASTROLOGY", confidence: 1, resolved: true }]) {
    const r = homeworkSubjectResolution(detected);
    assert.equal(r.state, "unresolved", JSON.stringify(detected));
    assert.equal(r.detectedSubject, "OTHER");
    assert.equal(r.subjectId, null);
  }
});
