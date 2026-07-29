/**
 * DB-backed integration tests for the PLATFORM curriculum source registry
 * (routes/platform-curriculum-sources.ts). They pin the workflow rules the
 * routes exist to enforce:
 *
 *   * verification is a DATED HUMAN decision — every status write stamps
 *     verified_at/verified_by from the authenticated operator and lands in
 *     the hash-chained admin audit log;
 *   * dispute/revoke require a written reason (400 without);
 *   * revoking a source with live assignments is refused (409) unless the
 *     operator explicitly ends them — and ending records ended_by/
 *     ended_reason per assignment;
 *   * licensing metadata is field-validated (unknown keys and malformed
 *     values are 400, never silently stored);
 *   * only PLATFORM_ADMIN can touch the registry (tenant admins 403).
 *
 * Skipped when DATABASE_URL is unset (CI integration only); the DB-free
 * registration/auth invariants run everywhere.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP_DB = !process.env.DATABASE_URL;
const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const today = () => new Date().toISOString().slice(0, 10);

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    tenants,
    users,
    curriculumSources,
    curriculumDocuments,
    curriculumVersions,
    curriculumAssignments,
    adminAuditLog,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerPlatformCurriculumSourceRoutes } = await import(
    "../src/routes/platform-curriculum-sources.js"
  );

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerPlatformCurriculumSourceRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `PCS Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkUser = async (role: string, suffix: string) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `pcs-${suffix}-${stamp}@aivo.test`,
        name: `PCS ${suffix}`,
        role,
        tenantId: role === "PLATFORM_ADMIN" ? null : tenant.id,
        passwordHash: HASH,
      } as any)
      .returning();
    const token = await signJWT({
      sub: u.id,
      role,
      email: u.email,
      ...(role === "PLATFORM_ADMIN" ? {} : { tenantId: tenant.id }),
    } as any);
    return {
      user: u,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    };
  };

  const platformAdmin = await mkUser("PLATFORM_ADMIN", "ops");
  const districtAdmin = await mkUser("DISTRICT_ADMIN", "district");

  /** A source with one document, one PUBLISHED version and one live assignment. */
  const mkSourceGraph = async (name: string) => {
    const [source] = await db
      .insert(curriculumSources)
      .values({
        tenantId: tenant.id,
        authorityType: "district",
        authorityName: name,
        sourceType: "official_publication",
        createdBy: platformAdmin.user.id,
      } as any)
      .returning();
    const [doc] = await db
      .insert(curriculumDocuments)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        storageKey: `curriculum/test/${source.id}`,
        originalFileName: "scope.pdf",
        mimeType: "application/pdf",
        sha256: "0".repeat(64),
        uploadedBy: platformAdmin.user.id,
      } as any)
      .returning();
    const [version] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        title: `${name} v1`,
        subject: "math",
        gradeLevel: "4",
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedBy: platformAdmin.user.id,
        createdBy: platformAdmin.user.id,
      } as any)
      .returning();
    const [assignment] = await db
      .insert(curriculumAssignments)
      .values({
        curriculumVersionId: version.id,
        tenantId: tenant.id,
        scopeType: "DISTRICT",
        scopeId: `nces-${stamp}`,
        subject: "math",
        effectiveFrom: today(),
        status: "active",
        assignedBy: platformAdmin.user.id,
      } as any)
      .returning();
    return { source, doc, version, assignment };
  };

  return {
    app,
    db,
    tenant,
    platformAdmin,
    districtAdmin,
    mkSourceGraph,
    tables: { curriculumSources, curriculumAssignments, adminAuditLog },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

// ---------------------------------------------------------------------------
// DB-free: registration + auth gating.
// ---------------------------------------------------------------------------

test("platform source registry routes are registered and reject unauthenticated requests", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerPlatformCurriculumSourceRoutes } = await import(
    "../src/routes/platform-curriculum-sources.js"
  );
  const app = Fastify();
  (app as any).db = {};
  await registerPlatformCurriculumSourceRoutes(app);
  await app.ready();
  try {
    const ZERO = "00000000-0000-0000-0000-000000000000";
    const routes: Array<[string, string]> = [
      ["GET", "/api/platform/curriculum-sources"],
      ["PATCH", `/api/platform/curriculum-sources/${ZERO}/verification`],
      ["PATCH", `/api/platform/curriculum-sources/${ZERO}/licensing`],
    ];
    for (const [method, url] of routes) {
      const res = await app.inject({
        method: method as any,
        url,
        headers: { "content-type": "application/json" },
        payload: method === "PATCH" ? "{}" : undefined,
      });
      assert.equal(res.statusCode, 401, `${method} ${url} must 401 without auth`);
    }
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// DB-backed workflow rules.
// ---------------------------------------------------------------------------

test(
  "verify records a dated human decision + audit row; tenant admins are 403",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, platformAdmin, districtAdmin, mkSourceGraph, tables } = ctx;
    try {
      const { source } = await mkSourceGraph(`Verify Source ${Date.now()}`);

      // Tenant-bound admin cannot touch the platform registry.
      const forbidden = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/verification`,
        headers: districtAdmin.headers,
        payload: { status: "verified" },
      });
      assert.equal(forbidden.statusCode, 403);

      const res = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/verification`,
        headers: platformAdmin.headers,
        payload: { status: "verified", note: "Licence agreement on file." },
      });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.source.verificationStatus, "verified");
      assert.equal(body.source.verifiedBy, platformAdmin.user.id);
      assert.ok(body.source.verifiedAt, "verification must be dated");

      // The decision is in the hash-chained audit log with actor + from/to.
      const { eq, and, desc } = await import("drizzle-orm");
      const audits = await db
        .select()
        .from(tables.adminAuditLog)
        .where(
          and(
            eq(tables.adminAuditLog.action, "platform.curriculum_source_verification"),
            eq(tables.adminAuditLog.resourceId, source.id),
          ),
        )
        .orderBy(desc(tables.adminAuditLog.createdAt));
      assert.ok(audits.length >= 1, "audit row must exist");
      assert.equal(audits[0].actorId, platformAdmin.user.id);
      assert.equal((audits[0].details as any).from, "unverified");
      assert.equal((audits[0].details as any).to, "verified");

      // List reflects the decision + the blast-radius counts.
      const list = await app.inject({
        method: "GET",
        url: "/api/platform/curriculum-sources?status=verified",
        headers: platformAdmin.headers,
      });
      assert.equal(list.statusCode, 200);
      const row = list.json().sources.find((s: any) => s.id === source.id);
      assert.ok(row, "verified source must appear in the filtered list");
      assert.equal(row.documents, 1);
      assert.equal(row.versions, 1);
      assert.equal(row.publishedVersions, 1);
      assert.equal(row.liveAssignments, 1);
      assert.equal(row.verifierEmail, platformAdmin.user.email);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "dispute requires a note; revoke refuses live assignments unless explicitly ended",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, platformAdmin, mkSourceGraph, tables } = ctx;
    try {
      const { source, assignment } = await mkSourceGraph(`Revoke Source ${Date.now()}`);

      // No note → 400 (the human reason is part of the decision).
      const noNote = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/verification`,
        headers: platformAdmin.headers,
        payload: { status: "disputed" },
      });
      assert.equal(noNote.statusCode, 400);
      assert.equal(noNote.json().error, "note_required");

      // Revoke with a live assignment and no acknowledgement → 409 + count.
      const blocked = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/verification`,
        headers: platformAdmin.headers,
        payload: { status: "revoked", note: "Licence terminated by rights holder." },
      });
      assert.equal(blocked.statusCode, 409);
      assert.equal(blocked.json().error, "active_assignments");
      assert.equal(blocked.json().liveAssignments, 1);

      // Same decision with endActiveAssignments → assignments ended with
      // actor + reason, source revoked.
      const revoked = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/verification`,
        headers: platformAdmin.headers,
        payload: {
          status: "revoked",
          note: "Licence terminated by rights holder.",
          endActiveAssignments: true,
        },
      });
      assert.equal(revoked.statusCode, 200);
      assert.equal(revoked.json().source.verificationStatus, "revoked");
      assert.equal(revoked.json().endedAssignments, 1);

      const { eq } = await import("drizzle-orm");
      const [endedRow] = await db
        .select()
        .from(tables.curriculumAssignments)
        .where(eq(tables.curriculumAssignments.id, assignment.id));
      assert.equal(endedRow.status, "ended");
      assert.equal(endedRow.endedBy, platformAdmin.user.id);
      assert.match(endedRow.endedReason ?? "", /^source_revoked: /);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "licensing metadata is field-validated and audited with before/after",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, platformAdmin, mkSourceGraph, tables } = ctx;
    try {
      const { source } = await mkSourceGraph(`Licensing Source ${Date.now()}`);

      // Unknown key → 400, nothing stored.
      const unknown = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/licensing`,
        headers: platformAdmin.headers,
        payload: { licensing: { rightsHolder: "Pearson", freeform: "nope" } },
      });
      assert.equal(unknown.statusCode, 400);
      assert.equal(unknown.json().error, "unknown_field");

      // Malformed URL → 400.
      const badUrl = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/licensing`,
        headers: platformAdmin.headers,
        payload: { licensing: { licenseUrl: "not-a-url" } },
      });
      assert.equal(badUrl.statusCode, 400);

      const ok = await app.inject({
        method: "PATCH",
        url: `/api/platform/curriculum-sources/${source.id}/licensing`,
        headers: platformAdmin.headers,
        payload: {
          licensing: {
            rightsHolder: "Example Publishing House",
            license: "District site licence 2026-27",
            licenseUrl: "https://example-publisher.test/licence/2026",
            attribution: "© Example Publishing House",
            expiresAt: "2027-07-31",
            notes: "Renewal owned by the district; verify before 2027-07-01.",
          },
        },
      });
      assert.equal(ok.statusCode, 200);
      assert.equal(ok.json().source.licensing.rightsHolder, "Example Publishing House");
      assert.equal(ok.json().source.licensing.expiresAt, "2027-07-31");

      const { eq, and, desc } = await import("drizzle-orm");
      const audits = await db
        .select()
        .from(tables.adminAuditLog)
        .where(
          and(
            eq(tables.adminAuditLog.action, "platform.curriculum_source_licensing"),
            eq(tables.adminAuditLog.resourceId, source.id),
          ),
        )
        .orderBy(desc(tables.adminAuditLog.createdAt));
      assert.ok(audits.length >= 1);
      assert.equal((audits[0].details as any).after.rightsHolder, "Example Publishing House");
      assert.deepEqual((audits[0].details as any).before, {});
    } finally {
      await teardown(app, db);
    }
  },
);
