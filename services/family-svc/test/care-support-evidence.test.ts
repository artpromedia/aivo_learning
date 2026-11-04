/**
 * Real HTTP/JWT + Postgres regression for the isolated support-context owner.
 * No profile/mastery evidence writer is mounted or invoked by this domain.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { seedMatrix } from "./helpers/learner-read-matrix.js";
import { withDedicatedDatabase } from "./helpers/dedicated-database.js";

const SKIP = dbSuiteSkip();
const contribution = {
  setting: "clinic",
  observed: "Picture schedule helped the learner begin practice.",
  supportUsed: "Picture schedule",
  outcome: "worked-well",
  confidence: "medium",
};

test("care support evidence is durable, idempotent, scoped and isolated", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const S = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  const { initKeys, verifyJWT, signJWT } = await import("@aivo/security");
  const { registerCareSupportEvidenceRoutes } = await import("../src/routes/care-support-evidence.js");
  const { registerDataExportRoutes } = await import("../src/routes/data-export.js");
  await initKeys();
  const { db, teardown } = await S.provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCareSupportEvidenceRoutes(app);
  await registerDataExportRoutes(app);
  await app.ready();
  try {
    const fx = await seedMatrix(db);
    const p = fx.principals;
    const caregiver = String((await verifyJWT(p.fullSupport.token)).sub);
    const post = (token: string, key: string, body: Record<string, unknown> = contribution, learnerId = fx.learnerId) =>
      app.inject({ method: "POST", url: "/api/family/learners/" + learnerId + "/care-support-evidence",
        headers: { authorization: "Bearer " + token }, payload: { ...body, clientRequestId: key } });
    const rows = () => db.select().from(S.careSupportEvidence).where(eq(S.careSupportEvidence.learnerId, fx.learnerId));
    const audits = () => db.select().from(S.auditEvents).where(and(
      eq(S.auditEvents.eventType, "CARE_SUPPORT_EVIDENCE_RECORDED"),
      eq(S.auditEvents.userId, caregiver),
    ));
    let first: any;

    await t.test("saves the structured payload and one content-free audit; replays the same persisted receipt", async () => {
      const a = await post(p.fullSupport.token, "care-support-first");
      assert.equal(a.statusCode, 201, a.body);
      assert.equal(a.headers["cache-control"], "private, no-store");
      first = a.json().data.receipt;
      assert.equal(first.kind, "care_evidence_recorded");
      assert.equal(first.actor, caregiver);
      assert.ok(!Number.isNaN(Date.parse(first.at)));
      const b = await post(p.fullSupport.token, "care-support-first");
      assert.equal(b.statusCode, 200, b.body);
      assert.equal(b.json().data.deduped, true);
      assert.deepEqual(b.json().data.receipt, first);
      assert.equal((await rows()).length, 1);
      assert.equal((await rows())[0].observed, contribution.observed);
      assert.equal((await audits()).length, 1);
      assert.ok(!JSON.stringify((await audits())[0]).includes(contribution.observed));
      assert.ok(!JSON.stringify((await audits())[0]).includes(contribution.supportUsed));
    });

    await t.test("same key with different payload conflicts; concurrent retries commit one row and one receipt", async () => {
      const mismatch = await post(p.fullSupport.token, "care-support-first", { ...contribution, observed: "Different observation" });
      assert.equal(mismatch.statusCode, 409, mismatch.body);
      const responses = await Promise.all(Array.from({ length: 4 }, () => post(p.fullSupport.token, "care-support-concurrent")));
      assert.ok(responses.every((r) => r.statusCode === 200 || r.statusCode === 201), responses.map((r) => r.body).join("\n"));
      assert.equal(new Set(responses.map((r) => r.json().data.receipt.id)).size, 1);
      assert.equal(responses.filter((r) => r.statusCode === 201).length, 1);
      assert.equal((await rows()).length, 2);
      assert.equal((await audits()).length, 2);
    });

    await t.test("refuses absent, expired, revoked, narrowed and foreign authority without an existence clue", async () => {
      for (const actor of [p.stranger, p.expiredGrant, p.revokedWithLegacy, p.zeroGrant, p.scheduleGrant, p.therapistRevoked, p.therapistZeroGrant]) {
        const response = await post(actor.token, "care-denied-" + randomUUID());
        const nonexistent = await post(actor.token, "care-denied-" + randomUUID(), contribution, randomUUID());
        assert.equal(response.statusCode, 403, actor.label + ": " + response.body);
        assert.deepEqual(response.json(), nonexistent.json());
        assert.ok(!response.body.includes(fx.learnerId));
        assert.ok(!response.body.includes(contribution.observed));
      }
      const strangerId = String((await verifyJWT(p.stranger.token)).sub);
      const foreign = await signJWT({ sub: strangerId, tenantId: fx.tenantB, role: "CAREGIVER" }, "10m");
      assert.equal((await post(foreign, "care-foreign")).statusCode, 403);
      for (const actor of [p.parent, p.self, p.teacher]) assert.equal((await post(actor.token, "care-role-" + randomUUID())).statusCode, 403);
      assert.equal((await rows()).length, 2);
      // Refused probes leave an audited trace (ACCESS_DENIED) keyed on this
      // surface — content-free, ids only.
      const denied = await db.select().from(S.auditEvents).where(eq(S.auditEvents.eventType, "ACCESS_DENIED"));
      assert.ok(denied.some((row) => {
        const details = row.details as Record<string, unknown> | null;
        return details?.surface === "care_support_evidence" && details?.learnerId === fx.learnerId;
      }), "expected an ACCESS_DENIED audit row for the care_support_evidence surface");
      assert.ok(denied.every((row) => !JSON.stringify(row).includes(contribution.observed)));
    });

    await t.test("checks live authority even for a previously successful idempotent replay", async () => {
      const [grant] = await db.select().from(S.learnerAccessGrants).where(and(
        eq(S.learnerAccessGrants.learnerId, fx.learnerId),
        eq(S.learnerAccessGrants.userId, caregiver),
      ));
      await db.update(S.learnerAccessGrants).set({ status: "REVOKED", revokedAt: new Date(), revokedBy: fx.parentId }).where(eq(S.learnerAccessGrants.id, grant.id));
      const replay = await post(p.fullSupport.token, "care-support-first");
      assert.equal(replay.statusCode, 403, replay.body);
      assert.ok(!replay.body.includes(first.id));
      await db.update(S.learnerAccessGrants).set({ status: "ACCEPTED", revokedAt: null, revokedBy: null }).where(eq(S.learnerAccessGrants.id, grant.id));
    });

    await t.test("rejects malformed, oversized, unstoreable and impersonating input before any write", async () => {
      const invalid = [
        { ...contribution, setting: ["home"] }, { ...contribution, confidence: "certain" },
        { ...contribution, observed: " " }, { ...contribution, observed: "x".repeat(2001) },
        { ...contribution, supportUsed: "\u0000" }, { ...contribution, actorUserId: fx.parentId },
      ];
      for (const body of invalid) assert.equal((await post(p.fullSupport.token, "care-invalid-" + randomUUID(), body)).statusCode, 400);
      const missing = await app.inject({ method: "POST", url: "/api/family/learners/" + fx.learnerId + "/care-support-evidence",
        headers: { authorization: "Bearer " + p.fullSupport.token }, payload: contribution });
      assert.equal(missing.statusCode, 400);
      const conflict = await app.inject({ method: "POST", url: "/api/family/learners/" + fx.learnerId + "/care-support-evidence",
        headers: { authorization: "Bearer " + p.fullSupport.token, "idempotency-key": "header-key" },
        payload: { ...contribution, clientRequestId: "body-key" } });
      assert.equal(conflict.statusCode, 400);
      assert.equal((await rows()).length, 2);
    });

    await t.test("does not write learning/profile, observations, therapy or IEP data, and rolls back on audit failure", async () => {
      const tables = ["brain_insights", "caregiver_observations", "therapy_session_note_entries", "therapy_goals", "iep_goals", "brain_states", "learner_brain_profiles", "learner_skill_mastery", "goal_progress_measurements", "goal_measurements", "therapy_sessions"];
      async function snapshot() {
        const out: Record<string, unknown> = {};
        for (const name of tables) {
          const exists: any = await db.execute(sql`SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${name} AND column_name = 'learner_id'`);
          if (exists.length) out[name] = await db.execute(sql`SELECT row_to_json(r) AS value FROM ${sql.identifier(name)} r WHERE learner_id = ${fx.learnerId} ORDER BY id`);
        }
        return out;
      }
      const before = await snapshot();
      assert.equal((await post(p.parentInvitedTherapist.token, "care-therapist-isolation")).statusCode, 201);
      assert.deepEqual(await snapshot(), before);
      const countBefore = (await rows()).length;
      await db.execute(sql.raw("CREATE FUNCTION fail_care_audit_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.event_type = 'CARE_SUPPORT_EVIDENCE_RECORDED' THEN RAISE EXCEPTION 'fixture audit failure'; END IF; RETURN NEW; END; $$"));
      await db.execute(sql.raw("CREATE TRIGGER fail_care_audit_test BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_care_audit_test()"));
      try {
        assert.equal((await post(p.fullSupport.token, "care-audit-rollback")).statusCode, 500);
        assert.equal((await rows()).length, countBefore);
      } finally {
        await db.execute(sql.raw("DROP TRIGGER fail_care_audit_test ON audit_events"));
        await db.execute(sql.raw("DROP FUNCTION fail_care_audit_test()"));
      }
      assert.equal((await post(p.fullSupport.token, "care-audit-rollback")).statusCode, 201);
      await assert.rejects(db.update(S.careSupportEvidence).set({ observed: "Rewritten" }).where(eq(S.careSupportEvidence.id, first.id)));
    });

    await t.test("parent export includes support context without request internals and denies other adults", async () => {
      const url = "/api/family/data-export/" + fx.learnerId;
      const allowed = await app.inject({ method: "GET", url, headers: { authorization: "Bearer " + p.parent.token } });
      assert.equal(allowed.statusCode, 200, allowed.body);
      const exported = allowed.json().careSupportEvidence;
      assert.equal(exported.length, (await rows()).length);
      assert.ok(exported.some((row: any) => row.id === first.id && row.observed === contribution.observed));
      assert.ok(exported.every((row: any) => !("clientRequestId" in row) && !("requestDigest" in row)));
      const denied = await app.inject({ method: "GET", url, headers: { authorization: "Bearer " + p.stranger.token } });
      assert.equal(denied.statusCode, 403);
      assert.ok(!denied.body.includes(contribution.observed));
    });
    await t.test("non-bypassing app_runtime supports cross-tenant collaborators and denies revoked replays", async () => {
      const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
      assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL must identify the explicitly provisioned app_runtime connection");
      const runtimeDb = S.createDb(runtimeUrl);
      const runtimeApp = Fastify({ logger: false });
      (runtimeApp as any).db = runtimeDb;
      try {
        const role: any = await runtimeDb.execute(sql.raw("SELECT current_user AS name, rolsuper, rolbypassrls, (SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'care_support_evidence') AS owner FROM pg_roles WHERE rolname = current_user"));
        assert.equal(role[0].name, "app_runtime");
        assert.equal(role[0].rolsuper, false);
        assert.equal(role[0].rolbypassrls, false);
        assert.notEqual(role[0].owner, role[0].name);
        assert.equal((await runtimeDb.select().from(S.careSupportEvidence).where(eq(S.careSupportEvidence.learnerId, fx.learnerId))).length, 0);
        await registerCareSupportEvidenceRoutes(runtimeApp);
        await runtimeApp.ready();
        const runtimePost = (token: string) => runtimeApp.inject({ method: "POST",
          url: "/api/family/learners/" + fx.learnerId + "/care-support-evidence",
          headers: { authorization: "Bearer " + token }, payload: { ...contribution, clientRequestId: "care-cross-tenant-runtime" } });
        const firstWrite = await runtimePost(p.crossTenant.token);
        assert.equal(firstWrite.statusCode, 201, firstWrite.body);
        const replay = await runtimePost(p.crossTenant.token);
        assert.equal(replay.statusCode, 200, replay.body);
        assert.deepEqual(replay.json().data.receipt, firstWrite.json().data.receipt);
        const crossUser = String((await verifyJWT(p.crossTenant.token)).sub);
        const [stored] = await db.select().from(S.careSupportEvidence).where(eq(S.careSupportEvidence.id, firstWrite.json().data.receipt.id));
        assert.equal(stored.tenantId, fx.tenantA);
        assert.notEqual(stored.tenantId, fx.tenantB);
        await db.update(S.learnerCaregivers).set({ status: "REVOKED" }).where(and(
          eq(S.learnerCaregivers.learnerId, fx.learnerId), eq(S.learnerCaregivers.caregiverUserId, crossUser),
        ));
        const revoked = await runtimePost(p.crossTenant.token);
        assert.equal(revoked.statusCode, 403, revoked.body);
        assert.ok(!revoked.body.includes(stored.id));
        assert.equal((await runtimePost(p.stranger.token)).statusCode, 403);
        assert.equal((await runtimeDb.select().from(S.careSupportEvidence).where(eq(S.careSupportEvidence.learnerId, fx.learnerId))).length, 0);
      } finally {
        await runtimeApp.close();
        await S.closeDb(runtimeDb);
      }
    });
    await t.test("canonical DSAR lifecycle exports and erases support context for the exact tenant/learner", async () => {
      const { learningData } = await import("../../learning-svc/src/services/learning-data-lifecycle.js");
      // A minimal subject with no unrelated unclassified evidence: the
      // lifecycle coverage gate must remain active, not bypassed for a test.
      const id = randomUUID();
      const userId = randomUUID();
      await db.insert(S.users).values({ id: userId, tenantId: fx.tenantA, name: "Support lifecycle", role: "LEARNER" });
      await db.insert(S.learners).values({ id, userId, tenantId: fx.tenantA, parentId: fx.parentId, name: "Support lifecycle" });
      const [record] = await db.insert(S.careSupportEvidence).values({ tenantId: fx.tenantA, learnerId: id,
        actorUserId: caregiver, actorRole: "CAREGIVER", ...contribution,
        clientRequestId: "care-lifecycle-fixture", requestDigest: "a".repeat(64) }).returning();
      const originalCount = (await rows()).length;
      const exported = await learningData(db, { subjectId: id, tenantId: fx.tenantA });
      assert.equal(exported.counts.care_support_evidence, 1);
      assert.equal((exported.bundle.care_support_evidence[0] as any).id, record.id);
      assert.ok(!("requestDigest" in (exported.bundle.care_support_evidence[0] as any)));
      assert.ok(!("clientRequestId" in (exported.bundle.care_support_evidence[0] as any)));
      await assert.rejects(learningData(db, { subjectId: id, tenantId: fx.tenantB }));
      const erased = await learningData(db, { subjectId: id, tenantId: fx.tenantA }, true);
      assert.equal(erased.counts.care_support_evidence, 1);
      assert.equal((await db.select().from(S.careSupportEvidence).where(eq(S.careSupportEvidence.id, record.id))).length, 0);
      assert.equal((await rows()).length, originalCount);
    });
    await t.test("0351 has registered rollback exports and its down/forward SQL re-applies cleanly", async () => {
      const { readFile } = await import("node:fs/promises");
      const migrationUrl = new URL("../../../packages/db/drizzle/", import.meta.url);
      const journal = JSON.parse(await readFile(new URL("meta/_journal.json", migrationUrl), "utf8"));
      const entry = journal.entries.find((row: any) => row.tag === "0351_care_support_evidence");
      assert.equal(entry?.idx, 351);
      const destructive = JSON.parse(await readFile(new URL("down/destructive-exports.json", migrationUrl), "utf8"));
      assert.deepEqual(destructive[entry.tag], [{ table: "care_support_evidence" }]);
      const statements = async (file: string) =>
        (await readFile(new URL(file, migrationUrl), "utf8")).split("--> statement-breakpoint").filter((block) => block.trim());
      // The round trip runs in a database of its own, never in the shared
      // certification database: DROP TABLE care_support_evidence also takes
      // an AccessExclusiveLock on every table it references (tenants,
      // learners, users — Postgres removes the FK triggers there), which
      // blocks every concurrently running suite and deadlocks any whose
      // statement already holds learners while its FK check still needs
      // users/tenants (CI job 126172054654: caregiver-invite-idor's learner
      // insert, 40P01). The dedicated database is migrated by the same chain
      // as the shared one, so the down/forward SQL meets the same schema.
      await withDedicatedDatabase("0351_cycle", async ({ db: cycleDb }) => {
        const [tenant] = await cycleDb.insert(S.tenants).values({ name: "care-support-0351-cycle", type: "B2C_FAMILY" } as any).returning();
        const [parent] = await cycleDb.insert(S.users).values({ tenantId: tenant.id, name: "0351 parent", role: "PARENT" }).returning();
        const [learnerUser] = await cycleDb.insert(S.users).values({ tenantId: tenant.id, name: "0351 learner", role: "LEARNER" }).returning();
        const [actor] = await cycleDb.insert(S.users).values({ tenantId: tenant.id, name: "0351 caregiver", role: "CAREGIVER" }).returning();
        const [learner] = await cycleDb.insert(S.learners).values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "0351 learner" }).returning();
        await cycleDb.insert(S.careSupportEvidence).values({ tenantId: tenant.id, learnerId: learner.id, actorUserId: actor.id, actorRole: "CAREGIVER", ...contribution,
          clientRequestId: "care-0351-cycle-fixture", requestDigest: "b".repeat(64) });
        const cycleRows = () => cycleDb.select().from(S.careSupportEvidence).where(eq(S.careSupportEvidence.learnerId, learner.id));
        // This disposable database has no customer data. Read the rows first
        // to demonstrate the registered export is necessary before destruction.
        assert.ok((await cycleRows()).length > 0);
        for (const block of await statements("down/0351_care_support_evidence.down.sql")) await cycleDb.execute(sql.raw(block));
        const absent: any = await cycleDb.execute(sql.raw("SELECT to_regclass('public.care_support_evidence') AS name"));
        assert.equal(absent[0].name, null);
        for (const block of await statements("0351_care_support_evidence.sql")) await cycleDb.execute(sql.raw(block));
        // Re-creating the table drops what later migrations attached to it;
        // 0373 adds the privacy erasure fence. Re-apply it (idempotent) so this
        // round trip leaves the schema exactly as the full chain does, and
        // assert it — otherwise packages/db's fence check sees an unfenced table.
        await cycleDb.execute(sql.raw(await readFile(new URL("0373_privacy_erasure_fence_backfill_family_tables.sql", migrationUrl), "utf8")));
        const fence: any = await cycleDb.execute(sql.raw(
          "SELECT count(*)::int AS n FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid WHERE r.relname = 'care_support_evidence' AND g.tgname = 'aivo_privacy_erasure_fence'",
        ));
        assert.equal(Number((fence.rows ?? fence)[0].n), 1, "the erasure fence is restored after the 0351 round trip");
        assert.equal((await cycleRows()).length, 0);
      });
      // The shared database never saw the DDL: the suite's own rows are intact.
      assert.ok((await rows()).length > 0);
      const shared: any = await db.execute(sql.raw("SELECT to_regclass('public.care_support_evidence') AS name"));
      assert.equal(shared[0].name, "care_support_evidence");
    });
  } finally {
    await app.close();
    await teardown();
  }
});

