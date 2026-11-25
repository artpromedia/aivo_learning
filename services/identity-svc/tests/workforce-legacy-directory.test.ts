import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { registerAdminRoutes } from "../src/routes/admin.js";

const id = "00000000-0000-4000-a000-000000000001";
const other = "00000000-0000-4000-a000-000000000002";
const paths = ["/api/admin/stats","/api/admin/users",`/api/admin/users/${id}`,"/api/admin/learners",
  `/api/admin/learners/${id}`,"/api/admin/tenants",`/api/admin/tenants/${id}`];

test("named legacy directories deny workforce only accounts before reading customer tables", async () => {
  const app = Fastify();
  let reads = 0;
  app.decorate("db", { select() { reads++; throw new Error("unexpected directory read"); } });
  await registerAdminRoutes(app);
  try {
    const token = await signJWT({sub:id, tenantId:other, sid:id, role:"MARKETING", permissions:["*"]});
    for (const url of paths) {
      const res = await app.inject({method:"GET", url, headers:{authorization:`Bearer ${token}`}});
      assert.equal(res.statusCode,403,url);
      if (url === "/api/admin/tenants") {
        // The tenant list also serves platform tenant management, so a staff
        // token meets the canonical capability decision: a `*` bag is never
        // role authority, so it carries no tenants.read.
        assert.deepEqual(res.json(),{error:"forbidden",required_capability:"tenants.read",reason:"missing_permission"});
      } else {
        assert.deepEqual(res.json(),{error:"forbidden"});
      }
    }
    assert.equal(reads,0);
  } finally { await app.close(); }
});
