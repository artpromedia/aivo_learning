/**
 * The signing command's rules, without a server.
 *
 * The command's whole job is to pass on what a person typed. These cases
 * hold it to that: no reviewer field, decision or date is ever supplied by
 * the code; the request binds to the packet's own digest; and the exported
 * record carries no identity and is never a review of record when it comes
 * from this machine. The command against the real routes is covered in
 * `services/learning-svc/tests/scored-lessons.integration.test.ts`.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildReviewPayload,
  buildReviewRecord,
  clientRequestIdFor,
  describeState,
  isLoopback,
  packetItems,
  registrationGap,
  reviewedAtFor,
} from "../sign-scored-lesson-review.mjs";
import { SCORED_REVIEW_RECORD_KIND, scoredLessonReviewFor } from "../../curriculum/k12-7-delivery.mjs";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIGEST = "c".repeat(64);
const GROUPS = [
  { id: "subject_teacher", label: "Certified mathematics teacher", anyOf: ["certified_teacher", "curriculum_specialist"], subjectKey: "math" },
  { id: "access_specialist", label: "Special-education teacher or speech-language pathologist", anyOf: ["sped_specialist", "speech_language_pathologist"] },
];
const lesson = (review) => ({ kind: "scored_lesson_forms", key: "nova.equivalent-fractions", version: 1, digest: DIGEST, title: "Equal fractions", requiredGroups: GROUPS, review });
const TYPED = { reviewerId: " Synthetic.Reviewer@test.local ", reviewerName: " Synthetic Reviewer ", qualification: "sped_specialist", qualificationDetail: " Synthetic test fixture; not a real reviewer ", decision: "approved", notes: "", standardsChecked: [], day: "2026-11-02", reviewedAt: "2026-11-02T12:00:00.000Z" };

describe("the packet is the source of the digest a reviewer signs", () => {
  test("both scored lessons are in the committed packet with their item number, version and fingerprint", () => {
    const items = packetItems(readFileSync(join(REPO_ROOT, "docs/learning-experience/content-review-packet.md"), "utf8"));
    for (const key of ["nova.equivalent-fractions", "sage.self-correct-with-context"]) assert.ok(items.has(key), key);
    for (const item of items.values()) {
      assert.ok(Number.isInteger(item.number) && item.number > 0);
      assert.equal(item.version, 1);
      assert.match(item.digest, /^[0-9a-f]{64}$/);
    }
  });

  test("an item of another kind is never offered for signing", () => {
    const md = ["## 4. Something else", "`rubric_criteria` · key `x` · version 2 · fingerprint `" + "a".repeat(64) + "`", "## 5. A lesson", "`scored_lesson_forms` · key `y` · version 3 · fingerprint `" + "b".repeat(64) + "`"].join("\n");
    assert.deepEqual([...packetItems(md).entries()], [["y", { number: 5, version: 3, digest: "b".repeat(64) }]]);
  });
});

describe("the request carries what was typed and nothing else", () => {
  test("every reviewer field comes from the typed values, bound to the lesson's version and digest", () => {
    const payload = buildReviewPayload(lesson(), TYPED);
    assert.deepEqual(payload, {
      clientRequestId: "review-nova.equivalent-fractions-v1-synthetic.reviewer-test.local-approved-20261102",
      contentKind: "scored_lesson_forms",
      contentKey: "nova.equivalent-fractions",
      contentVersion: 1,
      contentDigest: DIGEST,
      reviewer: { id: "Synthetic.Reviewer@test.local", name: "Synthetic Reviewer", qualification: "sped_specialist", qualificationDetail: "Synthetic test fixture; not a real reviewer" },
      decision: "approved",
      reviewedAt: "2026-11-02T12:00:00.000Z",
    });
  });

  test("notes and standards are sent only when typed", () => {
    const payload = buildReviewPayload(lesson(), { ...TYPED, decision: "changes_requested", notes: " The key on item 3 is wrong ", standardsChecked: ["3.NF.A.3a"] });
    assert.equal(payload.notes, "The key on item 3 is wrong");
    assert.deepEqual(payload.standardsChecked, ["3.NF.A.3a"]);
    assert.match(payload.clientRequestId, /-changes-20261102$/);
  });

  test("the request id is one the route accepts, and differs by reviewer, decision and day", () => {
    const base = { key: "sage.self-correct-with-context", version: 1, reviewerId: "A Reviewer <a.reviewer+x@district.test.local>", decision: "approved", day: "2026-11-02" };
    const id = clientRequestIdFor(base);
    assert.match(id, /^[A-Za-z0-9._:-]{1,128}$/);
    assert.notEqual(id, clientRequestIdFor({ ...base, decision: "changes_requested" }));
    assert.notEqual(id, clientRequestIdFor({ ...base, day: "2026-11-03" }));
    assert.notEqual(id, clientRequestIdFor({ ...base, reviewerId: "b.reviewer@district.test.local" }));
    assert.ok(clientRequestIdFor({ ...base, reviewerId: "x".repeat(300) }).length <= 128);
  });

  test("the signing date is never in the future and never guessed", () => {
    const now = new Date(2026, 10, 18, 9, 30, 0);
    assert.equal(reviewedAtFor("2026-11-18", now), now.toISOString(), "today is sent as the present instant");
    assert.equal(reviewedAtFor("2026-11-02", now), "2026-11-02T12:00:00.000Z");
    assert.equal(reviewedAtFor("2026-11-19", now), null, "tomorrow is refused");
    assert.equal(reviewedAtFor("", now), null, "an empty answer is not today");
    assert.equal(reviewedAtFor("02/11/2026", now), null);
    assert.equal(reviewedAtFor("2026-13-40", now), null);
  });
});

describe("the subject role needs a registered reviewer", () => {
  test("a role without a subject asks nothing of the registry", () => {
    assert.equal(registrationGap(null, { qualification: "sped_specialist", subjectKey: undefined }), null);
  });

  test("an unregistered, inactive or wrongly registered reviewer is named as such, and existing entries are kept", () => {
    assert.deepEqual(registrationGap(null, { qualification: "certified_teacher", subjectKey: "math" }), { reason: "not registered", subjectKeys: ["math"], qualifications: ["certified_teacher"] });
    assert.equal(registrationGap({ active: false, subjectKeys: ["math"], qualifications: ["certified_teacher"] }, { qualification: "certified_teacher", subjectKey: "math" }).reason, "registered but inactive");
    assert.deepEqual(registrationGap({ active: true, subjectKeys: ["reading"], qualifications: ["curriculum_specialist"] }, { qualification: "certified_teacher", subjectKey: "math" }), {
      reason: "not registered for math", subjectKeys: ["reading", "math"], qualifications: ["curriculum_specialist", "certified_teacher"],
    });
    assert.equal(registrationGap({ active: true, subjectKeys: ["math"], qualifications: ["curriculum_specialist"] }, { qualification: "certified_teacher", subjectKey: "math" }).reason, "not registered as certified_teacher");
    assert.equal(registrationGap({ active: true, subjectKeys: ["math"], qualifications: ["certified_teacher"] }, { qualification: "certified_teacher", subjectKey: "math" }), null);
  });
});

describe("what is on record, in words and as the exported record", () => {
  const reviewed = { status: "reviewed", satisfiedGroups: ["subject_teacher", "access_specialist"], missingGroups: [], changesRequested: [], approvals: [
    { reviewerName: "Synthetic Reviewer B", qualification: "sped_specialist", qualificationDetail: "Synthetic", reviewedAt: "2026-11-03T12:00:00.000Z" },
    { reviewerName: "Synthetic Reviewer A", qualification: "certified_teacher", qualificationDetail: "Synthetic", reviewedAt: "2026-11-02T12:00:00.000Z" },
  ] };
  const half = { status: "draft_pending_review", satisfiedGroups: ["access_specialist"], missingGroups: ["subject_teacher"], changesRequested: [], approvals: [reviewed.approvals[0]] };

  test("the state line names each role", () => {
    assert.equal(describeState(lesson(reviewed)), "REVIEWED (subject_teacher: approved; access_specialist: approved)");
    assert.equal(describeState(lesson(half)), "pending (subject_teacher: not on record; access_specialist: approved)");
    assert.equal(describeState(lesson({ ...reviewed, status: "draft_pending_review", changesRequested: [{}] })), "pending (subject_teacher: approved; access_specialist: approved; 1 change request open)");
    assert.equal(describeState(lesson(undefined)), "pending (subject_teacher: not on record; access_specialist: not on record)");
  });

  test("an address on this machine is never a deployed environment", () => {
    for (const base of ["http://localhost:3005", "http://127.0.0.1:41233", "http://127.9.9.9", "http://[::1]:3005", "http://0.0.0.0:3005", "not a url"]) assert.equal(isLoopback(base), true, base);
    for (const base of ["https://api.staging.example.org", "http://10.2.3.4:3005"]) assert.equal(isLoopback(base), false, base);
  });

  test("the record carries versions, digests, roles and dates, and no reviewer name or id", () => {
    const record = buildReviewRecord([lesson(reviewed)], { environment: "staging", base: "https://api.staging.example.org", exportedAt: "2026-11-18T10:00:00.000Z" });
    assert.equal(record.kind, SCORED_REVIEW_RECORD_KIND);
    assert.deepEqual(record.source, { environment: "staging", class: "deployed", exportedAt: "2026-11-18T10:00:00.000Z", exportedBy: "scripts/review/sign-scored-lesson-review.mjs --export" });
    assert.deepEqual(record.items, [{
      kind: "scored_lesson_forms", key: "nova.equivalent-fractions", version: 1, digest: DIGEST, status: "reviewed",
      requiredGroups: ["subject_teacher", "access_specialist"], satisfiedGroups: ["subject_teacher", "access_specialist"], missingGroups: [], changesRequested: 0,
      approvals: [{ qualification: "certified_teacher", reviewedAt: "2026-11-02T12:00:00.000Z" }, { qualification: "sped_specialist", reviewedAt: "2026-11-03T12:00:00.000Z" }],
    }]);
    assert.doesNotMatch(JSON.stringify(record), /Synthetic Reviewer|reviewerName|reviewerId/);
  });

  test("the work order counts a deployed record of the current digest, and nothing else", () => {
    const current = { version: 1, digest: DIGEST };
    const at = { environment: "staging", exportedAt: "2026-11-18T10:00:00.000Z" };
    const deployed = buildReviewRecord([lesson(reviewed)], { ...at, base: "https://api.staging.example.org" });
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, deployed).status, "reviewed");
    // The same decisions exported from this machine are not a review of record.
    const local = buildReviewRecord([lesson(reviewed)], { ...at, base: "http://127.0.0.1:3005" });
    assert.equal(local.source.class, "local");
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, local).status, "draft_pending_review");
    // One role on record is not a review.
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, buildReviewRecord([lesson(half)], { ...at, base: "https://api.staging.example.org" })).status, "draft_pending_review");
    // A lesson with nothing on record exports as pending with both roles missing.
    const none = buildReviewRecord([lesson(undefined)], { ...at, base: "https://api.staging.example.org" });
    assert.deepEqual(none.items[0].missingGroups, ["subject_teacher", "access_specialist"]);
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, none).status, "draft_pending_review");
  });
});
