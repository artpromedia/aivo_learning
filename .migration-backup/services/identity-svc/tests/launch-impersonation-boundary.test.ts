import { test } from "node:test";
import assert from "node:assert/strict";
import { initKeys, signJWT, verifyJWT } from "@aivo/security";
import { evaluateConsent } from "../src/lib/impersonation.js";

test("impersonation hard expiry is enforced even when the bearer JWT has time left", async () => {
  await initKeys();
  const token = await signJWT({ sub: "subject", tenantId: "tenant", role: "PARENT", imp: true, act: "actor", imp_sid: "session", imp_exp: Math.floor(Date.now() / 1000) - 1 }, "10m");
  await assert.rejects(verifyJWT(token), /expired|unavailable/i);
});

test("production and staging reject support-view bearers without request-bound durable verification", async () => {
  const original = process.env.NODE_ENV;
  const token = await signJWT({ sub: "subject", tenantId: "tenant", role: "PARENT", imp: true, act: "actor", imp_sid: "session", imp_exp: Math.floor(Date.now() / 1000) + 300 });
  try {
    for (const stage of ["production", "staging"]) {
      process.env.NODE_ENV = stage;
      await assert.rejects(verifyJWT(token), /support|impersonation/i);
    }
    const ordinary = await signJWT({ sub: "actor", tenantId: "tenant", role: "PARENT" });
    assert.equal((await verifyJWT(ordinary)).sub, "actor");
  } finally { if (original === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = original; }
});

test("unknown learner age cannot use adult consent as a substitute for a guardian", () => {
  const result = evaluateConsent({ userId: "child", role: "learner", tenantId: "t" }, { hasSubjectConsent: true, hasGuardianConsent: false } as any, { enabled: true }, { allowed: true } as any);
  assert.equal(result.allowed, false);
});
