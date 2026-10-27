import { withIsolatedAdjustmentPolicy } from "./helpers/adjustment-policy-fixture.js";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { createDb, tenants, users } from "@aivo/db";
import { initKeys, signJWT, verifyJWT } from "@aivo/security";
import { registerAdjustmentPolicyRoutes } from "../src/routes/adjustment-policies.js";
import { PROPOSED_ADJUSTMENT_POLICY } from "../src/lib/adjustment-policy.js";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
test(
  "billing policy approval requires enforced step-up and a different current platform administrator",
  { skip: !db },
  async () => {
    await withIsolatedAdjustmentPolicy(db, async (db) => {
      await initKeys();
      const [tenant] = await db!
        .insert(tenants)
        .values({ name: "Policy review", type: "B2C_FAMILY" })
        .returning();
      const [a, b, parent] = await db!
        .insert(users)
        .values([
          { tenantId: tenant.id, name: "Proposer", role: "PLATFORM_ADMIN" },
          { tenantId: tenant.id, name: "Reviewer", role: "PLATFORM_ADMIN" },
          { tenantId: tenant.id, name: "Parent", role: "PARENT" },
        ])
        .returning();
      const headers = async (u: any) => ({
        authorization: `Bearer ${await signJWT({ sub: u.id, role: u.role, tenantId: tenant.id, sid: randomUUID() })}`,
        "x-step-up-token": "fixture-proof",
      });
      const app = Fastify();
      registerAdjustmentPolicyRoutes(
        app,
        db,
        async (req: any, reply: any) => {
          try {
            return await verifyJWT(req.headers.authorization.slice(7));
          } catch {
            reply.code(401).send({ error: "unauthorized" });
            return null;
          }
        },
        async (_u: any, req: any, reply: any, enforced: boolean) => {
          assert.equal(enforced, true);
          if (req.headers["x-step-up-token"] !== "fixture-proof") {
            reply.code(401).send({ error: "step_up_required" });
            return false;
          }
          return true;
        },
      );
      const path = "/api/billing/admin/adjustment-policies",
        version = randomUUID(),
        payload = { version, policy: PROPOSED_ADJUSTMENT_POLICY };
      try {
        const ha = await headers(a),
          hb = await headers(b);
        assert.equal(
          (
            await app.inject({
              method: "POST",
              url: path,
              headers: { authorization: ha.authorization },
              payload,
            })
          ).statusCode,
          401,
        );
        assert.equal(
          (
            await app.inject({
              method: "POST",
              url: path,
              headers: await headers(parent),
              payload,
            })
          ).statusCode,
          403,
        );
        const draft = await app.inject({
          method: "POST",
          url: path,
          headers: ha,
          payload,
        });
        assert.equal(draft.statusCode, 201, draft.body);
        assert.equal(
          (
            await app.inject({
              method: "POST",
              url: `${path}/${version}/approve`,
              headers: ha,
            })
          ).statusCode,
          403,
        );
        const approved = await app.inject({
          method: "POST",
          url: `${path}/${version}/approve`,
          headers: hb,
        });
        assert.equal(approved.statusCode, 200, approved.body);
        assert.equal(
          (
            await app.inject({
              method: "POST",
              url: `${path}/${version}/approve`,
              headers: hb,
            })
          ).statusCode,
          409,
        );
      } finally {
        await app.close();
      }
    });
  },
);
