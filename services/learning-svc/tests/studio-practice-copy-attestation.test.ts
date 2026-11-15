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
 * Pending lessons. The two pinned-studio practice lessons (Nova's
 * finance_ledger and logic_graph) were written after that attestation, on
 * 2026-11-14, and no one has reviewed them. They are a separate registry item
 * (`studio-practice-lessons.nova.pinned-studio`), so Nova's attested list
 * keeps exactly its 24 lessons and its digest. The record lists them under
 * `pending_review`: generated, with no reviewer. This suite holds both
 * halves: the attested digests are unchanged, and a pending list can claim
 * no reviewer, nor move into the attested lists, without a recorded
 * attestation (this suite's ATTESTED_LISTS, changed only for a new, dated
 * owner act).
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
import { attestationProblem } from "../../../scripts/curriculum/attestation-rule.mjs";

interface DigestRef { content_kind: string; key: string; digest: string }
interface PendingReview extends DigestRef { lessons: number; provenance: string; reviewer: string | null; status: string; note: string }
interface PracticeCopyReview {
  scope: string;
  provenance: string;
  reviewer: string;
  copy_version: number;
  lesson_count: number;
  frame: DigestRef;
  lessons: (DigestRef & { lessons: number })[];
  pending_review?: PendingReview[];
  limits: string;
}
interface Row { tutor: string; model_kind: string; authored_prepare: string; web_journey: string; native_journey: string }
interface Checklist { practice_copy_review?: PracticeCopyReview; studio_kind_attestation?: { reviewer: string }; journey_evidence: { web: unknown[]; native: unknown[] }; rows: Row[] }

const checklist = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8"),
) as Checklist;

const REVIEW_FIELDS = ["scope", "provenance", "reviewer", "copy_version", "lesson_count", "frame", "lessons", "pending_review", "limits"];
const OPTIONAL_FIELDS = ["pending_review"];
const PENDING_FIELDS = ["content_kind", "digest", "key", "lessons", "note", "provenance", "reviewer", "status"];
/**
 * The lists the owner's 2026-11-14 attestation covers, at the digests it was
 * recorded against. Only a new, dated owner attestation changes this: a list
 * not named here can never be listed as attested.
 */
const ATTESTED_LISTS: Readonly<Record<string, string>> = {
  "studio-practice-lessons.nova": "6ea82151346a99499b366e5668e981d62f5340d02f7fc56ebf39bf34555db717",
  "studio-practice-lessons.sage": "98d658c14b5a70a750b07961dfa87739ebe01a19e68dd7e30189bff2117d80dd",
  "studio-practice-lessons.spark": "052ebf54f2ef99213359daf2ed73f0d0a95bcc5cb488c3b588d96c004370141f",
  "studio-practice-lessons.chrono": "af69018ed377abd3efda7bcd48c29f4353d72addb0d705b0ff3012b72877fc89",
  "studio-practice-lessons.pixel": "4908105f191e089050881245223b5cd83c3abb150dcfb083b56ea6072c1c700f",
  "studio-practice-lessons.echo": "a1615e52e58d389bb9398aafdbb529093287d96ac41c4187cb28ad33758e405b",
  "studio-practice-lessons.harmony": "30446b27b67146d48d91874d3d7a29db12084f75a280f46d75c2a17a242e8243",
  "studio-practice-lessons.atlas": "e64dbf204d3bdf39d91bab34c9fed287a04a1142102d0e937a77a3ec7f9e61b5",
  "studio-practice-lessons.cadence": "ca06d338c5158c92e59b39feb9448c501d17b4cc5a6d536f876a2c60e48323df",
  "studio-practice-lessons.vigor": "d8bc59c74db17bb8292c8965d751d79ea7e39dc356a359af78ce04cc99044db1",
  "studio-practice-lessons.lingua": "634b24c57d5fb9a0ea391e9c5a829ba7d0ae9870b45fc70f83f8c84f96e38459",
  "studio-practice-lessons.forge": "a852f8e6608f232fb245f9281dbf8db14001da9e2e230de9ad64876dffc04b3d",
  "studio-practice-lessons.compass": "f3f0e914abd4d1480158a3b46224f6e38c39675f3fb370d5b525afdecb5ba37f",
  "studio-practice-lessons.muse": "2610a1311d6be7db0a5490f132d8c45e0cdc9d86a90b999d2635e91c7ccbd889",
};
// Who attested: the one rule shared with the K12 bank validator
// (scripts/curriculum/attestation-rule.mjs, O9, owner-accepted default of
// 2026-11-15): owner-attested:<YYYY-MM-DD>, or a named human reviewer with a
// role and a date; placeholders and AI or system identities are refused. The
// committed record is the owner's form and its meaning is unchanged.

function practiceCopyItems(): ReviewableItem[] {
  return listReviewableItems().filter((item) => item.kind === "studio_practice_wrapper" || item.kind === "studio_practice_lessons");
}

/** Everything wrong with a review record, measured against the copy the registry serves. */
function reviewProblems(review: PracticeCopyReview, items: readonly ReviewableItem[], practiceRows: number): string[] {
  const problems: string[] = [];
  const extra = Object.keys(review).filter((key) => !REVIEW_FIELDS.includes(key));
  const missing = REVIEW_FIELDS.filter((key) => !OPTIONAL_FIELDS.includes(key) && !Object.hasOwn(review, key));
  if (extra.length) problems.push(`unexpected field(s) ${extra.join(", ")}`);
  if (missing.length) problems.push(`missing field(s) ${missing.join(", ")}`);
  if (review.provenance !== "generated") problems.push("provenance must stay generated: a review never rewrites where the copy came from");
  const reviewerProblem = attestationProblem(review.reviewer);
  if (reviewerProblem) problems.push(`reviewer ${reviewerProblem}`);
  if (review.copy_version !== STUDIO_PRACTICE_VERSION) problems.push(`copy_version must be ${STUDIO_PRACTICE_VERSION}`);

  const frames = items.filter((item) => item.kind === "studio_practice_wrapper");
  const lists = items.filter((item) => item.kind === "studio_practice_lessons");
  if (frames.length !== 1) problems.push("the registry must hold exactly one practice frame");
  const frame = frames[0];
  if (frame && (review.frame?.content_kind !== frame.kind || review.frame?.key !== frame.key)) problems.push("frame must name the registry's practice frame");
  if (frame && review.frame?.digest !== frame.digest) problems.push(`the lesson frame changed after the attestation (attested ${review.frame?.digest}, served ${frame.digest})`);

  const attested = new Map((review.lessons ?? []).map((entry) => [entry.key, entry]));
  if (attested.size !== (review.lessons ?? []).length) problems.push("lessons lists a key twice");
  const pending = new Map((review.pending_review ?? []).map((entry) => [entry.key, entry]));
  if (pending.size !== (review.pending_review ?? []).length) problems.push("pending_review lists a key twice");
  for (const key of attested.keys()) {
    // Attested means the owner's dated act covers this list at this digest.
    if (!Object.hasOwn(ATTESTED_LISTS, key)) problems.push(`${key} is listed as attested, but no recorded attestation covers it: it claims a reviewer without one`);
    else if (attested.get(key)!.digest !== ATTESTED_LISTS[key]) problems.push(`${key}: the attested digest ${attested.get(key)!.digest} is not the one recorded (${ATTESTED_LISTS[key]})`);
    if (pending.has(key)) problems.push(`${key} is listed both as attested and as pending`);
  }
  for (const [key, entry] of pending) {
    const fields = Object.keys(entry).sort();
    if (fields.join() !== PENDING_FIELDS.join()) problems.push(`${key}: pending fields ${fields.join()} are not ${PENDING_FIELDS.join()}`);
    if (entry.reviewer !== null) problems.push(`${key}: a pending list claims reviewer ${JSON.stringify(entry.reviewer)} without a recorded attestation`);
    if (entry.provenance !== "generated") problems.push(`${key}: provenance must stay generated`);
    if (entry.status !== "pending_owner_review") problems.push(`${key}: status must be pending_owner_review`);
    const list = lists.find((candidate) => candidate.key === key);
    if (!list) { problems.push(`${key} is pending but not served`); continue; }
    if (entry.content_kind !== list.kind) problems.push(`${key}: content_kind must be ${list.kind}`);
    const count = (list.content as { lessons: unknown[] }).lessons.length;
    if (entry.lessons !== count) problems.push(`${key}: pending ${entry.lessons} lessons, served ${count}`);
    if (entry.digest !== list.digest) problems.push(`${key}: the pending copy changed (listed ${entry.digest}, served ${list.digest}); update the pending entry, it records no review`);
  }
  for (const list of lists) {
    const entry = attested.get(list.key);
    const count = (list.content as { lessons: unknown[] }).lessons.length;
    if (!entry) {
      if (!pending.has(list.key)) problems.push(`${list.key} is served but not attested`);
      continue;
    }
    if (entry.content_kind !== list.kind) problems.push(`${list.key}: content_kind must be ${list.kind}`);
    if (entry.lessons !== count) problems.push(`${list.key}: attested ${entry.lessons} lessons, served ${count}`);
    if (entry.digest !== list.digest) problems.push(`${list.key}: titles or descriptions changed after the attestation (attested ${entry.digest}, served ${list.digest})`);
  }
  for (const key of attested.keys()) {
    if (!lists.some((list) => list.key === key)) problems.push(`${key} is attested but not served`);
  }
  const total = (review.lessons ?? []).reduce((sum, entry) => sum + entry.lessons, 0);
  if (review.lesson_count !== total) problems.push(`lesson_count ${review.lesson_count} is not the sum of the lists (${total})`);
  const pendingTotal = (review.pending_review ?? []).reduce((sum, entry) => sum + entry.lessons, 0);
  const covered = review.lesson_count + pendingTotal;
  if (covered !== STUDIO_PRACTICE_MANIFEST.length) problems.push(`lesson_count ${review.lesson_count} plus ${pendingTotal} pending is not the manifest's ${STUDIO_PRACTICE_MANIFEST.length}`);
  if (covered !== practiceRows) problems.push(`lesson_count ${review.lesson_count} plus ${pendingTotal} pending is not the checklist's ${practiceRows} practice-route-tested rows`);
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
  assert.equal(review.reviewer, "owner-attested:2026-11-14");
});

test("the owner's attestation stays exactly true: Nova's attested list is its 24 lessons at the attested digest, and the two new lessons are pending with no reviewer", () => {
  const review = checklist.practice_copy_review!;
  const items = practiceCopyItems();
  const nova = items.find((item) => item.key === "studio-practice-lessons.nova")!;
  assert.equal(nova.digest, "6ea82151346a99499b366e5668e981d62f5340d02f7fc56ebf39bf34555db717");
  assert.equal((nova.content as { lessons: unknown[] }).lessons.length, 24);
  assert.deepEqual(review.lessons.find((entry) => entry.key === "studio-practice-lessons.nova"), { content_kind: "studio_practice_lessons", key: "studio-practice-lessons.nova", lessons: 24, digest: nova.digest });
  // The frame digest is unchanged too.
  assert.equal(review.frame.digest, "b70548ec5bed19897035fd7578d7e9622351058c187abd72c93798c5ff4badda");

  const pinned = items.find((item) => item.key === "studio-practice-lessons.nova.pinned-studio")!;
  const lessons = (pinned.content as { lessons: { studio: string; skillId: string; pinnedStudio: { source: string } }[] }).lessons;
  assert.deepEqual(lessons.map((lesson) => `${lesson.studio}:${lesson.skillId}:${lesson.pinnedStudio.source}`), [
    "finance_ledger:ccss-math.7.RP.A.3:NOVA_PROPOSED_TOPICS M20:discount_tax",
    "logic_graph:ccss-math.HSF.BF.A.2:NOVA_PROPOSED_TOPICS M19:recursion_trace",
  ]);
  assert.equal(review.pending_review?.length, 1);
  const pending = review.pending_review![0]!;
  assert.equal(pending.key, pinned.key);
  assert.equal(pending.reviewer, null);
  assert.equal(pending.provenance, "generated");
  assert.equal(pending.status, "pending_owner_review");
  assert.equal(pending.lessons, 2);
  assert.ok(!review.lessons.some((entry) => entry.key === pinned.key));
  // The served manifest is the attested 126 plus the 2 pending, and every practice row is one of them.
  assert.equal(review.lesson_count + pending.lessons, STUDIO_PRACTICE_MANIFEST.length);
  assert.equal(STUDIO_PRACTICE_MANIFEST.length, 128);
});

test("planted defects fail: changed copy, a partial record, a named reviewer, a relabelled origin", () => {
  const items = practiceCopyItems();
  const frame = items.find((item) => item.kind === "studio_practice_wrapper")!;
  const lists = items.filter((item) => item.kind === "studio_practice_lessons" && Object.hasOwn(ATTESTED_LISTS, item.key));
  const pendingLists = items.filter((item) => item.kind === "studio_practice_lessons" && !Object.hasOwn(ATTESTED_LISTS, item.key));
  const count = (list: ReviewableItem) => (list.content as { lessons: unknown[] }).lessons.length;
  const good: PracticeCopyReview = {
    scope: "fixture",
    provenance: "generated",
    reviewer: "owner-attested:2026-11-14",
    copy_version: STUDIO_PRACTICE_VERSION,
    lesson_count: lists.reduce((sum, list) => sum + count(list), 0),
    frame: { content_kind: frame.kind, key: frame.key, digest: frame.digest },
    lessons: lists.map((list) => ({ content_kind: list.kind, key: list.key, lessons: count(list), digest: list.digest })),
    pending_review: pendingLists.map((list) => ({ content_kind: list.kind, key: list.key, lessons: count(list), digest: list.digest, provenance: "generated", reviewer: null, status: "pending_owner_review", note: "fixture" })),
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
  // Who attested (O9): the shared rule. A bare name, a name without a role
  // and date, a placeholder, an impossible date or an AI or system identity
  // is refused; the owner's form and a named human reviewer with a role and
  // a date are accepted.
  const refused: Array<[string, RegExp]> = [
    ["", /reviewer must name who attested/],
    ["TBD", /reviewer placeholder text/],
    ["Pat Teacher, certified teacher", /reviewer must be owner-attested:<YYYY-MM-DD> or reviewer:<name>; role:<role>; date:<YYYY-MM-DD>/],
    ["owner-attested", /reviewer must be owner-attested:<YYYY-MM-DD>/],
    ["owner-attested:14-11-2026", /reviewer must be owner-attested:<YYYY-MM-DD>/],
    ["owner-attested:2026-02-30", /not a calendar date/],
    ["reviewer:Pat Teacher; role:teacher", /reviewer must be owner-attested/],
    ["reviewer:Claude; role:content reviewer; date:2026-11-20", /AI or system identity/],
    ["reviewer:Pat Teacher; role:AI assistant; date:2026-11-20", /AI or system identity/],
    ["reviewer:CI pipeline; role:teacher; date:2026-11-20", /AI or system identity/],
  ];
  for (const [reviewer, why] of refused) {
    assert.match(problems((review) => { review.reviewer = reviewer; }), why, reviewer);
  }
  assert.equal(problems((review) => { review.reviewer = "reviewer:Pat Teacher; role:certified math teacher; date:2026-11-20"; }), "", "a named human reviewer with a role and a date");
  // A review never rewrites where the copy came from, and takes no extra claims.
  assert.match(problems((review) => { review.provenance = "human_authored"; }), /provenance must stay generated/);
  assert.match(problems((review) => { (review as unknown as Record<string, unknown>).reviewedAt = "2026-11-14"; }), /unexpected field\(s\) reviewedAt/);
  assert.match(problems((review) => { delete (review as Partial<PracticeCopyReview>).limits; }), /missing field\(s\) limits/);
});

test("planted defects fail for the pending half: a pending list cannot claim a reviewer, move into the attested lists, or go stale", () => {
  const items = practiceCopyItems();
  const frame = items.find((item) => item.kind === "studio_practice_wrapper")!;
  const lists = items.filter((item) => item.kind === "studio_practice_lessons");
  const attestedLists = lists.filter((list) => Object.hasOwn(ATTESTED_LISTS, list.key));
  const pendingLists = lists.filter((list) => !Object.hasOwn(ATTESTED_LISTS, list.key));
  assert.deepEqual(pendingLists.map((list) => list.key), ["studio-practice-lessons.nova.pinned-studio"]);
  const count = (list: ReviewableItem) => (list.content as { lessons: unknown[] }).lessons.length;
  const good: PracticeCopyReview = {
    scope: "fixture", provenance: "generated", reviewer: "owner-attested:2026-11-14", copy_version: STUDIO_PRACTICE_VERSION,
    lesson_count: attestedLists.reduce((sum, list) => sum + count(list), 0),
    frame: { content_kind: frame.kind, key: frame.key, digest: frame.digest },
    lessons: attestedLists.map((list) => ({ content_kind: list.kind, key: list.key, lessons: count(list), digest: list.digest })),
    pending_review: pendingLists.map((list) => ({ content_kind: list.kind, key: list.key, lessons: count(list), digest: list.digest, provenance: "generated", reviewer: null, status: "pending_owner_review", note: "fixture" })),
    limits: "fixture",
  };
  assert.deepEqual(reviewProblems(good, items, STUDIO_PRACTICE_MANIFEST.length), [], "control");
  const problems = (edit: (review: PracticeCopyReview) => void, served: readonly ReviewableItem[] = items) => {
    const review = structuredClone(good);
    edit(review);
    return reviewProblems(review, served, STUDIO_PRACTICE_MANIFEST.length).join("\n");
  };
  // A pending list claims a reviewer.
  for (const reviewer of ["owner-attested:2026-11-14", "Pat Teacher, certified teacher", ""]) {
    assert.match(problems((review) => { review.pending_review![0]!.reviewer = reviewer; }), /a pending list claims reviewer .* without a recorded attestation/, reviewer);
  }
  // A pending list is moved into the attested lists (with or without leaving pending).
  assert.match(problems((review) => {
    const moved = review.pending_review!.pop()!;
    review.lessons.push({ content_kind: moved.content_kind, key: moved.key, lessons: moved.lessons, digest: moved.digest });
    review.lesson_count += moved.lessons;
  }), /no recorded attestation covers it: it claims a reviewer without one/);
  assert.match(problems((review) => {
    const moved = review.pending_review![0]!;
    review.lessons.push({ content_kind: moved.content_kind, key: moved.key, lessons: moved.lessons, digest: moved.digest });
  }), /listed both as attested and as pending/);
  // Nova's pinned rows folded into Nova's attested list: its digest is no longer the attested one.
  const novaIndex = lists.findIndex((list) => list.key === "studio-practice-lessons.nova");
  const folded = items.map((item) => (item === lists[novaIndex] ? { ...item, digest: "1".repeat(64) } : item));
  assert.match(problems(() => {}, folded), /studio-practice-lessons.nova: titles or descriptions changed after the attestation/);
  assert.match(problems((review) => { review.lessons.find((entry) => entry.key === "studio-practice-lessons.nova")!.digest = "1".repeat(64); }), /the attested digest .* is not the one recorded/);
  // The pending half is dropped, relabelled, stale or miscounted.
  assert.match(problems((review) => { delete review.pending_review; }), /studio-practice-lessons.nova.pinned-studio is served but not attested/);
  assert.match(problems((review) => { review.pending_review![0]!.provenance = "human_authored"; }), /provenance must stay generated/);
  assert.match(problems((review) => { review.pending_review![0]!.status = "reviewed"; }), /status must be pending_owner_review/);
  assert.match(problems((review) => { review.pending_review![0]!.lessons = 1; }), /pending 1 lessons, served 2/);
  assert.match(problems((review) => { (review.pending_review![0]! as unknown as Record<string, unknown>).reviewedAt = "2026-11-14"; }), /pending fields/);
  const editedPending = items.map((item) => (item === pendingLists[0] ? { ...item, digest: "0".repeat(64) } : item));
  assert.match(problems(() => {}, editedPending), /the pending copy changed/);
  assert.match(problems((review) => { review.pending_review!.push({ ...review.pending_review![0]!, key: "studio-practice-lessons.nobody.pinned-studio" }); }), /is pending but not served/);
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
  // No studio is unreached now. The two kinds no serving skill's topic row
  // gives (Nova's finance_ledger and logic_graph) are reached by a practice
  // lesson with a pinned studio, and their copy is pending, not attested.
  assert.deepEqual(checklist.rows.filter((row) => row.authored_prepare === "unverified"), []);
  assert.deepEqual(STUDIO_PRACTICE_MANIFEST.filter((entry) => entry.pinnedStudio).map((entry) => `${entry.tutor}:${entry.kind}`), ["nova:finance_ledger", "nova:logic_graph"]);
  assert.deepEqual(checklist.practice_copy_review?.pending_review?.map((entry) => entry.reviewer), [null]);
});
