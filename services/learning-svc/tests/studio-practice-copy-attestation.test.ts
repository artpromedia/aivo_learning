/**
 * The review record of the studio practice lesson copy
 * (docs/teaching-studios/studio-kind-checklist.json, `practice_copy_review`).
 *
 * The 126 studio-practice/v1 lessons are compiled, so their wrapper copy is
 * generated. On 2026-11-14 the repository owner confirmed that their approval
 * covers that copy. The checklist records it as an owner attestation in the
 * form the item bank uses (`owner-attested:<date>`), bound to the digests the
 * content-review registry computes for exactly that wording. This suite holds
 * the record to the copy that is served, in both directions:
 *
 *   - the record names every practice-copy item of the registry, at its
 *     current version and digest, and nothing else;
 *   - a changed frame, title or description changes a digest and fails here,
 *     so copy edited or regenerated after the attestation cannot pass as
 *     attested. The way out is to remove `practice_copy_review` (the copy is
 *     then unattested again) or to record a new attestation from the owner.
 *     An attestation is a dated human act: never refresh a digest on its own.
 *
 * What the record is not. It names no individual reviewer and is not a
 * qualified-educator review: those are rows in `learning_content_reviews`,
 * recorded per deployment by a platform admin, and the operator view keeps
 * these items `draft_pending_review` until they exist. It changes nothing
 * that is served, scored or counted as evidence, and it is not journey
 * evidence.
 *
 * Pure: no DB, no app boot.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { STUDIO_PRACTICE_MANIFEST, STUDIO_PRACTICE_VERSION, getAllStudioPracticeTemplates } from "@aivo/lesson-shell";
import { listReviewableItems, type ReviewableItem } from "../src/services/content-review/registry.js";

interface DigestRef { content_kind: string; key: string; digest: string }
interface PracticeCopyReview {
  scope: string;
  provenance: string;
  reviewer: string;
  copy_version: number;
  lesson_count: number;
  frame: DigestRef;
  lessons: (DigestRef & { lessons: number })[];
  limits: string;
}
interface Row { tutor: string; model_kind: string; authored_prepare: string; web_journey: string; native_journey: string }
interface Checklist { practice_copy_review?: PracticeCopyReview; studio_kind_attestation?: { reviewer: string }; journey_evidence: { web: unknown[]; native: unknown[] }; rows: Row[] }

const checklist = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8"),
) as Checklist;

const REVIEW_FIELDS = ["scope", "provenance", "reviewer", "copy_version", "lesson_count", "frame", "lessons", "limits"];
/** The item bank's owner-attestation form: no named person, board or credential. */
const OWNER_ATTESTED = /^owner-attested:\d{4}-\d{2}-\d{2}$/;

function practiceCopyItems(): ReviewableItem[] {
  return listReviewableItems().filter((item) => item.kind === "studio_practice_wrapper" || item.kind === "studio_practice_lessons");
}

/** Everything wrong with a review record, measured against the copy the registry serves. */
function reviewProblems(review: PracticeCopyReview, items: readonly ReviewableItem[], practiceRows: number): string[] {
  const problems: string[] = [];
  const extra = Object.keys(review).filter((key) => !REVIEW_FIELDS.includes(key));
  const missing = REVIEW_FIELDS.filter((key) => !Object.hasOwn(review, key));
  if (extra.length) problems.push(`unexpected field(s) ${extra.join(", ")}`);
  if (missing.length) problems.push(`missing field(s) ${missing.join(", ")}`);
  if (review.provenance !== "generated") problems.push("provenance must stay generated: a review never rewrites where the copy came from");
  if (typeof review.reviewer !== "string" || !OWNER_ATTESTED.test(review.reviewer)) problems.push("reviewer must be owner-attested:<YYYY-MM-DD>");
  if (review.copy_version !== STUDIO_PRACTICE_VERSION) problems.push(`copy_version must be ${STUDIO_PRACTICE_VERSION}`);

  const frames = items.filter((item) => item.kind === "studio_practice_wrapper");
  const lists = items.filter((item) => item.kind === "studio_practice_lessons");
  if (frames.length !== 1) problems.push("the registry must hold exactly one practice frame");
  const frame = frames[0];
  if (frame && (review.frame?.content_kind !== frame.kind || review.frame?.key !== frame.key)) problems.push("frame must name the registry's practice frame");
  if (frame && review.frame?.digest !== frame.digest) problems.push(`the lesson frame changed after the attestation (attested ${review.frame?.digest}, served ${frame.digest})`);

  const attested = new Map((review.lessons ?? []).map((entry) => [entry.key, entry]));
  if (attested.size !== (review.lessons ?? []).length) problems.push("lessons lists a key twice");
  for (const list of lists) {
    const entry = attested.get(list.key);
    const count = (list.content as { lessons: unknown[] }).lessons.length;
    if (!entry) { problems.push(`${list.key} is served but not attested`); continue; }
    if (entry.content_kind !== list.kind) problems.push(`${list.key}: content_kind must be ${list.kind}`);
    if (entry.lessons !== count) problems.push(`${list.key}: attested ${entry.lessons} lessons, served ${count}`);
    if (entry.digest !== list.digest) problems.push(`${list.key}: titles or descriptions changed after the attestation (attested ${entry.digest}, served ${list.digest})`);
  }
  for (const key of attested.keys()) {
    if (!lists.some((list) => list.key === key)) problems.push(`${key} is attested but not served`);
  }
  const total = (review.lessons ?? []).reduce((sum, entry) => sum + entry.lessons, 0);
  if (review.lesson_count !== total) problems.push(`lesson_count ${review.lesson_count} is not the sum of the lists (${total})`);
  if (review.lesson_count !== STUDIO_PRACTICE_MANIFEST.length) problems.push(`lesson_count ${review.lesson_count} is not the manifest's ${STUDIO_PRACTICE_MANIFEST.length}`);
  if (review.lesson_count !== practiceRows) problems.push(`lesson_count ${review.lesson_count} is not the checklist's ${practiceRows} practice-route-tested rows`);
  return problems;
}

const practiceRows = checklist.rows.filter((row) => row.authored_prepare === "practice-route-tested").length;

test("the review record covers exactly the practice copy the registry serves", () => {
  const review = checklist.practice_copy_review;
  // Absent is the other valid state: generated copy with no review recorded.
  if (review === undefined) return;
  assert.deepEqual(reviewProblems(review, practiceCopyItems(), practiceRows), []);
  assert.equal(review.lesson_count, 126);
  assert.equal(review.lessons.length, 14);
});

test("planted defects fail: changed copy, a partial record, a named reviewer, a relabelled origin", () => {
  const items = practiceCopyItems();
  const frame = items.find((item) => item.kind === "studio_practice_wrapper")!;
  const lists = items.filter((item) => item.kind === "studio_practice_lessons");
  const good: PracticeCopyReview = {
    scope: "fixture",
    provenance: "generated",
    reviewer: "owner-attested:2026-11-14",
    copy_version: STUDIO_PRACTICE_VERSION,
    lesson_count: STUDIO_PRACTICE_MANIFEST.length,
    frame: { content_kind: frame.kind, key: frame.key, digest: frame.digest },
    lessons: lists.map((list) => ({ content_kind: list.kind, key: list.key, lessons: (list.content as { lessons: unknown[] }).lessons.length, digest: list.digest })),
    limits: "fixture",
  };
  assert.deepEqual(reviewProblems(good, items, STUDIO_PRACTICE_MANIFEST.length), [], "control");
  const problems = (edit: (review: PracticeCopyReview) => void, served: readonly ReviewableItem[] = items) => {
    const review = structuredClone(good);
    edit(review);
    return reviewProblems(review, served, STUDIO_PRACTICE_MANIFEST.length).join("\n");
  };

  // The served copy moved on: the attested digest no longer matches.
  const editedFrame = items.map((item) => (item === frame ? { ...item, digest: "0".repeat(64) } : item));
  assert.match(problems(() => {}, editedFrame), /the lesson frame changed after the attestation/);
  const editedList = items.map((item) => (item === lists[0] ? { ...item, digest: "0".repeat(64) } : item));
  assert.match(problems(() => {}, editedList), /titles or descriptions changed after the attestation/);
  // The record claims more or less than what is served.
  assert.match(problems((review) => { review.lessons.pop(); }), /is served but not attested/);
  assert.match(problems((review) => { review.lessons.push({ content_kind: "studio_practice_lessons", key: "studio-practice-lessons.nobody", lessons: 0, digest: "0".repeat(64) }); }), /is attested but not served/);
  assert.match(problems((review) => { review.lessons[0]!.lessons += 1; }), /attested \d+ lessons, served \d+/);
  assert.match(problems((review) => { review.lesson_count = 125; }), /lesson_count 125 is not the sum of the lists/);
  assert.match(problems((review) => { review.copy_version = STUDIO_PRACTICE_VERSION + 1; }), /copy_version must be/);
  // Who attested: the owner-attestation form only, never an invented person or credential.
  for (const reviewer of ["", "TBD", "Pat Teacher, certified teacher", "owner-attested", "owner-attested:14-11-2026"]) {
    assert.match(problems((review) => { review.reviewer = reviewer; }), /reviewer must be owner-attested:<YYYY-MM-DD>/, reviewer);
  }
  // A review never rewrites where the copy came from, and takes no extra claims.
  assert.match(problems((review) => { review.provenance = "human_authored"; }), /provenance must stay generated/);
  assert.match(problems((review) => { (review as unknown as Record<string, unknown>).reviewedAt = "2026-11-14"; }), /unexpected field\(s\) reviewedAt/);
  assert.match(problems((review) => { delete (review as Partial<PracticeCopyReview>).limits; }), /missing field\(s\) limits/);
});

test("the review record is not evidence: practice stays unscored and the journey columns record no automated journey", () => {
  // The lessons the record covers still record no skill-graph evidence.
  const templates = getAllStudioPracticeTemplates();
  assert.equal(templates.length, STUDIO_PRACTICE_MANIFEST.length);
  for (const template of templates) {
    assert.equal(template.evidenceRole, "practice_only", template.id);
    for (const step of template.lesson.steps) assert.ok(!step.masteryDelta, `${template.id}/${step.id} moves mastery`);
  }
  // A content attestation says nothing about what a browser or a device showed.
  // The journey columns carry the owner's separate studio-kind attestation (a
  // human approval, held to the kind list in packages/lesson-shell/tests/
  // studio-kind-checklist.test.ts), never an automated journey this copy record implies.
  assert.deepEqual(checklist.journey_evidence, { web: [], native: [] });
  for (const row of checklist.rows) {
    for (const value of [row.web_journey, row.native_journey]) {
      assert.ok(["unverified", checklist.studio_kind_attestation?.reviewer].includes(value), `${row.tutor}:${row.model_kind} journey ${value}`);
    }
  }
  // The two kinds no serving skill reaches have no practice lesson, so no copy to attest.
  const unreached = checklist.rows.filter((row) => row.authored_prepare === "unverified").map((row) => `${row.tutor}:${row.model_kind}`).sort();
  assert.deepEqual(unreached, ["nova:finance_ledger", "nova:logic_graph"]);
  assert.equal(STUDIO_PRACTICE_MANIFEST.some((entry) => entry.tutor === "nova" && ["finance_ledger", "logic_graph"].includes(entry.kind)), false);
});
