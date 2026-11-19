/**
 * The ai-svc generation client: what it SENDS and what it keeps of what
 * ai-svc returns. `fetch` is stubbed — transport-contract evidence only.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { generateLessonContent, parseGenerationServing } from "../src/services/content-generator.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(body: Record<string, unknown>, status = 200) {
  const requests: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    requests.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return requests;
}

const BASE = { subject: "math", topic: "fractions", gradeTarget: "4", deliveryLevel: "3", functioningLevel: "STANDARD", brainContext: {} };
const REPLY = {
  content: "{}",
  model: "aivo-tutor",
  prompt_tokens: 1,
  completion_tokens: 2,
  quality_score: 0.9,
  quality_gate_passed: true,
  quality_gate_log: {},
};
const DIGEST = `sha256:${"a".repeat(64)}`;

test("an ordinary cell request stays byte-compatible: no governed object is sent", async () => {
  const requests = stubFetch(REPLY);
  await generateLessonContent(BASE);
  assert.equal("instructional_context" in requests[0]!, false);
  assert.equal("teaching_contract" in requests[0]!, false);
});

test("a learner-bound generation forwards the governed objects ai-svc declares", async () => {
  const requests = stubFetch(REPLY);
  const instructionalContext = { contractVersion: "instructional-context/1", fingerprint: "sha256:x" };
  const teachingContract = { contractVersion: "teaching-contract/1", digest: "sha256:y" };
  await generateLessonContent({ ...BASE, instructionalContext, teachingContract });
  assert.deepEqual(requests[0]!.instructional_context, instructionalContext);
  assert.deepEqual(requests[0]!.teaching_contract, teachingContract);
});

test("the client keeps the serving identity ai-svc attributes instead of only a model name", async () => {
  stubFetch({
    ...REPLY,
    serving: {
      mode: "aivo_self_hosted",
      deployment_id: "dep-1",
      artifact_digest: DIGEST,
      serving_stage: "shadow",
      cache_hit: false,
      fresh_owned_inference: true,
      receipt_id: "r-1",
      prompt_version: "content_generation_v4",
      rejected_attempts: 1,
      governance: "lesson_instruction_contract",
      teaching: { gateLevel: "3" },
    },
  });
  const result = await generateLessonContent(BASE);
  assert.deepEqual(result.serving, {
    mode: "aivo_self_hosted",
    deploymentId: "dep-1",
    artifactDigest: DIGEST,
    servingStage: "shadow",
    cacheHit: false,
    freshOwnedInference: true,
    receiptId: "r-1",
    promptVersion: "content_generation_v4",
    rejectedAttempts: 1,
    governance: "lesson_instruction_contract",
    teaching: { gateLevel: "3" },
  });
});

test("an older ai-svc that returns no serving block yields null, not a guess", async () => {
  stubFetch(REPLY);
  assert.equal((await generateLessonContent(BASE)).serving, null);
});

test("a typed ai-svc refusal is an error, never lesson content", async () => {
  stubFetch({ detail: { error: { code: "owned_model_refused", retryable: false } } }, 503);
  await assert.rejects(generateLessonContent(BASE), /ai-svc returned 503/);
});

test("fresh owned inference is re-derived, never trusted from the wire", () => {
  const owned = { mode: "aivo_self_hosted", artifact_digest: DIGEST, deployment_id: "dep-1", fresh_owned_inference: true };
  assert.equal(parseGenerationServing(owned)?.freshOwnedInference, true);
  // Claimed fresh, but cached.
  assert.equal(parseGenerationServing({ ...owned, cache_hit: true })?.freshOwnedInference, false);
  // Claimed fresh, but no artifact identity (an alias proves nothing).
  assert.equal(parseGenerationServing({ ...owned, artifact_digest: null })?.freshOwnedInference, false);
  // A hosted answer never carries owned identity, whatever the wire says.
  const hosted = parseGenerationServing({ ...owned, mode: "hosted_fallback" });
  assert.deepEqual([hosted?.freshOwnedInference, hosted?.artifactDigest, hosted?.deploymentId], [false, null, null]);
  for (const junk of [null, undefined, "serving", {}, { mode: "aivo_secret_mode" }]) {
    assert.equal(parseGenerationServing(junk), null);
  }
});
