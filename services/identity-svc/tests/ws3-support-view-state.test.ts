/**
 * C6 (WS3) — support-view state reads against Postgres:
 *
 *   - the Postgres store's history page is snapshot-pinned keyset paging
 *     (disjoint + exhaustive at ms-equal start times) with a stable total;
 *   - GET /api/impersonation/sessions/:id/consent: typed 404 for unknown
 *     AND malformed ids (a malformed id used to surface as a 503), the
 *     revoker's role on each revocation, readAt, and one audit row per read;
 *   - GET /api/impersonation/consent-revocations: reviewer-only, cursor
 *     pages disjoint/exhaustive with a snapshot total, tenant filter, typed
 *     422s, and every read audited.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb, tenants, users, learners, sessions } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { createPostgresImpersonationStore } from "../src/lib/durable-impersonation.js";
import { registerSupportConsentRoutes } from "../src/routes/support-consents.js";
import { openWorkforceSupportCase } from "./helpers/workforce-case.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

async function world() {
  const [tenant] = await db!.insert(tenants).values({ name: "WS3 support view", type: "B2C_FAMILY" }).returning();
  const [otherTenant] = await db!.insert(tenants).values({ name: "WS3 other", type: "B2C_FAMILY" }).returning();
  const [parent, operator, otherParent] = await db!
    .insert(users)
    .values([
      { tenantId: tenant.id, name: "WS3 Parent", role: "PARENT" },
      { tenantId: tenant.id, name: "WS3 Operator", role: "PLATFORM_ADMIN" },
      { tenantId: otherTenant.id, name: "WS3 Other Parent", role: "PARENT" },
    ])
    .returning();
  const children = await db!
    .insert(users)
    .values([1, 2, 3].map((i) => ({ tenantId: tenant.id, name: `WS3 Child ${i}`, role: "LEARNER" as const })))
    .returning();
  const [otherChild] = await db!
    .insert(users)
    .values({ tenantId: otherTenant.id, name: "WS3 Other Child", role: "LEARNER" })
    .returning();
  await db!.insert(learners).values([
    ...children.map((c: any) => ({
      tenantId: tenant.id,
      userId: c.id,
      parentId: parent.id,
      name: c.name,
      dateOfBirth: "2015-01-01",
    })),
    { tenantId: otherTenant.id, userId: otherChild.id, parentId: otherParent.id, name: "WS3 Other Child", dateOfBirth: "2015-01-01" },
  ]);
  const [operatorLogin, parentLogin, otherLogin] = await db!
    .insert(sessions)
    .values([operator, parent, otherParent].map((u: any) => ({
      userId: u.id,
      refreshToken: randomUUID(),
      expiresAt: new Date(Date.now() + 3600000),
    })))
    .returning();
  return { tenant, otherTenant, parent, operator, otherParent, children, otherChild, operatorLogin, parentLogin, otherLogin };
}

test("WS3: Postgres history page is snapshot-pinned keyset paging", { skip: !db }, async () => {
  const actor = randomUUID();
  const store = createPostgresImpersonationStore(db);
  const w = await world();
  // Insert sessions directly: same-millisecond starts exercise the id tiebreak.
  const at = new Date(Date.now() - 3_600_000);
  for (let i = 0; i < 7; i++) {
    const startedAt = new Date(at.getTime() + Math.floor(i / 3) * 1000).toISOString();
    await db!.execute(
      sql`INSERT INTO impersonation_sessions(actor_id,subject_id,tenant_id,started_at,ends_at,reason,allow_writes) VALUES(${w.operator.id}::uuid,${w.children[0].id}::uuid,${w.tenant.id}::uuid,${startedAt}::timestamptz,${startedAt}::timestamptz + interval '15 minutes','ws3 history',false)`,
    );
  }
  void actor;
  const snapshotAt = new Date().toISOString();
  const seen: string[] = [];
  let afterKey: { startedAt: string; id: string } | undefined;
  let total: number | null = null;
  for (let pageNo = 0; pageNo < 10; pageNo++) {
    const page = await store.historyPage!({ actorId: w.operator.id, limit: 3, snapshotAt, after: afterKey });
    total ??= page.total;
    assert.equal(page.total, total);
    seen.push(...page.sessions.map((s) => s.id));
    if (!page.hasMore) break;
    const last = page.sessions[page.sessions.length - 1];
    afterKey = { startedAt: last.startedAt, id: last.id };
    if (pageNo === 0) {
      // Started after the snapshot: never visible to this paging run.
      await db!.execute(
        sql`INSERT INTO impersonation_sessions(actor_id,subject_id,tenant_id,started_at,ends_at,reason,allow_writes) VALUES(${w.operator.id}::uuid,${w.children[0].id}::uuid,${w.tenant.id}::uuid,now() + interval '1 second',now() + interval '15 minutes','ws3 late',false)`,
      );
    }
  }
  assert.equal(total, 7);
  assert.equal(seen.length, 7);
  assert.equal(new Set(seen).size, 7);
});

test("WS3: consent-state read and revocation history", { skip: !db }, async () => {
  await initKeys();
  const w = await world();
  const app = Fastify();
  registerSupportConsentRoutes(app, db);
  const parentToken = await signJWT({ sub: w.parent.id, sid: w.parentLogin.id, tenantId: w.tenant.id, role: "PARENT" });
  const otherParentToken = await signJWT({ sub: w.otherParent.id, sid: w.otherLogin.id, tenantId: w.otherTenant.id, role: "PARENT" });
  const reviewerToken = await signJWT({ sub: w.operator.id, sid: w.operatorLogin.id, role: "PLATFORM_ADMIN" });
  const supportToken = await signJWT({ sub: randomUUID(), role: "CUSTOMER_CARE" });
  const auditCount = async (eventType: string) =>
    Number(rows(await db!.execute(sql`SELECT count(*)::int AS n FROM audit_events WHERE event_type=${eventType} AND user_id=${w.operator.id}::uuid`))[0].n);
  try {
    // Three consents in this tenant (one per child), one in another tenant.
    const grant = async (tok: string, subjectUserId: string) => {
      const r = await app.inject({
        method: "POST",
        url: "/api/impersonation/consents",
        headers: { authorization: `Bearer ${tok}` },
        payload: { subjectUserId, affirmed: true, expiresInSeconds: 3600 },
      });
      assert.equal(r.statusCode, 201, r.body);
      return r.json().id as string;
    };
    const consentIds = [] as string[];
    for (const c of w.children) consentIds.push(await grant(parentToken, c.id));
    const otherConsent = await grant(otherParentToken, w.otherChild.id);

    // The durable store opens a support session only from a live workforce
    // case session about this child.
    const operatorCase = await openWorkforceSupportCase(db, {
      operatorId: w.operator.id,
      subjectId: w.children[0].id,
      tenantId: w.tenant.id,
      caseTitle: "WS3 consent evidence",
    });
    const session = await createPostgresImpersonationStore(db).create({
      actorId: w.operator.id,
      subjectId: w.children[0].id,
      tenantId: w.tenant.id,
      reason: "Investigate the reported consent-evidence read",
      startedAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 600000).toISOString(),
      endedAt: null,
      allowWrites: false,
      consentBasis: "GUARDIAN_CONSENT",
      ip: null,
      ua: null,
      justificationTicketId: operatorCase.caseId,
      consentId: consentIds[0],
      actorAuthSessionId: operatorCase.loginId,
      operationKey: randomUUID(),
    });

    // Revoke every consent (the first one twice: each DELETE is an event).
    const revoke = async (tok: string, id: string) => {
      const r = await app.inject({ method: "DELETE", url: `/api/impersonation/consents/${id}`, headers: { authorization: `Bearer ${tok}` } });
      assert.equal(r.statusCode, 200, r.body);
    };
    for (const id of consentIds) await revoke(parentToken, id);
    await revoke(otherParentToken, otherConsent);

    // ── consent-state read ────────────────────────────────────────────────
    const before = await auditCount("support.consent_state.read");
    const state = await app.inject({
      url: `/api/impersonation/sessions/${session.id}/consent`,
      headers: { authorization: `Bearer ${reviewerToken}` },
    });
    assert.equal(state.statusCode, 200, state.body);
    const sb = state.json();
    capture("support-consent-state.200", state.statusCode, sb);
    assert.equal(sb.revocations.length, 1);
    assert.equal(sb.revocations[0].actorRole, "PARENT", "the revoker's role is resolved, not null");
    assert.ok(sb.readAt);
    assert.equal(await auditCount("support.consent_state.read"), before + 1, "the read is audited");

    const malformed = await app.inject({
      url: "/api/impersonation/sessions/not-a-uuid/consent",
      headers: { authorization: `Bearer ${reviewerToken}` },
    });
    assert.equal(malformed.statusCode, 404, malformed.body);
    assert.equal(malformed.json().code, "session_not_found");
    const unknown = await app.inject({
      url: `/api/impersonation/sessions/${randomUUID()}/consent`,
      headers: { authorization: `Bearer ${reviewerToken}` },
    });
    assert.equal(unknown.statusCode, 404);
    assert.equal(unknown.json().code, "session_not_found");
    capture("support-consent-state.404", unknown.statusCode, unknown.json());

    // ── revocation history ────────────────────────────────────────────────
    const list = (q: string, tok = reviewerToken) =>
      app.inject({ url: `/api/impersonation/consent-revocations${q}`, headers: { authorization: `Bearer ${tok}` } });

    const denied = await list("", supportToken);
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    capture("consent-revocations.403", denied.statusCode, denied.json());
    assert.equal((await list("", parentToken)).statusCode, 403);
    const anon = await app.inject({ url: "/api/impersonation/consent-revocations" });
    assert.equal(anon.statusCode, 401);
    assert.equal(anon.json().code, "authentication_required");
    for (const [q, code] of [
      ["?limit=0", "invalid_limit"],
      ["?limit=101", "invalid_limit"],
      ["?tenantId=nope", "invalid_tenant_id"],
      ["?subjectUserId=nope", "invalid_subject_user_id"],
      ["?cursor=%%%", "invalid_cursor"],
    ] as const) {
      const r = await list(q);
      assert.equal(r.statusCode, 422, q);
      assert.equal(r.json().code, code, q);
    }

    const beforeList = await auditCount("support.consent_revocations.read");
    const seen: string[] = [];
    let cursor: string | null = null;
    let total: number | null = null;
    let pages = 0;
    do {
      const r = await list(`?tenantId=${w.tenant.id}&limit=2${cursor ? `&cursor=${cursor}` : ""}`);
      assert.equal(r.statusCode, 200, r.body);
      const b = r.json();
      if (pages === 0) capture("consent-revocations.200", r.statusCode, b);
      assert.equal(b.contract, "support-consent-revocations/v1");
      total ??= b.total;
      assert.equal(b.total, total, "snapshot total is stable");
      for (const item of b.items) {
        assert.equal(item.consent.tenantId, w.tenant.id, "tenant filter holds");
        assert.equal(item.actorRole, "PARENT");
        seen.push(`${item.consent.id}@${item.at}`);
      }
      if (pages === 0) {
        // A revocation recorded after the snapshot stays out of this run.
        await revoke(parentToken, consentIds[1]);
      }
      cursor = b.nextCursor;
      pages += 1;
    } while (cursor && pages < 10);
    assert.equal(total, 3, "one revocation event per consent in this tenant at snapshot time");
    assert.equal(seen.length, 3, "exhaustive");
    assert.equal(new Set(seen).size, 3, "disjoint");
    assert.equal(pages, 2);
    assert.equal(await auditCount("support.consent_revocations.read"), beforeList + 2, "every page read is audited");

    // The session the first consent backed is listed (ended by the revocation).
    const fresh = (await list(`?subjectUserId=${w.children[0].id}`)).json();
    assert.equal(fresh.total, 1);
    assert.equal(fresh.items[0].sessions.length, 1);
    assert.equal(fresh.items[0].sessions[0].id, session.id);
    assert.ok(fresh.items[0].sessions[0].endedAt, "revocation ended the support session");

    // Unfiltered: the other tenant's revocation is visible to the reviewer.
    const all = (await list(`?subjectUserId=${w.otherChild.id}`)).json();
    assert.equal(all.items[0].consent.tenantId, w.otherTenant.id);
  } finally {
    await app.close();
  }
});
