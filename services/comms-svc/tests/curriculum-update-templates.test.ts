/**
 * Curriculum notices (`curriculum_update`): copy per kind, request validation,
 * and escaping. The three lesson-journey kinds (needs_review, parse_failed,
 * pacing_failed) were held in family-svc until this copy existed; an unknown
 * kind must never borrow another kind's copy.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CURRICULUM_UPDATE_KINDS,
  curriculumUpdateModel,
  curriculumUpdateRequestError,
  renderTemplate,
} from "../src/lib/templates.js";

const URL = "https://app.example.test/teacher/curriculum/versions/v1";

function render(model: Record<string, unknown>) {
  return renderTemplate("curriculum_update", curriculumUpdateModel({ to: "x@example.test", ...model }));
}

test("parent kinds keep their wording", () => {
  assert.equal(render({ kind: "published", learnerName: "Ana", subject: "Math" }).subject, "Ana's Math plan is ready");
  assert.equal(render({ kind: "declined", learnerName: "Ana", subject: "Math" }).subject, "Update on Ana's Math curriculum request");
  assert.equal(render({ kind: "expired", learnerName: "Ana", subject: "Math" }).subject, "Your Math curriculum request expired");
  // No kind means published, as before.
  assert.equal(render({ learnerName: "Ana", subject: "Math" }).subject, "Ana's Math plan is ready");
});

test("needs_review: first reminder, then 'still needs review'", () => {
  const first = render({ kind: "needs_review", subject: "Science", reminderNumber: 1, actionUrl: URL });
  assert.equal(first.subject, "Your Science curriculum draft is ready for review");
  assert.match(first.html, /Review the draft/);
  assert.match(first.text, /Lessons don't follow a draft\. Your students keep their current Science lessons until you publish\./);
  assert.ok(first.text.includes(`Review the draft: ${URL}`));

  const third = render({ kind: "needs_review", subject: "Science", reminderNumber: 3, actionUrl: URL });
  assert.equal(third.subject, "Reminder: your Science curriculum draft still needs review");
  assert.match(third.html, /Your Science draft still needs review/);
});

test("parse_failed: uploader copy works without a subject; requester copy names the learner", () => {
  const uploader = render({ kind: "parse_failed", audience: "uploader", actionUrl: URL });
  assert.equal(uploader.subject, "We couldn't read your curriculum file");
  assert.match(uploader.text, /Nothing from this file is used in lessons\./);
  assert.match(uploader.text, /retry from your curriculum page, or upload a clearer copy/);
  assert.equal(render({ kind: "parse_failed", audience: "uploader", subject: "Reading" }).subject, "We couldn't read your Reading curriculum file");

  const requester = render({ kind: "parse_failed", audience: "requester", learnerName: "Ana", subject: "Math" });
  assert.equal(requester.subject, "A delay with Ana's Math curriculum request");
  assert.match(requester.text, /Ana keeps learning with the current source in the meantime\./);
  assert.doesNotMatch(requester.text, /upload a clearer copy/, "the parent is not asked to fix the teacher's file");
});

test("pacing_failed: states the dated-unit count when it is known", () => {
  assert.match(render({ kind: "pacing_failed", subject: "Math", datedUnits: 2, totalUnits: 6 }).text, /only 2 of its 6 units/);
  const none = render({ kind: "pacing_failed", subject: "Math", datedUnits: 0, totalUnits: 6 });
  assert.match(none.text, /couldn't set week dates for any of its 6 units/);
  assert.match(none.html, /Your Math units have no dates/);
  assert.match(render({ kind: "pacing_failed", subject: "Math" }).text, /couldn't set week dates for its units\./);
  // Counts that contradict a failure (all dated, or non-integers) fall back to the plain sentence.
  assert.match(render({ kind: "pacing_failed", subject: "Math", datedUnits: 6, totalUnits: 6 }).text, /couldn't set week dates for its units\./);
  assert.match(render({ kind: "pacing_failed", subject: "Math", datedUnits: 1.5, totalUnits: 6 }).text, /couldn't set week dates for its units\./);
});

test("every kind has its own subject line, and none but published says the plan is ready", () => {
  const subjects = new Set<string>();
  for (const kind of CURRICULUM_UPDATE_KINDS) {
    const r = render({ kind, audience: "requester", learnerName: "Ana", subject: "Math" });
    subjects.add(r.subject);
    if (kind !== "published") assert.doesNotMatch(r.subject + r.text, /plan is ready|now follow/, kind);
  }
  assert.equal(subjects.size, CURRICULUM_UPDATE_KINDS.length);
});

test("an unknown kind renders a neutral notice, never another kind's copy", () => {
  const r = renderTemplate("curriculum_update", { kind: "something_new", learnerName: "Ana", subject: "Math" });
  assert.equal(r.subject, "Update on your Math curriculum");
  assert.doesNotMatch(r.subject + r.text, /plan is ready|declined|expired|draft|couldn't read|no dates/);
});

test("names are escaped in HTML and left plain in the text part", () => {
  const r = render({ kind: "parse_failed", audience: "requester", learnerName: "<b>Ana</b>", subject: "Math & Logic" });
  assert.ok(r.html.includes("&lt;b&gt;Ana&lt;/b&gt;"));
  assert.ok(!r.html.includes("<b>Ana</b>"));
  assert.ok(r.html.includes("Math &amp; Logic"));
  assert.ok(r.text.includes("<b>Ana</b> keeps learning"));
  assert.ok(!r.text.includes("&amp;"));
});

test("request validation", () => {
  assert.equal(curriculumUpdateRequestError({ subject: "Math" }), "to required");
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", kind: "published" }), "subject required");
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", subject: "Math" }), null);
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", subject: "Math", kind: "something_new" }), "unsupported_kind");
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", subject: "Math", kind: "parse_failed" }), "audience required for parse_failed");
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", kind: "parse_failed", audience: "uploader" }), null);
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", kind: "parse_failed", audience: "requester" }), "subject required");
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", kind: "needs_review" }), "subject required");
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", kind: "needs_review", subject: "Science" }), null);
  assert.equal(curriculumUpdateRequestError({ to: "x@example.test", kind: "pacing_failed", subject: "Math" }), null);
});

test("the model keeps only the fields the copy reads", () => {
  const model = curriculumUpdateModel({
    to: "x@example.test",
    kind: "pacing_failed",
    subject: " Math ",
    datedUnits: "2",
    totalUnits: 6,
    teacherEmail: "t@example.test",
    documentName: "Ana_IEP_notes.pdf",
  });
  assert.deepEqual(model, {
    kind: "pacing_failed",
    subject: "Math",
    learnerName: "",
    audience: "",
    reminderNumber: null,
    datedUnits: null,
    totalUnits: 6,
    actionUrl: "",
  });
});
