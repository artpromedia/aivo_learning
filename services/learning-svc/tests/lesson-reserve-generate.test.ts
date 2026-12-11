import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { isTerminalFillGenerationReason, platformCostGenerate } from "../src/services/lesson-reserve.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "33333333-3333-4333-8333-333333333333";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function params() {
  return {
    subject: "Math",
    topic: "Lines, rays, and kinds of angles (skill ccss-math.4.G.A.1)",
    gradeTarget: "4",
    deliveryLevel: 4,
    functioningLevel: "on_level",
    contentType: "LESSON_SHELL",
    brainContext: { learner_id: LEARNER, tenant_id: TENANT, access_plan: { readingDemand: "standard" } },
  } as unknown as Parameters<typeof platformCostGenerate>[0];
}

test("a reserve fill sends ai-svc the learner id, so the hosted path can check the guardian's third-party AI consent", async () => {
  let sent: Record<string, any> | null = null;
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    sent = JSON.parse(init.body);
    return new Response(
      JSON.stringify({ content: "{}", model: "m", prompt_tokens: 1, completion_tokens: 1, quality_score: 1, quality_gate_passed: true, quality_gate_log: {} }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  await platformCostGenerate(params());

  assert.ok(sent, "ai-svc was called");
  // ai-svc's routing context takes learner_ref from brain_context.learner_id;
  // the bridge refuses a request without it (third_party_ai_learner_ref_missing).
  assert.equal(sent!.brain_context.learner_id, LEARNER);
  assert.equal(sent!.brain_context.tenant_id, TENANT);
  // Still marked as reserve work: platform cost until a claim charges the learner.
  assert.equal(sent!.brain_context.cost_attribution, "lesson_reserve");
  assert.deepEqual(sent!.brain_context.access_plan, { readingDemand: "standard" });
  assert.equal(sent!.content_type, "LESSON_SHELL");
});

test("a reserve fill changes nothing else the caller sends", async () => {
  const seen: unknown[] = [];
  const input = params();
  await platformCostGenerate(input, (async (p: unknown) => {
    seen.push(p);
    return { content: "{}" };
  }) as never);

  assert.equal(seen.length, 1);
  const { brainContext, ...rest } = seen[0] as Record<string, any>;
  const { brainContext: inputBrain, ...inputRest } = input as unknown as Record<string, any>;
  assert.deepEqual(rest, inputRest);
  assert.deepEqual(brainContext, { ...inputBrain, cost_attribution: "lesson_reserve" });
  // The caller's object is not mutated.
  assert.equal((input.brainContext as Record<string, unknown>).cost_attribution, undefined);
});

test("a safety_denied draft does not end a fill; safety_unavailable does, like ai_unreachable", () => {
  // Staging run 48853854550: one responsible-AI denial ended every fill. It is
  // about one draft; the 2-refusal cap bounds the cost of trying another.
  assert.equal(isTerminalFillGenerationReason("safety_denied"), false);
  assert.equal(isTerminalFillGenerationReason("safety_unavailable"), true);
  assert.equal(isTerminalFillGenerationReason("ai_unreachable"), true);
  assert.equal(isTerminalFillGenerationReason("flag_off"), true);
  assert.equal(isTerminalFillGenerationReason("required_sources_missing"), true);
  assert.equal(isTerminalFillGenerationReason("quality_gate_failed"), false);
});
