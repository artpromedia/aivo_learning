import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { createDb, identityLinks, tenants, users, learners, sessions, supportTickets } from "@aivo/db";
import { sql } from "drizzle-orm";
import { initKeys, signJWT, supportReadRequestAllowed } from "@aivo/security";
import {
  createPostgresImpersonationStore,
  verifyDurableSupportSession,
} from "../src/lib/durable-impersonation.js";
import { registerSupportConsentRoutes } from "../src/routes/support-consents.js";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});

test("only explicitly integrated reads and the exact stop action can use support credentials", () => {
  assert.equal(
    supportReadRequestAllowed({
      method: "GET",
      path: "/api/family/learners",
      service: "family-svc",
    }),
    true,
  );
  for (const input of [
    { method: "POST", path: "/api/family/learners", service: "family-svc" },
    { method: "GET", path: "/api/family/../auth/token", service: "family-svc" },
    { method: "GET", path: "/api/family/export", service: "family-svc" },
    { method: "GET", path: "/api/family/learners", service: "unknown" },
  ])
    assert.equal(supportReadRequestAllowed(input), false);
});

test(
  "guardian consent and durable support sessions survive replicas and stop on revocation/logout",
  { skip: !db },
  async () => {
    await initKeys();
    const [tenant] = await db!
      .insert(tenants)
      .values({ name: "Durable support", type: "B2C_FAMILY" })
      .returning();
    const [parent, child, operator] = await db!
      .insert(users)
      .values([
        { tenantId: tenant.id, name: "Parent", role: "PARENT" },
        { tenantId: tenant.id, name: "Child", role: "LEARNER" },
        { tenantId: tenant.id, name: "Operator", role: "PLATFORM_ADMIN" },
      ])
      .returning();
    await db!.insert(learners).values({
      tenantId: tenant.id,
      userId: child.id,
      parentId: parent.id,
      name: "Child",
      dateOfBirth: "2015-01-01",
    });
    // Workforce authority drop: durable support access only exists inside a
    // live workforce case session. The operator signs in through the
    // workforce SSO door (provider-tagged, fresh authenticated_at), holds a
    // 'support' assignment scoped to EXACTLY this case, and the case is an
    // open support ticket naming this subject, tenant and assignee.
    const [login] = await db!
      .insert(sessions)
      .values({
        userId: operator.id,
        refreshToken: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
        provider: "workforce-sso",
        authenticatedAt: new Date(),
      })
      .returning();
    const caseId = randomUUID();
    const assignmentId = randomUUID();
    await db!.execute(
      sql`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${operator.id}::uuid,'https://workforce.invalid',${"durable-support-" + randomUUID()},now())`,
    );
    await db!.execute(
      sql`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at) VALUES(${assignmentId}::uuid,${operator.id}::uuid,'support','permanent',ARRAY[${"case:" + caseId}],ARRAY['viewAs.create'],now())`,
    );
    await db!.execute(
      sql`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) VALUES(${login.id}::uuid,${operator.id}::uuid,${assignmentId}::uuid,1,now())`,
    );
    await db!.insert(supportTickets).values({
      id: caseId,
      tenantId: tenant.id,
      userId: child.id,
      subject: "Reported display problem",
      status: "open",
      assigneeId: operator.id,
    });
    const app = Fastify();
    let commitCompleted = false;
    let responseBeforeCommit = false;
    let failCommit = false;
    let releaseCommit!: () => void;
    let transactionBodyDone!: () => void;
    const bodyReady = new Promise<void>((resolve) => {
      transactionBodyDone = resolve;
    });
    const commitAllowed = new Promise<void>((resolve) => {
      releaseCommit = resolve;
    });
    registerSupportConsentRoutes(app, {
      execute: db!.execute.bind(db),
      async transaction(
        callback: Parameters<NonNullable<typeof db>["transaction"]>[0],
      ) {
        commitCompleted = false;
        const value = await db!.transaction(async (tx) => {
          const value = await callback(tx);
          transactionBodyDone();
          await commitAllowed;
          if (failCommit) throw Error("fixture_commit_failure");
          return value;
        });
        commitCompleted = true;
        return value;
      },
    });
    app.addHook("onSend", async (_request, reply, payload) => {
      if (reply.statusCode === 201 && !commitCompleted)
        responseBeforeCommit = true;
      return payload;
    });
    const [parentLogin] = await db!
      .insert(sessions)
      .values({
        userId: parent.id,
        refreshToken: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      })
      .returning();
    const parentToken = await signJWT({
      sub: parent.id,
      sid: parentLogin.id,
      tenantId: tenant.id,
      role: "PARENT",
    });
    try {
      const consentRequest = app
        .inject({
          method: "POST",
          url: "/api/impersonation/consents",
          headers: { authorization: `Bearer ${parentToken}` },
          payload: {
            subjectUserId: child.id,
            affirmed: true,
            expiresInSeconds: 3600,
          },
        })
        .then((response) => response);
      await bodyReady;
      releaseCommit();
      const consent = await consentRequest;
      assert.equal(consent.statusCode, 201, consent.body);
      assert.equal(
        responseBeforeCommit,
        false,
        "consent response must follow transaction commit",
      );
      const input = {
        actorId: operator.id,
        subjectId: child.id,
        tenantId: tenant.id,
        reason: "Investigate the reported display problem",
        startedAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 600000).toISOString(),
        endedAt: null,
        allowWrites: false,
        consentBasis: "GUARDIAN_CONSENT",
        ip: null,
        ua: null,
        justificationTicketId: caseId,
        consentId: consent.json().id,
        actorAuthSessionId: login.id,
        operationKey: randomUUID(),
      };
      const first = createPostgresImpersonationStore(db),
        second = createPostgresImpersonationStore(db);
      const [a, b] = await Promise.all([
        first.create(input),
        second.create(input),
      ]);
      assert.equal(a.id, b.id);
      const claims = {
        imp: true,
        imp_sid: a.id,
        act: operator.id,
        sub: child.id,
        tenantId: tenant.id,
        role: "LEARNER",
        sid: login.id,
      };
      assert.equal(
        (await verifyDurableSupportSession(db, claims, "GET", "family-svc"))
          .valid,
        true,
      );
      await assert.rejects(
        verifyDurableSupportSession(db, claims, "POST", "family-svc"),
        /read_only/,
      );
      const revoked = await app.inject({
        method: "DELETE",
        url: `/api/impersonation/consents/${consent.json().id}`,
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(revoked.statusCode, 200, revoked.body);
      await assert.rejects(
        verifyDurableSupportSession(db, claims, "GET", "family-svc"),
        /inactive/,
      );
      assert.ok((await second.get(a.id))?.endedAt);
      const count = await db!.execute(
        sql`SELECT count(*)::int AS n FROM impersonation_sessions WHERE actor_id=${operator.id}::uuid`,
      );
      assert.equal(count[0].n, 1);
      for (const refusal of [
        { subjectUserId: operator.id, status: 403, error: "subject_or_current_guardian_required" },
        { subjectUserId: randomUUID(), status: 404, error: "subject_not_found" },
      ]) {
        const response = await app.inject({
          method: "POST",
          url: "/api/impersonation/consents",
          headers: { authorization: `Bearer ${parentToken}` },
          payload: {
            subjectUserId: refusal.subjectUserId,
            affirmed: true,
            expiresInSeconds: 3600,
          },
        });
        assert.equal(response.statusCode, refusal.status, response.body);
        assert.equal(response.json().error, refusal.error);
      }
      failCommit = true;
      const failedConsent = await app.inject({
        method: "POST",
        url: "/api/impersonation/consents",
        headers: { authorization: `Bearer ${parentToken}` },
        payload: {
          subjectUserId: child.id,
          affirmed: true,
          expiresInSeconds: 3600,
        },
      });
      assert.equal(failedConsent.statusCode, 503, failedConsent.body);
      assert.equal(failedConsent.json().error, "support_consent_unavailable");
      const consentCount = await db!.execute(
        sql`SELECT count(*)::int AS n FROM consent_records WHERE parent_id=${parent.id}::uuid AND child_id=${child.id}::uuid AND consent_type='SUPPORT_IMPERSONATION'`,
      );
      assert.equal(
        consentCount[0].n,
        1,
        "failed commit must roll back the consent",
      );
      const auditCount = await db!.execute(
        sql`SELECT count(*)::int AS n FROM audit_events WHERE user_id=${parent.id}::uuid AND event_type='support.consent.granted'`,
      );
      assert.equal(
        auditCount[0].n,
        1,
        "failed commit must roll back the consent audit",
      );
    } finally {
      releaseCommit();
      await app.close();
    }
  },
);

test(
  "support verifies the current Clerk session and issuer-bound AIVO link without a revocation cache",
  { skip: !db },
  async () => {
    const { assertSupportActorSession } = await import(
      "../src/lib/durable-impersonation.js"
    );
    const { _resetClerkConfigCache } = await import(
      "../src/lib/clerk/config.js"
    );
    const oldMode = process.env.AUTH_PROVIDER,
      oldIssuer = process.env.CLERK_ISSUER;
    const oldKey = process.env.CLERK_SECRET_KEY,
      oldParties = process.env.CLERK_AUTHORIZED_PARTIES;
    process.env.CLERK_SECRET_KEY = "sk_test_fixture_support_not_real";
    process.env.CLERK_AUTHORIZED_PARTIES = "https://fixture.example.test";
    process.env.AUTH_PROVIDER = "dual";
    process.env.CLERK_ISSUER = "https://fixture.clerk.accounts.dev";
    _resetClerkConfigCache();
    try {
      const [tenant] = await db!
        .insert(tenants)
        .values({ name: "Clerk support", type: "B2C_FAMILY" })
        .returning();
      const [actor] = await db!
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: "Operator",
          role: "PLATFORM_ADMIN",
        })
        .returning();
      const external = "user_" + randomUUID().replaceAll("-", ""),
        sid = "sess_" + randomUUID().replaceAll("-", "");
      await db!.insert(identityLinks).values({
        userId: actor.id,
        tenantId: tenant.id,
        provider: "clerk",
        issuer: "https://fixture.clerk.accounts.dev",
        externalId: external,
        status: "active",
      });
      let status = "active",
        calls = 0;
      const deps = {
        clerkSession: async (id: string) => {
          calls++;
          return {
            id,
            userId: external,
            status,
            expireAt: Date.now() + 60000,
            actor: null,
          };
        },
      };
      await assertSupportActorSession(db, actor.id, "clerk:" + sid, deps);
      status = "ended";
      await assert.rejects(
        assertSupportActorSession(db, actor.id, "clerk:" + sid, deps),
        /inactive/,
      );
      status = "active";
      await db!.execute(
        sql`UPDATE identity_links SET status='suspended' WHERE user_id=${actor.id}::uuid`,
      );
      await assert.rejects(
        assertSupportActorSession(db, actor.id, "clerk:" + sid, deps),
        /inactive/,
      );
      assert.equal(calls, 3);
    } finally {
      if (oldMode === undefined) delete process.env.AUTH_PROVIDER;
      else process.env.AUTH_PROVIDER = oldMode;
      if (oldIssuer === undefined) delete process.env.CLERK_ISSUER;
      else process.env.CLERK_ISSUER = oldIssuer;
      if (oldKey === undefined) delete process.env.CLERK_SECRET_KEY;
      else process.env.CLERK_SECRET_KEY = oldKey;
      if (oldParties === undefined) delete process.env.CLERK_AUTHORIZED_PARTIES;
      else process.env.CLERK_AUTHORIZED_PARTIES = oldParties;
      _resetClerkConfigCache();
    }
  },
);

test("GET generation and planning handlers are not implicitly authorized as reads", () => {
  assert.equal(
    supportReadRequestAllowed({
      method: "GET",
      path: "/api/learning/next",
      service: "learning-svc",
    }),
    false,
  );
  assert.equal(
    supportReadRequestAllowed({
      method: "GET",
      path: "/api/family/learners/" + randomUUID() + "/holiday-assistant",
      service: "family-svc",
    }),
    false,
  );
  assert.equal(
    supportReadRequestAllowed({
      method: "GET",
      path: "/api/learning/progress/" + randomUUID(),
      service: "learning-svc",
    }),
    true,
  );
});
