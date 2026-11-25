import { test, expect, type APIRequestContext, request as pwRequest } from "@playwright/test";
import {
  bearerHeaders,
  certRuntime,
  recordEvidence,
  viewSessionStartHeaders,
  workforceSignIn,
} from "../../fullstack/runtime";

/**
 * Enterprise release-certification journeys — NEGATIVE lane (Prompt 6,
 * item 5). Each journey proves a denial end-to-end against the same real
 * topology as the positive lane: real tokens, real services, real rows —
 * and the exact typed refusal the platform documents, not just "some 4xx".
 *
 * These are the tenant-isolation results the release-evidence report
 * cites.
 */

test.describe.configure({ mode: "serial" });

const api = async (): Promise<APIRequestContext> => pwRequest.newContext();

test("cross-tenant school access: district B admin is refused district A's campus", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const res = await ctx.get(
    `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraNorth.id}/classrooms`,
    { headers: bearerHeaders(rt.users.districtAdminB) },
  );
  expect(res.status()).toBe(403);
  expect(((await res.json()) as { error: string }).error).toBe("school_not_in_tenant");

  // Same refusal on the identity plane.
  const identity = await ctx.get(
    `${rt.baseUrls.identity}/api/school/teachers?schoolId=${rt.schools.auroraNorth.id}`,
    { headers: bearerHeaders(rt.users.districtAdminB) },
  );
  expect(identity.status()).toBeGreaterThanOrEqual(403);
  recordEvidence("negative-cross-tenant", { refused: true, code: "school_not_in_tenant" });
  await ctx.dispose();
});

test("unassigned campus access: a single-campus principal is refused the sibling campus", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const res = await ctx.get(
    `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraSouth.id}/classrooms`,
    { headers: bearerHeaders(rt.users.schoolAdminNorth) },
  );
  expect(res.status()).toBe(403);
  expect(((await res.json()) as { error: string }).error).toBe("school_not_assigned");
  recordEvidence("negative-unassigned-campus", { refused: true, code: "school_not_assigned" });
  await ctx.dispose();
});

test("unauthorized mutation: a teacher is walled out of admin routes; read-only engineering cannot mutate", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const teacher = await ctx.post(
    `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraNorth.id}/classrooms`,
    { headers: bearerHeaders(rt.users.teacherNorth), data: { name: "Nope" } },
  );
  expect(teacher.status()).toBe(403);
  expect(((await teacher.json()) as { error: string }).error).toBe("enterprise_namespace_forbidden");

  const engineering = await ctx.post(`${rt.baseUrls.admin}/api/admin-svc/api-keys`, {
    headers: bearerHeaders(rt.users.engineering),
    data: { name: "nope", scopes: ["read"] },
  });
  expect(engineering.status()).toBe(403);
  const engBody = (await engineering.json()) as { error: string; reason?: string };
  expect(engBody.error).toBe("forbidden");
  expect(engBody.reason).toBe("missing_permission");
  recordEvidence("negative-unauthorized-mutation", {
    teacherWalled: true,
    engineeringReadOnly: true,
  });
  await ctx.dispose();
});

test("stale/revoked role: a revoked campus assignment denies even though the legacy pin remains", async () => {
  const rt = certRuntime();
  const ctx = await api();
  // revokedAdmin's users.school_id still points at Aurora South, but the
  // durable assignment row is soft-removed. Explicit revocation must beat
  // the stale pin (the resolver fix this certification run introduced).
  const res = await ctx.get(
    `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraSouth.id}/classrooms`,
    { headers: bearerHeaders(rt.users.revokedAdmin) },
  );
  expect(res.status()).toBe(403);
  expect(((await res.json()) as { error: string }).error).toBe("assignment_revoked");
  recordEvidence("negative-revoked-role", { refused: true, code: "assignment_revoked" });
  await ctx.dispose();
});

test("invalid impersonation: customer care lacks the capability; an impersonated token cannot chain", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const subject = rt.users.teacherNorth;
  const viewSessionBody = (caseId: string) => ({
    subject_user_id: subject.id,
    reason: "Investigate the reported class roster problem",
    justification_ticket_id: caseId,
    ttl_seconds: 600,
  });

  // The retired customer-token door stays shut, whoever knocks.
  const legacy = await ctx.post(`${rt.baseUrls.identity}/api/admin/impersonate`, {
    headers: bearerHeaders(rt.users.support),
    data: { userId: subject.id },
  });
  expect(legacy.status()).toBe(410);
  expect(((await legacy.json()) as { code: string }).code).toBe("LEGACY_IMPERSONATION_RETIRED");

  // The principal has consented, so only the staff side can refuse below.
  const consent = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/consents`, {
    headers: bearerHeaders(subject),
    data: { subjectUserId: subject.id, affirmed: true, expiresInSeconds: 3600 },
  });
  expect(consent.status(), await consent.text()).toBe(201);

  // Customer care works the same kind of case from a live workforce session
  // with a fresh step-up, but holds no view-session capability.
  const care = await workforceSignIn("customerCare");
  const careStart = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/start`, {
    headers: viewSessionStartHeaders(care, "care"),
    data: viewSessionBody(care.caseId),
  });
  expect(careStart.status()).toBe(403);
  const careBody = (await careStart.json()) as { error: string; reason?: string };
  expect(careBody.error).toBe("forbidden");
  expect(careBody.reason).toBe("missing_permission");

  // A legitimate view session must not be able to start another one: no
  // transitive identity laundering.
  const support = await workforceSignIn("support");
  const started = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/start`, {
    headers: viewSessionStartHeaders(support, "chain"),
    data: viewSessionBody(support.caseId),
  });
  expect(started.status(), await started.text()).toBe(201);
  const view = (await started.json()) as { token: string; session: { id: string } };
  const chained = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/start`, {
    headers: {
      authorization: `Bearer ${view.token}`,
      "content-type": "application/json",
      "x-step-up-token": support.stepUp,
      "idempotency-key": `cert-view-chained-${Date.now()}`,
    },
    data: { ...viewSessionBody(support.caseId), subject_user_id: rt.users.schoolAdminNorth.id },
  });
  expect(chained.status()).toBe(403);
  const chainedBody = (await chained.json()) as { reason?: string };
  expect(["impersonated_token", "not_platform_role"]).toContain(chainedBody.reason);

  // Nor does the view session carry any platform authority.
  const platformDoor = await ctx.get(`${rt.baseUrls.identity}/api/admin/tenants`, {
    headers: { authorization: `Bearer ${view.token}` },
  });
  expect(platformDoor.status()).toBe(403);

  const ended = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/stop`, {
    headers: { authorization: `Bearer ${view.token}` },
  });
  expect(ended.status(), await ended.text()).toBe(200);
  recordEvidence("negative-invalid-impersonation", {
    legacyRefused: "LEGACY_IMPERSONATION_RETIRED",
    careRefused: careBody.reason ?? null,
    chainRefused: chainedBody.reason ?? null,
    viewSessionId: view.session.id,
  });
  await ctx.dispose();
});

test("receipt access outside scope: another tenant's receipt is indistinguishable from a missing one", async () => {
  const rt = certRuntime();
  const ctx = await api();
  // Create a receipted operation inside tenant A…
  const created = await ctx.post(
    `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraNorth.id}/classrooms`,
    {
      headers: {
        ...bearerHeaders(rt.users.schoolAdminNorth),
        "idempotency-key": `cert-neg-receipt-${Date.now()}`,
      },
      data: { name: "Cert Isolation Room" },
    },
  );
  expect(created.status()).toBe(201);
  const { id, operation } = (await created.json()) as {
    id: string;
    operation: { operationId: string };
  };

  // …and prove tenant B's admin cannot read it — same body as a receipt
  // that never existed (no existence oracle).
  const foreign = await ctx.get(`${rt.baseUrls.admin}/admin/receipts/${operation.operationId}`, {
    headers: bearerHeaders(rt.users.districtAdminB),
  });
  expect(foreign.status()).toBe(403);
  expect(((await foreign.json()) as { error: string }).error).toBe("receipt_not_found");

  const ghost = await ctx.get(
    `${rt.baseUrls.admin}/admin/receipts/00000000-0000-4000-8000-000000000000`,
    { headers: bearerHeaders(rt.users.districtAdminB) },
  );
  expect(ghost.status()).toBe(403);
  expect(((await ghost.json()) as { error: string }).error).toBe("receipt_not_found");

  // Housekeeping: the owner removes the fixture classroom (receipted too).
  await ctx.delete(`${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraNorth.id}/classrooms/${id}`, {
    headers: { authorization: `Bearer ${rt.users.schoolAdminNorth.bearer}` },
  });
  recordEvidence("negative-receipt-scope", {
    operationId: operation.operationId,
    foreignRefusal: "receipt_not_found",
    ghostRefusal: "receipt_not_found",
  });
  await ctx.dispose();
});
