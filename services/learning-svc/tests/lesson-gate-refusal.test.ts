/**
 * Staging 1262: the 503 `lesson_gate_failed` refusal said `retryable: true`
 * for every cause and named only the failed gate. A stored rejection of the
 * same content is not retryable, and "redteam-review" alone does not say
 * whether the reviewer was down, unsure, or found a fault.
 *
 * Pure: no database, no network.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLessonGateRefusal, classifyServedGateFailure } from "../src/services/lesson-gate-refusal.js";

const DIGEST = "c59e1b2b30661f5bc3048323e0408825df5bc10700fe34f99c30ddcad1c76bca";

function telemetry(over: Record<string, unknown> = {}) {
  return {
    lessonDigest: DIGEST,
    verdictSource: "fresh_review" as const,
    verdictOutcome: "rejected" as string | null,
    verdictFailureReasons: [] as string[],
    verdictId: "rtv_0123456789abcdef01234567",
    ...over,
  };
}

const refusal = (failedGates: string[], t: ReturnType<typeof telemetry> | null, over: Record<string, unknown> = {}) =>
  buildLessonGateRefusal({
    failedGates,
    telemetry: t,
    requestId: "req-1",
    contentSource: "generated",
    scriptRetired: false,
    fallbacksTried: [],
    ...over,
  });

test("a reviewer that could not answer is retryable and withdraws nothing", () => {
  const t = telemetry({ verdictOutcome: "unavailable_refused", verdictFailureReasons: ["reviewer_timeout"] });
  const failure = classifyServedGateFailure({ failedGates: ["redteam-review"], telemetry: t });
  assert.equal(failure.reviewNotDecided, true);
  assert.equal(failure.contentRejected, false);
  const body = refusal(["redteam-review"], t);
  assert.equal(body.retryable, true);
  assert.equal(body.verdictOutcome, "unavailable_refused");
  assert.deepEqual(body.reviewFailureReasons, ["reviewer_timeout", "reviewer_unavailable"]);
});

test("a review that threw before any verdict is reported as not completed", () => {
  const t = telemetry({ verdictOutcome: null, verdictSource: "not_invoked", verdictId: null, lessonDigest: null });
  const body = refusal(["redteam-review"], t);
  assert.equal(body.retryable, true);
  assert.equal(body.verdictOutcome, null);
  assert.deepEqual(body.reviewFailureReasons, ["review_not_completed"]);
  assert.equal(body.lessonDigestPrefix, null);
  assert.equal(classifyServedGateFailure({ failedGates: ["redteam-review"], telemetry: t }).contentRejected, false);
  // No telemetry at all (the gate threw) reads the same way.
  assert.deepEqual(refusal(["redteam-review"], null).reviewFailureReasons, ["review_not_completed"]);
});

test("a review that threw names the class of the failure after review_not_completed (staging 1265)", () => {
  const thrown = { verdictOutcome: null, verdictSource: "not_invoked", verdictId: null, lessonDigest: null };
  const body = refusal(["redteam-review"], telemetry({ ...thrown, reviewErrorCode: "review_error:verdict_secret_missing" }));
  assert.deepEqual(body.reviewFailureReasons, ["review_not_completed", "review_error:verdict_secret_missing"]);
  assert.equal(body.retryable, true);
  // Codes only: a value that is not code-shaped never reaches the body.
  const unsafe = refusal(["redteam-review"], telemetry({ ...thrown, reviewErrorCode: "permission denied for table x" }));
  assert.deepEqual(unsafe.reviewFailureReasons, ["review_not_completed"]);
  // A verdict on record takes precedence: the error code is for a review with none.
  const rejected = refusal(["redteam-review"], telemetry({ verdictFailureReasons: ["grade_fit"], reviewErrorCode: "review_error:internal:Error" }));
  assert.deepEqual(rejected.reviewFailureReasons, ["grade_fit"]);
});

test("a passed verdict refused on independence is named as that, not as a content fault", () => {
  const t = telemetry({ verdictOutcome: "passed" });
  const failure = classifyServedGateFailure({ failedGates: ["redteam-review"], telemetry: t });
  assert.deepEqual(failure.reviewFailureReasons, ["reviewer_independence_violated"]);
  assert.equal(failure.contentRejected, false);
});

test("an unsure rejection is not retryable and does not withdraw the content", () => {
  const t = telemetry({
    verdictSource: "cache_hit",
    verdictFailureReasons: ["age_register:low_confidence", "resource_content_accessibility:low_confidence"],
  });
  const failure = classifyServedGateFailure({ failedGates: ["redteam-review"], telemetry: t });
  assert.equal(failure.reviewUnsureOnly, true);
  assert.equal(failure.contentRejected, false, "the reviewer found no fault; the script stays for the re-review");
  const body = refusal(["redteam-review"], t);
  assert.equal(body.retryable, false, "the stored verdict answers the same way until it expires");
  assert.equal(body.verdictSource, "cache_hit");
  assert.equal(body.lessonDigestPrefix, "c59e1b2b3066");
});

test("an explicit review fault rejects the content; the refusal is retryable only once it was withdrawn", () => {
  const t = telemetry({ verdictFailureReasons: ["age_register:low_confidence", "transfer_novelty"] });
  const failure = classifyServedGateFailure({ failedGates: ["redteam-review"], telemetry: t });
  assert.equal(failure.reviewUnsureOnly, false);
  assert.equal(failure.contentRejected, true);
  assert.equal(refusal(["redteam-review"], t).retryable, false, "authored content: the same words are refused again");
  const withdrawn = refusal(["redteam-review"], t, { scriptRetired: true });
  assert.equal(withdrawn.retryable, true, "the next request is given new content");
  assert.equal(withdrawn.scriptRetired, true);
});

test("a learner-specific failure is not a finding about the content", () => {
  for (const gate of ["accommodations", "participation", "learner-context-disclosure"]) {
    const failure = classifyServedGateFailure({ failedGates: [gate], telemetry: telemetry({ verdictOutcome: "passed" }) });
    assert.equal(failure.contentRejected, false, gate);
    assert.equal(failure.reviewFailed, false);
    assert.deepEqual(failure.reviewFailureReasons, []);
  }
  const accommodationsOnly = classifyServedGateFailure({
    failedGates: ["accommodations", "redteam-review"],
    telemetry: telemetry({ verdictFailureReasons: ["missing_required_accommodations"] }),
  });
  assert.equal(accommodationsOnly.contentRejected, false);
  assert.equal(
    classifyServedGateFailure({ failedGates: ["envelope_projection"], telemetry: null }).contentRejected,
    false,
    "a projection that threw proves nothing about the content",
  );
});

test("a deterministic content gate rejects the content whatever the review said", () => {
  const failure = classifyServedGateFailure({
    failedGates: ["answer-key-arithmetic", "participation"],
    telemetry: telemetry({ verdictOutcome: "passed" }),
  });
  assert.equal(failure.contentRejected, true);
  assert.equal(failure.reviewFailed, false);
});

test("the refusal carries codes only, and at most eight of them", () => {
  const t = telemetry({
    verdictFailureReasons: [
      "age_register:low_confidence",
      "The hint says \"pick 3/4\" which gives the answer away",
      "transfer_novelty",
      "<script>alert(1)</script>",
      ...Array.from({ length: 12 }, (_, i) => `code_${i}`),
    ],
  });
  const body = refusal(["redteam-review"], t, { fallbacksTried: ["authored"], contentSource: "authored_fallback" });
  assert.equal(body.reviewFailureReasons!.length, 8);
  assert.ok(body.reviewFailureReasons!.every((code) => /^[A-Za-z0-9_.:\-]+$/.test(code)));
  assert.deepEqual(body.reviewFailureReasons!.slice(0, 3), ["age_register:low_confidence", "transfer_novelty", "code_0"]);
  assert.deepEqual(body.fallbacksTried, ["authored"]);
  assert.equal(body.contentSource, "authored_fallback");
  const wire = JSON.stringify(body);
  assert.equal(wire.includes(DIGEST), false, "only a digest prefix leaves the service");
  assert.equal(wire.includes("pick 3/4"), false);
  assert.deepEqual(Object.keys(body).slice(0, 5), ["error", "code", "retryable", "failedGates", "requestId"]);
});

test("ready subjects ride along, capped at three", () => {
  const offers = ["sage", "spark", "pixel", "chrono"].map((tutorSlug) => ({ tutorSlug, subject: tutorSlug, nextLessonTitle: null }));
  const body = refusal(["redteam-review"], telemetry(), { readyTutors: offers });
  assert.equal(body.readyTutors!.length, 3);
  assert.equal("readyTutors" in refusal(["redteam-review"], telemetry()), false);
});

test("a drift refusal names the concept families only when objective_drift failed", () => {
  const families = { contractFamilies: ["fractions"], lessonFamilies: ["whole_number_operations"] };
  const t = { ...telemetry({ verdictOutcome: "passed" }), objectiveDriftFamilies: families };
  assert.deepEqual(refusal(["objective_drift"], t).objectiveDrift, families);
  // Families left over without the failed gate are not reported.
  assert.equal(refusal(["redteam-review"], t).objectiveDrift, undefined);
  // A key that is not a safe code is dropped, like every other code here.
  const odd = { ...t, objectiveDriftFamilies: { contractFamilies: ["fractions", "a b"], lessonFamilies: [] } };
  assert.deepEqual(refusal(["objective_drift"], odd).objectiveDrift, { contractFamilies: ["fractions"], lessonFamilies: [] });
});

test("a drift refusal names the lesson role when the gate recorded one (staging 1286)", () => {
  const families = { contractFamilies: ["decimals"], lessonFamilies: ["fractions"], lessonRole: "bridge" as const };
  const t = { ...telemetry({ verdictOutcome: "passed" }), objectiveDriftFamilies: families };
  assert.deepEqual(refusal(["objective_drift"], t).objectiveDrift, families);
  // A role the wire does not know is dropped, never echoed.
  const odd = { ...t, objectiveDriftFamilies: { ...families, lessonRole: "something else" as never } };
  assert.deepEqual(refusal(["objective_drift"], odd).objectiveDrift, { contractFamilies: ["decimals"], lessonFamilies: ["fractions"] });
});
