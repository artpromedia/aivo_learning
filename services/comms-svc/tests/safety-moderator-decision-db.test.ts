/** DV19 / D14 on real Postgres: the safety moderator acts on a parent's early-destruction request. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = !process.env.DATABASE_URL ? "DATABASE_URL not set" : false;

test("moderator destroys a family record only for a verified parent request; abuse needs an explicit decision", { skip: SKIP }, async () => {
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required");
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, users, learners, learnerAdultAlerts, dsarRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerSafetyExcerptRoutes } = await import("../src/routes/safety-excerpts.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const runtime = createDb(runtimeUrl);
  const app = Fastify({ logger: false });
  registerSafetyExcerptRoutes(app, runtime);
  await app.ready();
  const created: string[] = [];
  try {
    const stamp = crypto.randomBytes(4).toString("hex");
    const [t] = await db.insert(tenants).values({ name: `dv19-mod-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    created.push(t!.id);
    const [parent] = await db.insert(users).values({ tenantId: t!.id, name: "parent", role: "PARENT", email: `p-${stamp}@test.local` } as any).returning();
    const [admin] = await db.insert(users).values({ tenantId: t!.id, name: "mod", role: "PLATFORM_ADMIN", email: `m-${stamp}@test.local` } as any).returning();
    const [granter] = await db.insert(users).values({ tenantId: t!.id, name: "granter", role: "PLATFORM_ADMIN", email: `g-${stamp}@test.local` } as any).returning();
    const { platformSafetyModeratorGrants } = await import("@aivo/db");
    const [login] = await db.insert(users).values({ tenantId: t!.id, name: "Ari", role: "LEARNER" } as any).returning();
    const [learner] = await db.insert(learners).values({ tenantId: t!.id, userId: login!.id, parentId: parent!.id, name: "Ari", dateOfBirth: "2015-03-04" } as any).returning();
    const alert = async (safetyCategory: string, serviceContext: string) => (await db.insert(learnerAdultAlerts).values({
      tenantId: t!.id, learnerId: learner!.id, requestKey: crypto.randomUUID(), reason: "safety_concern", urgency: "immediate",
      context: "home", serviceContext, safetyCategory, sourceService: "comms-svc", jurisdiction: "US", raisedAt: new Date("2020-01-01T00:00:00Z"),
    } as any).returning())[0]!;
    const dsar = async (identityVerified: boolean, type = "erasure") => (await db.insert(dsarRequests).values({
      tenantId: t!.id, type, regulation: "ccpa", subjectId: learner!.id, requesterId: parent!.id, requesterRole: "PARENT",
      onBehalfOfMinor: true, status: "assigned", identityVerified, verificationMethod: identityVerified ? "test" : null,
    } as any).returning())[0]!;
    const token = async (u: any) => `Bearer ${await signJWT({ sub: u.id, tenantId: t!.id, role: u.role, email: u.email, name: u.name } as any)}`;
    const decide = async (u: any, alertId: string, body: Record<string, unknown>) =>
      app.inject({ method: "POST", url: `/api/comms/safety-records/${alertId}/moderator-decision`, headers: { authorization: await token(u) }, payload: { tenantId: t!.id, ...body } });

    const distress = await alert("distress", "family");
    const unverified = await dsar(false);
    const verified = await dsar(true);
    const ungranted = await decide(admin, crypto.randomUUID(), { dsarRequestId: verified.id, decision: "keep" });
    assert.equal(ungranted.statusCode, 403, "a platform admin without an open grant is not a moderator");
    assert.equal(ungranted.json().code, "not_safety_moderator");
    const [grant] = await db.insert(platformSafetyModeratorGrants).values({ userId: admin!.id, grantedBy: granter!.id, reason: "test rota" } as any).returning();
    assert.equal((await decide(parent, distress.id, { dsarRequestId: verified.id, decision: "destroy" })).statusCode, 403);
    const noId = await decide(admin, distress.id, { dsarRequestId: unverified.id, decision: "destroy" });
    assert.equal(noId.statusCode, 409);
    assert.equal(noId.json().code, "parent_identity_not_verified");
    // A verified access request is not a request to erase: no destruction, no keep decision.
    const access = await dsar(true, "access");
    const notErasure = await decide(admin, distress.id, { dsarRequestId: access.id, decision: "destroy" });
    assert.equal(notErasure.statusCode, 409);
    assert.equal(notErasure.json().error, "not_erasure_request");
    assert.equal((await decide(admin, distress.id, { dsarRequestId: access.id, decision: "keep" })).json().error, "not_erasure_request");
    assert.equal((await decide(admin, distress.id, { dsarRequestId: unverified.id, decision: "keep" })).json().code, "parent_identity_not_verified");
    const kept = await decide(admin, distress.id, { dsarRequestId: verified.id, decision: "keep" });
    assert.equal(kept.json().status, "kept");
    const abuse = await alert("abuse_disclosure", "family");
    assert.equal((await decide(admin, abuse.id, { dsarRequestId: verified.id, decision: "destroy" })).json().error, "abuse_decision_required");
    const school = await alert("distress", "school");
    assert.equal((await decide(admin, school.id, { dsarRequestId: verified.id, decision: "destroy" })).json().error, "not_family_record");
    assert.equal((await decide(admin, school.id, { dsarRequestId: verified.id, decision: "keep" })).json().error, "not_family_record");
    const done = await decide(admin, distress.id, { dsarRequestId: verified.id, decision: "destroy" });
    assert.equal(done.statusCode, 200, done.body);
    assert.equal(done.json().status, "destroyed");
    assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, distress.id))).length, 0);
    const abuseDone = await decide(admin, abuse.id, { dsarRequestId: verified.id, decision: "destroy", abuseDisclosureDecision: true });
    assert.equal(abuseDone.json().status, "destroyed", abuseDone.body);
    await db.update(platformSafetyModeratorGrants).set({ revokedAt: new Date(), revokedBy: granter!.id } as any).where(eq(platformSafetyModeratorGrants.id, grant!.id));
    const afterRevoke = await decide(admin, distress.id, { dsarRequestId: verified.id, decision: "keep" });
    assert.equal(afterRevoke.statusCode, 403, "a grant revoked mid-session stops the same token");
  } finally {
    await app.close();
    await cleanupTenants(db, created);
    await closeDb(runtime);
    await closeDb(db);
  }
});
