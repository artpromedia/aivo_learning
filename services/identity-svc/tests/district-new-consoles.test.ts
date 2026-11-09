/**
 * DB-backed integration tests for the completion-standard consoles
 * (invitations, curriculum, provisioning). They prove real persistence,
 * tenant-scoping, cross-tenant isolation (404, not leak), and derived-status
 * correctness via Fastify.inject against a real Postgres.
 *
 * Skipped when DATABASE_URL is unset (CI integration only); the route-coverage
 * + registration tests cover the DB-free invariants everywhere.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP_DB = !process.env.DATABASE_URL;
const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    tenants,
    users,
    schools,
    learners,
    districtAdminInvites,
    seatPools,
    curriculumUploads,
    iepDocuments,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import(
    "../src/hooks/require-district-admin.js"
  );
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictInvitationRoutes } = await import(
    "../src/routes/district-invitations.js"
  );
  const { registerDistrictCurriculumRoutes } = await import(
    "../src/routes/district-curriculum.js"
  );
  const { registerDistrictProvisioningRoutes } = await import(
    "../src/routes/district-provisioning.js"
  );

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await registerDistrictCurriculumRoutes(app);
  await registerDistrictProvisioningRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.floor(performance.now())}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `NC Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [other] = await db
    .insert(tenants)
    .values({ name: `NC Other ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `nc-da-${stamp}@aivo.test`,
      name: "NC District Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash: HASH,
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };

  return {
    app,
    db,
    tenant,
    other,
    admin,
    auth,
    tables: { tenants, users, schools, learners, districtAdminInvites, seatPools, curriculumUploads, iepDocuments },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

// ---------------- Invitations ----------------

test(
  "invitations: unified list is tenant-scoped with correct derived status + counts",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, other, admin, auth, tables } = await bootstrap();
    try {
      const future = new Date(Date.now() + 72 * 3600 * 1000);
      // tenant: one pending admin invite + one accepted teacher invite
      const [pending] = await db
        .insert(tables.districtAdminInvites)
        .values({
          tenantId: tenant.id,
          email: "pending@aivo.test",
          name: "Pending Admin",
          role: "SCHOOL_ADMIN",
          invitedBy: admin.id,
          tokenHash: "hash-pending",
          expiresAt: future,
        } as any)
        .returning();
      await db.insert(tables.districtAdminInvites).values({
        tenantId: tenant.id,
        email: "accepted@aivo.test",
        name: "Accepted Teacher",
        role: "TEACHER",
        invitedBy: admin.id,
        tokenHash: "hash-accepted",
        expiresAt: future,
        acceptedAt: new Date(),
      } as any);
      // other tenant: must NOT appear
      const [foreign] = await db
        .insert(tables.districtAdminInvites)
        .values({
          tenantId: other.id,
          email: "foreign@aivo.test",
          name: "Foreign",
          role: "TEACHER",
          invitedBy: admin.id,
          tokenHash: "hash-foreign",
          expiresAt: future,
        } as any)
        .returning();

      const res = await app.inject({ method: "GET", url: "/api/district/invitations", headers: auth });
      assert.equal(res.statusCode, 200, res.body);
      const body = JSON.parse(res.body);
      const emails = body.invitations.map((i: any) => i.email).sort();
      assert.deepEqual(emails, ["accepted@aivo.test", "pending@aivo.test"]);
      assert.equal(body.counts.pending, 1);
      assert.equal(body.counts.accepted, 1);

      // status filter
      const pendingRes = await app.inject({
        method: "GET",
        url: "/api/district/invitations?status=pending",
        headers: auth,
      });
      const pendingBody = JSON.parse(pendingRes.body);
      assert.equal(pendingBody.invitations.length, 1);
      assert.equal(pendingBody.invitations[0].email, "pending@aivo.test");

      // revoke persists
      const revoke = await app.inject({
        method: "POST",
        url: `/api/district/invitations/${pending.id}/revoke`,
        headers: auth,
        payload: "{}",
      });
      assert.equal(revoke.statusCode, 200, revoke.body);
      const after = JSON.parse(
        (await app.inject({ method: "GET", url: "/api/district/invitations?status=revoked", headers: auth })).body,
      );
      assert.ok(after.invitations.some((i: any) => i.id === pending.id));

      // cross-tenant revoke → 404 (no leak)
      const foreignRevoke = await app.inject({
        method: "POST",
        url: `/api/district/invitations/${foreign.id}/revoke`,
        headers: auth,
        payload: "{}",
      });
      assert.equal(foreignRevoke.statusCode, 404);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------- Curriculum ----------------

test(
  "curriculum: real mapped/unmapped counts + policy edit persists to tenant settings",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, other, admin, auth, tables } = await bootstrap();
    try {
      const mkUser = async (suffix: string) => {
        const [u] = await db
          .insert(tables.users)
          .values({
            email: `nc-l-${suffix}-${Date.now()}@aivo.test`,
            name: `L ${suffix}`,
            role: "LEARNER",
            tenantId: tenant.id,
            passwordHash: HASH,
          } as any)
          .returning();
        return u;
      };
      const u1 = await mkUser("a");
      const u2 = await mkUser("b");
      // mapped learner
      await db.insert(tables.learners).values({
        tenantId: tenant.id,
        userId: u1.id,
        parentId: admin.id,
        name: "Mapped Learner",
        curriculumFramework: "Common Core State Standards",
        curriculumSource: "nces_zip_district",
      } as any);
      // unmapped learner
      await db.insert(tables.learners).values({
        tenantId: tenant.id,
        userId: u2.id,
        parentId: admin.id,
        name: "Unmapped Learner",
        curriculumFramework: null,
      } as any);
      // foreign-tenant learner must not count
      const [uf] = await db
        .insert(tables.users)
        .values({
          email: `nc-lf-${Date.now()}@aivo.test`,
          name: "LF",
          role: "LEARNER",
          tenantId: other.id,
          passwordHash: HASH,
        } as any)
        .returning();
      await db.insert(tables.learners).values({
        tenantId: other.id,
        userId: uf.id,
        parentId: admin.id,
        name: "Foreign Learner",
        curriculumFramework: "TEKS",
      } as any);

      const res = await app.inject({ method: "GET", url: "/api/district/curriculum", headers: auth });
      assert.equal(res.statusCode, 200, res.body);
      const body = JSON.parse(res.body);
      assert.equal(body.summary.totalLearners, 2, "only this tenant's learners");
      assert.equal(body.summary.mapped, 1);
      assert.equal(body.summary.unmapped, 1);
      assert.equal(body.policy.source, "platform_default");

      // unmapped list
      const unmapped = JSON.parse(
        (await app.inject({ method: "GET", url: "/api/district/curriculum/unmapped", headers: auth })).body,
      );
      assert.equal(unmapped.total, 1);
      assert.equal(unmapped.learners[0].name, "Unmapped Learner");

      // policy edit persists + is read back as configured
      const put = await app.inject({
        method: "PUT",
        url: "/api/district/curriculum/policy",
        headers: auth,
        payload: JSON.stringify({ mode: "district_default", allowSchoolOverrides: false }),
      });
      assert.equal(put.statusCode, 200, put.body);
      const after = JSON.parse(
        (await app.inject({ method: "GET", url: "/api/district/curriculum", headers: auth })).body,
      );
      assert.equal(after.policy.source, "configured");
      assert.equal(after.policy.mode, "district_default");
      assert.equal(after.policy.allowSchoolOverrides, false);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------- Provisioning ----------------

test(
  "provisioning: batch record persists rows + derived status, tenant-scoped, cross-tenant 404",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, other, admin, auth, tables } = await bootstrap();
    try {
      // seat pool → summary reads real state
      await db.insert(tables.seatPools).values({
        tenantId: tenant.id,
        planId: "enterprise",
        total: 100,
        allocated: 40,
        used: 40,
        hardCap: 100,
      } as any);

      const summary = JSON.parse(
        (await app.inject({ method: "GET", url: "/api/district/provisioning/summary", headers: auth })).body,
      );
      assert.equal(summary.seats.source, "seat_pool");
      assert.equal(summary.seats.total, 100);
      assert.equal(summary.seats.used, 40);
      assert.equal(summary.seats.remaining, 60);

      // Two schools genuinely persist; the caller reports both as created plus
      // one row error. Reconciliation must count exactly the two persisted
      // schools as successes (NOT the caller's claimed numbers).
      const [s1] = await db
        .insert(tables.schools)
        .values({ tenantId: tenant.id, name: "School A" } as any)
        .returning();
      const [s2] = await db
        .insert(tables.schools)
        .values({ tenantId: tenant.id, name: "School B" } as any)
        .returning();

      // record a partial batch with a row error — inflated client counts must
      // be IGNORED in favour of the server-reconciled figures.
      const rec = await app.inject({
        method: "POST",
        url: "/api/district/provisioning/batches",
        headers: auth,
        payload: JSON.stringify({
          type: "schools_import",
          totalRows: 999, // lie: ignored
          successRows: 999, // lie: ignored
          errorRows: 999, // lie: ignored
          seatBlocked: 999, // lie: ignored
          createdIds: [s1.id, s2.id],
          rows: [{ rowNumber: 2, field: "name", level: "error", code: "REQUIRED", message: "name is required" }],
        }),
      });
      assert.equal(rec.statusCode, 200, rec.body);
      const recBody = JSON.parse(rec.body);
      assert.equal(recBody.status, "partial");
      assert.equal(recBody.successRows, 2, "success = persisted schools, not client claim");
      assert.equal(recBody.errorRows, 1, "error rows derived from persisted row detail");
      assert.equal(recBody.totalRows, 3, "2 persisted + 1 error");
      assert.equal(recBody.seatBlocked, 0);
      const batchId = recBody.batchId;

      // list is tenant-scoped
      const list = JSON.parse(
        (await app.inject({ method: "GET", url: "/api/district/provisioning/batches", headers: auth })).body,
      );
      assert.equal(list.total, 1);
      assert.equal(list.batches[0].id, batchId);
      assert.equal(list.batches[0].errorRows, 1);
      assert.equal(list.batches[0].successRows, 2);

      // detail returns the persisted row error
      const detail = JSON.parse(
        (await app.inject({ method: "GET", url: `/api/district/provisioning/batches/${batchId}`, headers: auth })).body,
      );
      assert.equal(detail.rows.length, 1);
      assert.equal(detail.rows[0].code, "REQUIRED");
      assert.equal(detail.rows[0].rowNumber, 2);

      // an invalid type is rejected
      const bad = await app.inject({
        method: "POST",
        url: "/api/district/provisioning/batches",
        headers: auth,
        payload: JSON.stringify({ type: "nonsense", totalRows: 1, successRows: 1, errorRows: 0 }),
      });
      assert.equal(bad.statusCode, 400);

      // cross-tenant batch detail → 404. Sign an admin for the OTHER tenant and
      // confirm it cannot read this tenant's batch.
      const { signJWT } = await import("@aivo/security");
      const [otherAdmin] = await db
        .insert(tables.users)
        .values({
          email: `nc-oda-${Date.now()}@aivo.test`,
          name: "Other DA",
          role: "DISTRICT_ADMIN",
          tenantId: other.id,
          passwordHash: HASH,
        } as any)
        .returning();
      const otherToken = await signJWT({
        sub: otherAdmin.id,
        role: "DISTRICT_ADMIN",
        email: otherAdmin.email,
        tenantId: other.id,
      } as any);
      const crossRes = await app.inject({
        method: "GET",
        url: `/api/district/provisioning/batches/${batchId}`,
        headers: { authorization: `Bearer ${otherToken}` },
      });
      assert.equal(crossRes.statusCode, 404, "must not leak another tenant's batch");

      void admin;
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "provisioning: reconciliation rejects fabricated / cross-tenant ids as seat-blocked, not successes",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, other, admin, auth, tables } = await bootstrap();
    try {
      // Two learners genuinely persisted for THIS tenant.
      const mkLearner = async (n: string) => {
        const [u] = await db
          .insert(tables.users)
          .values({
            email: `nc-rec-${n}-${Date.now()}-${Math.random()}@aivo.test`,
            name: `Rec ${n}`,
            role: "LEARNER",
            tenantId: tenant.id,
            passwordHash: HASH,
          } as any)
          .returning();
        const [l] = await db
          .insert(tables.learners)
          .values({ tenantId: tenant.id, userId: u.id, parentId: admin.id, name: `Rec ${n}` } as any)
          .returning();
        return l.id as string;
      };
      const realA = await mkLearner("A");
      const realB = await mkLearner("B");

      // A learner that belongs to ANOTHER tenant — must NOT count as a success
      // for this tenant even though the id is a real, persisted row.
      const [otherU] = await db
        .insert(tables.users)
        .values({
          email: `nc-rec-other-${Date.now()}@aivo.test`,
          name: "Rec Other",
          role: "LEARNER",
          tenantId: other.id,
          passwordHash: HASH,
        } as any)
        .returning();
      const [otherLearner] = await db
        .insert(tables.learners)
        .values({ tenantId: other.id, userId: otherU.id, parentId: admin.id, name: "Rec Other" } as any)
        .returning();

      const fabricated = "00000000-0000-4000-8000-000000000000"; // valid UUID, no row

      const rec = await app.inject({
        method: "POST",
        url: "/api/district/provisioning/batches",
        headers: auth,
        payload: JSON.stringify({
          type: "learners_provision",
          // The caller CLAIMS 5 successes; only 2 truly persist for this tenant.
          totalRows: 5,
          successRows: 5,
          errorRows: 0,
          seatBlocked: 0,
          createdIds: [realA, realB, otherLearner.id, fabricated, "not-a-uuid"],
        }),
      });
      assert.equal(rec.statusCode, 200, rec.body);
      const body = JSON.parse(rec.body);
      // Only the 2 real, same-tenant learners are successes.
      assert.equal(body.successRows, 2, "cross-tenant + fabricated ids are not successes");
      // The valid-but-unknown ids the caller claimed (other-tenant learner +
      // fabricated uuid) → not persisted for this tenant → seat-blocked.
      assert.equal(body.seatBlocked, 2, "claimed-but-absent ids are seat-blocked");
      assert.equal(body.errorRows, 0);
      assert.equal(body.totalRows, 4, "2 success + 2 not-persisted");
      assert.equal(body.status, "partial", "some claimed rows did not persist");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "provisioning: no createdIds → nothing verified, recorded as zero successes (no trust of client counts)",
  { skip: SKIP_DB },
  async () => {
    const { app, db, auth } = await bootstrap();
    try {
      const rec = await app.inject({
        method: "POST",
        url: "/api/district/provisioning/batches",
        headers: auth,
        payload: JSON.stringify({
          type: "learners_provision",
          totalRows: 10,
          successRows: 10, // lie with no proof
          errorRows: 0,
        }),
      });
      assert.equal(rec.statusCode, 200, rec.body);
      const body = JSON.parse(rec.body);
      assert.equal(body.successRows, 0, "unverified claims are never trusted");
      assert.equal(body.totalRows, 0);
      assert.equal(body.seatBlocked, 0);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------- Usage metering (real counts, no hardcoded 0) ----------------

test(
  "usage: AI calls / tutor sessions are real monthly counts and storage is real stored-content size",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, admin, auth, tables } = await bootstrap();
    try {
      // A learner + real stored content the storage figure must reflect.
      const [lu] = await db
        .insert(tables.users)
        .values({
          email: `nc-usg-l-${Date.now()}@aivo.test`,
          name: "Usage Learner",
          role: "LEARNER",
          tenantId: tenant.id,
          passwordHash: HASH,
        } as any)
        .returning();
      const [learner] = await db
        .insert(tables.learners)
        .values({ tenantId: tenant.id, userId: lu.id, parentId: admin.id, name: "Usage Learner" } as any)
        .returning();
      // ~2 MB of curriculum text + ~0.5 MB of IEP parsed data → ~2.4 MB.
      await db.insert(tables.curriculumUploads).values({
        tenantId: tenant.id,
        learnerId: learner.id,
        uploadedBy: admin.id,
        uploaderRole: "DISTRICT_ADMIN",
        subject: "math",
        sourceType: "text",
        rawText: "x".repeat(2_000_000),
      } as any);
      await db.insert(tables.iepDocuments).values({
        learnerId: learner.id,
        fileName: "iep.pdf",
        fileUrl: "https://example.test/iep.pdf",
        parsedData: { note: "y".repeat(500_000) },
      } as any);

      const res = await app.inject({ method: "GET", url: "/api/district/usage", headers: auth });
      assert.equal(res.statusCode, 200, res.body);
      const body = JSON.parse(res.body);

      // Real (not fabricated) numeric metrics.
      assert.equal(typeof body.aiCalls.used, "number");
      assert.equal(typeof body.tutorSessions.used, "number");
      assert.equal(body.aiCalls.used, 0, "no token_usage seeded this month → real 0");
      assert.equal(body.tutorSessions.used, 0, "no tutor_sessions seeded this month → real 0");

      // Storage reflects the ~2.5 MB of real stored content (not 0, not fake).
      assert.ok(
        body.storage.usedMb >= 2 && body.storage.usedMb <= 4,
        `expected ~2.4 MB stored, got ${body.storage.usedMb}`,
      );
      // Real learner count too.
      assert.ok(body.learners.used >= 1);
    } finally {
      await teardown(app, db);
    }
  },
);
