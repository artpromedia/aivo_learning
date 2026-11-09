import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDb, tenants, users, learners } from "@aivo/db";
import { sql } from "drizzle-orm";
import {
  planPrivacyExecution,
  executePrivacyBatch,
  privacyManifestDigest,
} from "../src/services/privacy-execution.js";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
test(
  "a new cascading constraint cannot erase unreviewed child rows after a job is planned",
  { skip: !db },
  async () => {
    const [tenant] = await db!
      .insert(tenants)
      .values({ name: "Cascade guard", type: "B2C_FAMILY" })
      .returning();
    const [a, b, u] = await db!
      .insert(users)
      .values([
        { tenantId: tenant.id, name: "Proposer", role: "PLATFORM_ADMIN" },
        { tenantId: tenant.id, name: "Reviewer", role: "PLATFORM_ADMIN" },
        { tenantId: tenant.id, name: "Child", role: "LEARNER" },
      ])
      .returning();
    const [child] = await db!
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: u.id,
        parentId: a.id,
        name: "Child",
      })
      .returning();
    const key = "a".repeat(64);
    await db!.execute(
      sql`INSERT INTO learner_provision_operations(tenant_id,actor_id,operation_hash,body_hash,learner_id,status_code,response_json,created_at) VALUES(${tenant.id}::uuid,${a.id}::uuid,${key},${"b".repeat(64)},${child.id}::uuid,200,'{}',now()-interval '60 days')`,
    );
    const manifest = {
      version: randomUUID(),
      externalOwners: [],
      classes: [
        {
          table: "learner_provision_operations",
          owner: "identity-svc",
          disposition: "purge",
          basis: "Approved expired operation receipt retention",
          exportFields: [],
          retentionDays: 30,
        },
      ],
    };
    const policies = await db!.execute(
      sql`INSERT INTO privacy_execution_policies(version,manifest_json,manifest_hash,proposed_by,approved_by,approved_at) VALUES(${manifest.version},${JSON.stringify(manifest)}::jsonb,${privacyManifestDigest(manifest)},${a.id}::uuid,${b.id}::uuid,now()) RETURNING id`,
    );
    const job = await planPrivacyExecution(db, {
      tenantId: tenant.id,
      subjectId: child.id,
      operation: "retention",
      policyId: policies[0].id,
      actorId: a.id,
      operationKey: randomUUID(),
    });
    const table = "privacy_cascade_fixture_" + randomUUID().replaceAll("-", "");
    try {
      await db!.execute(
        sql`CREATE TABLE ${sql.identifier(table)} (tenant_id uuid,actor_id uuid,operation_hash varchar(64),FOREIGN KEY(tenant_id,actor_id,operation_hash) REFERENCES learner_provision_operations(tenant_id,actor_id,operation_hash) ON DELETE CASCADE)`,
      );
      await db!.execute(
        sql`INSERT INTO ${sql.identifier(table)} VALUES(${tenant.id}::uuid,${a.id}::uuid,${key})`,
      );
      await assert.rejects(
        executePrivacyBatch(db, job.id, tenant.id),
        /privacy_cascade_rows_remain/,
      );
      assert.equal(
        (
          await db!.execute(
            sql`SELECT count(*)::int n FROM ${sql.identifier(table)}`,
          )
        )[0].n,
        1,
      );
      assert.equal(
        (
          await db!.execute(
            sql`SELECT count(*)::int n FROM learner_provision_operations WHERE tenant_id=${tenant.id}::uuid`,
          )
        )[0].n,
        1,
      );
    } finally {
      await db!.execute(sql`DROP TABLE IF EXISTS ${sql.identifier(table)}`);
    }
  },
);
