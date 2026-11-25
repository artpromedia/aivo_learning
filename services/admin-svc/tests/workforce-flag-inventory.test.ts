import test from "node:test";
import assert from "node:assert/strict";
import type { FastifyReply, FastifyRequest } from "fastify";
import { withAuditedFlagInventory } from "../src/lib/legacy-staff-boundary.js";

test("flag inventory checks live session, assignment, scope and permission before reading", async (t) => {
  const oldIdentity = process.env.IDENTITY_SVC_URL;
  const oldEnvironment = process.env.AIVO_DEPLOYMENT_ENV;
  process.env.IDENTITY_SVC_URL = "https://identity.invalid";
  process.env.AIVO_DEPLOYMENT_ENV = "example";
  const key = "environment:example/service:admin-svc";
  const now = Date.now();
  const principal = { realm:"workforce", active:true, staffId:"staff-a",sessionId:"session-a",assignmentId:"assignment-a",
    epoch:3,policyVersion:"workforce.v1", authenticatedAtMs:now-10_000,lastActiveAtMs:now-5000,expiresAtMs:now+30_000,
    mfaAtMs:now-10_000, phishingResistant:true };
  const assignment = {id:"assignment-a", staffId:"staff-a",role:"ops",currentEpoch:3, policyVersion:"workforce.v1",
    active:true, startsAtMs:now-20_000, expiresAtMs:null,kind:"permanent",permissions:["featureFlags.view"], scopeKeys:[key]};
  let response = {principal, assignment, scopeKeys:[key]};
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json(response));
  let current: typeof response | null | undefined;
  let failAudit = false, failCommit = false, lastCalls: string[] = [];
  async function gate() {
    let code = 200;
    lastCalls = [];
    const db = { async transaction<T>(work: (tx:{execute():Promise<unknown>})=>Promise<T>) {
      let count = 0;
      const tx = { async execute() {
        if (++count === 1 && response && fetchMock.mock.calls.length && !authorityOffline) {
          lastCalls.push("lock-current-authority");
          return [{ctx:current === undefined ? response : current}];
        }
        lastCalls.push("append-audit");
        if (failAudit) throw new Error("synthetic ledger outage");
        return [{receipt:{eventHash:"fixture-hash"}}];
      }};
      const result = await work(tx);
      if (failCommit) throw new Error("synthetic commit failure");
      lastCalls.push("commit");
      return result;
    }};
    const result = await withAuditedFlagInventory(db, {headers:{authorization:"Bearer test"}} as FastifyRequest,
      {code(n:number){code=n;return this;},send() {return this;}} as FastifyReply,
      async () => {lastCalls.push("project"); return {flags:["fixtureFlag"]};});
    if (code !== 200) assert.equal(Object.hasOwn(result as object,"flags"),false);
    return code;
  }
  let authorityOffline = false;
  try {
    assert.equal(await gate(), 200);
    assert.deepEqual(lastCalls,["lock-current-authority","project","append-audit","commit"]);
    current = null;
    assert.equal(await gate(),403);
    assert.deepEqual(lastCalls,["lock-current-authority","append-audit","commit"]);
    current = undefined;
    failAudit = true;
    assert.equal(await gate(),503);
    assert.deepEqual(lastCalls,["lock-current-authority","project","append-audit"]);
    failAudit = false;
    failCommit = true;
    assert.equal(await gate(),503);
    failCommit = false;
    for (const changes of [{role:"marketing"}, {permissions:[]}, {currentEpoch:4}, {scopeKeys:["other"]}]) {
      const narrowed = {...assignment,...changes};
      response = {principal, assignment:narrowed,scopeKeys:narrowed.scopeKeys};
      assert.equal(await gate(),403);
    }
    response = {principal:{...principal, phishingResistant:false}, assignment,scopeKeys:[key]};
    assert.equal(await gate(),403);
    authorityOffline = true;
    fetchMock.mock.mockImplementation(async () => new Response(null,{status:503}));
    assert.equal(await gate(),503);
  } finally {
    if (oldIdentity === undefined) delete process.env.IDENTITY_SVC_URL; else process.env.IDENTITY_SVC_URL = oldIdentity;
    if (oldEnvironment === undefined) delete process.env.AIVO_DEPLOYMENT_ENV; else process.env.AIVO_DEPLOYMENT_ENV = oldEnvironment;
  }
});
