import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDb, tenants, users, learners } from "@aivo/db";
import { sql } from "drizzle-orm";
import {
  planPrivacyExecution,
  executePrivacyBatch,
  validatePrivacyManifest,
  privacyManifestDigest,
} from "../src/services/privacy-execution.js";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
test("privacy manifests cannot export credential or complete-response material", () => {
  const p = {
    version: "policy-v1",
    externalOwners: [],
    classes: [
      {
        table: "learner_provision_operations",
        owner: "identity-svc",
        disposition: "purge",
        basis: "Delete expired operation receipts",
        exportFields: ["response_json"],
        retentionDays: 30,
      },
    ],
  };
  assert.equal(validatePrivacyManifest(p), false);
  p.classes[0].exportFields = ["created_at", "status_code"];
  assert.equal(validatePrivacyManifest(p), true);
  p.classes[0].table = "mfa_codes";
  p.classes[0].exportFields = ["code"];
  assert.equal(validatePrivacyManifest(p), false);
  p.classes[0].exportFields = ["created_at", "expires_at"];
  assert.equal(validatePrivacyManifest(p), true);
  p.classes[0].table = "mfa_recovery_codes";
  p.classes[0].exportFields = ["code_hash"];
  assert.equal(validatePrivacyManifest(p), false);
});
test(
  "bounded retention resumes across a late legal hold and composite keys preserve a sibling",
  { skip: !db },
  async () => {
    const [tenant] = await db!
      .insert(tenants)
      .values({ name: "Privacy execution", type: "B2C_FAMILY" })
      .returning();
    const [a, b, u, v] = await db!
      .insert(users)
      .values([
        { tenantId: tenant.id, name: "Proposer", role: "PLATFORM_ADMIN" },
        { tenantId: tenant.id, name: "Reviewer", role: "PLATFORM_ADMIN" },
        { tenantId: tenant.id, name: "Child A", role: "LEARNER" },
        { tenantId: tenant.id, name: "Child B", role: "LEARNER" },
      ])
      .returning();
    const [child, sibling] = await db!
      .insert(learners)
      .values([
        { tenantId: tenant.id, userId: u.id, parentId: a.id, name: "Child A" },
        { tenantId: tenant.id, userId: v.id, parentId: a.id, name: "Child B" },
      ])
      .returning();
    for (let i = 0; i < 206; i++)
      await db!.execute(
        sql`INSERT INTO learner_provision_operations(tenant_id,actor_id,operation_hash,body_hash,learner_id,status_code,response_json,created_at) VALUES(${tenant.id}::uuid,${a.id}::uuid,${String(i).padStart(64, "0")},${"a".repeat(64)},${i === 205 ? sibling.id : child.id}::uuid,200,'{}',now()-interval '60 days')`,
      );
    const manifest = {
      version: randomUUID(),
      externalOwners: [],
      classes: [
        {
          table: "learner_provision_operations",
          owner: "identity-svc",
          disposition: "purge",
          basis: "Approved expiry of learner creation retry receipts",
          exportFields: ["status_code", "created_at"],
          retentionDays: 30,
        },
      ],
    };
    const hash = privacyManifestDigest(manifest);
    const policies = await db!.execute(
      sql`INSERT INTO privacy_execution_policies(version,manifest_json,manifest_hash,proposed_by,approved_by,approved_at) VALUES(${manifest.version},${JSON.stringify(manifest)}::jsonb,${hash},${a.id}::uuid,${b.id}::uuid,now()) RETURNING id`,
    );
    const input = {
      tenantId: tenant.id,
      subjectId: child.id,
      operation: "retention" as const,
      policyId: policies[0].id,
      actorId: a.id,
      operationKey: randomUUID(),
    };
    const job = await planPrivacyExecution(db, input);
    assert.equal(job.status, "planned");
    assert.equal((await planPrivacyExecution(db, input)).id, job.id);
    assert.equal(
      (await executePrivacyBatch(db, job.id, tenant.id)).status,
      "partial",
    );
    const holds = await db!.execute(
      sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id,reason,custodian) VALUES(${tenant.id}::uuid,'learner',${child.id},'Case review','Test reviewer') RETURNING id`,
    );
    assert.equal(
      (await executePrivacyBatch(db, job.id, tenant.id)).status,
      "blocked",
    );
    await db!.execute(
      sql`UPDATE legal_holds SET released_at=now(),released_by='reviewer',release_reason='Review complete' WHERE id=${holds[0].id}::uuid`,
    );
    assert.equal(
      (await executePrivacyBatch(db, job.id, tenant.id)).status,
      "complete",
    );
    const remaining = await db!.execute(
      sql`SELECT learner_id FROM learner_provision_operations WHERE tenant_id=${tenant.id}::uuid`,
    );
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].learner_id, sibling.id);
  },
);

test(
  "database erasure fences reject delayed writes and preserve unrelated subjects",
  { skip: !db },
  async () => {
    const [tenant] = await db!
      .insert(tenants)
      .values({ name: "Fence test", type: "B2C_FAMILY" })
      .returning();
    const [a, b, u, v] = await db!
      .insert(users)
      .values([
        { tenantId: tenant.id, name: "Operator", role: "PLATFORM_ADMIN" },
        { tenantId: tenant.id, name: "Reviewer", role: "PLATFORM_ADMIN" },
        { tenantId: tenant.id, name: "Erased", role: "LEARNER" },
        { tenantId: tenant.id, name: "Sibling", role: "LEARNER" },
      ])
      .returning();
    const [child, sibling] = await db!
      .insert(learners)
      .values([
        { tenantId: tenant.id, userId: u.id, parentId: a.id, name: "Erased" },
        { tenantId: tenant.id, userId: v.id, parentId: a.id, name: "Sibling" },
      ])
      .returning();
    const manifest = {
      version: randomUUID(),
      externalOwners: [],
      classes: [
        {
          table: "learner_provision_operations",
          owner: "identity-svc",
          disposition: "purge",
          basis: "Approved synthetic erasure test receipts",
          exportFields: [],
          retentionDays: 30,
        },
      ],
    };
    const policies = await db!.execute(
      sql`INSERT INTO privacy_execution_policies(version,manifest_json,manifest_hash,proposed_by,approved_by,approved_at) VALUES(${manifest.version},${JSON.stringify(manifest)}::jsonb,${privacyManifestDigest(manifest)},${a.id}::uuid,${b.id}::uuid,now()) RETURNING id`,
    );
    const jobs = await db!.execute(
      sql`INSERT INTO privacy_execution_jobs(tenant_id,subject_id,operation,policy_id,requested_by,operation_hash,request_hash,plan_json,status) VALUES(${tenant.id}::uuid,${child.id}::uuid,'erase',${policies[0].id}::uuid,${a.id}::uuid,${"b".repeat(64)},${"c".repeat(64)},'{}','complete') RETURNING id`,
    );
    await db!.execute(
      sql`INSERT INTO privacy_erasure_fences(tenant_id,subject_id,job_id) VALUES(${tenant.id}::uuid,${child.id}::uuid,${jobs[0].id}::uuid),(${tenant.id}::uuid,${u.id}::uuid,${jobs[0].id}::uuid)`,
    );
    const write = (learnerId: string) =>
      db!.execute(
        sql`INSERT INTO learner_provision_operations(tenant_id,actor_id,operation_hash,body_hash,learner_id,status_code,response_json) VALUES(${tenant.id}::uuid,${a.id}::uuid,${randomUUID().replaceAll("-", "").padEnd(64, "0")},${"a".repeat(64)},${learnerId}::uuid,200,'{}')`,
      );
    await assert.rejects(
      write(child.id),
      (error: any) => error.cause?.message === "subject_erasure_fenced",
    );
    await write(sibling.id);
    await assert.rejects(
      db!.execute(
        sql`UPDATE users SET name='resurrected' WHERE id=${u.id}::uuid`,
      ),
      (error: any) => error.cause?.message === "subject_erasure_fenced",
    );
    assert.equal(
      (
        await db!.execute(
          sql`SELECT count(*)::int n FROM learner_provision_operations WHERE tenant_id=${tenant.id}::uuid`,
        )
      )[0].n,
      1,
    );
  },
);
