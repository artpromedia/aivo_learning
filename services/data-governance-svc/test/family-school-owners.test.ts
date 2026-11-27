import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { provisionTestDatabase } from "@aivo/db";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { registerFamilyIepErasure } from "../../iep-svc/src/routes/governance.js";
import { registerFamilyRecommendationErasure } from "../../recommendation-svc/src/routes/governance.js";

test(
  "family owner erasure removes private drafts and recommendations, preserving sibling and school records",
  {
    skip: !process.env.AIVO_TEST_DATABASE_URL && !process.env.DATABASE_URL,
  },
  async () => {
    const { db, teardown } = await provisionTestDatabase();
    const sql = db.$client;
    const school = Fastify(),
      recommendations = Fastify();
    try {
      const tenant = crypto.randomUUID(),
        parent = crypto.randomUUID(),
        child = crypto.randomUUID(),
        sibling = crypto.randomUUID();
      const request = crypto.randomUUID(),
        dsarId = crypto.randomUUID();
      await sql`INSERT INTO tenants (id,name,type) VALUES (${tenant},'Family test','B2C_FAMILY')`;
      await sql`INSERT INTO users (id,tenant_id,role,name,email) VALUES (${parent},${tenant},'PARENT','Family',${parent + "@example.test"})`;
      for (const id of [child, sibling]) {
        const login = crypto.randomUUID();
        await sql`INSERT INTO users (id,tenant_id,role,name,email) VALUES (${login},${tenant},'LEARNER','Child',${login + "@example.test"})`;
        await sql`INSERT INTO learners (id,tenant_id,parent_id,user_id,name) VALUES (${id},${tenant},${parent},${login},'Child')`;
        await sql`INSERT INTO sped_family_drafts (tenant_id,learner_id,owner_person_id,title,body,client_draft_id,retention_until)
        VALUES (${tenant},${id},${parent},'Private','Review',${id},now()+interval '1 year')`;
      }
      const controlled = crypto.randomUUID(),
        personal = crypto.randomUUID();
      for (const [id, learner, decisionScope] of [
        [personal, child, "family_b2c"],
        [controlled, child, "school_governed"],
        [crypto.randomUUID(), sibling, "family_b2c"],
      ]) {
        await sql`INSERT INTO profile_recommendations_v2 (id,tenant_id,learner_id,type,title,parent_summary,confidence,decision_scope)
        VALUES (${id},${tenant},${learner},'adjust','Plan','Summary',0.8,${decisionScope})`;
        await sql`INSERT INTO profile_recommendation_snapshots (recommendation_id,learner_id) VALUES (${id},${learner})`;
      }
      await sql`INSERT INTO account_deletion_requests(id,user_id,tenant_id,scope,learner_id,status,billing_receipt)
      VALUES (${request},${parent},${tenant},'learner',${child},'processing','{}')`;
      await sql`INSERT INTO dsar_requests(id,tenant_id,type,subject_id,subject_type,status,identity_verified)
      VALUES (${dsarId},${tenant},'erasure',${child},'learner','fulfilling',true)`;
      await sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,dsar_id) VALUES
      (${request},${child},'learner',${dsarId})`;
      registerFamilyIepErasure(school, db);
      registerFamilyRecommendationErasure(recommendations, db);
      const payload = { dsarId, tenantId: tenant, subjectId: child, subjectType: "learner" };
      const erase = (app: typeof school, body = payload, key = internalSenderSecret("INTERNAL_SERVICE_KEY")) =>
        app.inject({
          method: "POST",
          url: "/__governance/erase",
          headers: { "x-internal-key": key },
          payload: body,
        });
      assert.equal((await erase(school, payload, "invalid")).statusCode, 401);
      assert.equal((await erase(school, { ...payload, subjectId: sibling })).json().ok, false);
      const [hold] = await sql`INSERT INTO legal_holds(tenant_id,scope_type,scope_id,reason,custodian)
      VALUES (${tenant},'learner',${child},'Integration hold',${parent}) RETURNING id`;
      assert.equal((await erase(recommendations)).json().ok, false);
      await sql`UPDATE legal_holds SET released_at=now() WHERE id=${hold.id}`;
      for (const app of [school, recommendations]) {
        const result = await erase(app);
        assert.equal(result.statusCode, 200, result.body);
        assert.equal(result.json().ok, true);
        assert.equal((await erase(app)).json().ok, true);
      }
      assert.deepEqual(
        (await sql`SELECT learner_id FROM sped_family_drafts WHERE tenant_id=${tenant}`).map((x) => x.learner_id),
        [sibling],
      );
      assert.equal((await sql`SELECT 1 FROM profile_recommendations_v2 WHERE id=${personal}`).length, 0);
      assert.equal((await sql`SELECT 1 FROM profile_recommendations_v2 WHERE id=${controlled}`).length, 1);
      assert.equal(
        (await sql`SELECT 1 FROM profile_recommendation_snapshots WHERE recommendation_id=${personal}`).length,
        0,
      );
      assert.equal(
        (await sql`SELECT 1 FROM profile_recommendation_snapshots WHERE recommendation_id=${controlled}`).length,
        1,
      );
    } finally {
      await school.close();
      await recommendations.close();
      await teardown();
    }
  },
);
