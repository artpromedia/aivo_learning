import { test, expect } from "@playwright/test";
import { anonymousRequest, authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * ADR 0010 — automated IEP lifecycle over the live API. Exercises the governed
 * chain's authorization boundaries: readiness reads, the fail-closed activation
 * gate (no promote bypass), role-scoped decisions (parent consent, caregiver
 * advisory, learner denial), the recommendation inbox, and tasks/notifications.
 * Seeded state: liam has an ACTIVE IEP (iep-liam) + an open material
 * recommendation ("prop-1") awaiting parent consent after a staff approval.
 */

test("GET /api/iep/:id/readiness as teacher → 200 checklist with policy + requirements", async ({ request }) => {
  const res = await request.get(`/api/iep/${LEARNER_ID}/readiness`, { headers: authHeaders("teacher") });
  const data = await expectOk<{ requirements: Array<{ evidenceType: string; status: string; required: boolean }>; readinessPct: number; policy: { id: string } } | null>(res);
  expect(data).toBeTruthy();
  expect(Array.isArray(data!.requirements)).toBe(true);
  expect(data!.requirements.length).toBeGreaterThan(0);
  expect(data!.requirements.every((r) => typeof r.evidenceType === "string" && typeof r.status === "string")).toBe(true);
  expect(data!.readinessPct).toBeGreaterThanOrEqual(0);
});

test("readiness is relationship-scoped: learner role → 403", async ({ request }) => {
  const res = await request.get(`/api/iep/${LEARNER_ID}/readiness`, { headers: authHeaders("learner") });
  expect(res.status()).toBe(403);
});

test("GET /api/iep/:id/team → server-computed approval state; caregiver is advisory", async ({ request }) => {
  const res = await request.get(`/api/iep/${LEARNER_ID}/team`, { headers: authHeaders("teacher") });
  const data = await expectOk<{ lifecycleState: string; currentVersionId: string; approval: { members: Array<{ role: string; advisory: boolean; canConsent: boolean; canApprove: boolean }> } | null }>(res);
  expect(data.lifecycleState).toBe("active");
  expect(data.currentVersionId.length).toBeGreaterThan(0);
  expect(data.approval).toBeTruthy();
  const caregivers = data.approval!.members.filter((m) => m.role === "caregiver");
  for (const caregiver of caregivers) {
    expect(caregiver.advisory).toBe(true);
    expect(caregiver.canConsent).toBe(false);
    expect(caregiver.canApprove).toBe(false);
  }
  const parents = data.approval!.members.filter((m) => m.role === "parent");
  expect(parents.length).toBeGreaterThan(0);
  expect(parents.some((m) => m.canConsent)).toBe(true);
});

test("activation gate fails closed: POST /activate reports every unmet check; legacy /promote → 409", async ({ request }) => {
  // liam's profile is ACTIVE (not approved), so the gate must refuse with a full report.
  const gate = await request.get(`/api/iep/${LEARNER_ID}/activate`, { headers: authHeaders("teacher") });
  const report = await expectOk<{ canActivate: boolean; checks: Array<{ key: string; passed: boolean; label: string }> }>(gate);
  expect(report.canActivate).toBe(false);
  expect(report.checks.length).toBeGreaterThan(0);

  const act = await request.post(`/api/iep/${LEARNER_ID}/activate`, { headers: authHeaders("teacher"), data: {} });
  const result = await expectOk<{ activated: boolean; report: { checks: unknown[] } }>(act);
  expect(result.activated).toBe(false);

  const promote = await request.post(`/api/iep/${LEARNER_ID}/promote`, { headers: authHeaders("teacher"), data: {} });
  expect(promote.status()).toBe(409); // the ungated legacy path is closed
});

test("decisions are authority-scoped: caregiver cannot consent; learner is denied outright", async ({ request }) => {
  const team = await request.get(`/api/iep/${LEARNER_ID}/team`, { headers: authHeaders("teacher") });
  const { currentVersionId } = await expectOk<{ currentVersionId: string }>(team);

  const caregiver = await request.post(`/api/iep/${LEARNER_ID}/decision`, {
    headers: authHeaders("caregiver"),
    data: { versionId: currentVersionId, authority: "consent", decision: "consented" },
  });
  expect(caregiver.status()).toBe(403); // no_consent_authority — consent is parent-only

  const learner = await request.post(`/api/iep/${LEARNER_ID}/decision`, {
    headers: authHeaders("learner"),
    data: { versionId: currentVersionId, authority: "approval", decision: "approved" },
  });
  expect(learner.status()).toBe(403); // learner role holds no iep:read
});

test("caregiver CAN acknowledge (advisory) and the decision is recorded", async ({ request }) => {
  const team = await request.get(`/api/iep/${LEARNER_ID}/team`, { headers: authHeaders("teacher") });
  const { currentVersionId } = await expectOk<{ currentVersionId: string }>(team);
  const res = await request.post(`/api/iep/${LEARNER_ID}/decision`, {
    headers: authHeaders("caregiver"),
    data: { versionId: currentVersionId, authority: "acknowledgement", decision: "acknowledged" },
  });
  const data = await expectOk<{ decisionId: string }>(res);
  expect(typeof data.decisionId).toBe("string");
});

test("versions timeline is immutable history; artifact route is scoped", async ({ request, playwright, baseURL }) => {
  const res = await request.get(`/api/iep/${LEARNER_ID}/versions`, { headers: authHeaders("parent") });
  const versions = await expectOk<Array<{ id: string; versionNumber: number; versionHash: string; status: string }>>(res);
  expect(versions.length).toBeGreaterThan(0);
  expect(versions[0].versionHash.length).toBe(64); // sha256 hex
  const detail = await request.get(`/api/iep/${LEARNER_ID}/versions/${versions[0].id}`, { headers: authHeaders("parent") });
  const version = await expectOk<{ content: Record<string, unknown> }>(detail);
  expect(version.content).toBeTruthy();
  // Unauthenticated → 401 (an empty cookie jar: `request` kept the upgraded session cookie).
  const anonymous = await anonymousRequest(playwright, baseURL);
  const anon = await anonymous.get(`/api/iep/${LEARNER_ID}/versions`);
  expect(anon.status()).toBe(401);
  await anonymous.dispose();
});

test("recommendation inbox: parent sees the pending consent leg; caregiver cannot decide", async ({ request }) => {
  const res = await request.get(`/api/iep/recommendations?learnerId=${LEARNER_ID}`, { headers: authHeaders("parent") });
  const recos = await expectOk<Array<{ id: string; status: string; requires: { consent?: boolean }; sufficiencyText: string }>>(res);
  const open = recos.find((r) => r.status === "open");
  expect(open).toBeTruthy();
  expect(open!.sufficiencyText.length).toBeGreaterThan(10); // worded, never a bare score

  const detail = await request.get(`/api/iep/recommendations/${open!.id}`, { headers: authHeaders("parent") });
  const full = await expectOk<{ impact: { current: unknown; proposed: unknown } ; decisions: unknown[] }>(detail);
  expect(full.impact.current).toBeTruthy();
  expect(full.impact.proposed).toBeTruthy(); // current-vs-proposed preview is real

  const caregiverDecide = await request.post(`/api/iep/recommendations/${open!.id}`, {
    headers: authHeaders("caregiver"),
    data: { decision: "approve" },
  });
  expect(caregiverDecide.status()).toBe(403); // advisory members cannot decide
});

test("lifecycle timeline + tasks + notifications answer for authorized roles", async ({ request, playwright, baseURL }) => {
  const timeline = await request.get(`/api/iep/${LEARNER_ID}/timeline`, { headers: authHeaders("parent") });
  const transitions = await expectOk<unknown[]>(timeline);
  expect(Array.isArray(transitions)).toBe(true);

  const tasks = await request.get(`/api/iep/tasks`, { headers: authHeaders("teacher") });
  expect(Array.isArray(await expectOk<unknown[]>(tasks))).toBe(true);

  const notifications = await request.get(`/api/iep/notifications`, { headers: authHeaders("parent") });
  expect(Array.isArray(await expectOk<unknown[]>(notifications))).toBe(true);

  const anonymous = await anonymousRequest(playwright, baseURL);
  const anon = await anonymous.get(`/api/iep/tasks`);
  expect(anon.status()).toBe(401);
  await anonymous.dispose();
});

test("admin analytics: district admin → aggregates; parent → 403", async ({ request }) => {
  const admin = await request.get(`/api/iep/admin/analytics`, { headers: authHeaders("district_admin") });
  const data = await expectOk<{ countsByLifecycleState: Record<string, number>; generation: Record<string, number> }>(admin);
  expect(data.countsByLifecycleState.active).toBeGreaterThanOrEqual(1);
  expect(typeof data.generation.succeeded).toBe("number");

  const parent = await request.get(`/api/iep/admin/analytics`, { headers: authHeaders("parent") });
  expect(parent.status()).toBe(403); // oversight roles only
});
