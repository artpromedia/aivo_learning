import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Learner work surfaces (S5) — ink / geometry / math / scratchpad. learn:participate (learner has
 * it). Asserts the surface config shape on GET and a captured submission on POST.
 */
test("GET /api/learn/surfaces/:learner as learner → 200 surface config", async ({ request }) => {
  const res = await request.get(`/api/learn/surfaces/${LEARNER_ID}`, { headers: authHeaders("learner") });
  // B12: the web BFF relays learning-svc's canonical task (identity + public
  // render payload + an open attempt) or an explicit `unavailable` state; it
  // never resolves a task — or holds a key — on its own.
  const data = await expectOk<{ state: "ready" | "unavailable"; task?: { taskId: unknown; version: unknown }; attemptId?: unknown; problem?: unknown; ticks?: unknown; reason?: unknown; inputMethods: unknown }>(res);
  expect(["ready", "unavailable"]).toContain(data.state);
  if (data.state === "ready") {
    expect(data.task?.taskId).toBeTruthy();
    expect(data.attemptId).toBeTruthy();
    expect(data.problem).toBeTruthy();
    expect(data.ticks).toBeTruthy();
  } else {
    expect(data.reason).toBeTruthy();
  }
  expect(JSON.stringify(data)).not.toMatch(/answerLabel|"answer"/);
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
