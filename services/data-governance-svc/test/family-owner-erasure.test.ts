import assert from "node:assert/strict";
import { generateKeyPairSync, sign, randomUUID } from "node:crypto";
import test from "node:test";
import Fastify from "fastify";
import { closeDb, createDb } from "@aivo/db";
import { sql } from "drizzle-orm";
import { registerFamilyOwnerProof } from "../src/routes/family-owner-proof.js";
import { createFamilyOwnerFetch } from "../src/services/family-owner-erasure.js";
import { attemptProcessorDelivery } from "../src/services/family-owner-dispatch.js";
import type { Proof } from "../src/services/family-owner-proof.js";

const url = process.env.AIVO_DELETION_TEST_DB;
test(
  "family DSAR purges linked replay data and requires actual delivery plus independently signed processor evidence",
  { skip: !url },
  async () => {
    const db = createDb(url!);
    const rollback = new Error("discard isolated fixtures");
    const key = generateKeyPairSync("ed25519");
    const publicKey = key.publicKey.export({ type: "spki", format: "pem" }).toString();
    const old = process.env.FAMILY_ERASURE_OWNER_PUBLIC_KEYS;
    const oldAdapters = process.env.FAMILY_ERASURE_PROCESSOR_ADAPTERS;
    const oldToken = process.env.FAMILY_ERASURE_TOKEN_PROCESSOR_EXAMPLE;
    process.env.FAMILY_ERASURE_OWNER_PUBLIC_KEYS = JSON.stringify({
      "processor-example": publicKey,
      "processor-manual": publicKey,
      "model-inventory": publicKey,
    });
    process.env.FAMILY_ERASURE_PROCESSOR_ADAPTERS = JSON.stringify({
      "processor-example": { url: "https://example.test/delete" },
    });
    process.env.FAMILY_ERASURE_TOKEN_PROCESSOR_EXAMPLE = "private-adapter-fixture";
    try {
      await assert.rejects(
        db.transaction(async (tx) => {
          const tenantId = randomUUID(),
            account = randomUUID(),
            child = randomUUID(),
            childLogin = randomUUID(),
            sibling = randomUUID(),
            dsarId = randomUUID(),
            requestId = randomUUID();
          const scope = { tenantId, subjectId: child, subjectType: "learner", dsarId } as const;
          await tx.execute(sql`INSERT INTO tenants(id,type,name) VALUES(${tenantId},'B2C_FAMILY','Test')`);
          for (const [id, role] of [
            [account, "PARENT"],
            [childLogin, "LEARNER"],
          ])
            await tx.execute(
              sql`INSERT INTO users(id,tenant_id,role,name,email) VALUES(${id},${tenantId},${role},'Synthetic',${id + "@example.test"})`,
            );
          await tx.execute(
            sql`INSERT INTO learners(id,tenant_id,parent_id,user_id,name) VALUES(${child},${tenantId},${account},${childLogin},'Test')`,
          );
          await tx.execute(sql`INSERT INTO dsar_requests(id,tenant_id,subject_id,type,subject_type,status,identity_verified,created_at)
        VALUES(${dsarId},${tenantId},${child},'erasure','learner','fulfilling',true,now()-interval '1 minute')`);
          await tx.execute(sql`INSERT INTO account_deletion_requests(id,tenant_id,user_id,scope,learner_id,status,billing_receipt)
        VALUES(${requestId},${tenantId},${account},'learner',${child},'processing','{}'::jsonb)`);
          await tx.execute(
            sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,dsar_id) VALUES(${requestId},${child},'learner',${dsarId})`,
          );
          for (const id of [child, sibling])
            await tx.execute(sql`INSERT INTO idempotency_keys(tenant_id,route,idempotency_key,response_body,response_status,expires_at)
        VALUES(${tenantId},${"homework-session-start:" + id},'start','{"transcript":"private"}',200,now()+interval '1 day')`);
          const dispatch = createFamilyOwnerFetch(tx);
          const erase = (name: string, body: Record<string, unknown> = scope) =>
            dispatch({ name, baseUrl: "" }, "/__governance/erase", body);
          assert.equal((await erase("tutor-svc", { ...scope, subjectId: sibling })).ok, false);
          const cache = await erase("tutor-svc");
          assert.equal(cache.ok, true, JSON.stringify(cache));
          assert.equal(cache.counts.idempotency_keys, 1);
          const survivors = await tx.execute(
            sql`SELECT route FROM idempotency_keys WHERE tenant_id=${tenantId}`,
          );
          assert.deepEqual(
            survivors.map((r) => r.route),
            ["homework-session-start:" + sibling],
          );
          const internal = Fastify();
          let calls = 0;
          internal.post("/__governance/erase", async (req, reply) => {
            calls++;
            if (calls === 1) return reply.code(503).send({});
            return {
              receiptVersion: 1,
              ok: true,
              service: "iep-svc",
              operation: "erase",
              ...(req.body as object),
              counts: { family_drafts: 1 },
            };
          });
          const oldEndpoint = process.env.IEP_SVC_URL;
          try {
            process.env.IEP_SVC_URL = await internal.listen({ port: 0, host: "127.0.0.1" });
            assert.equal((await erase("iep-svc")).ok, false);
            assert.equal((await erase("iep-svc")).ok, false);
            assert.equal(calls, 1);
            await tx.execute(
              sql`UPDATE family_erasure_owner_tasks SET next_attempt_at=now()-interval '1 second' WHERE dsar_id=${dsarId} AND owner='iep-svc'`,
            );
            assert.equal((await erase("iep-svc")).counts.family_drafts, 1);
            assert.equal((await erase("iep-svc")).ok, true);
            assert.equal(calls, 2);
            const rescan=createFamilyOwnerFetch(tx,{reconcile:true});
            const delta=await rescan({name:"iep-svc",baseUrl:""},"/__governance/erase",scope);
            assert.equal(delta.counts.family_drafts,1);
            assert.equal(calls,3);
            assert.equal((await erase("iep-svc")).counts.family_drafts,2);
          } finally {
            if (oldEndpoint === undefined) delete process.env.IEP_SVC_URL;
            else process.env.IEP_SVC_URL = oldEndpoint;
            await internal.close();
          }
          const problemId = randomUUID();
          await tx.execute(
            sql`INSERT INTO problem_sessions(id,tenant_id,learner_id,subject,source) VALUES(${problemId},${tenantId},${child},'math','test')`,
          );
          await tx.execute(
            sql`INSERT INTO problem_session_attempts(problem_session_id,attempt_number) VALUES(${problemId},1)`,
          );
          const problem = await erase("problem-session-svc");
          assert.equal(problem.counts.problem_session_attempts, 1, JSON.stringify(problem));
          assert.equal((await erase("homework-svc")).ok, true);
          assert.equal((await erase("external-model-processors")).ok, false);
          const app = Fastify();
          let level = "platform_admin",
            step = true;
          app.addHook("onRequest", async (req) => {
            Object.assign(req, {
              enterpriseContext: { actorId: account, actorRole: level, tenant: { tenantId } },
            });
          });
          registerFamilyOwnerProof(app, tx, async () => step);
          const post = (p: Proof) =>
            app.inject({ method: "POST", url: "/dsar/" + dsarId + "/owner-proof", payload: p });
          const proof = (
            owner: string,
            disposition: Proof["disposition"],
            extra: Partial<Proof> = {},
          ): Proof => {
            const p: Proof = {
              version: "aivo.family-erasure/v1",
              owner,
              ...scope,
              disposition,
              evidenceSha256: "a".repeat(64),
              confirmedAt: new Date().toISOString(),
              signature: "",
              ...extra,
            };
            const fields: unknown[] = [
              p.version,
              p.owner,
              p.tenantId,
              p.subjectType,
              p.subjectId,
              p.dsarId,
              p.disposition,
              p.evidenceSha256,
              p.confirmedAt,
            ];
            if (p.disposition === "inventory")
              fields.push(p.processors?.map(({ owner, refs }) => [owner, refs]));
            p.signature = sign(null, Buffer.from(JSON.stringify(fields)), key.privateKey).toString(
              "base64url",
            );
            return p;
          };
          try {
            const inventory = proof("model-inventory", "inventory", {
              processors: [
                { owner: "processor-example", refs: ["opaque-vendor-request"] },
                { owner: "processor-manual", refs: ["private-vendor-ticket"] },
              ],
            });
            level = "parent";
            assert.equal((await post(inventory)).statusCode, 403);
            level = "platform_admin";
            step = false;
            assert.equal((await post(inventory)).statusCode, 401);
            step = true;
            assert.equal((await post({ ...inventory, subjectId: sibling })).statusCode, 400);
            assert.equal((await post(inventory)).statusCode, 200);
            assert.equal((await post(proof("processor-example", "erased"))).statusCode, 409);
            assert.equal((await erase("external-model-processors")).ok, false);
            const reqs: string[] = [];
            const send: typeof fetch = async (_url, opts) => {
              reqs.push(String(opts?.body));
              return new Response(null, { status: 202 });
            };
            assert.equal(
              await attemptProcessorDelivery(tx, tenantId, dsarId, "processor-example", send),
              "dispatched",
            );
            assert.equal(
              await attemptProcessorDelivery(tx, tenantId, dsarId, "processor-example", send),
              "dispatched",
            );
            assert.equal(reqs.length, 1);
            assert.ok(reqs[0].includes("opaque-vendor-request"));
            for (const raw of [child, account, tenantId, dsarId]) assert.ok(!reqs[0].includes(raw));
            assert.equal((await erase("external-model-processors")).ok, false);
            const verified = proof("processor-example", "erased");
            assert.equal((await post(verified)).statusCode, 200);
            assert.equal((await post(verified)).statusCode, 200);
            const manualOwner = "processor-manual";
            const manual = (action: string, payload: Record<string, string>) =>
              app.inject({
                method: "POST",
                url: "/dsar/" + dsarId + "/owner-tasks/" + manualOwner + "/" + action,
                payload: { tenantId, ...payload },
              });
            const list = await app.inject({
              method: "GET",
              url: "/dsar/" + dsarId + "/owner-tasks?tenantId=" + tenantId,
            });
            assert.equal(list.statusCode, 200);
            assert.doesNotMatch(list.body, /private-vendor-ticket/);
            assert.equal((await manual("dispatched", { caseDigest: "b".repeat(64) })).statusCode, 409);
            await tx.execute(
              sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id,reason,custodian) VALUES(${tenantId},'learner',${child},'fixture',${account})`,
            );
            assert.equal((await manual("prepare", {})).statusCode, 409);
            await tx.execute(sql`UPDATE legal_holds SET released_at=now() WHERE tenant_id=${tenantId}`);
            const claim = await manual("prepare", {});
            assert.equal(claim.statusCode, 200, claim.body);
            assert.deepEqual(claim.json().recordReferences, ["private-vendor-ticket"]);
            assert.equal((await manual("dispatched", { caseDigest: "b".repeat(64) })).statusCode, 200);
            assert.equal((await erase("external-model-processors")).ok, false);
            await new Promise((resolve) => setTimeout(resolve, 3));
            const earlier = proof(manualOwner, "no_records");
            assert.equal((await post(earlier)).statusCode, 200);
            assert.equal((await erase("external-model-processors")).ok, true);
            // A deliverable appearing after the signed observation invalidates
            // that work item's completion and requires a new dispatched case.
            await tx.execute(
              sql`UPDATE family_erasure_owner_tasks SET status='queued',dispatched_at=NULL,dispatched_by=NULL,case_digest=NULL WHERE owner=${manualOwner} AND dsar_id=${dsarId}`,
            );
            assert.equal((await erase("external-model-processors")).ok, false);
            assert.equal((await manual("prepare", {})).statusCode, 200);
            assert.equal((await manual("dispatched", { caseDigest: "c".repeat(64) })).statusCode, 200);
            assert.equal((await post(earlier)).statusCode, 409);
            await new Promise((resolve) => setTimeout(resolve, 3));
            assert.equal(
              (await post(proof(manualOwner, "erased", { evidenceSha256: "d".repeat(64) }))).statusCode,
              200,
            );
            const [archive] = await tx.execute(
              sql`SELECT prior_proofs FROM family_erasure_owner_proofs WHERE dsar_id=${dsarId} AND owner=${manualOwner}`,
            );
            assert.equal((archive.prior_proofs as { proof: Proof }[])[0].proof.signature, earlier.signature);
            assert.equal((await erase("external-model-processors")).ok, true);
          } finally {
            await app.close();
          }
          throw rollback;
        }),
        (e) => e === rollback,
      );
    } finally {
      for (const [name, v] of Object.entries({
        FAMILY_ERASURE_OWNER_PUBLIC_KEYS: old,
        FAMILY_ERASURE_PROCESSOR_ADAPTERS: oldAdapters,
        FAMILY_ERASURE_TOKEN_PROCESSOR_EXAMPLE: oldToken,
      })) {
        if (v === undefined) delete process.env[name];
        else process.env[name] = v;
      }
      await closeDb(db);
    }
  },
);
