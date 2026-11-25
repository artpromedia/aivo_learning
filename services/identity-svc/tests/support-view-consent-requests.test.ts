/**
 * Support view session, before it starts (staff manifest API098-API101,
 * migration 0452), through the real Fastify handlers on real PostgreSQL:
 *
 *   - the support console lists the cases about a user that the caller's
 *     support assignment names (`case:<id>`), open or recent, paginated,
 *     audited to the staff audit ledger; a case it does not name never
 *     appears; a non-support assignment is refused;
 *   - a consent request (assignee of an open case, fresh step-up) goes to
 *     the current guardian of a minor learner, or to the subject; it is
 *     idempotent, one pending request per case, announced in-app through
 *     the identity outbox; its status (pending, granted, declined, expired,
 *     revoked) reads the same for support and for the consenter until and
 *     after a view session starts;
 *   - the consenter grants (an ordinary SUPPORT_IMPERSONATION consent the
 *     durable view-session start accepts) or declines; a stale request, a
 *     changed guardian, a different person or a repeated different answer is
 *     refused.
 * Synthetic users, cases and staff only.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb, learners, sessions, supportTickets, tenants, users } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerWorkforceRoutes } from "../src/routes/workforce.js";
import { registerSupportConsentRoutes } from "../src/routes/support-consents.js";
import { createPostgresImpersonationStore } from "../src/lib/durable-impersonation.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

interface Staff { id: string; sid: string; assignment: string; bearer: string }
const bearers = new Map<string, { staffId: string; sessionId: string }>();

async function staff(tenantId: string, role: string, scopeKeys: string[], permissions: string[]): Promise<Staff> {
  const [u] = await db!.insert(users).values({ tenantId, name: "Synthetic Support Agent", role: "PLATFORM_ADMIN" }).returning();
  const [login] = await db!
    .insert(sessions)
    .values({ userId: u.id, refreshToken: randomUUID(), expiresAt: new Date(Date.now() + 3600000), provider: "workforce-sso", authenticatedAt: new Date() })
    .returning();
  const assignment = randomUUID();
  // A scope list is never empty (table CHECK); a placeholder names no case.
  if (scopeKeys.length === 0) scopeKeys = ["support:unscoped"];
  await db!.execute(sql`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${u.id}::uuid,'https://workforce.invalid',${"svcr-" + randomUUID()},now())`);
  await db!.execute(sql`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
    VALUES(${assignment}::uuid,${u.id}::uuid,${role},'permanent',${sql.raw(`ARRAY[${scopeKeys.map((k) => `'${k}'`).join(",")}]::text[]`)},${sql.raw(`ARRAY[${permissions.map((p) => `'${p}'`).join(",")}]::text[]`)},now())`);
  await db!.execute(sql`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) VALUES(${login.id}::uuid,${u.id}::uuid,${assignment}::uuid,1,now())`);
  const bearer = "Bearer staff-" + randomUUID();
  bearers.set(bearer, { staffId: u.id, sessionId: login.id });
  return { id: u.id, sid: login.id, assignment, bearer };
}

async function person(tenantId: string, role: "PARENT" | "LEARNER", name: string) {
  const [u] = await db!.insert(users).values({ tenantId, name, role }).returning();
  const [login] = await db!.insert(sessions).values({ userId: u.id, refreshToken: randomUUID(), expiresAt: new Date(Date.now() + 3600000) }).returning();
  const token = await signJWT({ sub: u.id, sid: login.id, tenantId, role });
  return { id: u.id, token };
}

async function ticket(input: { tenantId: string; userId: string; assigneeId: string; status?: string; updatedAt?: Date }) {
  const id = randomUUID();
  await db!.insert(supportTickets).values({
    id, tenantId: input.tenantId, userId: input.userId, subject: "Synthetic: display problem", status: input.status ?? "open",
    assigneeId: input.assigneeId, ...(input.updatedAt ? { updatedAt: input.updatedAt } : {}),
  });
  return id;
}

async function world() {
  await initKeys();
  const [tenant] = await db!.insert(tenants).values({ name: "Support consent requests", type: "B2C_FAMILY" }).returning();
  const parent = await person(tenant.id, "PARENT", "Synthetic Parent");
  const child = await person(tenant.id, "LEARNER", "Synthetic Child");
  const [learner] = await db!.insert(learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Child", dateOfBirth: "2015-01-01" }).returning();
  const app = Fastify();
  app.decorate("db", db);
  registerWorkforceRoutes(app, async (authorization) => (authorization ? bearers.get(authorization) ?? null : null));
  registerSupportConsentRoutes(app, db);
  await app.ready();
  return { tenant, parent, child, learner, app };
}

const call = async (app: any, method: string, url: string, auth: string, payload?: unknown, headers: Record<string, string> = {}) => {
  const r = await app.inject({ method, url, headers: { authorization: auth, ...headers }, ...(payload !== undefined ? { payload } : {}) });
  return { status: r.statusCode, body: r.body ? r.json() : null };
};
const ledger = async (resourceType: string, resourceRef: string) =>
  rows(await db!.execute(sql`SELECT envelope FROM staff_audit_ledger WHERE envelope->>'resourceType'=${resourceType} AND envelope->>'resourceRef'=${resourceRef}`));

test("the console lists only the cases about a user that the support assignment names, open or recent, paginated and audited", { skip: !db }, async () => {
  const { tenant, child, parent, app } = await world();
  const a = randomUUID(), b = randomUUID();
  const agent = await staff(tenant.id, "support", [], ["supportCases.view", "viewAs.create", "viewAs.view"]);
  const open1 = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id, updatedAt: new Date(Date.now() - 60_000) });
  const open2 = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: a, status: "escalated" });
  const resolved = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id, status: "resolved" });
  const unnamed = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id });
  const otherUser = await ticket({ tenantId: tenant.id, userId: parent.id, assigneeId: b });
  await db!.execute(sql`UPDATE workforce_assignments SET scope_keys=${sql.raw(`ARRAY['case:${open1}','case:${open2}','case:${resolved}','case:${otherUser}']::text[]`)} WHERE id=${agent.assignment}::uuid`);
  try {
    const url = `/api/staff/v1/support/users/${child.id}/cases`;
    const open = await call(app, "GET", url, agent.bearer);
    assert.equal(open.status, 200, JSON.stringify(open.body));
    assert.equal(open.body.contract, "aivo.staff.support-cases/1");
    assert.deepEqual(open.body.items.map((i: any) => i.caseRef), [open2, open1], "open and escalated, newest first; never a case the assignment does not name");
    const mine = open.body.items.find((i: any) => i.caseRef === open1);
    assert.deepEqual(
      { status: mine.status, assignedToMe: mine.assignedToMe, viewSessionEligible: mine.viewSessionEligible, title: mine.title, priority: mine.priority },
      { status: "open", assignedToMe: true, viewSessionEligible: true, title: "Synthetic: display problem", priority: "normal" },
    );
    assert.equal(open.body.items.find((i: any) => i.caseRef === open2).viewSessionEligible, false, "only the assignee can ask for consent");
    assert.ok(!JSON.stringify(open.body).includes(unnamed));
    const recent = await call(app, "GET", url + "?state=recent", agent.bearer);
    assert.deepEqual(new Set(recent.body.items.map((i: any) => i.caseRef)), new Set([open1, open2, resolved]));
    const p1 = await call(app, "GET", url + "?state=recent&limit=2", agent.bearer);
    assert.equal(p1.body.items.length, 2);
    assert.ok(p1.body.nextCursor);
    const p2 = await call(app, "GET", `${url}?state=recent&limit=2&cursor=${p1.body.nextCursor}`, agent.bearer);
    assert.equal(p2.body.items.length, 1);
    assert.equal(p2.body.nextCursor, null);
    assert.deepEqual(new Set([...p1.body.items, ...p2.body.items].map((i: any) => i.caseRef)), new Set([open1, open2, resolved]));
    assert.equal((await call(app, "GET", url + "?state=everything", agent.bearer)).status, 422);
    assert.equal((await call(app, "GET", url + "?tenant=x", agent.bearer)).status, 400);
    assert.equal((await call(app, "GET", url + "?cursor=bogus", agent.bearer)).status, 422);
    const audited = await ledger("support-case-list", child.id);
    assert.ok(audited.length >= 1);
    assert.equal(audited[0].envelope.action, "supportCases.view");
    assert.equal(audited[0].envelope.subjectRef, child.id);
    assert.equal(audited[0].envelope.actorRef, agent.id);

    // Not a support assignment, or no bearer: refused, and the refusal is audited.
    const sys = await staff(tenant.id, "sys", ["platform", `case:${open1}`], ["supportCases.view"]);
    const refused = await call(app, "GET", url, sys.bearer);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error, "support_case_mandate_required");
    assert.equal((await call(app, "GET", url, "Bearer nobody")).status, 401);
    const denied = rows(await db!.execute(sql`SELECT envelope FROM staff_audit_ledger WHERE envelope->>'actorRef'=${sys.id} AND envelope->>'outcome'='denied'`));
    assert.ok(denied.length >= 1);
  } finally {
    await app.close();
  }
});

test("a consent request for a minor goes to the current guardian; granted, used by a view session, then revoked; status reads the same on both sides", { skip: !db }, async () => {
  const { tenant, child, parent, app } = await world();
  const agent = await staff(tenant.id, "support", [], ["supportCases.view", "viewAs.create", "viewAs.view"]);
  const caseId = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id });
  await db!.execute(sql`UPDATE workforce_assignments SET scope_keys=${sql.raw(`ARRAY['case:${caseId}']::text[]`)} WHERE id=${agent.assignment}::uuid`);
  const url = `/api/staff/v1/support/cases/${caseId}/consent-requests`;
  const key = { "idempotency-key": "svcr-" + randomUUID() };
  try {
    assert.equal((await call(app, "POST", url, agent.bearer, { reasonCode: "display-issue" })).body.error, "idempotency_key_required");
    assert.equal((await call(app, "POST", url, agent.bearer, { reasonCode: "display-issue", note: "free text" }, key)).status, 400, "no free text is accepted");
    const made = await call(app, "POST", url, agent.bearer, { reasonCode: "display-issue", durationSeconds: 1800 }, key);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const req = made.body;
    assert.deepEqual(
      { contract: req.contract, caseRef: req.caseRef, subjectRef: req.subjectRef, consenter: req.consenter, status: req.status, durationSeconds: req.durationSeconds, consentRef: req.consentRef, viewSessionRef: req.viewSessionRef },
      { contract: "aivo.staff.support-consent-request/1", caseRef: caseId, subjectRef: child.id, consenter: "guardian", status: "pending", durationSeconds: 1800, consentRef: null, viewSessionRef: null },
    );
    // Idempotent on the key; a different body under the same key is a conflict; one pending request per case.
    assert.equal((await call(app, "POST", url, agent.bearer, { reasonCode: "display-issue", durationSeconds: 1800 }, key)).body.requestRef, req.requestRef);
    assert.equal((await call(app, "POST", url, agent.bearer, { reasonCode: "other-issue", durationSeconds: 1800 }, key)).body.error, "idempotency_conflict");
    const second = await call(app, "POST", url, agent.bearer, { reasonCode: "display-issue" }, { "idempotency-key": "svcr-" + randomUUID() });
    assert.equal(second.status, 409);
    assert.equal(second.body.error, "consent_request_pending");

    // Announced to the guardian through the identity outbox (comms in-app notification), and audited.
    const outbox = rows(await db!.execute(sql`SELECT event_type,audience,target_path,payload,source_service FROM adaptive_event_outbox WHERE aggregate_id=${req.requestRef}`));
    assert.equal(outbox.length, 1);
    assert.deepEqual([outbox[0].event_type, outbox[0].audience, outbox[0].target_path, outbox[0].source_service], ["identity.support.consent_requested", "comms-svc", "/api/comms/internal/in-app-notify", "identity-svc"]);
    assert.equal(outbox[0].payload.parentId, parent.id);
    assert.match(outbox[0].payload.title, /Synthetic's account/);
    // The identity outbox drain delivers it to comms-svc's in-app notification, like the other guardian notices.
    const { createIdentityOutboxDeliver } = await import("../src/lib/staff-invite-operations.js");
    const sent: Array<{ url: string; body: any }> = [];
    const deliver = createIdentityOutboxDeliver({
      commsBaseUrl: "http://comms.test",
      internalKey: "synthetic-internal-key",
      fetchImpl: (async (url: string, init: any) => {
        sent.push({ url, body: JSON.parse(init.body) });
        return new Response("{}", { status: 200 });
      }) as any,
      log: { warn: () => {} },
    });
    assert.deepEqual(await deliver({ eventType: outbox[0].event_type, audience: outbox[0].audience, payload: outbox[0].payload } as any), { ok: true });
    assert.equal(sent[0].url, "http://comms.test/api/comms/internal/in-app-notify");
    assert.deepEqual([sent[0].body.parentId, sent[0].body.template, sent[0].body.eventKey], [parent.id, "support_consent_request", `support_consent_request:${req.requestRef}`]);
    assert.equal((await ledger("support-consent-request", req.requestRef))[0].envelope.action, "viewAs.create");
    const familyAudit = rows(await db!.execute(sql`SELECT event_type FROM audit_events WHERE resource_id=${req.requestRef}`));
    assert.deepEqual(familyAudit.map((r: any) => r.event_type), ["support.consent_request.created"]);

    // Both sides read pending.
    const status = await call(app, "GET", `/api/staff/v1/support/consent-requests/${req.requestRef}`, agent.bearer);
    assert.equal(status.status, 200);
    assert.equal(status.body.status, "pending");
    assert.deepEqual((await call(app, "GET", url, agent.bearer)).body.items.map((i: any) => i.requestRef), [req.requestRef]);
    const inbox = await call(app, "GET", "/api/impersonation/consent-requests", `Bearer ${parent.token}`);
    assert.equal(inbox.status, 200, JSON.stringify(inbox.body));
    const mine = inbox.body.requests.find((r: any) => r.id === req.requestRef);
    assert.deepEqual(
      { relationship: mine.relationship, subjectFirstName: mine.subjectFirstName, requestedBy: mine.requestedBy, status: mine.status, scope: mine.scope },
      { relationship: "guardian_of_learner", subjectFirstName: "Synthetic", requestedBy: "aivo_support", status: "pending", scope: "read_only" },
    );
    assert.ok(!JSON.stringify(inbox.body).includes(agent.id), "the family does not see which staff member asked");
    // The child cannot answer for themselves, and nobody else can either.
    const childTry = await call(app, "POST", `/api/impersonation/consent-requests/${req.requestRef}/decision`, `Bearer ${child.token}`, { decision: "grant", affirmed: true });
    assert.equal(childTry.status, 404);
    assert.equal((await call(app, "GET", "/api/impersonation/consent-requests", `Bearer ${child.token}`)).body.requests.length, 0);

    // The guardian grants: an explicit affirmation, then an ordinary support consent.
    const decide = (d: string, affirmed?: boolean) =>
      call(app, "POST", `/api/impersonation/consent-requests/${req.requestRef}/decision`, `Bearer ${parent.token}`, { decision: d, ...(affirmed === undefined ? {} : { affirmed }) });
    assert.equal((await decide("grant")).body.code, "explicit_bounded_consent_required");
    const granted = await decide("grant", true);
    assert.equal(granted.status, 200, JSON.stringify(granted.body));
    assert.equal(granted.body.status, "granted");
    const [consent] = rows(await db!.execute(sql`SELECT parent_id,child_id,consent_type,version,expires_at,granted_at FROM consent_records WHERE id=${granted.body.consentId}::uuid`));
    assert.deepEqual([consent.parent_id, consent.child_id, consent.consent_type, consent.version], [parent.id, child.id, "SUPPORT_IMPERSONATION", "support-read/v1"]);
    const window = new Date(consent.expires_at).getTime() - new Date(consent.granted_at).getTime();
    assert.ok(Math.abs(window - 1800_000) < 5000, `the requested 30-minute window (${window} ms)`);
    assert.equal((await decide("grant", true)).body.replayed, true, "the same answer again changes nothing");
    assert.equal((await decide("decline")).body.code, "consent_request_already_decided");
    const after = (await call(app, "GET", `/api/staff/v1/support/consent-requests/${req.requestRef}`, agent.bearer)).body;
    assert.deepEqual([after.status, after.consentRef, after.viewSessionRef], ["granted", granted.body.consentId, null]);

    // The granted consent starts a durable view session on this case; the status names it.
    const session = await createPostgresImpersonationStore(db).create({
      actorId: agent.id, subjectId: child.id, tenantId: tenant.id, reason: "Investigate the reported display problem",
      startedAt: new Date().toISOString(), endsAt: new Date(Date.now() + 600000).toISOString(), endedAt: null, allowWrites: false,
      consentBasis: "GUARDIAN_CONSENT", ip: null, ua: null, justificationTicketId: caseId, consentId: granted.body.consentId,
      actorAuthSessionId: agent.sid, operationKey: randomUUID(),
    });
    const started = (await call(app, "GET", `/api/staff/v1/support/consent-requests/${req.requestRef}`, agent.bearer)).body;
    assert.equal(started.viewSessionRef, session.id);
    assert.ok(started.viewSessionStartedAt);

    // The guardian revokes the consent: revoked on both sides, and the session ends.
    const revoke = await call(app, "DELETE", `/api/impersonation/consents/${granted.body.consentId}`, `Bearer ${parent.token}`);
    assert.equal(revoke.status, 200, JSON.stringify(revoke.body));
    assert.equal((await call(app, "GET", `/api/staff/v1/support/consent-requests/${req.requestRef}`, agent.bearer)).body.status, "revoked");
    assert.equal((await call(app, "GET", "/api/impersonation/consent-requests", `Bearer ${parent.token}`)).body.requests[0].status, "revoked");
    const [ended] = rows(await db!.execute(sql`SELECT ended_at FROM impersonation_sessions WHERE id=${session.id}::uuid`));
    assert.ok(ended.ended_at);
  } finally {
    await app.close();
  }
});

test("an adult subject answers for themselves; decline, expiry, a changed guardian, a stale step-up, a closed or unnamed case are each refused or reported", { skip: !db }, async () => {
  const { tenant, child, parent, learner, app } = await world();
  const agent = await staff(tenant.id, "support", [], ["supportCases.view", "viewAs.create", "viewAs.view"]);
  const adultCase = await ticket({ tenantId: tenant.id, userId: parent.id, assigneeId: agent.id });
  const childCase = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id });
  const expiringCase = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id });
  const closedCase = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id, status: "resolved" });
  const unnamedCase = await ticket({ tenantId: tenant.id, userId: child.id, assigneeId: agent.id });
  await db!.execute(sql`UPDATE workforce_assignments SET scope_keys=${sql.raw(`ARRAY['case:${adultCase}','case:${childCase}','case:${expiringCase}','case:${closedCase}']::text[]`)} WHERE id=${agent.assignment}::uuid`);
  const ask = (caseId: string, extra: Record<string, unknown> = {}) =>
    call(app, "POST", `/api/staff/v1/support/cases/${caseId}/consent-requests`, agent.bearer, { reasonCode: "account-help", ...extra }, { "idempotency-key": "svcr-" + randomUUID() });
  const answer = (token: string, id: string, decision: string) =>
    call(app, "POST", `/api/impersonation/consent-requests/${id}/decision`, `Bearer ${token}`, { decision, affirmed: true });
  try {
    // The adult subject answers for themselves, and declines.
    const adult = await ask(adultCase);
    assert.equal(adult.status, 201, JSON.stringify(adult.body));
    assert.equal(adult.body.consenter, "subject");
    const declined = await answer(parent.token, adult.body.requestRef, "decline");
    assert.equal(declined.status, 200, JSON.stringify(declined.body));
    assert.deepEqual([declined.body.status, declined.body.relationship, declined.body.consentId], ["declined", "self", null]);
    assert.equal((await call(app, "GET", `/api/staff/v1/support/consent-requests/${adult.body.requestRef}`, agent.bearer)).body.status, "declined");
    assert.equal(rows(await db!.execute(sql`SELECT 1 FROM consent_records WHERE child_id=${parent.id}::uuid AND consent_type='SUPPORT_IMPERSONATION'`)).length, 0, "a decline writes no consent");
    assert.equal((await ask(adultCase)).status, 201, "after a decline support may ask again");

    // An unanswered request lapses: expired on both sides, and it can no longer be granted.
    const lapsing = await ask(expiringCase, { expiresInSeconds: 300 });
    await db!.execute(sql`UPDATE support_view_consent_requests SET created_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE id=${lapsing.body.requestRef}::uuid`);
    assert.equal((await call(app, "GET", `/api/staff/v1/support/consent-requests/${lapsing.body.requestRef}`, agent.bearer)).body.status, "expired");
    const late = await answer(parent.token, lapsing.body.requestRef, "grant");
    assert.equal(late.status, 409);
    assert.deepEqual([late.body.code, late.body.status], ["consent_request_expired", "expired"]);

    // The guardian changed after the request: the former guardian can no longer grant it.
    const pending = await ask(childCase);
    const newGuardian = await person(tenant.id, "PARENT", "Synthetic Other Guardian");
    await db!.update(learners).set({ parentId: newGuardian.id }).where(sql`id=${learner.id}::uuid`);
    const stale = await answer(parent.token, pending.body.requestRef, "grant");
    assert.equal(stale.status, 403);
    assert.equal(stale.body.code, "subject_or_current_guardian_required");
    assert.equal((await call(app, "GET", `/api/staff/v1/support/consent-requests/${pending.body.requestRef}`, agent.bearer)).body.status, "pending");
    await db!.update(learners).set({ parentId: parent.id }).where(sql`id=${learner.id}::uuid`);

    // Closed, or not named by the assignment, or a different user in the body: refused, nothing written.
    assert.equal((await ask(closedCase)).body.error, "workforce_case_closed_or_unmatched");
    assert.equal((await ask(unnamedCase)).status, 404);
    assert.equal((await ask(childCase, { subjectUserId: parent.id })).body.error, "case_subject_mismatch");
    assert.equal((await call(app, "GET", `/api/staff/v1/support/cases/${unnamedCase}/consent-requests`, agent.bearer)).status, 404);

    // A status read of a request under a case the reader's assignment does not name is 404.
    const other = await staff(tenant.id, "support", [`case:${closedCase}`], ["viewAs.view"]);
    assert.equal((await call(app, "GET", `/api/staff/v1/support/consent-requests/${pending.body.requestRef}`, other.bearer)).status, 404);
    // Without viewAs.create the request is refused.
    const reader = await staff(tenant.id, "support", [`case:${childCase}`], ["viewAs.view"]);
    await db!.execute(sql`UPDATE support_tickets SET assignee_id=${reader.id}::uuid WHERE id=${childCase}::uuid`);
    const noCreate = await call(app, "POST", `/api/staff/v1/support/cases/${childCase}/consent-requests`, reader.bearer, { reasonCode: "account-help" }, { "idempotency-key": "svcr-" + randomUUID() });
    assert.equal(noCreate.body.error, "support_case_mandate_required");
    await db!.execute(sql`UPDATE support_tickets SET assignee_id=${agent.id}::uuid WHERE id=${childCase}::uuid`);

    // Without a recent step-up (the staff policy for this reasoned action), the request is refused.
    await db!.execute(sql`UPDATE sessions SET authenticated_at=now()-interval '10 minutes' WHERE id=${agent.sid}::uuid`);
    await db!.execute(sql`UPDATE workforce_sessions SET mfa_at=now()-interval '6 minutes' WHERE id=${agent.sid}::uuid`);
    const stepUp = await ask(expiringCase);
    assert.equal(stepUp.status, 401);
    assert.equal(stepUp.body.error, "step_up_required");
    // A status read needs no step-up.
    assert.equal((await call(app, "GET", `/api/staff/v1/support/consent-requests/${pending.body.requestRef}`, agent.bearer)).status, 200);

    // A tenant that disabled support viewing refuses requests.
    await db!.execute(sql`UPDATE workforce_sessions SET mfa_at=now() WHERE id=${agent.sid}::uuid`);
    await db!.execute(sql`UPDATE tenants SET settings=jsonb_set(coalesce(settings,'{}'::jsonb),'{impersonation}','{"enabled":false}'::jsonb) WHERE id=${tenant.id}::uuid`);
    assert.equal((await ask(expiringCase)).body.error, "support_tenant_disabled");
  } finally {
    await app.close();
  }
});
