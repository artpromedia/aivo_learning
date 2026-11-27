import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../server.js";

afterEach(() => vi.unstubAllEnvs());

it("authenticates governance and confirms only the stateless rule-based provider", async () => {
  const key = "math-governance-test-key";
  vi.stubEnv("INTERNAL_SERVICE_KEY", key);
  vi.stubEnv("MATH_RECOGNIZER_PROVIDER", "rule-based");
  const subject = { tenantId: "tenant", dsarId: "job", subjectType: "learner", subjectId: "learner" };
  const post = async (app: Awaited<ReturnType<typeof buildApp>>, credential: string) => app.inject({
    method: "POST", url: "/__governance/erase", headers: { "x-internal-key": credential }, payload: subject,
  });
  const app = await buildApp();
  try {
    expect((await post(app, "wrong")).statusCode).toBe(401);
    const result = await post(app, key);
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({ ...subject, ok: true, service: "math-recognizer-svc",
      receiptVersion: 1, operation: "erase", counts: { retained_recognition_inputs: 0 } });
  } finally { await app.close(); }
  vi.stubEnv("MATH_RECOGNIZER_PROVIDER", "unknown-processor");
  const unbound = await buildApp();
  try {
    expect((await post(unbound, key)).json().ok).toBe(false);
  } finally { await unbound.close(); }
});
