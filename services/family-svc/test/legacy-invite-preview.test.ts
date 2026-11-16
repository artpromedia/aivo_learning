/**
 * GET /api/family/collaboration/invite/:id, the read behind the legacy web
 * page /invite/[token] (the id is a learner_caregivers row id).
 *
 * It reported every invitation that was neither accepted nor declined as
 * "pending", and an expiry of 14 days from now whatever the row said. A
 * revoked or expired invitation therefore opened as a live one with an Accept
 * button.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerReportsRecsRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

const DAY = 86_400_000;

/** A family, a verified caregiver account, and a way to write one invitation row for it. */
async function setup(db: any) {
  const { tenants, users, learners, learnerCaregivers } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const [t] = await db.insert(tenants).values({ name: uniq("legacy-invite"), type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (role: string, name: string, emailVerified: boolean) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, name, role, email: `${uniq(name)}@test.local`, emailVerified } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "parent", true);
  const caregiver = await mkUser("CAREGIVER", "caregiver", true);
  const learnerUser = await mkUser("LEARNER", "kid", false);
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  const email = caregiver.email.toLowerCase();
  const token = await signJWT({ sub: caregiver.id, tenantId: t.id, role: "CAREGIVER", email }, "10m");
  const invitation = async (status: string, expiresAt: Date | null) => {
    const [row] = await db
      .insert(learnerCaregivers)
      .values({ tenantId: t.id, learnerId: learner.id, caregiverEmail: email, invitedBy: parent.id, status, expiresAt } as any)
      .returning();
    return row as { id: string };
  };
  return { learnerId: learner.id as string, caregiverId: caregiver.id, auth: { authorization: `Bearer ${token}` }, invitation };
}

function preview(app: any, auth: Record<string, string>, id: string) {
  return app.inject({ method: "GET", url: `/api/family/collaboration/invite/${id}`, headers: auth });
}

test("an invitation that is no longer open does not preview as pending", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const inAWeek = new Date(Date.now() + 7 * DAY);

  const cases: [stored: string, expiresAt: Date | null, shown: string][] = [
    ["REVOKED", inAWeek, "revoked"],
    ["CANCELLED", inAWeek, "revoked"],
    // The link's time has passed; nothing has swept the row yet.
    ["PENDING", new Date(Date.now() - DAY), "expired"],
    ["EXPIRED", new Date(Date.now() - DAY), "expired"],
    ["ACCEPTED", null, "accepted"],
    ["DECLINED", inAWeek, "declined"],
  ];
  for (const [stored, expiresAt, shown] of cases) {
    // A family per case. The six rows used to share one learner and one
    // address; the PENDING and the ACCEPTED one are two live seats for that
    // address, which the database refuses since migration 0414 (and which
    // staging and production never allowed).
    const fx = await setup(db);
    const row = await fx.invitation(stored, expiresAt);
    const res = await preview(app, fx.auth, row.id);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().status, shown, `a ${stored} invitation`);
  }
});

test("a pending invitation previews as pending, with the expiry the row holds", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fx = await setup(db);
  const inThreeDays = new Date(Date.now() + 3 * DAY);

  const row = await fx.invitation("PENDING", inThreeDays);
  const res = await preview(app, fx.auth, row.id);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.status, "pending");
  assert.equal(body.role, "caregiver");
  assert.equal(body.learnerId, fx.learnerId);
  assert.equal(new Date(body.expiresAt).getTime(), inThreeDays.getTime(), "not a made-up 14 days from now");

  // What the page sends when the signed-in invitee presses Accept: this
  // invitation, named by role and learner. It binds the row.
  const { learnerCaregivers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const accept = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/accept-invite",
    headers: fx.auth,
    payload: { role: body.role, learnerId: body.learnerId },
  });
  assert.equal(accept.json().count, 1, accept.body);
  const [after] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, row.id));
  assert.equal(after.status, "ACCEPTED");
  assert.equal(after.caregiverUserId, fx.caregiverId);
  assert.equal((await preview(app, fx.auth, row.id)).json().status, "accepted");
});

test("a legacy invitation with no stored expiry stays open and reports none", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fx = await setup(db);
  const row = await fx.invitation("PENDING", null);
  const res = await preview(app, fx.auth, row.id);
  assert.equal(res.json().status, "pending");
  assert.equal(res.json().expiresAt, "");
});
