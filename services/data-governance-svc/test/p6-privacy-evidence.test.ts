/**
 * P6 (D05 handoff) — governance execution evidence reads against the real
 * routes + Postgres:
 *
 *   - GET /api/governance/execution/policies?status=approved returns
 *     privacy-policies/v1: an approved row carries a dated approver other
 *     than the proposer, external owners and the class count; an unfiltered
 *     read shows draft/revoked rows under their honest status;
 *   - GET /api/governance/execution/jobs?tenantId= returns privacy-jobs/v1
 *     scoped to the REQUESTED tenant only (another tenant reads empty, a
 *     missing tenantId is the audited global list since C6, a bad cursor 400);
 *   - the known-job detail now carries the derived camelCase evidence:
 *     scopeKind "scoped", fullDsarConfirmed false (a scoped job can never
 *     fulfill a full DSAR), owners from the plan, unclassified mapping,
 *     objectStores, blockReason and allowedActions — all beside the legacy
 *     snake-case row, never replacing it.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { createDb, tenants, users, learners } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerPrivacyExecutionRoutes } from "../src/routes/privacy-execution.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

test("P6: policy list, tenant-scoped job list and derived job evidence", { skip: !db }, async () => {
  await initKeys();
  const [tenant, other] = await db!
    .insert(tenants)
    .values([
      { name: "P6 Privacy", type: "B2C_FAMILY" },
      { name: "P6 Other", type: "B2C_FAMILY" },
    ])
    .returning();
  const [a, b, u] = await db!
    .insert(users)
    .values([
      { tenantId: tenant.id, name: "P6 Proposer", role: "PLATFORM_ADMIN" },
      { tenantId: tenant.id, name: "P6 Reviewer", role: "PLATFORM_ADMIN" },
      { tenantId: tenant.id, name: "P6 Child", role: "LEARNER" },
    ])
    .returning();
  const [child] = await db!
    .insert(learners)
    .values({ tenantId: tenant.id, userId: u.id, parentId: a.id, name: "P6 Child" })
    .returning();
  const sid = randomUUID();
  const header = async (user: any) => ({
    authorization: `Bearer ${await signJWT({ sub: user.id, role: user.role, tenantId: tenant.id, sid })}`,
    "x-step-up-token": "fixture-step-up",
  });
  const ha = await header(a);
  const hb = await header(b);
  const app = Fastify();
  registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc" });
  registerPrivacyExecutionRoutes(app, db);
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ valid: true, jti: randomUUID(), scope: "data:erase" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const policy = {
    version: randomUUID(),
    externalOwners: ["identity-svc"],
    classes: [
      {
        table: "learner_provision_operations",
        owner: "identity-svc",
        disposition: "purge",
        basis: "Approved receipt retention for this declared class",
        retentionDays: 30,
        exportFields: ["status_code", "created_at"],
      },
    ],
  };
  try {
    const proposed = await app.inject({
      method: "POST",
      url: "/api/governance/execution/policies",
      headers: ha,
      payload: policy,
    });
    assert.equal(proposed.statusCode, 201, proposed.body);
    const policyId = proposed.json().id;

    // Draft: eligible list is EMPTY; the unfiltered list shows it as draft.
    const empty = await app.inject({
      url: "/api/governance/execution/policies?status=approved",
      headers: ha,
    });
    assert.equal(empty.statusCode, 200, empty.body);
    assert.equal(empty.json().contract, "privacy-policies/v1");
    assert.equal(
      empty.json().policies.some((p: any) => p.id === policyId),
      false,
      "a draft is never listed as approved",
    );
    const unfiltered = await app.inject({ url: "/api/governance/execution/policies", headers: ha });
    const draftRow = unfiltered.json().policies.find((p: any) => p.id === policyId);
    assert.equal(draftRow.status, "draft");

    const approved = await app.inject({
      method: "POST",
      url: `/api/governance/execution/policies/${policyId}/approve`,
      headers: hb,
    });
    assert.equal(approved.statusCode, 200, approved.body);

    const list = await app.inject({
      url: "/api/governance/execution/policies?status=approved",
      headers: ha,
    });
    const row = list.json().policies.find((p: any) => p.id === policyId);
    assert.ok(row, "the approved policy is listed");
    assert.equal(row.status, "approved");
    assert.equal(row.proposedBy, a.id);
    assert.equal(row.approvedBy, b.id);
    assert.ok(row.approvedAt, "approval is dated");
    assert.equal(row.revokedAt, null);
    assert.deepEqual(row.externalOwners, ["identity-svc"]);
    assert.equal(row.classCount, 1);

    // One retention job for THIS tenant.
    const job = await app.inject({
      method: "POST",
      url: "/api/governance/execution/jobs",
      headers: { ...ha, "idempotency-key": randomUUID() },
      payload: { tenantId: tenant.id, subjectId: child.id, operation: "erase", policyId },
    });
    assert.equal(job.statusCode, 201, job.body);
    const jobId = job.json().id;

    const jobs = await app.inject({
      url: `/api/governance/execution/jobs?tenantId=${tenant.id}`,
      headers: ha,
    });
    assert.equal(jobs.statusCode, 200, jobs.body);
    assert.equal(jobs.json().contract, "privacy-jobs/v1");
    const listed = jobs.json().jobs.find((j: any) => j.id === jobId);
    assert.ok(listed, "the tenant's job is listed");
    assert.equal(listed.tenantId, tenant.id);
    assert.equal(listed.operation, "erase");

    const foreign = await app.inject({
      url: `/api/governance/execution/jobs?tenantId=${other.id}`,
      headers: ha,
    });
    assert.equal(
      foreign.json().jobs.some((j: any) => j.id === jobId),
      false,
      "another tenant's list never carries this job",
    );
    // C6 (WS3): without tenantId the operator reads the audited global list.
    const global = await app.inject({ url: "/api/governance/execution/jobs", headers: ha });
    assert.equal(global.statusCode, 200, global.body);
    assert.deepEqual(global.json().scope, { kind: "global" });
    assert.equal(
      (
        await app.inject({
          url: `/api/governance/execution/jobs?tenantId=${tenant.id}&cursor=%25%25`,
          headers: ha,
        })
      ).statusCode,
      400,
      "a malformed cursor is refused",
    );

    // Detail: legacy row + derived camelCase evidence.
    const detail = await app.inject({
      url: `/api/governance/execution/jobs/${jobId}?tenantId=${tenant.id}`,
      headers: ha,
    });
    assert.equal(detail.statusCode, 200, detail.body);
    const d = detail.json();
    assert.equal(d.id, jobId);
    assert.equal(d.tenant_id, tenant.id, "the legacy snake-case row stays");
    assert.equal(d.scopeKind, "scoped");
    assert.equal(d.fullDsarConfirmed, false, "a scoped job can never fulfill a full DSAR");
    assert.deepEqual(
      d.owners.map((o: any) => ({ owner: o.owner, state: o.state })),
      [{ owner: "identity-svc", state: "pending" }],
    );
    assert.ok(Array.isArray(d.unclassified));
    assert.ok(Array.isArray(d.legalHolds));
    assert.ok(Array.isArray(d.objectStores));
    assert.ok(Array.isArray(d.checkpoints));
    assert.ok(d.allowedActions.includes("cancel"), JSON.stringify(d.allowedActions));
    if (d.status === "planned") assert.ok(d.allowedActions.includes("run"));
  } finally {
    globalThis.fetch = original;
    await app.close();
  }
});
