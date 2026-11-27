/**
 * Legacy IEP writer retirement on cutover (design handoff S8; red-team
 * P0-09). No database: the gate is an app-level hook driven by the verified
 * JWT tenant + an injected cutover loader, so this runs with or without
 * DATABASE_URL.
 *
 *   - tenant ON  → POST/PATCH/DELETE under /api/iep/drafts and /api/iep/amendments
 *                  answer 410 IEP_LEGACY_WRITER_RETIRED with a canonical hint,
 *                  before any route handler (and any table write) runs
 *   - tenant OFF → untouched (the route's own handler answers)
 *   - reads, evaluation evidence and unauthenticated writes are never gated
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { __setIepCutoverLoaderForTests, isRetiredIepWrite, registerLegacyIepWriteGate } from "../src/lib/iep-cutover.js";

const ON_TENANT = randomUUID();
const OFF_TENANT = randomUUID();

async function build() {
  const app = Fastify({ logger: false });
  registerLegacyIepWriteGate(app);
  const hit: string[] = [];
  app.post("/api/iep/drafts", async () => {
    hit.push("drafts");
    return { ok: true };
  });
  app.patch("/api/iep/drafts/:id/goals/:goalId", async () => {
    hit.push("goal");
    return { ok: true };
  });
  app.post("/api/iep/amendments/:id/respond", async () => {
    hit.push("amend");
    return { ok: true };
  });
  app.get("/api/iep/drafts/:id", async () => ({ ok: true, read: true }));
  app.post("/api/iep/evaluations", async () => {
    hit.push("evaluation");
    return { ok: true };
  });
  await app.ready();
  return { app, hit };
}

test("isRetiredIepWrite classifies methods and prefixes", () => {
  assert.equal(isRetiredIepWrite("POST", "/api/iep/drafts"), true);
  assert.equal(isRetiredIepWrite("DELETE", "/api/iep/drafts/abc/team/x?y=1"), true);
  assert.equal(isRetiredIepWrite("POST", "/api/iep/amendments/abc/respond"), true);
  assert.equal(isRetiredIepWrite("GET", "/api/iep/drafts/abc"), false);
  assert.equal(isRetiredIepWrite("POST", "/api/iep/evaluations"), false);
  assert.equal(isRetiredIepWrite("POST", "/api/iep/draftsmanship"), false);
});

test("legacy IEP writers 410 for a cut-over tenant and pass through otherwise", async () => {
  __setIepCutoverLoaderForTests(async (tenantId) => ({ iepCanonicalCutover: tenantId === ON_TENANT }));
  const { app, hit } = await build();
  try {
    const onToken = await signJWT({ sub: randomUUID(), tenantId: ON_TENANT, role: "TEACHER" }, "5m");
    const offToken = await signJWT({ sub: randomUUID(), tenantId: OFF_TENANT, role: "TEACHER" }, "5m");

    const refused = await app.inject({ method: "POST", url: "/api/iep/drafts", headers: { authorization: `Bearer ${onToken}` }, payload: { learnerId: randomUUID() } });
    assert.equal(refused.statusCode, 410);
    const body = refused.json();
    assert.equal(body.code, "IEP_LEGACY_WRITER_RETIRED");
    assert.equal(body.error, "iep-legacy-write-retired");
    assert.match(String(body.canonical), /iep-svc/);
    assert.match(String(body.detail), /nothing you entered was changed/);

    const goal = await app.inject({ method: "PATCH", url: "/api/iep/drafts/x/goals/y", headers: { authorization: `Bearer ${onToken}` }, payload: {} });
    assert.equal(goal.statusCode, 410);
    const amend = await app.inject({ method: "POST", url: "/api/iep/amendments/x/respond", headers: { authorization: `Bearer ${onToken}` }, payload: {} });
    assert.equal(amend.statusCode, 410);
    assert.deepEqual(hit, [], "no retired handler may run for a cut-over tenant");

    // Reads and evaluation evidence stay live for the same tenant.
    const read = await app.inject({ method: "GET", url: "/api/iep/drafts/x", headers: { authorization: `Bearer ${onToken}` } });
    assert.equal(read.statusCode, 200);
    const evaluation = await app.inject({ method: "POST", url: "/api/iep/evaluations", headers: { authorization: `Bearer ${onToken}` }, payload: {} });
    assert.equal(evaluation.statusCode, 200);

    // A tenant that has not cut over is untouched.
    const allowed = await app.inject({ method: "POST", url: "/api/iep/drafts", headers: { authorization: `Bearer ${offToken}` }, payload: {} });
    assert.equal(allowed.statusCode, 200);
    assert.deepEqual(hit, ["evaluation", "drafts"]);

    const unscopedToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN" }, "5m");
    const unscoped = await app.inject({ method: "POST", url: "/api/iep/drafts", headers: { authorization: `Bearer ${unscopedToken}` }, payload: {} });
    assert.equal(unscoped.statusCode, 403);
    assert.equal(unscoped.json().code, "tenant_scope_required");
    assert.deepEqual(hit, ["evaluation", "drafts"]);

    // Unauthenticated writes fall through to the route (which answers 401 in production).
    const anon = await app.inject({ method: "POST", url: "/api/iep/drafts", payload: {} });
    assert.equal(anon.statusCode, 200);
  } finally {
    __setIepCutoverLoaderForTests(null);
    await app.close();
  }
});

test("an unreadable tenant setting holds the legacy write", async () => {
  __setIepCutoverLoaderForTests(async () => {
    throw new Error("identity-svc down");
  });
  const { app, hit } = await build();
  try {
    const token = await signJWT({ sub: randomUUID(), tenantId: ON_TENANT, role: "TEACHER" }, "5m");
    const res = await app.inject({ method: "POST", url: "/api/iep/drafts", headers: { authorization: `Bearer ${token}` }, payload: {} });
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().code, "tenant_flags_unavailable");
    assert.deepEqual(hit, []);
  } finally {
    __setIepCutoverLoaderForTests(null);
    await app.close();
  }
});
