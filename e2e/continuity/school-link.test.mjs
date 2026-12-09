import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createRequire } from "node:module";
import test from "node:test";
import {
  provisionTestDatabase, tenants, schools, users, learners, learnerParents,
  learnerContinuityDecisions, learnerRecordLinks, learnerAccessGrants,
  learnerAffiliationHistory, profileRecommendationsV2,
} from "../../packages/db/dist/index.js";
import { initKeys, signJWT } from "../../packages/security/dist/index.js";

const { eq } = createRequire(new URL("../../packages/db/package.json", import.meta.url))("drizzle-orm");

async function startService(t, name, urls = {}) {
  const child = fork(new URL("./service.mjs", import.meta.url), [name], {
    env: { ...process.env, ...urls }, stdio: ["ignore", "ignore", "inherit", "ipc"],
  });
  const exited = once(child, "exit");
  t.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGTERM");
    const force = setTimeout(() => child.kill("SIGKILL"), 5000);
    try { await exited; } finally { clearTimeout(force); }
  });
  const [ready] = await Promise.race([
    once(child, "message", { signal: AbortSignal.timeout(30000) }),
    exited.then(([code, signal]) => { throw new Error(`${name} exited before listening (${code ?? signal})`); }),
  ]);
  assert.equal(new URL(ready.url).hostname, "127.0.0.1");
  return ready.url;
}

test("an approved cross-tenant school link preserves the home record and queues reassessment", async (t) => {
  const url = new URL(process.env.DATABASE_URL ?? "about:blank");
  assert.ok(url.hostname === "127.0.0.1" && url.username === "school_link_fixture" &&
    process.env.NODE_ENV === "test", "Start the disposable cluster with e2e/continuity/run.sh");
  const { db, teardown } = await provisionTestDatabase();
  t.after(teardown);
  await initKeys();
  const insert = async (table, values) => (await db.insert(table).values(values).returning())[0];
  const home = await insert(tenants, { type: "B2C_FAMILY", name: "Home family" });
  const receiving = await insert(tenants, {
    type: "B2B_SCHOOL", name: "Receiving school", settings: { curriculumFramework: "IB-PYP" },
  });
  const campus = await insert(schools, { tenantId: receiving.id, name: "Receiving east campus" });
  const homeCampus = await insert(schools, { tenantId: home.id, name: "Existing home campus" });
  const makeUser = (tenantId, role, name) => insert(users, {
    tenantId, role, name, email: `${name}@example.test`, emailVerified: true,
  });
  const guardian = await makeUser(home.id, "PARENT", "guardian");
  const admin = await makeUser(receiving.id, "SCHOOL_ADMIN", "admin");
  const child = await makeUser(home.id, "LEARNER", "learner");
  const learner = await insert(learners, {
    tenantId: home.id, schoolId: homeCampus.id, userId: child.id, parentId: guardian.id,
    name: "Sample learner", dateOfBirth: "2015-04-05", curriculumFramework: "Common Core",
  });
  await insert(learnerParents, {
    tenantId: home.id, learnerId: learner.id, userId: guardian.id, isPrimary: true,
    source: "primary_parent", status: "ACTIVE", acceptedAt: new Date(),
  });

  const identity = await startService(t, "identity-svc");
  const recommendation = await startService(t, "recommendation-svc");
  const family = await startService(t, "family-svc", {
    IDENTITY_SVC_URL: identity, RECOMMENDATION_SVC_URL: recommendation,
  });
  const token = (u) => signJWT({ sub: u.id, tenantId: u.tenantId, role: u.role, email: u.email }, "10m");
  const parentJwt = await token(guardian), adminJwt = await token(admin);
  async function request(jwt, path, status, body) {
    const response = await fetch(`${family}/api/family/continuity/transitions${path}`, {
      method: body ? "POST" : "GET", signal: AbortSignal.timeout(15000),
      headers: { authorization: `Bearer ${jwt}`, ...(body && { "content-type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const result = await response.json();
    assert.equal(response.status, status, `${path || "/transitions"}: ${JSON.stringify(result)}`);
    return result;
  }

  const scope = ["progress_summary"];
  const { transition: draft } = await request(parentJwt, "", 201, {
    kind: "family_to_school_link", learnerId: learner.id, idempotencyKey: randomUUID(),
    destinationTenantId: receiving.id, destinationSchoolId: campus.id, request: { scope },
  });
  const path = `/${draft.id}`;
  const { transition: preview } = await request(parentJwt, `${path}/preview`, 200, { expectedVersion: draft.version });
  const approve = (jwt, party, expectedVersion) => request(jwt, `${path}/decisions`, 200, {
    party, decision: "approve", expectedVersion, previewVersion: preview.previewVersion, verification: { method: "jwt" },
  });
  const first = await approve(parentJwt, "source_guardian", preview.version);
  const second = await approve(adminJwt, "destination_admin", first.transition.version);
  assert.equal(second.transition.status, "authorized");
  await request(parentJwt, `${path}/commit`, 202, { expectedVersion: second.transition.version });
  const { transition, receipts } = await request(parentJwt, path, 200);
  assert.equal(transition.status, "committed");
  assert.deepEqual(receipts.map(r => r.effectKind).sort(), ["affiliation_updated", "reassessment_routed", "record_link_created"]);
  assert.ok(receipts.every(r => r.outcome === "applied"), JSON.stringify(receipts));

  const byLearner = table => db.select().from(table).where(eq(table.learnerId, learner.id));
  const only = rows => { assert.equal(rows.length, 1); return rows[0]; };
  const stored = only(await db.select().from(learners).where(eq(learners.id, learner.id)));
  assert.deepEqual([stored.tenantId, stored.schoolId, stored.parentId], [home.id, homeCampus.id, guardian.id]);
  assert.equal(stored.externalSchool?.name, campus.name);
  const parent = only(await byLearner(learnerParents));
  assert.deepEqual([parent.userId, parent.isPrimary, parent.status], [guardian.id, true, "ACTIVE"]);
  const link = only(await byLearner(learnerRecordLinks));
  assert.deepEqual([link.tenantId, link.linkedTenantId, link.linkedSchoolId, link.scope, link.status, link.sourceTransitionId],
    [home.id, receiving.id, campus.id, scope, "active", draft.id]);
  assert.deepEqual(await byLearner(learnerAccessGrants), []);
  const decisions = await db.select().from(learnerContinuityDecisions).where(eq(learnerContinuityDecisions.transitionId, draft.id));
  assert.equal(decisions.length, 2);
  assert.deepEqual(Object.fromEntries(decisions.map(d => [d.party, d.actorId])), {
    source_guardian: guardian.id, destination_admin: admin.id,
  });
  assert.ok(decisions.every(d => d.previewVersion === preview.previewVersion && d.decision === "approve"));
  const history = only(await byLearner(learnerAffiliationHistory));
  assert.deepEqual([history.evidence.transitionId, history.next.schoolId, history.next.externalSchool.name],
    [draft.id, homeCampus.id, campus.name]);
  const rec = only(await byLearner(profileRecommendationsV2));
  assert.deepEqual([rec.tenantId, rec.type, rec.status, rec.dedupKey],
    [home.id, "rebaseline_request", "PENDING", `rebaseline_request:framework_change:${draft.id}`]);
  assert.deepEqual([rec.proposedValue.transitionId, rec.proposedValue.fromFramework, rec.proposedValue.toFramework],
    [draft.id, "Common Core", "IB-PYP"]);
  assert.equal(receipts.find(r => r.effectKind === "reassessment_routed").detail.recommendationId, rec.id);
});
