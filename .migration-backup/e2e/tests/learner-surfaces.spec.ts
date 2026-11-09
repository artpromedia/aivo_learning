import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Learner work surfaces (S5) — ink / geometry / math / scratchpad. learn:participate (learner has
 * it). Asserts the surface config shape on GET and a captured submission on POST.
 */
test("GET /api/learn/surfaces/:learner as learner → 200 surface config", async ({ request }) => {
  const res = await request.get(`/api/learn/surfaces/${LEARNER_ID}`, { headers: authHeaders("learner") });
  const data = await expectOk<{ taskId: unknown; problem: unknown; ticks: unknown; inputMethods: unknown }>(res);
  expect(data.taskId).toBeTruthy();
  expect(data.problem).toBeTruthy();
  expect(data.ticks).toBeTruthy();
  expect(data).not.toHaveProperty("answerLabel");
  expect(data.inputMethods).toBeTruthy();
});

test("POST /api/learn/surfaces/:learner captures a submission → 200", async ({ request }) => {
  const res = await request.post(`/api/learn/surfaces/${LEARNER_ID}`, {
    headers: authHeaders("learner"),
    data: { surface: "scratchpad", payload: { strokes: 12 } },
  });
  const data = await expectOk(res);
  expect(data).toBeTruthy();
});

test("GET /api/learn/surfaces/:learner without session → 401", async ({ request }) => {
  const res = await request.get(`/api/learn/surfaces/${LEARNER_ID}`);
  expect(res.status()).toBe(401);
});
