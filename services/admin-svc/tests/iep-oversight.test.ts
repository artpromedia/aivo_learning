import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { registerIepRoutes } from "../src/routes/iep.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;

test("signed admin routes report one IEP plane per tenant and preserve separate evaluation evidence", { skip: !url }, async (t) => {
  const db = createDb(url!, { max: 1 });
  const app = Fastify();
  t.after(async () => { await app.close(); await db.$client.end(); });
  // Connection-local copies use the actual migrated column definitions and
  // leave all application rows untouched, including on a failed assertion.
  for (const table of ["tenants","district_settings","learners","iep_profiles","iep_evaluations","sped_iep_plans","sped_idea_events","sped_iep_versions","sped_placements"]) {
    await db.execute(sql`CREATE TEMP TABLE ${sql.identifier(table)} (LIKE public.${sql.identifier(table)} INCLUDING DEFAULTS)`);
  }
  const off = randomUUID(), on = randomUUID(), parent = randomUUID(), operator = randomUUID();
  const a = randomUUID(), b = randomUUID(), district = randomUUID(), school = randomUUID();
  const planOn = randomUUID(), planOff = randomUUID(), oldOn = randomUUID(), oldOff = randomUUID();
  await db.execute(sql`INSERT INTO tenants(id,name) VALUES (${off},'off'),(${on},'on')`);
  await db.execute(sql`INSERT INTO district_settings(tenant_id,feature_overrides) VALUES
    (${on},'{"iepCanonicalCutover":true}'),(${off},'{"iepCanonicalCutover":false}')`);
  await db.execute(sql`INSERT INTO learners(id,tenant_id,user_id,parent_id,name) VALUES
    (${a},${off},${randomUUID()},${parent},'A'),(${b},${on},${randomUUID()},${parent},'B')`);
  await db.execute(sql`INSERT INTO iep_profiles(id,learner_id,lifecycle_state,review_date) VALUES
    (${oldOn},${b},'legacy_on','2001-01-01'),(${oldOff},${a},'legacy_off','2001-01-01')`);
  await db.execute(sql`INSERT INTO sped_iep_plans
    (id,tenant_id,district_id,school_id,learner_id,lifecycle_state,annual_review_due,eligibility_decided_at,eligibility_entered_by,eligibility_primary_category)
    VALUES (${planOn},${on},${district},${school},${b},'active','2001-01-01','2026-01-05',${operator},'SLD'),
    (${planOff},${off},${district},${school},${a},'active','2001-01-01',NULL,NULL,NULL)`);
  const currentVersion = randomUUID(), futureVersion = randomUUID();
  await db.execute(sql`INSERT INTO sped_iep_versions(id,tenant_id,district_id,school_id,learner_id,plan_id,version_number,state,
    content_hash,reason,effective_start,activated_at,superseded_at) VALUES
    (${currentVersion},${on},${district},${school},${b},${planOn},1,'superseded','first','initial','2001-01-01','2000-12-01','2025-12-01'),
    (${futureVersion},${on},${district},${school},${b},${planOn},2,'active','second','amendment','2999-01-01','2025-12-01',NULL)`);
  await db.execute(sql`UPDATE sped_iep_plans SET active_version_id=${futureVersion} WHERE id=${planOn}`);
  for (const [version, description] of [[currentVersion,"Current setting"],[futureVersion,"Scheduled setting"]]) {
    await db.execute(sql`INSERT INTO sped_placements(tenant_id,district_id,school_id,learner_id,plan_id,version_id,
      placement_description,lre_statement,nonparticipation_explanation)
      VALUES(${on},${district},${school},${b},${planOn},${version},${description},'fixture','fixture')`);
  }
  await db.execute(sql`INSERT INTO iep_evaluations(tenant_id,learner_id,initiated_by_user_id,status,decision_eligible) VALUES
    (${on},${b},${operator},'eligibility_determined','not_eligible'),(${off},${a},${operator},'submitted',NULL)`);
  await db.execute(sql`INSERT INTO sped_idea_events(tenant_id,district_id,school_id,learner_id,plan_id,event_type,occurred_at) VALUES
    (${on},${district},${school},${b},${planOn},'evaluation_completed','2026-01-03'),
    (${on},${district},${school},${b},${planOn},'eligibility_decision_recorded','2026-01-05'),
    (${off},${district},${school},${a},${planOff},'referral','2026-01-01')`);
  registerIepRoutes(app, db);
  const token = (role: string, tenantId: string) => signJWT({ sub: operator, role, tenantId } as any, "10m");
  const get = async (role: string, tenantId: string, route: string) => app.inject({
    method: "GET", url: `/api/admin-svc/iep/${route}`,
    headers: { authorization: `Bearer ${await token(role, tenantId)}` },
  });
  assert.equal((await get("TEACHER",on,"evaluations")).statusCode,403);
  assert.equal((await get("PLATFORM_ADMIN",on,"evaluations")).statusCode,403);
  assert.equal((await get("DISTRICT_ADMIN",on,"profiles")).statusCode,403);
  const districtOn = await get("DISTRICT_ADMIN",on,"evaluations");
  assert.equal(districtOn.statusCode,200,districtOn.body);
  const report = districtOn.json();
  assert.deepEqual(report.counts,{ eligibility_decision_recorded: 1, evaluation_completed: 1 });
  assert.equal(report.evaluations.every((r: any) => r.tenantId === on && r.decisionEligible === null),true);
  assert.equal(report.evaluations.find((r: any) => r.status === "evaluation_completed").decidedAt,null);
  assert.equal(report.assessmentEvidence.length,1);
  assert.equal(report.assessmentEvidence[0].status,"eligibility_determined");
  assert.equal(Object.hasOwn(report.assessmentEvidence[0],"decisionEligible"),false);
  assert.deepEqual((await get("DISTRICT_ADMIN",off,"evaluations")).json().counts,{ submitted: 1 });
  const platform = await get("PLATFORM_ADMIN",on,"profiles");
  assert.equal(platform.statusCode,200,platform.body);
  assert.deepEqual(platform.json().counts,{ legacy_off: 1, active: 1 });
  assert.deepEqual(platform.json().profiles.map((p: any) => p.id).sort(),[oldOff, planOn].sort());
  assert.equal(platform.json().reviewDue,2);
  const overduePlan = platform.json().profiles.find((p: any) => p.id === planOn);
  assert.equal(overduePlan.placement,"Current setting");
  assert.equal(overduePlan.versionNumber,1);

  const kill = "AIVO_KILL_IEP_CANONICAL_CUTOVER";
  const before = process.env[kill];
  try {
    process.env[kill] = "true";
    assert.deepEqual((await get("PLATFORM_ADMIN",on,"profiles")).json().counts,{ legacy_off: 1, legacy_on: 1 });
  } finally {
    if (before === undefined) delete process.env[kill]; else process.env[kill] = before;
  }
  await db.execute(sql`DELETE FROM pg_temp.district_settings WHERE tenant_id=${on}::uuid`);
  const fallback = "AIVO_FEATURE_IEP_CANONICAL_CUTOVER";
  const previous = process.env[fallback];
  try {
    process.env[fallback] = "true";
    assert.equal((await get("PLATFORM_ADMIN",on,"profiles")).json().counts.active,1);
    process.env[fallback] = "false";
    assert.equal((await get("PLATFORM_ADMIN",on,"profiles")).json().counts.legacy_on,1);
  } finally {
    if (previous === undefined) delete process.env[fallback]; else process.env[fallback] = previous;
  }
  await db.execute(sql`ALTER TABLE pg_temp.district_settings DROP COLUMN feature_overrides`);
  assert.equal((await get("DISTRICT_ADMIN",on,"evaluations")).statusCode,503);
  assert.equal((await get("PLATFORM_ADMIN",on,"profiles")).statusCode,503);
});
