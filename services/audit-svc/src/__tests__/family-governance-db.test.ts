import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { expect, it } from "vitest";
import { createDb } from "@aivo/db";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { sql } from "drizzle-orm";
import { registerGovernanceRoutes } from "../routes/governance.js";

// Run with DATABASE_URL pointing to a journal-migrated disposable PostgreSQL database.
const url = process.env.DATABASE_URL;
it.skipIf(!url).each(["legacy actor", "legacy delegate", "canonical actor", "canonical learner", "enterprise learner", "operation actor", "staff subject"] as const)(
  "withholds a family completion receipt for a protected %s and preserves the audit chain",
  async (source) => {
    const db = createDb(url!);
    const app = Fastify();
    const rollback = new Error("discard disposable audit fixture");
    try {
      await db.transaction(async tx => {
        const tenant = randomUUID(), otherTenant = randomUUID(), parent = randomUUID();
        const child = randomUUID(), login = randomUUID(), sibling = randomUUID(), siblingLogin = randomUUID();
        const dsarId = randomUUID(), request = randomUUID();
        await tx.execute(sql`INSERT INTO tenants(id,name,type) VALUES
          (${tenant},'Audit fixture','B2C_FAMILY'),(${otherTenant},'Other audit fixture','B2C_FAMILY')`);
        await tx.execute(sql`INSERT INTO users(id,tenant_id,role,name) VALUES
          (${parent},${tenant},'PARENT','Guardian'),(${login},${tenant},'LEARNER','Child'),
          (${siblingLogin},${tenant},'LEARNER','Sibling')`);
        await tx.execute(sql`INSERT INTO learners(id,user_id,parent_id,tenant_id,name) VALUES
          (${child},${login},${parent},${tenant},'Child'),(${sibling},${siblingLogin},${parent},${tenant},'Sibling')`);
        await tx.execute(sql`INSERT INTO dsar_requests(id,tenant_id,type,subject_id,subject_type,status,identity_verified)
          VALUES(${dsarId},${tenant},'erasure',${child},'learner','fulfilling',true)`);
        await tx.execute(sql`INSERT INTO account_deletion_requests(id,user_id,tenant_id,scope,learner_id,status,billing_receipt)
          VALUES(${request},${parent},${tenant},'learner',${child},'processing','{}')`);
        await tx.execute(sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,dsar_id)
          VALUES(${request},${child},'learner',${dsarId})`);
        await tx.execute(sql`INSERT INTO audit_events(tenant_id,user_id,event_type,prev_hash,hash) VALUES
          (${tenant},${siblingLogin},'synthetic','', 'a'),(${otherTenant},${login},'synthetic','a','b')`);
        registerGovernanceRoutes(app, tx);
        const erase = (subjectId: string) => app.inject({ method: "POST", url: "/__governance/erase",
          headers: { "x-internal-key": internalSenderSecret("INTERNAL_SERVICE_KEY") },
          payload: { tenantId: tenant, subjectId, dsarId, subjectType: "learner" } });
        // The production migration protects even actor-only updates to the legacy ledger.
        const [trigger] = await tx.execute(sql`SELECT EXISTS(SELECT 1 FROM pg_trigger WHERE
          tgrelid='audit_events'::regclass AND tgname='audit_events_no_mutate' AND tgenabled IN ('O','A')) AS enabled`);
        expect(trigger.enabled).toBe(true);
        const clean = await erase(child);
        expect(clean.json()).toMatchObject({ ok: true, dsarId, anonymizedCounts: {audit_events: 0} });

        if (source.startsWith("legacy")) {
          const actor = source === "legacy actor" ? login : parent;
          const delegate = source === "legacy delegate" ? login : null;
          await tx.execute(sql`INSERT INTO audit_events(tenant_id,user_id,on_behalf_of_id,event_type,prev_hash,hash)
            VALUES (${tenant},${actor},${delegate},'synthetic','b','c')`);
        } else if (source.startsWith("canonical")) {
          const actor = source === "canonical actor" ? login : parent;
          const entity = source === "canonical learner" ? child : sibling;
          await tx.execute(sql`INSERT INTO audit_events_v2(id,occurred_at,tenant_id,actor_id,actor_role,action,
            entity_type,entity_id,outcome,prev_hash,hash) VALUES(${randomUUID()},now(),${tenant},${actor},'learner',
            'synthetic','learner',${entity},'success','','canonical-hash')`);
        } else if (source === "enterprise learner") {
          await tx.execute(sql`INSERT INTO enterprise_audit_events(tenant_id,actor_id,actor_role,action,resource_type,learner_id)
            VALUES(${tenant},${parent},'parent','synthetic','plan',${child})`);
        } else if (source === "operation actor") {
          await tx.execute(sql`INSERT INTO operation_receipts(operation_id,tenant_id,actor_id,actor_role,action_key,receipt)
            VALUES(${randomUUID()},${tenant},${login},'learner','synthetic','{}')`);
        } else {
          const event = { producerId: "audit-svc", eventId: randomUUID(), occurredAt: new Date().toISOString(),
            requestId: randomUUID(), actorRef: parent, activeRole: "auditor", resourceType: "evidence", resourceRef: "synthetic",
            scopeRef: tenant, tenantId: tenant, action: "inspect", outcome: "allowed", reasonCode: "synthetic",
            sourceContext: "test", policyVersion: "1", retentionClass: "staff-access", subjectRef: login };
          await tx.execute(sql`SELECT public.aivo_append_staff_audit(${JSON.stringify(event)}::jsonb)`);
        }
        const snapshot = async () => ({
          legacy: [...await tx.execute(sql`SELECT user_id,on_behalf_of_id,prev_hash,hash FROM audit_events
            WHERE tenant_id IN (${tenant},${otherTenant}) ORDER BY seq`)],
          canonical: [...await tx.execute(sql`SELECT actor_id,entity_id,prev_hash,hash FROM audit_events_v2
            WHERE tenant_id=${tenant} ORDER BY occurred_at,id`)],
        });
        const before = await snapshot();
        expect((await erase(child)).json()).toMatchObject({ ok: false, dsarId });
        expect((await erase(sibling)).json()).toMatchObject({ ok: false, dsarId });
        expect(await snapshot()).toEqual(before);
        throw rollback;
      }).catch(error => { if (error !== rollback) throw error; });
    } finally {
      await app.close();
      await db.$client.end({ timeout: 2 });
    }
  },
);
