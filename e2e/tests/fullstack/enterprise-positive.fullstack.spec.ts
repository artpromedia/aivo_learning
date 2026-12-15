import { test, expect, type APIRequestContext, request as pwRequest } from "@playwright/test";
import path from "node:path";
import {
  bearerHeaders,
  certRuntime,
  recordEvidence,
  stepUpProof,
  viewSessionStartHeaders,
  workforceSignIn,
  type CertPrincipal,
} from "../../fullstack/runtime";

/**
 * Enterprise release-certification journeys — POSITIVE lane (Prompt 6,
 * item 4). Every journey drives the REAL topology e2e/fullstack/run.sh
 * boots: real Postgres + the release migration journal, real identity /
 * admin / billing / comms / data-governance services, and the PRODUCTION
 * apps/web build reached through its own BFF. No mocked success responses
 * anywhere on this path; browser journeys screenshot into the evidence
 * store and API journeys record receipt/operation ids for the release
 * evidence report.
 *
 * Journeys never self-skip: a missing stack is a hard failure
 * (fullstack/runtime.ts), and run.sh enforces the anti-silent-skip gate on
 * the JSON report.
 */

test.describe.configure({ mode: "serial" });

const api = async (): Promise<APIRequestContext> => pwRequest.newContext();

async function drainOutbox(times: number): Promise<void> {
  const rt = certRuntime();
  for (let i = 0; i < times; i += 1) {
    const res = await fetch(`${rt.baseUrls.sidecar}/drain-identity-outbox`, { method: "POST" });
    expect(res.status, "sidecar drain").toBe(200);
  }
}

async function commsMode(mode: "ok" | "fail"): Promise<void> {
  const rt = certRuntime();
  const res = await fetch(`${rt.baseUrls.sidecar}/comms-mode`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  expect(res.status).toBe(200);
}

function webCookie(principal: CertPrincipal) {
  const rt = certRuntime();
  const url = new URL(rt.baseUrls.web);
  return {
    name: "aivo_session",
    value: principal.cookie,
    domain: url.hostname,
    path: "/",
    httpOnly: true,
    sameSite: "Lax" as const,
  };
}

test("platform tenant management: list and rename under real capability gates", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const list = await ctx.get(`${rt.baseUrls.identity}/api/admin/tenants?search=CERT`, {
    headers: bearerHeaders(rt.users.platformAdmin),
  });
  expect(list.status()).toBe(200);
  const tenants = (await list.json()) as { tenants: Array<{ id: string; name: string }>; total: number };
  expect(tenants.total).toBeGreaterThanOrEqual(4);

  // The same directory still serves a district admin: its own tenant only.
  const districtView = await ctx.get(`${rt.baseUrls.identity}/api/admin/tenants?search=CERT`, {
    headers: bearerHeaders(rt.users.districtAdminA),
  });
  expect(districtView.status(), await districtView.text()).toBe(200);
  const own = (await districtView.json()) as { tenants: Array<{ id: string }>; total: number };
  expect(own.total).toBe(1);
  expect(own.tenants.map((t) => t.id)).toEqual([rt.tenants.districtA.id]);

  const target = rt.tenants.districtB;
  const rename = await ctx.put(`${rt.baseUrls.identity}/api/admin/tenants/${target.id}`, {
    headers: bearerHeaders(rt.users.platformAdmin),
    data: { name: `${target.name} (renamed)` },
  });
  expect(rename.status(), await rename.text()).toBe(200);
  const restore = await ctx.put(`${rt.baseUrls.identity}/api/admin/tenants/${target.id}`, {
    headers: bearerHeaders(rt.users.platformAdmin),
    data: { name: target.name },
  });
  expect(restore.status()).toBe(200);
  recordEvidence("tenant-management", { tenantId: target.id, renamed: true, restored: true });
  await ctx.dispose();
});

test("security operations: SECURITY operator reads controls and issues/revokes an API key", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const controls = await ctx.get(`${rt.baseUrls.admin}/api/admin-svc/security/controls`, {
    headers: bearerHeaders(rt.users.security),
  });
  expect(controls.status(), await controls.text()).toBe(200);

  const created = await ctx.post(`${rt.baseUrls.admin}/api/admin-svc/api-keys`, {
    headers: bearerHeaders(rt.users.security),
    data: { name: "cert-e2e-key", scopes: ["read"] },
  });
  expect(created.status(), await created.text()).toBe(201);
  const key = (await created.json()) as { key: { id: string }; plaintext: string };
  expect(key.plaintext.length).toBeGreaterThan(10);

  const revoked = await ctx.post(`${rt.baseUrls.admin}/api/admin-svc/api-keys/${key.key.id}/revoke`, {
    headers: bearerHeaders(rt.users.security),
    data: {},
  });
  expect(revoked.status(), await revoked.text()).toBe(200);
  recordEvidence("security-operations", { apiKeyId: key.key.id, issued: true, revoked: true });
  await ctx.dispose();
});

test("billing administration: FINANCE lists, creates and disables a coupon through the live proxy", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const list = await ctx.get(`${rt.baseUrls.admin}/api/admin-svc/billing/coupons`, {
    headers: bearerHeaders(rt.users.finance),
  });
  expect(list.status(), await list.text()).toBe(200);

  const code = `CERTE2E${Date.now()}`;
  const coupon = { code, couponType: "DISCOUNT", discountPct: 20 };
  const couponsUrl = `${rt.baseUrls.admin}/api/admin-svc/billing/coupons`;

  // A coupon write needs an Idempotency-Key and a step-up proof (D18 T14).
  // billing-svc refuses a create that names no key, and the proxy passes
  // that refusal through unchanged.
  const unkeyed = await ctx.post(couponsUrl, {
    headers: bearerHeaders(rt.users.finance),
    data: coupon,
  });
  expect(unkeyed.status(), await unkeyed.text()).toBe(428);
  expect(((await unkeyed.json()) as { code: string }).code).toBe("idempotency_key_required");

  const idempotencyKey = `cert-coupon-${Date.now()}`;
  const created = await ctx.post(couponsUrl, {
    headers: {
      ...bearerHeaders(rt.users.finance),
      "idempotency-key": idempotencyKey,
      "x-step-up-token": await stepUpProof("finance", "config:update"),
    },
    data: coupon,
  });
  expect([200, 201], await created.text()).toContain(created.status());
  const createdBody = (await created.json()) as { ok: boolean; code: string; auditDelivered: boolean };
  expect(createdBody.ok).toBe(true);
  expect(createdBody.code).toBe(code);

  // The same key and request again is a replay of the stored answer, not a
  // second coupon: the key reached billing-svc as the caller sent it.
  const replayed = await ctx.post(couponsUrl, {
    headers: {
      ...bearerHeaders(rt.users.finance),
      "idempotency-key": idempotencyKey,
      "x-step-up-token": await stepUpProof("finance", "config:update"),
    },
    data: coupon,
  });
  expect(replayed.status(), await replayed.text()).toBe(created.status());
  expect(await replayed.json()).toEqual({ ...createdBody, replayed: true });

  const disabled = await ctx.delete(`${rt.baseUrls.admin}/api/admin-svc/billing/coupons/${code}`, {
    headers: { authorization: `Bearer ${rt.users.finance.bearer}` },
  });
  expect(disabled.status(), await disabled.text()).toBeLessThan(300);
  recordEvidence("billing-administration", {
    couponCode: code,
    created: true,
    disabled: true,
    refusedWithoutIdempotencyKey: true,
    replayedWithSameKey: true,
    auditDelivered: createdBody.auditDelivered,
  });
  await ctx.dispose();
});

test("support impersonation: SUPPORT borrows a principal's scope, acts inside it, and ends the session", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const subject = rt.users.teacherNorth;
  // The legacy customer-token door stays retired: support starts a
  // read-only view session from a workforce case session instead.
  const support = await workforceSignIn("support");

  // The principal consents to a bounded, read-only support view.
  const consent = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/consents`, {
    headers: bearerHeaders(subject),
    data: { subjectUserId: subject.id, affirmed: true, expiresInSeconds: 3600 },
  });
  expect(consent.status(), await consent.text()).toBe(201);

  const started = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/start`, {
    headers: viewSessionStartHeaders(support, "positive"),
    data: {
      subject_user_id: subject.id,
      reason: "Investigate the reported class roster problem",
      justification_ticket_id: support.caseId,
      ttl_seconds: 600,
    },
  });
  expect(started.status(), await started.text()).toBe(201);
  const view = (await started.json()) as {
    token: string;
    session: { id: string; subjectId: string; allowWrites: boolean; consentBasis: string };
  };
  expect(view.session.subjectId).toBe(subject.id);
  expect(view.session.allowWrites).toBe(false);
  expect(view.session.consentBasis).toBe("SUBJECT_CONSENT");

  // Acting inside the borrowed scope: the view-session token IS the
  // principal on the customer plane…
  const asPrincipal = await ctx.get(`${rt.baseUrls.identity}/api/users/me`, {
    headers: { authorization: `Bearer ${view.token}` },
  });
  expect(asPrincipal.status(), await asPrincipal.text()).toBe(200);
  const me = (await asPrincipal.json()) as { id: string; role: string; tenantId: string };
  expect(me.id).toBe(subject.id);
  expect(me.role).toBe("TEACHER");
  expect(me.tenantId).toBe(subject.tenantId);

  // …and the durable decision every service asks before serving a support
  // bearer admits this read, inside the live workforce case, and refuses
  // a write (view sessions are read-only).
  const verify = (method: string) =>
    ctx.post(`${rt.baseUrls.identity}/internal/impersonation/verify`, {
      headers: {
        authorization: `Bearer ${view.token}`,
        "x-internal-key": rt.internalToken,
        "content-type": "application/json",
      },
      data: { method, path: "/api/users/me", service: "identity-svc" },
    });
  const read = await verify("GET");
  expect(read.status(), await read.text()).toBe(200);
  expect(((await read.json()) as { valid: boolean; sessionId: string }).sessionId).toBe(view.session.id);
  const write = await verify("PATCH");
  expect(write.status()).toBe(403);
  expect(((await write.json()) as { error: string }).error).toBe("support_read_only");

  const ended = await ctx.post(`${rt.baseUrls.identity}/api/impersonation/stop`, {
    headers: { authorization: `Bearer ${view.token}` },
  });
  expect(ended.status(), await ended.text()).toBe(200);
  expect(((await ended.json()) as { stopped: boolean; sessionId: string }).sessionId).toBe(view.session.id);

  // Ended means ended: the same token no longer passes the durable check.
  const afterEnd = await verify("GET");
  expect(afterEnd.status()).toBe(401);
  expect(((await afterEnd.json()) as { error: string }).error).toBe("support_session_inactive");
  recordEvidence("support-impersonation", {
    operator: rt.users.support.id,
    subject: subject.id,
    viewSessionId: view.session.id,
    caseId: support.caseId,
    actedInScope: true,
    writeRefused: true,
    ended: true,
  });
  await ctx.dispose();
});

test("district administration: schools and learners over the deployed BFF", async ({ browser }) => {
  const rt = certRuntime();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([webCookie(rt.users.districtAdminA)]);
  const page = await context.newPage();

  await page.goto(`${rt.baseUrls.web}/admin/district/schools`);
  await expect(page.getByText(rt.schools.auroraNorth.name).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(rt.schools.auroraSouth.name).first()).toBeVisible();
  const shot1 = path.join(rt.evidenceDir, "district-schools.png");
  await page.screenshot({ path: shot1, fullPage: true });

  await page.goto(`${rt.baseUrls.web}/admin/district/learners`);
  await expect(page.getByText(/Cert (North|South) Learner 0/).first()).toBeVisible({ timeout: 30_000 });
  const shot2 = path.join(rt.evidenceDir, "district-learners.png");
  await page.screenshot({ path: shot2, fullPage: true });
  recordEvidence("district-administration", { screenshots: [shot1, shot2] });
  await context.close();
});

test("school administration: paged learner directory and staff over the deployed BFF", async ({ browser }) => {
  const rt = certRuntime();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([webCookie(rt.users.schoolAdminNorth)]);
  const page = await context.newPage();

  await page.goto(`${rt.baseUrls.web}/admin/school/learners`);
  await expect(page.getByText("Cert North Learner 000").first()).toBeVisible({ timeout: 30_000 });
  const shotLearners = path.join(rt.evidenceDir, "school-learners.png");
  await page.screenshot({ path: shotLearners, fullPage: true });

  await page.goto(`${rt.baseUrls.web}/admin/school/staff`);
  await expect(page.getByText(rt.users.teacherNorth.name).first()).toBeVisible({ timeout: 30_000 });
  const shotStaff = path.join(rt.evidenceDir, "school-staff.png");
  await page.screenshot({ path: shotStaff, fullPage: true });
  recordEvidence("school-administration", { screenshots: [shotLearners, shotStaff] });
  await context.close();
});

test("multi-campus switching: one administrator, two campuses, distinct rosters", async ({ browser }) => {
  const rt = certRuntime();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([webCookie(rt.users.schoolAdminMulti)]);
  const page = await context.newPage();

  await page.goto(`${rt.baseUrls.web}/admin/school/learners?school=${rt.schools.auroraNorth.id}`);
  await expect(page.getByText("Cert North Learner 000").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Cert South Learner 000")).toHaveCount(0);

  await page.goto(`${rt.baseUrls.web}/admin/school/learners?school=${rt.schools.auroraSouth.id}`);
  await expect(page.getByText("Cert South Learner 000").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Cert North Learner 000")).toHaveCount(0);
  const shot = path.join(rt.evidenceDir, "multi-campus-south.png");
  await page.screenshot({ path: shot, fullPage: true });
  recordEvidence("multi-campus-switching", {
    admin: rt.users.schoolAdminMulti.id,
    campuses: [rt.schools.auroraNorth.id, rt.schools.auroraSouth.id],
    screenshot: shot,
  });
  await context.close();
});

test("SPED lead: caseload console renders authorized for the SPED role", async ({ browser }) => {
  const rt = certRuntime();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([webCookie(rt.users.spedLead)]);
  const page = await context.newPage();
  await page.goto(`${rt.baseUrls.web}/admin/school/sped/caseload`);
  await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/don.t have permission|not authorized/i)).toHaveCount(0);
  const shot = path.join(rt.evidenceDir, "sped-caseload.png");
  await page.screenshot({ path: shot, fullPage: true });
  recordEvidence("sped-caseload", { screenshot: shot });
  await context.close();
});

test("bulk import: dry-run review catches row errors; the corrected run completes with tracked progress", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const base = `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraNorth.id}/learners/import`;
  const headers = bearerHeaders(rt.users.schoolAdminNorth);

  const template = await ctx.get(`${base}/template`, { headers });
  expect(template.status()).toBe(200);
  const templateText = (await template.text()).trim();
  const headerLine = templateText.split(/\r?\n/)[0];

  // A row with missing required fields is a REAL row error the review must
  // catch before anything can be imported.
  const badCsv = `${headerLine}\ncert-imp-bad`;
  const badReview = await ctx.post(`${base}/validate`, { headers, data: { csvText: badCsv } });
  expect(badReview.status(), await badReview.text()).toBe(200);
  const badSummary = (await badReview.json()) as { summary: { errorRows: number } };
  expect(badSummary.summary.errorRows).toBeGreaterThan(0);

  // The corrected file: the service's OWN template example rows, with
  // per-run external ids so reruns create rather than update.
  const stamp = Date.now();
  const goodCsv = templateText
    .replace("S1001", `CERTIMP${stamp}A`)
    .replace("S1002", `CERTIMP${stamp}B`);
  const review = await ctx.post(`${base}/validate`, { headers, data: { csvText: goodCsv } });
  const reviewBody = (await review.json()) as { summary: { errorRows: number; validRows: number } };
  expect(reviewBody.summary.errorRows).toBe(0);
  expect(reviewBody.summary.validRows).toBeGreaterThan(0);

  const run = await ctx.post(`${base}/run`, { headers, data: { csvText: goodCsv } });
  expect(run.status(), await run.text()).toBe(200);
  const { jobId } = (await run.json()) as { jobId: string };

  let job: { status: string; summary?: { created: number; done: number; total: number } } = { status: "running" };
  for (let i = 0; i < 60 && job.status === "running"; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
    const poll = await ctx.get(`${base}/${jobId}`, { headers });
    expect(poll.status()).toBe(200);
    job = (await poll.json()) as typeof job;
  }
  expect(job.status, JSON.stringify(job)).toBe("done");
  recordEvidence("bulk-import", { jobId, summary: job.summary ?? null, rowErrorReviewed: true });
  await ctx.dispose();
});

test("invitation delivery: a real comms outage dead-letters the email; resend after recovery delivers", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const headers = bearerHeaders(rt.users.schoolAdminNorth);
  const inviteEmail = `cert-invitee-${Date.now()}@aivo.dev`;
  const teachersUrl = `${rt.baseUrls.identity}/api/school/teachers?schoolId=${rt.schools.auroraNorth.id}`;

  await commsMode("fail");
  const invited = await ctx.post(teachersUrl, {
    headers,
    data: { email: inviteEmail, name: "Cert Invitee" },
  });
  expect(invited.status(), await invited.text()).toBeLessThan(300);

  // Walk the production retry ladder to its dead-letter terminal state.
  await drainOutbox(9);
  const failedList = await ctx.get(teachersUrl, { headers });
  const failedInvite = ((await failedList.json()) as {
    pendingInvites: Array<{ id: string; email: string; state: string; delivery: { failed: number } | null }>;
  }).pendingInvites.find((i) => i.email === inviteEmail);
  expect(failedInvite, "invite row exists").toBeTruthy();
  expect(failedInvite!.state).toBe("email_failed");
  expect(failedInvite!.delivery?.failed ?? 0).toBeGreaterThan(0);

  await commsMode("ok");
  const resent = await ctx.post(
    `${rt.baseUrls.identity}/api/school/teachers/invites/${failedInvite!.id}/resend?schoolId=${rt.schools.auroraNorth.id}`,
    { headers, data: {} },
  );
  expect(resent.status(), await resent.text()).toBeLessThan(300);
  await drainOutbox(2);

  const recovered = await ctx.get(teachersUrl, { headers });
  const recoveredInvite = ((await recovered.json()) as {
    pendingInvites: Array<{ id: string; email: string; state: string }>;
  }).pendingInvites.find((i) => i.email === inviteEmail);
  expect(recoveredInvite!.state).toBe("email_delivered");
  recordEvidence("invitation-delivery", {
    inviteId: failedInvite!.id,
    deadLettered: true,
    resentAndDelivered: true,
  });
  await ctx.dispose();
});

test("SSO/SCIM: district admin issues and revokes a provisioning token", async () => {
  const rt = certRuntime();
  const ctx = await api();
  const headers = bearerHeaders(rt.users.districtAdminA);
  const issued = await ctx.post(`${rt.baseUrls.admin}/api/admin-svc/scim-tokens`, {
    headers,
    data: { name: "cert-okta" },
  });
  expect(issued.status(), await issued.text()).toBeLessThan(300);
  const token = (await issued.json()) as { token: { id: string }; plaintext?: string };

  const revoked = await ctx.post(
    `${rt.baseUrls.admin}/api/admin-svc/scim-tokens/${token.token.id}/revoke`,
    { headers, data: { reason: "certification cycle" } },
  );
  expect(revoked.status(), await revoked.text()).toBeLessThan(300);
  recordEvidence("scim-state-change", { tokenId: token.token.id, issued: true, revoked: true });
  await ctx.dispose();
});

test("compliance export: org.staff export job created, listed and cancelled through the deployed BFF", async () => {
  const rt = certRuntime();
  const ctx = await api();
  // The verified session cookie is the auth — the BFF verifies it and
  // mints the downstream service bearer, exactly as for the exports page.
  const cookie = { cookie: `aivo_session=${rt.users.districtAdminA.cookie}` };
  const base = `${rt.baseUrls.web}/api/bff/governance/api/governance/org/exports`;
  const created = await ctx.post(base, {
    headers: { ...cookie, "content-type": "application/json" },
    data: { dataset: "org.staff", fields: [], filters: "", reason: "release certification evidence", reference: null },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  const list = await ctx.get(base, { headers: cookie });
  expect(list.status()).toBe(200);
  const listBody = (await list.json()) as {
    jobs?: Array<{ id: string; status?: string }>;
    exports?: Array<{ id: string; status?: string }>;
  };
  const rows = listBody.jobs ?? listBody.exports ?? [];
  const mine = rows.find((r) => r.id === id);
  expect(mine, "created export job is listed").toBeTruthy();

  // The governance service may finish a small org.staff export before the
  // cancel lands — either terminal outcome is real evidence: a cancelled
  // job, or a completed one whose cancel is honestly refused.
  const cancelled = await ctx.post(`${base}/${id}/cancel`, {
    headers: { ...cookie, "content-type": "application/json" },
    data: {},
  });
  let outcome: string;
  if (cancelled.status() < 300) {
    outcome = "cancelled";
  } else {
    expect(((await cancelled.json()) as { error: string }).error).toContain("can be cancelled");
    const after = await ctx.get(base, { headers: cookie });
    const row = (((await after.json()) as typeof listBody).jobs ?? []).find((r) => r.id === id);
    expect(row?.status, "job reached a terminal state").toMatch(/completed|complete|done|ready/i);
    outcome = String(row?.status);
  }
  recordEvidence("compliance-export", { exportJobId: id, created: true, outcome });
  await ctx.dispose();
});

test("operation receipts + rollback: create → receipt → idempotent replay → compensating delete", async ({ browser }) => {
  const rt = certRuntime();
  const ctx = await api();
  const headers = {
    ...bearerHeaders(rt.users.schoolAdminNorth),
    "idempotency-key": `cert-receipt-${Date.now()}`,
  };
  const base = `${rt.baseUrls.admin}/admin/schools/${rt.schools.auroraNorth.id}/classrooms`;

  const created = await ctx.post(base, { headers, data: { name: "Cert Receipt Room" } });
  expect(created.status(), await created.text()).toBe(201);
  const createdBody = (await created.json()) as {
    id: string;
    operation: { operationId: string; persistenceStatus: string; receiptPath: string };
  };
  expect(createdBody.operation.persistenceStatus).toBe("committed");

  const receipt = await ctx.get(
    `${rt.baseUrls.admin}/admin/receipts/${createdBody.operation.operationId}`,
    { headers: bearerHeaders(rt.users.schoolAdminNorth) },
  );
  expect(receipt.status(), await receipt.text()).toBe(200);
  const receiptBody = (await receipt.json()) as { persistenceStatus: string; auditStatus: string };
  expect(receiptBody.persistenceStatus).toBe("committed");

  // Idempotent replay: the SAME key returns the stored outcome, never a twin.
  const replay = await ctx.post(base, { headers, data: { name: "Cert Receipt Room" } });
  const replayBody = (await replay.json()) as { operation: { replayed?: boolean } };
  expect(replayBody.operation.replayed).toBe(true);

  // The deployed receipts page renders the same truth.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([webCookie(rt.users.schoolAdminNorth)]);
  const page = await context.newPage();
  await page.goto(`${rt.baseUrls.web}/admin/receipts/${createdBody.operation.operationId}`);
  // The page speaks the product language ("Operation record" / "Recorded"),
  // not the wire enum — assert the durable record rendered for THIS id.
  await expect(page.getByText("Operation record").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(createdBody.operation.operationId).first()).toBeVisible();
  await expect(page.getByText(/Recorded/).first()).toBeVisible();
  const shot = path.join(rt.evidenceDir, "operation-receipt.png");
  await page.screenshot({ path: shot, fullPage: true });
  await context.close();

  // Rollback: the compensating delete is itself a receipted operation.
  const deleted = await ctx.delete(`${base}/${createdBody.id}`, {
    headers: { authorization: `Bearer ${rt.users.schoolAdminNorth.bearer}` },
  });
  expect(deleted.status(), await deleted.text()).toBe(200);
  const deletedBody = (await deleted.json()) as { operation: { operationId: string } };
  const deleteReceipt = await ctx.get(
    `${rt.baseUrls.admin}/admin/receipts/${deletedBody.operation.operationId}`,
    { headers: bearerHeaders(rt.users.schoolAdminNorth) },
  );
  expect(deleteReceipt.status()).toBe(200);
  recordEvidence("operation-receipts", {
    createOperationId: createdBody.operation.operationId,
    deleteOperationId: deletedBody.operation.operationId,
    replayed: true,
    screenshot: shot,
  });
  await ctx.dispose();
});
