import { drainKPhotoObjectDeletions } from "../../tutor-svc/src/lib/k-photo-retention.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import { createDb } from "@aivo/db";
import { registerFamilyDeletion } from "../src/routes/family-deletion.js";
import { registerDsarRoutes } from "../src/routes/dsar/index.js";
import { initDsarStoreFromDb } from "../src/services/dsar-store.js";
import { runAuthorizedErasure } from "../src/services/family-erasure.js";
import { eraseFamilyIdentity } from "../../identity-svc/src/services/family-identity-erasure.js";
import { importLegacyRequests } from "../scripts/import-family-deletion-requests.js";
import {
  advanceFamilyDeletion,
  alertFamilyDeletionDeadline,
} from "../src/services/family-deletion-queue.js";
import {
  familyWorkerSchedule,
  startFamilyDeletionWorker,
} from "../src/services/family-deletion-worker.js";

const url = process.env.AIVO_DELETION_TEST_DB;
const retentionDb = process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1" && (!url || !retentionDb)) {
  throw new Error("AIVO_DELETION_TEST_DB and DATABASE_URL are required for family deletion certification");
}

test("a family deletion dates the safety record only when a verified erasure removes the profile, and keeps the record and minimal identity", { skip: !retentionDb }, async () => {
  const db = createDb(retentionDb!);
  const rollback = new Error("rollback test fixture");
  const { sql } = await import("drizzle-orm");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const tenant = randomUUID(), parent = randomUUID();
      await tx.execute(sql`INSERT INTO tenants(id,name,type) VALUES(${tenant},'Safety closure fixture','B2C_FAMILY')`);
      await tx.execute(sql`INSERT INTO users(id,tenant_id,name,role,email_verified,email)
        VALUES(${parent},${tenant},'Parent','PARENT',true,${parent + "@example.test"})`);
      const seed = async (context: "family" | "school" | null) => {
        const child = randomUUID(), login = randomUUID();
        await tx.execute(sql`INSERT INTO users(id,tenant_id,name,role) VALUES(${login},${tenant},'Child','LEARNER')`);
        await tx.execute(sql`INSERT INTO learners(id,tenant_id,parent_id,user_id,name,date_of_birth,region,district_id)
          VALUES(${child},${tenant},${parent},${login},'Child','2015-03-04','Utah','district-fixture')`);
        const [alert] = await tx.execute(sql`INSERT INTO learner_adult_alerts
          (tenant_id,learner_id,request_key,reason,urgency,context,safety_category,source_service,service_context)
          VALUES(${tenant},${child},'safety-fixture','safety_concern','immediate','home','distress','comms-svc',${context})
          RETURNING id`);
        return { child, alertId: alert!.id };
      };
      const request = async (learnerId: string) => {
        const id = randomUUID();
        await tx.execute(sql`INSERT INTO account_deletion_requests(id,tenant_id,user_id,learner_id,scope,status,requested_at,next_check_at)
          VALUES(${id},${tenant},${parent},${learnerId},'learner','pending','2000-01-01','2000-01-01')`);
        await tx.execute(sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,disposition)
          VALUES(${id},${learnerId},'learner','erase')`);
        assert.equal(await advanceFamilyDeletion(tx, async () => ({ requestId: id, status: "no_subscription" as const, stores: [] })), true);
        return id;
      };
      const dates = async (alertId: string) => {
        const [row] = await tx.execute(sql`SELECT service_context,account_closed_at IS NOT NULL AS dated FROM learner_adult_alerts WHERE id=${alertId}::uuid`);
        return { ...row };
      };
      const refusedDelete = (learnerId: string, label: string) =>
        assert.rejects(
          tx.transaction((savepoint) => savepoint.execute(sql`DELETE FROM learners WHERE id=${learnerId}::uuid`)),
          (err: any) => err.cause?.code === "23503" && err.cause?.message.includes("safety_record_retained"),
          label,
        );
      const fulfil = (requestId: string, status = "fulfilling") =>
        tx.execute(sql`UPDATE dsar_requests d SET identity_verified=true,status=${status}
          FROM family_deletion_subjects s WHERE s.request_id=${requestId}::uuid AND d.id=s.dsar_id`);

      const { child, alertId } = await seed("family");
      // A learner whose record's context was never set: in this family tenant,
      // with no school and no enrollment, the delete places it as a family record.
      const { child: unplaced, alertId: unplacedAlertId } = await seed(null);
      const { child: rejected, alertId: rejectedAlertId } = await seed("family");
      const requests = [await request(child), await request(unplaced), await request(rejected)];

      // Review dates nothing: the requests are processing while identity is checked.
      const [state] = await tx.execute(sql`SELECT status,progress_code FROM account_deletion_requests WHERE id=${requests[0]}::uuid`);
      assert.deepEqual({ ...state }, { status: "processing", progress_code: "identity_verification_pending" });
      for (const id of [alertId, unplacedAlertId, rejectedAlertId]) assert.equal((await dates(id)).dated, false);
      // Nor can the profile be removed while identity is unverified.
      await refusedDelete(child, "a delete during review must be refused");
      assert.equal((await dates(alertId)).dated, false);

      // A rejected request leaves the child, the record and no timer.
      await fulfil(requests[2]!, "rejected");
      await refusedDelete(rejected, "a delete under a rejected DSAR must be refused");
      assert.deepEqual(await dates(rejectedAlertId), { service_context: "family", dated: false });

      // Verified and fulfilling: removing the profile dates the records in that transaction.
      await fulfil(requests[0]!);
      await fulfil(requests[1]!);
      assert.equal((await tx.execute(sql`DELETE FROM learners WHERE id=${unplaced}::uuid RETURNING id`))[0]?.id, unplaced);
      assert.equal((await tx.execute(sql`DELETE FROM learners WHERE id=${child}::uuid RETURNING id`))[0]?.id, child);
      assert.deepEqual(await dates(alertId), { service_context: "family", dated: true });
      assert.deepEqual(await dates(unplacedAlertId), { service_context: "family", dated: true },
        "an unknown-context record in a family tenant is placed as family and dated");
      const [kept] = await tx.execute(sql`SELECT reason, learner_id FROM learner_adult_alerts WHERE id=${alertId}::uuid`);
      assert.deepEqual(kept, { reason: "safety_concern", learner_id: child });
      const [identity] = await tx.execute(sql`SELECT to_jsonb(s) - 'tenant_id' - 'learner_id' - 'kept_at' AS identity
        FROM safety_record_subjects s WHERE s.tenant_id=${tenant}::uuid AND s.learner_id=${child}::uuid`);
      assert.deepEqual(identity?.identity, { name: "Child", date_of_birth: "2015-03-04", district_id: "district-fixture" });

      for (const context of ["school", null, "family"] as const) {
        const { child: blocked } = await seed(context);
        await refusedDelete(blocked, `deleting a learner with a ${context ?? "unknown-context"} record must be refused without a verified erasure`);
      }
      throw rollback;
    }), (err) => err === rollback);
  } finally {
    await db.$client.end();
  }
});

test(
  "family deletion isolates siblings and tenants, honors cancellation, holds and receipts",
  { skip: !url },
  async () => {
    const namespace = "test_deletion_" + randomUUID().replaceAll("-", "");
    const db = createDb(url!, { max: 6, connection: { search_path: namespace } });
    const sql = db.$client;
    const originalFetch = globalThis.fetch;
    const initialAlertToken = process.env.INTERNAL_SERVICE_TOKEN;
    let skipVerification = false;
    const operator = randomUUID(),
      childLogin = randomUUID();
    const legacySchema = namespace + "_web";
    const legacy = createDb(url!, { max: 1, connection: { search_path: legacySchema } }).$client;
    const app = Fastify();
    const tenant = randomUUID(),
      otherTenant = randomUUID(),
      parent = randomUUID(),
      other = randomUUID();
    const child = randomUUID(),
      sibling = randomUUID(),
      foreignChild = randomUUID();
    try {
      await sql.unsafe("CREATE SCHEMA " + namespace);
      await sql.unsafe("CREATE SCHEMA " + legacySchema);
      await sql.unsafe("SET search_path TO " + namespace);
      await sql.unsafe(`
      CREATE FUNCTION aivo_check_privacy_fence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
      CREATE TABLE audit_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),seq bigserial,tenant_id uuid,user_id uuid,on_behalf_of_id uuid,
        event_type text,resource_type text,resource_id text,details jsonb,ip_address text,user_agent text,prev_hash text,hash text,created_at timestamp DEFAULT now());
      CREATE TABLE tenants(id uuid PRIMARY KEY,type text NOT NULL);
      CREATE TABLE users(id uuid PRIMARY KEY,tenant_id uuid,role text,email_verified boolean,email text,deactivated_at timestamptz);
      CREATE TABLE learners(id uuid PRIMARY KEY,tenant_id uuid,parent_id uuid,district_id text,user_id uuid);
      CREATE TABLE learner_adult_alerts(learner_id uuid,tenant_id uuid,reason text,service_context text,account_closed_at timestamptz);
      CREATE TABLE dsar_requests(id uuid PRIMARY KEY,tenant_id uuid,type text,regulation text,subject_id uuid,subject_type text,subject_email text,requester_id uuid,requester_role text,on_behalf_of_minor boolean,status text,identity_verified boolean,verification_method text,assignee_id uuid,evidence jsonb,notes text,ack_due_at timestamp,fulfillment_due_at timestamp,acknowledged_at timestamp,fulfilled_at timestamp,created_at timestamp,updated_at timestamp);
      CREATE TABLE dsar_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dsar_id uuid,event_type text,actor_id uuid,actor_role text,detail jsonb,created_at timestamp DEFAULT now());
      CREATE TABLE legal_holds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid,scope_type text,scope_id text,released_at timestamp,expires_at timestamp);
       CREATE TABLE tutor_k_photo_object_deletions(id uuid PRIMARY KEY,tenant_id uuid,storage_key text,reason text,attempts int DEFAULT 0,next_attempt_at timestamptz DEFAULT now(),last_error text,created_at timestamptz DEFAULT now());
      CREATE TABLE learner_media_deletion_tasks(id uuid PRIMARY KEY,status text,tenant_id uuid);
      CREATE TABLE email_outbox(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dedupe_key text,send_kind text,to_email text,subject text,text_body text,tag text,tenant_id uuid);
      CREATE UNIQUE INDEX email_dedupe ON email_outbox(dedupe_key) WHERE dedupe_key IS NOT NULL;
    `);
      for (const tag of ["0192_account_deletion_requests", "0462_family_deletion_queue"]) {
        const content = await readFile(
          new URL("../../../packages/db/drizzle/" + tag + ".sql", import.meta.url),
          "utf8",
        );
        await sql.unsafe(content);
      }
      await sql`INSERT INTO tenants VALUES(${tenant},'B2C_FAMILY'),(${otherTenant},'B2C_FAMILY')`;
      await sql`INSERT INTO users(id,tenant_id,role,email_verified,email) VALUES(${parent},${tenant},'PARENT',true,'parent@example.test'),(${other},${otherTenant},'PARENT',true,'other@example.test')`;
      await sql`INSERT INTO learners(id,tenant_id,parent_id,district_id) VALUES(${child},${tenant},${parent},'district-one'),(${sibling},${tenant},${parent},null),(${foreignChild},${otherTenant},${other},null)`;
      await sql`INSERT INTO users(id,tenant_id,role,email_verified,email) VALUES(${childLogin},${tenant},'LEARNER',true,'learner@example.test')`;
      await sql`UPDATE learners SET user_id=${childLogin} WHERE id=${child}`;
      for (const name of [
        "sessions",
        "mfa_codes",
        "mfa_recovery_codes",
        "webauthn_credentials",
        "password_history",
        "password_reset_tokens",
        "email_verification_tokens",
        "admin_sessions",
        "adult_recovery_phones",
        "user_onboarding_confirmations",
        "notification_push_dispatches",
      ]) {
        await sql.unsafe("CREATE TABLE " + name + "(user_id uuid)");
      }
      await sql.unsafe(
        "CREATE TABLE learner_pin_credentials(learner_user_id uuid); CREATE TABLE learner_provision_operations(tenant_id uuid,actor_id uuid,learner_id uuid); CREATE TABLE consent_records(child_id uuid,parent_id uuid); CREATE TABLE grade_rollovers(learner_id uuid); CREATE TABLE identity_links(provider text,issuer text,external_id text,user_id uuid,tenant_id uuid);",
      );
      await sql`INSERT INTO learner_pin_credentials VALUES(${childLogin})`;
      await sql`INSERT INTO sessions VALUES(${parent}),(${childLogin}),(${other})`;
      let signedIn = parent;
      app.addHook("onRequest", async (req) => {
        Object.assign(req, {
          enterpriseContext: {
            actorId: signedIn,
            actorRole: signedIn === operator ? "platform_admin" : "parent",
            authSessionId: "test-session",
            tenant: { tenantId: signedIn === other ? otherTenant : tenant },
          },
        });
      });
      registerFamilyDeletion(app, db);
      initDsarStoreFromDb(db);
      const contacted: string[] = [];
      let denyOwner = true;
      let newCommsRecords = 1;
      registerDsarRoutes(app, {
        isFamilyRequest: async () => true,
        erase: (req) =>
          runAuthorizedErasure(db, req, async (owner, _path, body) => {
            contacted.push(owner.name);
            if (owner.name === "mastery-svc" && denyOwner)
              return { service: owner.name, ok: false, counts: {}, error: "fixture owner pending" };
            if (owner.name === "comms-svc") {
              const count = newCommsRecords;
              newCommsRecords = 0;
              return { service: owner.name, ok: true, counts: { sent_mail: count } };
            }
            const identity =
              owner.name === "identity-svc" ? await eraseFamilyIdentity(db, body as any) : null;
            return { service: owner.name, ok: true, counts: identity?.counts ?? { synthetic: 0 } };
          }),
      });
      const base = "/api/governance/family-deletion/";
      const post = (id: string) =>
        app.inject({ method: "POST", url: base + id, payload: { confirmation: "DELETE" } });
      assert.equal((await post(foreignChild)).statusCode, 404);
      const request = (await post(child)).json();
      assert.equal(request.status, "pending");
      assert.equal((await post(child)).json().id, request.id);
      assert.notEqual((await post(sibling)).json().id, request.id);
      assert.equal(
        (await app.inject({ method: "DELETE", url: base + sibling })).json().status,
        "cancelled",
      );
      signedIn = other;
      assert.equal((await app.inject({ method: "GET", url: base + child })).body, "null");
      assert.equal((await app.inject({ method: "GET", url: base + "learners" })).json().length, 0);
      signedIn = parent;
      let billingCalls = 0;
      const billing = async (row: any) => {
        billingCalls++;
        assert.equal(row.learner_id, child);
        return { requestId: row.id, status: "no_subscription", stores: [] };
      };
      assert.equal(await advanceFamilyDeletion(db, billing), false);
      await sql`UPDATE account_deletion_requests SET requested_at=now()-interval '31 days' WHERE id=${request.id}`;
      await sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id) VALUES(${tenant},'district','district-one')`;
      await advanceFamilyDeletion(db, billing);
      assert.equal(billingCalls, 0);
      assert.equal(
        (await app.inject({ method: "GET", url: base + child })).json().progressCode,
        "legal_hold",
      );
      await sql`UPDATE legal_holds SET released_at=now()`;
      await sql`UPDATE account_deletion_requests SET next_check_at=now() WHERE id=${request.id}`;
      await advanceFamilyDeletion(db, billing);
      assert.equal(billingCalls, 1);
      assert.equal((await sql`SELECT subject_id FROM dsar_requests`)[0].subject_id, child);
      await sql`UPDATE account_deletion_requests SET next_check_at=now() WHERE id=${request.id}`;
      await advanceFamilyDeletion(db, billing);
      assert.equal(billingCalls, 1);
      assert.equal((await sql`SELECT count(*)::int AS n FROM dsar_requests`)[0].n, 1);
      assert.equal((await sql`SELECT count(*)::int AS n FROM email_outbox`)[0].n, 0);
      await sql`UPDATE dsar_requests SET status='fulfilled',evidence='[{"kind":"erasure_receipt","services":[]}]'`;
      await sql`UPDATE account_deletion_requests SET next_check_at=now() WHERE id=${request.id}`;
      await advanceFamilyDeletion(db, billing);
      assert.equal(
        (await app.inject({ method: "GET", url: base + child })).json().progressCode,
        "owner_receipts_pending",
      );
      // The same real operator queue used by the compliance console.
      const dsar = (
        await sql`SELECT dsar_id FROM family_deletion_subjects WHERE request_id=${request.id}`
      )[0].dsar_id;
      await sql`UPDATE dsar_requests SET status='intake',evidence='[]' WHERE id=${dsar}`;
      await sql`UPDATE account_deletion_requests SET status='processing' WHERE id=${request.id}`;
      signedIn = operator;
      assert.ok(
        (await app.inject({ url: "/dsar?type=erasure" }))
          .json()
          .requests.some((r: any) => r.id === dsar),
      );
      const action = (step: string, token?: string) =>
        app.inject({
          method: "POST",
          url: "/dsar/" + dsar + "/" + step,
          headers: token ? { "x-step-up-token": token } : {},
        });
      assert.equal((await action("approve")).statusCode, 409);
      assert.equal((await action("verify-identity")).statusCode, 200);
      assert.equal((await action("approve")).statusCode, 200);
      assert.equal((await action("fulfill")).statusCode, 403);
      const alerts: { id: string; severity: string }[] = [];
      globalThis.fetch = async (input, init) => {
        if (String(input).endsWith("/api/alerts/page")) {
          alerts.push(JSON.parse(String(init?.body)));
          return Response.json({ ok: true });
        }
        assert.ok(String(input).endsWith("/api/auth/step-up/verify-internal"));
        const body = JSON.parse(String(init?.body));
        assert.equal(body.token, "synthetic-step-up");
        assert.equal(body.callerSub, operator);
        return Response.json({
          valid: true,
          skipped: skipVerification,
          jti: "test-grant",
          scope: "data:erase",
        });
      };
      skipVerification = true;
      assert.equal((await action("fulfill", "synthetic-step-up")).statusCode, 403);
      skipVerification = false;
      await sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id) VALUES(${tenant},'learner',${child})`;
      assert.equal((await action("fulfill", "synthetic-step-up")).statusCode, 409);
      assert.equal(contacted.length, 0);
      await sql`UPDATE legal_holds SET released_at=now()`;
      assert.equal((await action("fulfill", "synthetic-step-up")).statusCode, 502);
      assert.equal(contacted[0], "tutor-svc");
      assert.ok(!contacted.includes("identity-svc"));
      const task = randomUUID();
      await sql`INSERT INTO family_deletion_objects(dsar_id,queue,task_id) VALUES(${dsar},'scratch',${task})`;
      newCommsRecords = 2; // Two deliveries arrived after the first successful owner acknowledgement.
      denyOwner = false;
      const replay = await action("fulfill", "synthetic-step-up");
      assert.equal(replay.statusCode, 200, replay.body);
      assert.equal(contacted.at(-1), "identity-svc");
      assert.equal(contacted.filter((n) => n === "tutor-svc").length, 2);
      assert.equal(
        replay.json().erasure.results.find((r: any) => r.service === "comms-svc").counts.sent_mail,
        3,
      );
      // Model a lost HTTP reply after identity committed, before governance
      // could record it. Recover from the durable identity owner's receipt.
      const callsAtClosure = contacted.length;
      await sql`UPDATE family_deletion_subjects SET owner_receipts=(SELECT jsonb_agg(r) FROM
        jsonb_array_elements(owner_receipts) r WHERE r->>'service'<>'identity-svc') WHERE dsar_id=${dsar}`;
      await sql`UPDATE dsar_requests SET status='fulfilling',evidence='[]' WHERE id=${dsar}`;
      const resumed = await action("fulfill", "synthetic-step-up");
      assert.equal(resumed.statusCode, 200, resumed.body);
      assert.equal(contacted.length, callsAtClosure);
      assert.equal((await sql`SELECT id FROM learners WHERE id=${child}`).length, 0);
      assert.equal((await sql`SELECT id FROM learners WHERE id=${sibling}`).length, 1);
      assert.equal((await sql`SELECT user_id FROM sessions WHERE user_id=${childLogin}`).length, 0);
      assert.equal((await sql`SELECT user_id FROM sessions WHERE user_id=${parent}`).length, 1);
      signedIn = parent;
      const advance = async () => {
        await sql`UPDATE account_deletion_requests SET next_check_at=now() WHERE id=${request.id}`;
        await advanceFamilyDeletion(db, billing);
      };
      await advance();
      assert.equal(
        (await app.inject({ url: base + child })).json().progressCode,
        "object_deletion_pending",
      );
      assert.equal((await sql`SELECT count(*)::int AS n FROM email_outbox`)[0].n, 0);
      process.env.INTERNAL_SERVICE_TOKEN = "local-fixture-alert-token";
      await alertFamilyDeletionDeadline(db, 24);
      await alertFamilyDeletionDeadline(db, 24);
      assert.deepEqual(
        alerts.map((a) => a.severity),
        ["critical"],
      );
      await sql`INSERT INTO tutor_k_photo_object_deletions(id,tenant_id,storage_key,reason) VALUES(${task},${tenant},'fixture-photo','erasure')`;
      await sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id) VALUES(${tenant},'district','district-one')`;
      let physicalCalls = 0;
      const storage = {
        delete: async (key: string) => {
          assert.equal(key, "fixture-photo");
          physicalCalls++;
        },
      };
      const drain = () =>
        drainKPhotoObjectDeletions(db, storage as any, { now: new Date(Date.now() + 5000) });
      await drain();
      assert.equal(physicalCalls, 0);
      assert.equal(
        (await sql`SELECT confirmed_at FROM family_deletion_objects WHERE task_id=${task}`)[0]
          .confirmed_at,
        null,
      );
      await sql`UPDATE legal_holds SET released_at=now() WHERE released_at IS NULL`;
      await sql`UPDATE tutor_k_photo_object_deletions SET next_attempt_at=now() WHERE id=${task}`;
      assert.equal((await drain()).deleted, 1);
      assert.equal(physicalCalls, 1);
      await advance();
      await advance();
      assert.equal((await app.inject({ url: base + child })).json().status, "completed");
      assert.match(
        (await app.inject({ url: base + "learners" })).json().find((r: any) => r.id === request.id)
          .receipt,
        /^[0-9a-f]{64}$/,
      );
      assert.equal((await sql`SELECT count(*)::int AS n FROM email_outbox`)[0].n, 1);

      // Verify import from a separate BFF schema, including preservation of the original clock.
      await legacy.unsafe(
        "CREATE TABLE account_deletion_requests(id text,tenant_id text,user_id text,scope text,status text,requested_at timestamptz,reason text,notes text)",
      );
      const oldId = randomUUID();
      await legacy`INSERT INTO account_deletion_requests VALUES(${oldId},${tenant},${parent},'account','pending',now()-interval '29 days 2 hours',null,null)`;
      assert.equal((await importLegacyRequests(legacy, sql))[0].status, "ready");
      assert.equal((await importLegacyRequests(legacy, sql, true))[0].status, "imported");
      assert.deepEqual(await importLegacyRequests(legacy, sql, true), []);
      await alertFamilyDeletionDeadline(db, 24);
      await alertFamilyDeletionDeadline(db, 24);
      assert.deepEqual(
        alerts.map((a) => a.severity),
        ["critical", "warning"],
      );
      assert.notEqual(alerts[0].id, alerts[1].id);
    } finally {
      globalThis.fetch = originalFetch;
      if (initialAlertToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
      else process.env.INTERNAL_SERVICE_TOKEN = initialAlertToken;
      await app.close();
      await legacy.end();
      await sql.unsafe("DROP SCHEMA IF EXISTS " + legacySchema + " CASCADE");
      await sql.unsafe("DROP SCHEMA IF EXISTS " + namespace + " CASCADE");
      await sql.end();
    }
  },
);

test("family worker honors the staging switch and bounded polling", async () => {
  const prior = process.env.ACCOUNT_DELETION_WORKER_ENABLED;
  try {
    delete process.env.ACCOUNT_DELETION_WORKER_ENABLED;
    assert.equal(startFamilyDeletionWorker({}), undefined);
    process.env.ACCOUNT_DELETION_WORKER_ENABLED = "true";
    const stop = startFamilyDeletionWorker({});
    assert.equal(typeof stop, "function");
    await stop!();
    assert.equal(familyWorkerSchedule({ ACCOUNT_DELETION_POLL_INTERVAL_MS: "5000" }).pollMs, 5000);
    assert.equal(familyWorkerSchedule({ ACCOUNT_DELETION_POLL_INTERVAL_MS: "-1" }).pollMs, 30000);
  } finally {
    if (prior === undefined) delete process.env.ACCOUNT_DELETION_WORKER_ENABLED;
    else process.env.ACCOUNT_DELETION_WORKER_ENABLED = prior;
  }
});
