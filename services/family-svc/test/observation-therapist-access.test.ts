/**
 * Therapist access to /api/family/observations (list + create).
 *
 * Regression lock for the shadow-authorization bug: observations.ts used to
 * carry a route-LOCAL verifyLearnerAccess that only knew about parents and
 * ACCEPTED caregivers — narrower than the canonical resolver in src/auth.ts
 * (which also covers ACCEPTED teacher/therapist links, access grants, and
 * district caseloads). The result: a therapist with a perfectly valid
 * ACCEPTED learner_therapists relationship was 403'd out of the notes
 * surface built on these routes (mobile TherapistNotes →
 * api.listObservations / api.createObservation). The routes now delegate to
 * the canonical helper; these tests pin the contract:
 *
 *   - a therapist WITH an ACCEPTED learner_therapists link can LIST and
 *     CREATE observations for that learner (and the created row persists,
 *     attributed to the therapist);
 *   - a therapist with NO relationship gets 403 on both, and a denied create
 *     writes NOTHING;
 *   - a REVOKED or DECLINED relationship is as good as none — 403 on both.
 *
 * Skipped without DATABASE_URL — same convention as therapist-scope.test.ts.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerObservationRoutes } = await import("../src/routes/observations.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerObservationRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

interface Fixture {
  tenantId: string;
  learnerId: string;
  /** ACCEPTED learner_therapists link. */
  acceptedTherapist: string;
  /** No relationship row at all. */
  strangerTherapist: string;
  /** Link exists but status = REVOKED. */
  revokedTherapist: string;
  /** Link exists but status = DECLINED. */
  declinedTherapist: string;
}

/**
 * One tenant, one learner, four therapists whose ONLY difference is the state
 * of their learner_therapists row — so any pass/deny difference below is
 * attributable to the relationship status alone.
 */
async function seed(db: any): Promise<Fixture> {
  const { tenants, users, learners, learnerTherapists, caregiverObservations } =
    await import("@aivo/db");
  const stamp = Date.now();

  const [tenant] = await db
    .insert(tenants)
    .values({ name: `obs-therapist-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();

  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
      .returning();
    return u as { id: string; email: string };
  };

  const parent = await mkUser("PARENT", "obs-parent");
  const learnerUser = await mkUser("LEARNER", "obs-learner");
  const accepted = await mkUser("THERAPIST", "obs-accepted");
  const stranger = await mkUser("THERAPIST", "obs-stranger");
  const revoked = await mkUser("THERAPIST", "obs-revoked");
  const declined = await mkUser("THERAPIST", "obs-declined");

  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Obs Learner" } as any)
    .returning();

  const linkTherapist = async (t: { id: string; email: string }, status: string) => {
    await db.insert(learnerTherapists).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      therapistEmail: t.email,
      therapistUserId: t.id,
      invitedBy: parent.id,
      status,
    } as any);
  };
  await linkTherapist(accepted, "ACCEPTED");
  await linkTherapist(revoked, "REVOKED");
  await linkTherapist(declined, "DECLINED");
  // stranger: intentionally NO row.

  // One parent-authored observation so the accepted therapist's LIST has a
  // row to actually return (proves the read, not just the status code).
  await db.insert(caregiverObservations).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    category: "General",
    notes: "Seeded parent note.",
    date: new Date(),
  } as any);

  return {
    tenantId: tenant.id,
    learnerId: learner.id,
    acceptedTherapist: accepted.id,
    strangerTherapist: stranger.id,
    revokedTherapist: revoked.id,
    declinedTherapist: declined.id,
  };
}

const therapistToken = (sub: string, tenantId: string) =>
  tokenFor({ sub, tenantId, role: "THERAPIST" });

test(
  "therapist with an ACCEPTED relationship can list + create observations",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await therapistToken(fx.acceptedTherapist, fx.tenantId);

      // LIST — 200 and the seeded note is visible.
      const list = await app.inject({
        method: "GET",
        url: `/api/family/observations?learnerId=${fx.learnerId}`,
        headers: { authorization: `Bearer ${tok}` },
      });
      assert.equal(list.statusCode, 200, list.body);
      const body = list.json() as { observations: Array<{ notes: string }> };
      assert.ok(
        body.observations.some((o) => o.notes === "Seeded parent note."),
        "accepted therapist must see the learner's observations",
      );

      // CREATE — 200 and the row persists, attributed to the therapist.
      const create = await app.inject({
        method: "POST",
        url: "/api/family/observations",
        headers: { authorization: `Bearer ${tok}` },
        payload: { learnerId: fx.learnerId, notes: "Worked on /r/ blends.", category: "Therapy" },
      });
      assert.equal(create.statusCode, 200, create.body);
      const created = create.json() as { id: string; submittedBy: string };
      assert.equal(created.submittedBy, fx.acceptedTherapist);

      const { caregiverObservations } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(caregiverObservations)
        .where(eq(caregiverObservations.id, created.id));
      assert.equal(rows.length, 1, "created observation must be persisted");
      assert.equal(rows[0].notes, "Worked on /r/ blends.");
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "therapist with NO relationship is denied (403) and a denied create writes nothing",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await therapistToken(fx.strangerTherapist, fx.tenantId);

      const list = await app.inject({
        method: "GET",
        url: `/api/family/observations?learnerId=${fx.learnerId}`,
        headers: { authorization: `Bearer ${tok}` },
      });
      assert.equal(list.statusCode, 403, list.body);

      const create = await app.inject({
        method: "POST",
        url: "/api/family/observations",
        headers: { authorization: `Bearer ${tok}` },
        payload: { learnerId: fx.learnerId, notes: "should not persist" },
      });
      assert.equal(create.statusCode, 403, create.body);

      // The denial must be BEFORE the insert — nothing written.
      const { caregiverObservations } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(caregiverObservations)
        .where(eq(caregiverObservations.learnerId, fx.learnerId));
      assert.equal(rows.length, 1, "only the seeded parent note may exist");
      assert.equal(rows[0].notes, "Seeded parent note.");
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "REVOKED and DECLINED relationships are as good as none — 403 on list and create",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const fx = await seed(db);
      // Only status: "ACCEPTED" grants access — a lapsed relationship must not
      // keep a back door open (the whole point of revocation).
      for (const sub of [fx.revokedTherapist, fx.declinedTherapist]) {
        const tok = await therapistToken(sub, fx.tenantId);

        const list = await app.inject({
          method: "GET",
          url: `/api/family/observations?learnerId=${fx.learnerId}`,
          headers: { authorization: `Bearer ${tok}` },
        });
        assert.equal(list.statusCode, 403, `list must 403 for ${sub}: ${list.body}`);

        const create = await app.inject({
          method: "POST",
          url: "/api/family/observations",
          headers: { authorization: `Bearer ${tok}` },
          payload: { learnerId: fx.learnerId, notes: "should not persist" },
        });
        assert.equal(create.statusCode, 403, `create must 403 for ${sub}: ${create.body}`);
      }

      const { caregiverObservations } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(caregiverObservations)
        .where(eq(caregiverObservations.learnerId, fx.learnerId));
      assert.equal(rows.length, 1, "denied creates must not have written rows");
    } finally {
      await app.close();
      await teardown();
    }
  },
);
