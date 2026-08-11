/**
 * Global Curriculum Authority Synchronization — end-to-end lifecycle proof
 * against the REAL routes + REAL Postgres + a TLS fixture authority server
 * (DB-backed; skips when DATABASE_URL is unset, same as the other
 * identity-svc integration suites).
 *
 * The chain proven here:
 *   official source fixture (synthetic NERDC-shaped PDF, labeled) →
 *   connector created via the platform API → run-now → engine executes →
 *   immutable artifact → NEEDS_REVIEW draft + pending semantic diff →
 *   human review CANNOT be bypassed (approve refuses before diff
 *   acceptance; NEEDS_REVIEW cannot publish; permission-narrowed operator
 *   refused) → diff accepted → approved → published by a SECOND operator
 *   (two-person rule) → CURRICULUM_VERSION_PUBLISHED audit event →
 *   effective-dated assignment satisfies the resolver truth condition
 *   (assignment active × version PUBLISHED — exactly what brain-svc's
 *   select_active_assignment enforces) → lesson provenance pinned to the
 *   EXACT published version survives supersede/rollback untouched →
 *   upstream change → NEW draft with a real semantic diff → rollback →
 *   source revocation pauses the connector and ends assignments.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const SKIP_DB = !process.env.DATABASE_URL;

const FIXTURES = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/curriculum-sync/fixtures",
);

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    users,
    learners,
    tenants,
    auditEvents,
    curriculumAssignments,
    curriculumSourceConnectors,
    curriculumSourceSyncRuns,
    curriculumVersions,
    lessonSessions,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerPlatformCurriculumSourceRoutes } = await import(
    "../src/routes/platform-curriculum-sources.js"
  );
  const { registerPlatformCurriculumSyncRoutes } = await import(
    "../src/routes/platform-curriculum-sync.js"
  );
  const { claimDueRun, executeRun, InMemoryArtifactStorage } = await import(
    "@aivo/curriculum-sync"
  );
  const { NG_NERDC_DESCRIPTOR } = await import("@aivo/curriculum-source-contract/fixtures");
  const { eq, and, desc } = await import("drizzle-orm");

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerPlatformCurriculumSourceRoutes(app);
  await registerPlatformCurriculumSyncRoutes(app);
  await app.ready();

  return {
    app,
    db,
    signJWT,
    tables: {
      users,
      learners,
      tenants,
      auditEvents,
      curriculumAssignments,
      curriculumSourceConnectors,
      curriculumSourceSyncRuns,
      curriculumVersions,
      lessonSessions,
    },
    engine: { claimDueRun, executeRun, InMemoryArtifactStorage },
    NG_NERDC_DESCRIPTOR,
    dsl: { eq, and, desc },
  };
}

test("global curriculum sync — end-to-end human-gated lifecycle", { skip: SKIP_DB }, async (t) => {
  const ctx = await bootstrap();
  const { app, db, signJWT, tables, engine, NG_NERDC_DESCRIPTOR, dsl } = ctx;
  const { eq, and, desc } = dsl;

  // ---- fixture authority server (TLS, real cert for 127.0.0.1) -----------
  const certDir = mkdtempSync(path.join(tmpdir(), "sync-e2e-tls-"));
  execFileSync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes",
    "-keyout", path.join(certDir, "key.pem"),
    "-out", path.join(certDir, "cert.pem"),
    "-days", "2", "-subj", "/CN=127.0.0.1",
    "-addext", "subjectAltName=IP:127.0.0.1",
  ]);
  const fixtureCa = readFileSync(path.join(certDir, "cert.pem"), "utf8");
  const pdfV1 = readFileSync(path.join(FIXTURES, "ng/SYNTHETIC-mathematics-primary-3.pdf"));
  const pdfV2 = readFileSync(path.join(FIXTURES, "ng/SYNTHETIC-mathematics-primary-3-v2.pdf"));
  const serverState = { body: pdfV1 as Buffer };
  const server = https.createServer(
    {
      key: readFileSync(path.join(certDir, "key.pem")),
      cert: readFileSync(path.join(certDir, "cert.pem")),
    },
    (_req, res) => {
      res.writeHead(200, { "content-type": "application/pdf" }).end(serverState.body);
    },
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;

  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await app.close();
  });

  // ---- operators -----------------------------------------------------------
  const HASH =
    "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const mkUser = async (label: string) => {
    const [u] = await db
      .insert(tables.users)
      .values({
        email: `${label}-${crypto.randomUUID().slice(0, 8)}@test.aivo`,
        passwordHash: HASH,
        name: label,
        role: "PLATFORM_ADMIN",
      } as any)
      .returning({ id: tables.users.id, email: tables.users.email });
    return u!;
  };
  const opA = await mkUser("sync-reviewer");
  const opB = await mkUser("sync-publisher");
  const tokenA = await signJWT({ sub: opA.id, role: "PLATFORM_ADMIN", email: opA.email });
  const tokenB = await signJWT({ sub: opB.id, role: "PLATFORM_ADMIN", email: opB.email });
  // A delegated operator whose EXPLICIT permission set lacks content:manage.
  const narrowToken = await signJWT({
    sub: opA.id,
    role: "PLATFORM_ADMIN",
    email: opA.email,
    permissions: ["platform:read"],
  } as any);
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  // ---- descriptor bound to the fixture server ------------------------------
  const descriptor = structuredClone(NG_NERDC_DESCRIPTOR);
  descriptor.sourceUrl = `https://127.0.0.1:${port}/`;
  descriptor.sourceHostAllowlist = [`127.0.0.1:${port}`, "127.0.0.1"];
  descriptor.verification = { state: "unverified" };
  descriptor.pause = { paused: false };
  descriptor.license = {
    licenseIdentifier: "proprietary-agreement",
    rightsHolder: "NERDC (test)",
    attribution: "© NERDC. Licensed to AIVO for instructional use (test).",
    instructionalUseAllowed: true,
    redistributionAllowed: false,
    modelTrainingUseAllowed: false,
    commercialUseAllowed: true,
    agreementReference: "E2E-AGREEMENT",
    licenseEffectiveFrom: "2026-01-01",
  };
  descriptor.pinnedPublications = [
    {
      partKey: "mathematics-primary-3",
      url: `https://127.0.0.1:${port}/mathematics-primary-3.pdf`,
      mediaType: "application/pdf",
    },
  ];

  await t.test("descriptor validation refuses junk", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/platform/curriculum-sync/connectors",
      headers: auth(tokenA),
      payload: { descriptor: { ...descriptor, sourceHostAllowlist: [] } },
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().error, "descriptor_invalid");
  });

  let connectorId = "";
  let alignmentSourceId = "";
  await t.test("connector creation (audited, unverified by construction)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/platform/curriculum-sync/connectors",
      headers: auth(tokenA),
      payload: { descriptor },
    });
    assert.equal(res.statusCode, 201, res.body);
    connectorId = res.json().connector.id;
    alignmentSourceId = res.json().connector.alignmentSourceId;
    // Duplicate refuses.
    const dup = await app.inject({
      method: "POST",
      url: "/api/platform/curriculum-sync/connectors",
      headers: auth(tokenA),
      payload: { descriptor },
    });
    assert.equal(dup.statusCode, 409);
  });

  const storage = new engine.InMemoryArtifactStorage();
  const engineDeps = {
    db,
    storage,
    workerId: "e2e-worker",
    fetchTestOverrides: { allowPrivateAddresses: true, trustedCa: fixtureCa },
    pausedJurisdictions: () => [] as string[],
  };
  const drainOnce = async () => {
    const claimed = await engine.claimDueRun(engineDeps as any);
    assert.ok(claimed, "expected a claimable run");
    return engine.executeRun(engineDeps as any, claimed as any);
  };

  await t.test("an unverified source runs BLOCKED — automation cannot verify", async () => {
    const run = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/connectors/${connectorId}/run-now`,
      headers: auth(tokenA),
    });
    assert.equal(run.statusCode, 202, run.body);
    const outcome = await drainOnce();
    assert.equal(outcome.status, "blocked");
    assert.ok(outcome.blockers!.some((b: any) => b.code === "source_not_verified"));
  });

  await t.test("a HUMAN verifies the source on the existing surface", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/platform/curriculum-sources/${alignmentSourceId}/verification`,
      headers: auth(tokenA),
      payload: { status: "verified" },
    });
    assert.equal(res.statusCode, 200, res.body);
  });

  let draftV1 = "";
  let diffV1 = "";
  await t.test("sync run: immutable artifact → NEEDS_REVIEW draft → pending diff", async () => {
    const run = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/connectors/${connectorId}/run-now`,
      headers: auth(tokenA),
    });
    assert.equal(run.statusCode, 202);
    const outcome = await drainOnce();
    assert.equal(outcome.status, "succeeded");
    draftV1 = outcome.draftVersionIds![0]!;
    diffV1 = outcome.diffIds![0]!;
    const [draft] = await db
      .select()
      .from(tables.curriculumVersions)
      .where(eq(tables.curriculumVersions.id, draftV1));
    assert.equal(draft!.status, "NEEDS_REVIEW");
    assert.equal(draft!.tenantId, null);
  });

  await t.test("approval refuses while the semantic diff is unreviewed", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV1}/approve`,
      headers: auth(tokenA),
    });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().error, "diff_not_accepted");
  });

  await t.test("a NEEDS_REVIEW draft cannot be published at all", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV1}/publish`,
      headers: auth(tokenA),
    });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "not_approved");
  });

  await t.test("a permission-narrowed operator cannot review, approve or publish", async () => {
    for (const url of [
      `/api/platform/curriculum-sync/diffs/${diffV1}/review`,
      `/api/platform/curriculum-sync/versions/${draftV1}/approve`,
      `/api/platform/curriculum-sync/versions/${draftV1}/publish`,
    ]) {
      const res = await app.inject({
        method: "POST",
        url,
        headers: auth(narrowToken),
        payload: { decision: "accepted" },
      });
      assert.equal(res.statusCode, 403, url);
    }
  });

  await t.test("human review chain: diff accepted → approved → two-person publish", async () => {
    const review = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/diffs/${diffV1}/review`,
      headers: auth(tokenA),
      payload: { decision: "accepted", note: "First NERDC math sync looks right." },
    });
    assert.equal(review.statusCode, 200, review.body);

    const approve = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV1}/approve`,
      headers: auth(tokenA),
    });
    assert.equal(approve.statusCode, 200, approve.body);

    // Approver self-publishing without acknowledgement is refused.
    const selfPublish = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV1}/publish`,
      headers: auth(tokenA),
    });
    assert.equal(selfPublish.statusCode, 409);
    assert.equal(selfPublish.json().code, "second_approval_required");

    // A SECOND operator publishes.
    const publish = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV1}/publish`,
      headers: auth(tokenB),
      payload: { effectiveFrom: "2026-08-11" },
    });
    assert.equal(publish.statusCode, 200, publish.body);

    const [published] = await db
      .select()
      .from(tables.curriculumVersions)
      .where(eq(tables.curriculumVersions.id, draftV1));
    assert.equal(published!.status, "PUBLISHED");
    assert.equal(published!.publishedBy, opB.id);

    // The shared publication event exists in the durable audit channel.
    const events = await db
      .select()
      .from(tables.auditEvents)
      .where(eq(tables.auditEvents.resourceId, draftV1));
    assert.ok(
      events.some((e: any) => e.eventType === "CURRICULUM_VERSION_PUBLISHED"),
      "CURRICULUM_VERSION_PUBLISHED audit event missing",
    );
  });

  let tenantId = "";
  let assignmentId = "";
  let lessonSessionId = "";
  await t.test("assignment + lesson provenance pin the exact published version", async () => {
    const [tenant] = await db
      .insert(tables.tenants)
      .values({ name: `Sync E2E District ${crypto.randomUUID().slice(0, 6)}`, type: "B2B_DISTRICT" } as any)
      .returning({ id: tables.tenants.id });
    tenantId = tenant!.id;
    const [assignment] = await db
      .insert(tables.curriculumAssignments)
      .values({
        curriculumVersionId: draftV1,
        tenantId,
        scopeType: "DISTRICT",
        scopeId: "e2e-district-1",
        subject: "math",
        effectiveFrom: "2026-08-11",
        status: "active",
        assignedBy: opB.id,
        reason: "e2e_platform_publish",
      })
      .returning({ id: tables.curriculumAssignments.id });
    assignmentId = assignment!.id;

    // The resolver truth condition (brain-svc select_active_assignment):
    // assignment active × version PUBLISHED — both hold.
    const [row] = await db
      .select({
        assignmentStatus: tables.curriculumAssignments.status,
        versionStatus: tables.curriculumVersions.status,
      })
      .from(tables.curriculumAssignments)
      .innerJoin(
        tables.curriculumVersions,
        eq(tables.curriculumAssignments.curriculumVersionId, tables.curriculumVersions.id),
      )
      .where(eq(tables.curriculumAssignments.id, assignmentId));
    assert.deepEqual(row, { assignmentStatus: "active", versionStatus: "PUBLISHED" });

    const [learner] = await db
      .insert(tables.learners)
      .values({
        tenantId,
        userId: opA.id,
        parentId: opA.id,
        name: "E2E Learner",
        gradeLevel: "3",
      } as any)
      .returning({ id: tables.learners.id });
    const [lesson] = await db
      .insert(tables.lessonSessions)
      .values({
        tenantId,
        learnerId: learner!.id,
        tutorSku: "math-tutor",
        subject: "math",
        status: "COMPLETED",
        curriculumSource: "district_curriculum",
        curriculumVersionId: draftV1,
        curriculumObjectiveIds: [],
      } as any)
      .returning({ id: tables.lessonSessions.id });
    lessonSessionId = lesson!.id;
  });

  let draftV2 = "";
  await t.test("upstream change → NEW draft + real semantic diff (old version untouched)", async () => {
    serverState.body = pdfV2;
    const run = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/connectors/${connectorId}/run-now`,
      headers: auth(tokenA),
    });
    assert.equal(run.statusCode, 202);
    const outcome = await drainOnce();
    assert.equal(outcome.status, "succeeded");
    draftV2 = outcome.draftVersionIds![0]!;
    assert.notEqual(draftV2, draftV1);

    const diffRes = await app.inject({
      method: "GET",
      url: `/api/platform/curriculum-sync/diffs/${outcome.diffIds![0]}`,
      headers: auth(tokenA),
    });
    const diff = diffRes.json().diff;
    assert.equal(diff.changeCounts.objectivesAdded, 1);
    assert.equal(diff.changeCounts.statementsChanged, 1);
    assert.equal(diff.previousVersionId, draftV1);
    // Impact is aggregate counts only — never learner ids.
    assert.equal(diff.impactCounts.activeAssignments, 1);
    assert.equal(diff.impactCounts.districts, 1);
    assert.ok(!("learnerIds" in diff.impactCounts));
  });

  await t.test("publish v2 supersedes v1; rollback restores v1; history immutable", async () => {
    await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/diffs/${(
        await db
          .select()
          .from((await import("@aivo/db")).curriculumSourceDiffs)
          .where(eq((await import("@aivo/db")).curriculumSourceDiffs.candidateVersionId, draftV2))
      )[0]!.id}/review`,
      headers: auth(tokenA),
      payload: { decision: "accepted", note: "v2 ok" },
    });
    const approve = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV2}/approve`,
      headers: auth(tokenA),
    });
    assert.equal(approve.statusCode, 200);
    const publish = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV2}/publish`,
      headers: auth(tokenB),
      payload: { effectiveFrom: "2026-08-12" },
    });
    assert.equal(publish.statusCode, 200, publish.body);
    assert.deepEqual(publish.json().supersededVersionIds, [draftV1]);

    const [v1AfterSupersede] = await db
      .select()
      .from(tables.curriculumVersions)
      .where(eq(tables.curriculumVersions.id, draftV1));
    assert.equal(v1AfterSupersede!.status, "SUPERSEDED");

    // Historical lesson provenance still points at the EXACT version row.
    const [lesson] = await db
      .select({ curriculumVersionId: tables.lessonSessions.curriculumVersionId })
      .from(tables.lessonSessions)
      .where(eq(tables.lessonSessions.id, lessonSessionId));
    assert.equal(lesson!.curriculumVersionId, draftV1);

    // Rollback to v1 (dated human decision with a reason).
    const rollback = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/versions/${draftV2}/rollback`,
      headers: auth(tokenB),
      payload: { toVersionId: draftV1, reason: "v2 upstream text regression" },
    });
    assert.equal(rollback.statusCode, 200, rollback.body);
    const [v1Restored] = await db
      .select()
      .from(tables.curriculumVersions)
      .where(eq(tables.curriculumVersions.id, draftV1));
    assert.equal(v1Restored!.status, "PUBLISHED");
    const [v2After] = await db
      .select()
      .from(tables.curriculumVersions)
      .where(eq(tables.curriculumVersions.id, draftV2));
    assert.equal(v2After!.status, "SUPERSEDED");
  });

  await t.test("source revocation pauses the connector and ends assignments — never silently", async () => {
    // Without endActiveAssignments the revocation REFUSES (409).
    const refused = await app.inject({
      method: "PATCH",
      url: `/api/platform/curriculum-sources/${alignmentSourceId}/verification`,
      headers: auth(tokenA),
      payload: { status: "revoked", note: "e2e revocation" },
    });
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.json().error, "active_assignments");

    const revoked = await app.inject({
      method: "PATCH",
      url: `/api/platform/curriculum-sources/${alignmentSourceId}/verification`,
      headers: auth(tokenA),
      payload: { status: "revoked", note: "e2e revocation", endActiveAssignments: true },
    });
    assert.equal(revoked.statusCode, 200, revoked.body);
    assert.equal(revoked.json().endedAssignments, 1);
    assert.equal(revoked.json().pausedConnectors, 1);

    const [connector] = await db
      .select()
      .from(tables.curriculumSourceConnectors)
      .where(eq(tables.curriculumSourceConnectors.id, connectorId));
    assert.equal(connector!.paused, true);
    assert.equal(connector!.scheduleEnabled, false);

    const [assignment] = await db
      .select()
      .from(tables.curriculumAssignments)
      .where(eq(tables.curriculumAssignments.id, assignmentId));
    assert.equal(assignment!.status, "ended");
    assert.ok(String(assignment!.endedReason).startsWith("source_revoked"));

    // A run against the revoked source is BLOCKED (revoked + paused).
    const run = await app.inject({
      method: "POST",
      url: `/api/platform/curriculum-sync/connectors/${connectorId}/run-now`,
      headers: auth(tokenA),
    });
    assert.equal(run.statusCode, 202);
    const outcome = await drainOnce();
    assert.equal(outcome.status, "blocked");
    const codes = outcome.blockers!.map((b: any) => b.code);
    assert.ok(codes.includes("source_revoked"));
    assert.ok(codes.includes("source_paused"));

    // Historical lesson provenance STILL untouched after revocation.
    const [lesson] = await db
      .select({ curriculumVersionId: tables.lessonSessions.curriculumVersionId })
      .from(tables.lessonSessions)
      .where(eq(tables.lessonSessions.id, lessonSessionId));
    assert.equal(lesson!.curriculumVersionId, draftV1);
  });

  await t.test("cleanup", async () => {
    await db
      .delete(tables.curriculumSourceConnectors)
      .where(eq(tables.curriculumSourceConnectors.id, connectorId));
  });
});
