/**
 * P6 (D05 handoff) — support-consent-state/v1: reviewer-scoped consent
 * evidence for one impersonation session.
 *
 *   - a reviewer (impersonation.start capability) reads the session's
 *     joined SUPPORT_IMPERSONATION consent with policyVersion and dates;
 *   - an impersonation token is refused 403 (support cannot review its own
 *     consent evidence), as is a role without the reviewer capability;
 *   - an unknown session is 404;
 *   - after the guardian revokes, the same read shows revokedAt AND the
 *     authoritative support.consent.revoked audit event as a revocation —
 *     evidence is derived, never cached from the earlier read.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { createDb, tenants, users, learners, sessions } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { createPostgresImpersonationStore } from "../src/lib/durable-impersonation.js";
import { registerSupportConsentRoutes } from "../src/routes/support-consents.js";
import { openWorkforceSupportCase } from "./helpers/workforce-case.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

test("P6: consent evidence read is reviewer-gated, subject-bound and revocation-aware", { skip: !db }, async () => {
  await initKeys();
  const [tenant] = await db!
    .insert(tenants)
    .values({ name: "P6 consent state", type: "B2C_FAMILY" })
    .returning();
  const [parent, child, operator] = await db!
    .insert(users)
    .values([
      { tenantId: tenant.id, name: "P6 Parent", role: "PARENT" },
      { tenantId: tenant.id, name: "P6 Child", role: "LEARNER" },
      { tenantId: tenant.id, name: "P6 Operator", role: "PLATFORM_ADMIN" },
    ])
    .returning();
  await db!.insert(learners).values({
    tenantId: tenant.id,
    userId: child.id,
    parentId: parent.id,
    name: "P6 Child",
    dateOfBirth: "2015-01-01",
  });
  const [parentLogin] = await db!
    .insert(sessions)
    .values([{ userId: parent.id, refreshToken: randomUUID(), expiresAt: new Date(Date.now() + 3600000) }])
    .returning();
  // The support session under review is opened the only way the durable
  // store allows: from a live workforce case session about this child.
  const operatorCase = await openWorkforceSupportCase(db, {
    operatorId: operator.id,
    subjectId: child.id,
    tenantId: tenant.id,
    caseTitle: "P6 consent evidence",
  });
  const operatorLogin = { id: operatorCase.loginId };
  const app = Fastify();
  registerSupportConsentRoutes(app, db);
  const parentToken = await signJWT({ sub: parent.id, sid: parentLogin.id, tenantId: tenant.id, role: "PARENT" });
  const reviewerToken = await signJWT({ sub: operator.id, sid: operatorLogin.id, role: "PLATFORM_ADMIN" });
  try {
    const consent = await app.inject({
      method: "POST",
      url: "/api/impersonation/consents",
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { subjectUserId: child.id, affirmed: true, expiresInSeconds: 3600 },
    });
    assert.equal(consent.statusCode, 201, consent.body);
    const consentId = consent.json().id;

    const session = await createPostgresImpersonationStore(db).create({
      actorId: operator.id,
      subjectId: child.id,
      tenantId: tenant.id,
      reason: "Investigate the reported consent-evidence read",
      startedAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 600000).toISOString(),
      endedAt: null,
      allowWrites: false,
      consentBasis: "GUARDIAN_CONSENT",
      ip: null,
      ua: null,
      justificationTicketId: operatorCase.caseId,
      consentId,
      actorAuthSessionId: operatorLogin.id,
      operationKey: randomUUID(),
    });

    const read = (token: string, id: string = session.id) =>
      app.inject({ url: `/api/impersonation/sessions/${id}/consent`, headers: { authorization: `Bearer ${token}` } });

    // Refusals first: impersonation token, missing capability, unknown session.
    const impToken = await signJWT({
      imp: true,
      imp_sid: session.id,
      imp_exp: Math.floor(Date.now() / 1000) + 600,
      act: operator.id,
      sub: child.id,
      tenantId: tenant.id,
      role: "LEARNER",
      sid: operatorLogin.id,
    } as any);
    const viaImp = await read(impToken);
    assert.equal(viaImp.statusCode, 403, viaImp.body);
    assert.equal(viaImp.json().code, "capability_required");
    const viaParent = await read(parentToken);
    assert.equal(viaParent.statusCode, 403, viaParent.body);
    assert.equal((await read(reviewerToken, randomUUID())).statusCode, 404);

    // The reviewer's evidence read.
    const live = await read(reviewerToken);
    assert.equal(live.statusCode, 200, live.body);
    const body = live.json();
    assert.equal(body.contract, "support-consent-state/v1");
    assert.equal(body.sessionId, session.id);
    assert.ok(body.consent, "the joined consent is returned");
    assert.equal(body.consent.id, consentId);
    assert.equal(body.consent.subjectUserId, child.id, "the consent is subject-bound to the session");
    assert.equal(body.consent.scope, "read_only");
    assert.ok(body.consent.grantedAt);
    assert.equal(body.consent.revokedAt, null);
    assert.deepEqual(body.revocations, []);

    // Guardian revokes → the SAME read derives revokedAt + the audit event.
    const revoked = await app.inject({
      method: "DELETE",
      url: `/api/impersonation/consents/${consentId}`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(revoked.statusCode, 200, revoked.body);
    const after = (await read(reviewerToken)).json();
    assert.ok(after.consent.revokedAt, "revocation is visible on the consent");
    assert.equal(after.revocations.length, 1, JSON.stringify(after.revocations));
    assert.equal(after.revocations[0].event, "support.consent.revoked");
    assert.equal(after.revocations[0].actorId, parent.id);
    assert.ok(after.revocations[0].at);
  } finally {
    await app.close();
  }
});
