import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { createDb, tenants, users, learners } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerPrivacyExecutionRoutes } from "../src/routes/privacy-execution.js";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
test(
  "privacy HTTP requires enforced step-up, current independent reviewers and explicit tenant context",
  { skip: !db },
  async () => {
    await initKeys();
    const [tenant, other] = await db!
      .insert(tenants)
      .values([
        { name: "HTTP Privacy", type: "B2C_FAMILY" },
        { name: "Other", type: "B2C_FAMILY" },
      ])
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
    const sid = randomUUID();
    const header = async (user: any) => ({
      authorization: `Bearer ${await signJWT({ sub: user.id, role: user.role, tenantId: tenant.id, sid })}`,
      "x-step-up-token": "fixture-step-up",
    });
    const ha = await header(a),
      hb = await header(b);
    // Every transaction's COMMIT is held back, as it is on a loaded database
    // (the launch-backend job runs six DB files at once): a route answering
    // from inside its transaction callback answers before its write is
    // visible, and the next request acting on that answer misses the row
    // (propose's 201 once did this, so approve read 404 policy_not_found).
    const slowCommitDb = new Proxy(db!, {
      get(target: any, prop, receiver) {
        if (prop !== "transaction") return Reflect.get(target, prop, receiver);
        return (cb: (tx: any) => Promise<unknown>, config?: unknown) =>
          target.transaction(async (tx: any) => {
            const out = await cb(tx);
            await new Promise((resolve) => setTimeout(resolve, 150));
            return out;
          }, config);
      },
    });
    const app = Fastify();
    registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc" });
    registerPrivacyExecutionRoutes(app, slowCommitDb);
    const original = globalThis.fetch;
    let skipped = false;
    let last: any;
    globalThis.fetch = async (_url, init) => {
      last = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          valid: true,
          skipped,
          jti: randomUUID(),
          scope: "data:erase",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
    const policy = {
      version: randomUUID(),
      externalOwners: [],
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
      skipped = true;
      assert.equal(
        (
          await app.inject({
            method: "POST",
            url: "/api/governance/execution/policies",
            headers: ha,
            payload: policy,
          })
        ).statusCode,
        401,
      );
      skipped = false;
      const proposed = await app.inject({
        method: "POST",
        url: "/api/governance/execution/policies",
        headers: ha,
        payload: policy,
      });
      assert.equal(proposed.statusCode, 201, proposed.body);
      assert.equal(last.callerRole, "PLATFORM_ADMIN");
      assert.equal(last.callerSid, sid);
      const id = proposed.json().id;
      assert.equal(
        (
          await app.inject({
            method: "POST",
            url: `/api/governance/execution/policies/${id}/approve`,
            headers: ha,
          })
        ).statusCode,
        403,
      );
      const approved = await app.inject({
        method: "POST",
        url: `/api/governance/execution/policies/${id}/approve`,
        headers: hb,
      });
      assert.equal(approved.statusCode, 200, approved.body);
      const job = await app.inject({
        method: "POST",
        url: "/api/governance/execution/jobs",
        headers: { ...ha, "idempotency-key": randomUUID() },
        payload: {
          tenantId: tenant.id,
          subjectId: child.id,
          operation: "retention",
          policyId: id,
        },
      });
      assert.equal(job.statusCode, 201, job.body);
      const url = `/api/governance/execution/jobs/${job.json().id}`;
      assert.equal((await app.inject({ url, headers: ha })).statusCode, 400);
      assert.equal(
        (await app.inject({ url: url + `?tenantId=${other.id}`, headers: ha }))
          .statusCode,
        404,
      );
      assert.equal(
        (await app.inject({ url: url + `?tenantId=${tenant.id}`, headers: ha }))
          .statusCode,
        200,
      );
      assert.equal(
        (
          await app.inject({
            method: "POST",
            url: `/api/governance/execution/policies/${id}/revoke`,
            headers: hb,
          })
        ).statusCode,
        200,
      );
      const blocked = await app.inject({
        method: "POST",
        url: url + "/run",
        headers: ha,
        payload: { tenantId: tenant.id },
      });
      assert.equal(blocked.statusCode, 409, blocked.body);
    } finally {
      globalThis.fetch = original;
      await app.close();
    }
  },
);
