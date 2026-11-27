import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { test, type TestContext } from "node:test";
import { sql } from "drizzle-orm";
import { provisionTestDatabase } from "@aivo/db";
import { buildApp } from "../src/index.js";

const evidenceKeys = generateKeyPairSync("ed25519");
process.env.FAMILY_ERASURE_OWNER_PUBLIC_KEYS = JSON.stringify({
  "comms-delivery-processors": evidenceKeys.publicKey.export({ type: "spki", format: "pem" }),
});

const skip = !process.env.DATABASE_URL;
const key = process.env.INTERNAL_SERVICE_KEY ?? "comms-erasure-integration-key";
process.env.INTERNAL_SERVICE_KEY = key;

async function fixture(t: TestContext, kind: "user" | "learner") {
  const { db, teardown } = await provisionTestDatabase();
  const app = await buildApp(db);
  t.after(async () => {
    await app.close();
    await teardown();
  });
  const tenant = randomUUID(),
    school = randomUUID(),
    parent = randomUUID(),
    child = randomUUID(),
    login = randomUUID();
  const subjectId = kind === "learner" ? child : parent;
  const dsarId = randomUUID(),
    requestId = randomUUID(),
    helper = randomUUID();
  await db.execute(sql`INSERT INTO tenants(id,name,type) VALUES
    (${tenant},'Family','B2C_FAMILY'),(${school},'School','B2B_SCHOOL')`);
  await db.execute(sql`INSERT INTO users(id,tenant_id,name,role,email,email_verified) VALUES
    (${parent},${tenant},'Parent','PARENT',${parent + "@family.example"},true),
    (${login},${tenant},'Child','LEARNER',NULL,false),(${helper},${tenant},'Helper','CAREGIVER',NULL,false)`);
  if (kind === "learner")
    await db.execute(sql`INSERT INTO learners(id,user_id,parent_id,tenant_id,name)
    VALUES (${child},${login},${parent},${tenant},'Child')`);
  await db.execute(sql`INSERT INTO dsar_requests(id,tenant_id,type,status,subject_type,subject_id)
    VALUES (${dsarId},${tenant},'erasure','fulfilling',${kind},${subjectId})`);
  await db.execute(sql`INSERT INTO account_deletion_requests(id,tenant_id,user_id,scope,learner_id,requested_at,status,billing_receipt)
    VALUES (${requestId},${tenant},${parent},${kind === "user" ? "account" : "learner"},
      ${kind === "learner" ? child : null},now()-interval '31 days','processing','{"ok":true}')`);
  await db.execute(sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,dsar_id)
    VALUES (${requestId},${subjectId},${kind},${dsarId})`);
  const body = { subjectId, subjectType: kind, tenantId: tenant, dsarId };
  const post = (payload = body, internalKey = key) =>
    app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers: { "x-internal-key": internalKey },
      payload,
    });
  // Exercise the comms consumer of the independently authenticated, signed
  // evidence intake. The governance suite exercises dispatch and signature checks.
  const confirm = (tamper = false) =>
    db.transaction(async (tx) => {
      const evidence = {
        ...body,
        version: "aivo.family-erasure/v1",
        owner: "comms-delivery-processors",
        disposition: "erased",
        evidenceSha256: "a".repeat(64),
        confirmedAt: new Date().toISOString(),
      };
      const bytes = Buffer.from(
        JSON.stringify([
          evidence.version,
          evidence.owner,
          tenant,
          kind,
          subjectId,
          dsarId,
          evidence.disposition,
          evidence.evidenceSha256,
          evidence.confirmedAt,
        ]),
      );
      const signature = sign(null, bytes, evidenceKeys.privateKey).toString("base64url");
      if (tamper) evidence.evidenceSha256 = "b".repeat(64);
      await tx.execute(sql`SELECT set_config('app.tenant_id',${tenant},true)`);
      await tx.execute(sql`UPDATE family_erasure_owner_tasks SET status='confirmed',dispatched_at=clock_timestamp()-interval '1 second'
      WHERE dsar_id=${dsarId} AND owner='comms-delivery-processors'`);
      await tx.execute(sql`INSERT INTO family_erasure_owner_proofs(dsar_id,tenant_id,owner,recorded_by,proof)
      VALUES(${dsarId},${tenant},'comms-delivery-processors',${parent},${JSON.stringify({ ...evidence, signature })}::jsonb) ON CONFLICT(dsar_id,owner) DO UPDATE SET proof=excluded.proof`);
    });
  return { db, tenant, school, parent, child, login, helper, dsarId, body, post, confirm };
}

test(
  "mounted erasure checks the DSAR, legal hold and processor receipt before removing family-linked content",
  { skip },
  async (t) => {
    const h = await fixture(t, "learner");
    const { db, tenant, school, child, parent, helper } = h;
    const childThread = randomUUID(),
      siblingThread = randomUUID(),
      schoolThread = randomUUID(),
      message = randomUUID();
    await db.execute(sql`INSERT INTO message_threads(id,tenant_id,learner_tenant_id,learner_id,created_by_user_id,subject) VALUES
    (${childThread},${tenant},${tenant},${child},${parent},'Child'),
    (${siblingThread},${tenant},${tenant},${randomUUID()},${parent},'Sibling'),
    (${schoolThread},${school},${school},${child},${helper},'School record')`);
    await db.execute(sql`INSERT INTO messages(id,thread_id,sender_user_id,body) VALUES
    (${message},${childThread},${helper},'Target content'),(gen_random_uuid(),${siblingThread},${helper},'Sibling content'),
    (gen_random_uuid(),${schoolThread},${helper},'School-controlled content')`);
    await db.execute(
      sql`INSERT INTO message_thread_participants(thread_id,user_id) VALUES (${childThread},${parent}),(${siblingThread},${parent})`,
    );
    const route = "POST /api/comms/threads/:threadId/messages|actor:" + helper;
    await db.execute(sql`INSERT INTO idempotency_keys(tenant_id,route,idempotency_key,response_status,response_body,expires_at)
    VALUES (${tenant},${route},${message},201,${JSON.stringify({ response: { message: { id: message, body: "Target content" } } })}::jsonb,now()+interval '1 day')`);
    await db.execute(sql`INSERT INTO email_outbox(to_email,tenant_id,status,metadata,provider_message_id) VALUES
    ('guardian@synthetic.example',${tenant},'sent',${JSON.stringify({ learnerId: child })}::jsonb,'sendgrid:abc123'),
    ('guardian@synthetic.example',${tenant},'pending',${JSON.stringify({ learnerId: child })}::jsonb,NULL),
    ('sibling@synthetic.example',${tenant},'pending','{}',NULL)`);
    assert.equal((await h.post(h.body, "wrong")).statusCode, 401);
    assert.equal((await h.post({ ...h.body, tenantId: school })).json().ok, false);
    assert.equal((await h.post({ ...h.body, subjectId: randomUUID() })).json().ok, false);
    await db.execute(sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id,reason,custodian)
    VALUES(${tenant},'learner',${child},'fixture hold','fixture')`);
    assert.equal((await h.post()).json().ok, false);
    assert.equal(
      (await db.execute(sql`SELECT 1 FROM family_erasure_owner_tasks WHERE dsar_id=${h.dsarId}`))
        .length,
      0,
    );
    await db.execute(sql`UPDATE legal_holds SET released_at=now() WHERE tenant_id=${tenant}`);
    assert.equal((await h.post()).json().ok, false);
    await db.execute(sql`INSERT INTO email_outbox(to_email,tenant_id,status,tag,metadata) VALUES
    ('safety@synthetic.example',${tenant},'pending','speech_buddy_safety',${JSON.stringify({ learnerId: child })}::jsonb)`);
    assert.equal((await h.post()).json().ok, false);
    const [safety] = await db.execute(
      sql`SELECT status FROM email_outbox WHERE tenant_id=${tenant} AND tag='speech_buddy_safety'`,
    );
    assert.equal(safety.status, "pending");
    await db.execute(
      sql`UPDATE email_outbox SET status='sent' WHERE tenant_id=${tenant} AND tag='speech_buddy_safety'`,
    );
    const [task] = await db.execute(
      sql`SELECT status,provider_refs FROM family_erasure_owner_tasks WHERE dsar_id=${h.dsarId}`,
    );
    assert.equal(task.status, "queued");
    assert.deepEqual(task.provider_refs, ["sendgrid:abc123"]);
    assert.equal(
      (
        await db.execute(
          sql`SELECT 1 FROM email_outbox WHERE tenant_id=${tenant} AND status='superseded'`,
        )
      ).length,
      1,
    );
    await h.confirm(true);
    assert.equal((await h.post()).json().ok, false);
    await h.confirm();
    const done = await h.post();
    assert.equal(done.statusCode, 200, done.body);
    assert.deepEqual(
      Object.fromEntries(Object.keys(h.body).map((k) => [k, done.json()[k]])),
      h.body,
    );
    assert.equal(done.json().counts.messages, 1);
    assert.equal(done.json().counts.message_replays, 1);
    assert.equal(done.json().counts.email_outbox, 3);
    assert.deepEqual(
      (
        await db.execute(
          sql`SELECT body FROM messages WHERE thread_id IN (${siblingThread},${schoolThread}) ORDER BY body`,
        )
      ).map((r) => r.body),
      ["School-controlled content", "Sibling content"],
    );
    assert.equal(
      (await db.execute(sql`SELECT 1 FROM email_outbox WHERE tenant_id=${tenant}`)).length,
      1,
    );
    assert.equal((await h.post()).json().ok, true);
  },
);

test(
  "erasing an adult preserves the other adult's contributions and school records, and reconciles later sends",
  { skip },
  async (t) => {
    const h = await fixture(t, "user");
    const { db, tenant, school, parent, helper } = h;
    const shared = randomUUID(),
      separate = randomUUID();
    await db.execute(sql`INSERT INTO message_threads(id,tenant_id,created_by_user_id,subject)
    VALUES (${shared},${tenant},${parent},'Private name'),(${separate},${school},${parent},'School')`);
    await db.execute(sql`INSERT INTO message_thread_participants(thread_id,user_id)
    VALUES (${shared},${parent}),(${shared},${helper}),(${separate},${parent})`);
    await db.execute(sql`INSERT INTO messages(thread_id,sender_user_id,body) VALUES
    (${shared},${parent},'Personal'),(${shared},${helper},'Other contribution'),(${separate},${parent},'School copy')`);
    assert.equal((await h.post()).json().ok, false);
    await h.confirm();
    await db.execute(sql`INSERT INTO email_outbox(tenant_id,to_email,status,provider_message_id)
    VALUES (${tenant},${parent + "@family.example"},'sent','sendgrid:new-ref')`);
    assert.equal((await h.post()).json().ok, false);
    await h.confirm();
    const receipt = await h.post();
    assert.equal(receipt.statusCode, 200, receipt.body);
    assert.equal(receipt.json().anonymizedCounts.message_threads, 1);
    assert.equal(receipt.json().counts.message_thread_participants, 1);
    assert.deepEqual(
      (
        await db.execute(
          sql`SELECT body FROM messages WHERE thread_id IN (${shared},${separate}) ORDER BY body`,
        )
      ).map((r) => r.body),
      ["Other contribution", "School copy"],
    );
    const [thread] = await db.execute(
      sql`SELECT created_by_user_id,subject FROM message_threads WHERE id=${shared}`,
    );
    assert.notEqual(thread.created_by_user_id, parent);
    assert.equal(thread.subject, "Conversation");
  },
);
