import Fastify from "fastify";
import assert from "node:assert/strict";
import { test } from "node:test";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { registerDiscoveryServingRoute } from "../src/routes/discovery-serving.js";

const id = "11111111-2222-4333-8444-555555555555";
const path = "/internal/discovery/serving/" + id + "/" + id;
async function server(rows: object[]) {
  const app = Fastify();
  let queries = 0;
  app.decorate("db", { async execute() { queries++; return rows; } });
  await registerDiscoveryServingRoute(app);
  return { app, count: () => queries };
}
test("private projection rejects a public caller before reading any account", async () => {
  const {app,count} = await server([]);
  try {
    assert.equal((await app.inject({url:path})).statusCode,403);
    assert.equal(count(),0);
  } finally { await app.close(); }
});
const headers = {"x-service-token": internalSenderSecret("INTERNAL_SERVICE_TOKEN")};
for (const [name,rows] of [["unknown",[]],["ambiguous",[{id},{id}]]] as const) {
  test(name + " identity has no serving projection", async () => {
    const {app} = await server([...rows]);
    try { assert.equal((await app.inject({url:path,headers})).statusCode,404); }
    finally { await app.close(); }
  });
}
test("pending profile remains private, and a generated pending run never invokes legacy fallback", async () => {
  const {app} = await server([{managed:true,phase:"review",session:id, snapshot:{unreleased:"private"}}]);
  try {
    const reply=await app.inject({url:path,headers});
    assert.deepEqual(reply.json(),{kind:"held",stage:"review",session:id});
    assert.equal(reply.headers["cache-control"],"private, no-store");
  } finally {await app.close();}
});
test("a retained approved revision supplies the approved run during another discovery", async () => {
  const snapshot = {version:4,mastery_levels:{reading:0.5}};
  const {app} = await server([{managed:true,phase:"activity",session:"new-run",revision:id,
    approvedSession:"prior-run",approvedAt:"2026-01-01T12:00:00Z",snapshot}]);
  try {
    const res=await app.inject({url:path,headers});
    assert.deepEqual(res.json(),{kind:"active",revision:id,session:"prior-run",approvedAt:"2026-01-01T12:00:00Z",snapshot});
  } finally { await app.close(); }
});

test("limited evidence and withdrawn access do not look like pending adult approval", async () => {
  for (const [phase,stage] of [["needs_evidence","needs_evidence"],["approved","access"]]) {
    const {app}=await server([{managed:true,phase,session:id,revision:null}]);
    try {assert.deepEqual((await app.inject({url:path,headers})).json(),{kind:"held",stage,session:id});}
    finally {await app.close();}
  }
});
