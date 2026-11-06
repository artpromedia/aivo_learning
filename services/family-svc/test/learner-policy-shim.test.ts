/**
 * The learner policy engine moved to @aivo/db (packages/db/src/learner-policy);
 * `src/lib/policy.ts`, `src/lib/learner-read-access.ts` and the ownership /
 * scoping seams in `src/auth.ts` are re-export shims over it. This pins the
 * shim contract so no family-svc importer can silently diverge from the
 * canonical engine:
 *
 *   1. every name family-svc has always imported is still exported, and is
 *      the SAME binding @aivo/db exports (not a copy) — including the old
 *      `resolveLearnerAccess` name for @aivo/db's `resolveLearnerActionAccess`
 *      (NOT @aivo/db's lower-level `resolveLearnerAccess`);
 *   2. every read-policy constant is the one shared object;
 *   3. the Fastify helpers stay local and keep the uniform denial body.
 *
 * Pure module wiring — no database. The engine's behaviour is certified by
 * the DB-gated C01 suites (learner-read-policy*, revocation-tombstones,
 * c01-*) that import it through these shims.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

test("lib/policy.ts re-exports the @aivo/db action engine under the family-svc names", async () => {
  const shim = await import("../src/lib/policy.js");
  const db = await import("@aivo/db");

  assert.equal(shim.resolveLearnerAccess, db.resolveLearnerActionAccess);
  assert.notEqual(
    shim.resolveLearnerAccess,
    db.resolveLearnerAccess,
    "the shim's resolveLearnerAccess is the canonical action engine, not @aivo/db's relationship-only resolver",
  );
  for (const name of [
    "resolveTeacherLink",
    "listTeacherLearnerIds",
    "resolveGuardianSeat",
    "resolveEffectivePermissions",
    "listAccessibleLearnerGrants",
    "loadLearnerGrantEntries",
    "listAccessibleLearners",
  ] as const) {
    assert.equal(typeof shim[name], "function", name);
    assert.equal(shim[name], db[name], `${name} is the @aivo/db binding`);
  }
  // The Fastify pre-handler is family-svc's own.
  assert.equal(typeof shim.requireLearnerScopedPermission, "function");
  assert.equal("requireLearnerScopedPermission" in db, false);
});

test("lib/learner-read-access.ts re-exports the @aivo/db read engine and every policy constant object", async () => {
  const shim = await import("../src/lib/learner-read-access.js");
  const db = await import("@aivo/db");

  for (const name of [
    "authorizeLearnerRead",
    "authorizeLearnerReadTiers",
    "canReadLearner",
    "listReadableLearnerIds",
    "decideFromGrants",
    "listCareTeamLearnerIds",
  ] as const) {
    assert.equal(typeof shim[name], "function", name);
    assert.equal(shim[name], db[name], `${name} is the @aivo/db binding`);
  }

  const policyNames = Object.keys(shim).filter((k) => /_(READ|WRITE|CONTRIBUTE|SUBMIT|RECEIVE)$/.test(k));
  // 35 since workstream G added INTAKE_ASSESSMENT_READ (decision 3); 37 since
  // the whole-learner district policy added WHOLE_LEARNER_CONSENT_READ and
  // WHOLE_LEARNER_CONSENT_WRITE (the first `_WRITE` policy, so the suffix set
  // grew with it).
  assert.equal(policyNames.length, 37, `every policy constant is re-exported (got ${policyNames.join(", ")})`);
  assert.ok(policyNames.includes("INTAKE_ASSESSMENT_READ"));
  assert.ok(policyNames.includes("WHOLE_LEARNER_CONSENT_READ"));
  assert.ok(policyNames.includes("WHOLE_LEARNER_CONSENT_WRITE"));
  for (const name of policyNames) {
    const shimPolicy = (shim as Record<string, unknown>)[name];
    assert.equal(shimPolicy, (db as Record<string, unknown>)[name], `${name} is the one shared object`);
    assert.ok(Array.isArray((shimPolicy as { actions?: unknown }).actions), `${name} is a LearnerReadPolicy`);
  }
});

test("auth.ts ownership and scoping seams are the engine's own implementations", async () => {
  const auth = await import("../src/auth.js");
  const db = await import("@aivo/db");
  assert.equal(auth.verifyParentOwnership, db.verifyParentOwnership);
  assert.equal(auth.runScoped, db.runPrincipalScoped);
});

test("the Fastify read helpers stay local and send the uniform denial body", async () => {
  const shim = await import("../src/lib/learner-read-access.js");
  const db = await import("@aivo/db");
  assert.equal(typeof shim.requireLearnerRead, "function");
  assert.equal("requireLearnerRead" in db, false);
  assert.equal("sendLearnerReadDenied" in db, false);

  const sent: { code?: number; body?: unknown } = {};
  const reply = {
    code(c: number) {
      sent.code = c;
      return this;
    },
    send(body: unknown) {
      sent.body = body;
      return this;
    },
  };
  shim.sendLearnerReadDenied(reply as any, { allow: false, reason: "policy.denied_status_expired" });
  assert.deepEqual(sent, { code: 403, body: { error: "Access denied", code: "policy.denied_status_expired" } });
});
