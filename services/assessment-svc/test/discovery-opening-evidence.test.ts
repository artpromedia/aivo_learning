import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sql } from "drizzle-orm";
import { createDb } from "@aivo/db";
import { BASELINE_EVIDENCE_MAX_AGE_DAYS } from "@aivo/scoring";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { canonicalToSections } from "../src/services/canonical-assessment.js";
import { loadDiscoveryOpening } from "../src/services/discovery-opening-evidence.js";
import { planFirstActivities } from "../src/services/discovery-first-activity.js";
import { buildBaselineSnapshotFromDb, clearBankCacheForTest } from "../src/services/assessment-bank-db.js";
import type { ScoredBankItem } from "../src/services/baseline-bank.js";
import { startDiscoveryBundle, resumeDiscoveryBundle } from "../src/services/baseline-discovery-session.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 as bp } from "../src/services/discovery-coverage-blueprint.js";
import { issueNextDiscoveryActivity } from "../src/services/discovery-studio-engine.js";
import { decidePlacementLanguage } from "../src/services/placement-language.js";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";

const url = dbSuiteDatabaseUrl();
const now = Date.parse("2026-10-01T00:00:00Z");
const fresh = new Date(now - 60_000).toISOString();
const old = new Date(now - BASELINE_EVIDENCE_MAX_AGE_DAYS * 86_400_000).toISOString();
// The learner ID seeds the frozen bank rotation. This fixture needs both
// grades 7 and 6 to distinguish the enrolled opener from the reported one.
const child = { id: "00000000-0000-4000-8000-000000000007", tenantId: randomUUID(), parentId: randomUUID(), name: "Fixture", userId: null, gradeLevel: "7" };
const coParent = randomUUID();
const a = randomUUID(), b = randomUUID();
const access = { sources: { canonicalAssessmentIds: [a, b] } };
type Tx = Parameters<Parameters<ReturnType<typeof createDb>["transaction"]>[0]>[0];

function scenario(name: string, run: (tx: Tx) => Promise<void>) {
  test(name, { skip: !url }, async () => {
    const db = createDb(url!);
    try {
      await db.transaction(async tx => {
        // Temporary relations keep fixtures transaction-local even on a shared test cluster.
        for (const table of [
          "learner_profiles(tenant_id uuid, learner_id uuid, theta_placement real, subject_estimates jsonb, baseline_completed_at timestamptz)",
          "discovery_player_runs(id uuid, tenant_id uuid, learner_id uuid, phase text, report_id uuid, profile_version integer, report jsonb, completed_at timestamptz)",
          "parent_assessments(id uuid, tenant_id uuid, learner_id uuid, submitted_by uuid, submitter_relationship text, responses jsonb, completed_at timestamptz, created_at timestamptz default now())",
          "prelearner_cycles(tenant_id uuid, learner_id uuid, archived_at timestamptz)",
          "users(id uuid, email_verified boolean, deactivated_at timestamptz)",
          "learner_parents(id uuid, learner_id uuid, user_id uuid, status text)",
          "learner_access_grants(id uuid, learner_id uuid, user_id uuid, relationship text, status text, expires_at timestamptz)",
        ]) await tx.execute(sql.raw("CREATE TEMP TABLE " + table + " ON COMMIT DROP"));
        await tx.execute(sql`INSERT INTO users VALUES (${child.parentId}, true, null), (${coParent}, true, null)`);
        await tx.execute(sql`INSERT INTO learner_parents VALUES (${randomUUID()}, ${child.id}, ${coParent}, 'ACCEPTED')`);
        await run(tx);
      });
    } finally { await db.$client.end(); }
  });
}

async function submit(tx: Tx, id: string, author: string, responses: unknown, completed = fresh) {
  await tx.execute(sql`INSERT INTO parent_assessments (id, tenant_id, learner_id, submitted_by, submitter_relationship, responses, completed_at)
    VALUES (${id}, ${child.tenantId}, ${child.id}, ${author}, 'parent', ${JSON.stringify(responses)}::jsonb, ${completed})`);
}
const low = canonicalToSections({ math: { comfort: "approaching" }, reading: { comfort: "ongrade" } });
const high = canonicalToSections({ math: { comfort: "above_grade" } });
const opening = (tx: Tx, selected = false) => loadDiscoveryOpening(tx, child, access, selected, now);

scenario("a current report changes only the first reviewed math activity in both players and survives resume", async tx => {
  clearBankCacheForTest();
  const { db } = fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }],
    { v2id: bankRowsFromJson(readBankJson()) });
  const snapshot = await buildBaselineSnapshotFromDb(db, { learnerId: child.id, gradeBand: "7", selectionVersion: "discovery-v1" });
  assert.ok(snapshot);
  const mathGrades = new Set(snapshot.items
    .filter(item => item.section === "math" && !item.uncalibrated)
    .map(item => item.baseline.gradeBand));
  assert.ok(mathGrades.has("7") && mathGrades.has("6"), "the report fixture requires reviewed grade 7 and 6 math items");
  const placementLanguage = decidePlacementLanguage({ snapshot, requested: { locale: "en", source: null } });
  for (const grade of [7, 6]) {
    if (grade === 6) await submit(tx, a, child.parentId, low);
    const { firstActivityByDomain, priorTheta } = await opening(tx);
    assert.equal(priorTheta, undefined);
    const run = startDiscoveryBundle({ snapshot, bp, exposureSeed: child.id, firstActivityByDomain });
    const first: ScoredBankItem | undefined = snapshot.items.find(i => i.baseline.id === run.item?.servedActivityId);
    assert.equal(first?.section, "math");
    assert.equal(Number(first?.baseline.gradeBand), grade);
    const { bankRef, discovery, itemsAnswered } = JSON.parse(JSON.stringify(run));
    assert.deepEqual(resumeDiscoveryBundle({ snapshot, bankRef, discovery, itemsAnswered }).item, run.item);
    const studio = await issueNextDiscoveryActivity(db, { tenantId: child.tenantId, learnerId: child.id,
      enrolledGrade: "7", activityId: randomUUID(), history: [], supportContext: { supports: [], placementLanguage, firstActivityByDomain } });
    assert.equal(Number(studio?.gradeBand), grade);
    assert.deepEqual(firstActivityByDomain?.writing.reports, []);
  }
  clearBankCacheForTest();
});

scenario("two authorized voices conflict, then the revoked guardian is excluded", async tx => {
  await submit(tx, a, child.parentId, low);
  await submit(tx, b, coParent, high);
  const before = planFirstActivities((await opening(tx)).firstActivityByDomain);
  assert.equal(before?.math.reportCount, 2);
  assert.equal(before?.math.target, 7);
  await tx.execute(sql`UPDATE learner_parents SET status='REVOKED'`);
  const after = planFirstActivities((await opening(tx)).firstActivityByDomain);
  assert.equal(after?.math.target, 6);
  assert.equal(after?.math.reportCount, 1);
  await tx.execute(sql`UPDATE users SET deactivated_at=now()`);
  assert.deepEqual((await opening(tx)).firstActivityByDomain?.math.reports, []);
});

scenario("an explicit, unresolved or active round does not inherit a child-wide report", async tx => {
  await submit(tx, a, child.parentId, high);
  assert.deepEqual((await opening(tx, true)).firstActivityByDomain?.math.reports, []);
  await tx.execute(sql`INSERT INTO prelearner_cycles VALUES (${child.tenantId},${child.id},null)`);
  assert.deepEqual((await opening(tx)).firstActivityByDomain?.math.reports, []);
});

scenario("other learners, tenants, stale or future reports, and cached authorization cannot move the opener", async tx => {
  await submit(tx, a, child.parentId, high, old);
  assert.deepEqual((await opening(tx)).firstActivityByDomain?.math.reports, []);
  await tx.execute(sql`UPDATE parent_assessments SET completed_at=${new Date(now + 1).toISOString()}`);
  assert.deepEqual((await opening(tx)).firstActivityByDomain?.math.reports, []);
  await tx.execute(sql`UPDATE parent_assessments SET completed_at=${fresh}`);
  for (const other of [{ id: randomUUID() }, { tenantId: randomUUID() }]) {
    assert.deepEqual((await loadDiscoveryOpening(tx, { ...child, ...other }, access, false, now)).firstActivityByDomain?.math.reports, []);
  }
  const cached = await loadDiscoveryOpening(tx, child, { ...access, availability: {
    state: "last_authorized_snapshot", snapshotSessionId: randomUUID(), snapshotAt: fresh, expiresAt: fresh,
  } }, false, now);
  assert.deepEqual(cached.firstActivityByDomain?.math.reports, []);
});

scenario("a later omission, comfort, access supports and arbitrary fields do not signal a grade", async tx => {
  await submit(tx, a, child.parentId, low);
  await submit(tx, b, child.parentId, { ...canonicalToSections({
    math: { comfort: "loves", notes: "above_grade" }, reading: { comfort: "confident" },
    communication: { aacUsed: true }, interests: ["above_grade"],
  }), firstActivityByDomain: { writing: 12 }, "classroom.APA-01": "above_grade" }, new Date(now).toISOString());
  const result = (await opening(tx)).firstActivityByDomain;
  assert.deepEqual(Object.keys(result!).sort(), ["math","reading","writing"]);
  for (const domain of Object.values(result!)) assert.deepEqual(domain.reports, []);
});

scenario("a current subject estimate wins only in its own domain and never borrows a cross-tenant or stale result", async tx => {
  const estimate = { subjectKey: "math", basis: "estimated", theta: 0.6, independentCount: 8,
    sufficiency: { level: "sufficient" }, operational: { band: "5" } };
  const estimates = { math: estimate, reading: estimate, writing: { ...estimate, subjectKey: "writing", independentCount: 0 }, social: estimate };
  await tx.execute(sql`INSERT INTO learner_profiles VALUES (${child.tenantId}, ${child.id}, 1.25, ${JSON.stringify(estimates)}::jsonb, ${fresh})`);
  const result = await opening(tx);
  assert.equal(result.priorTheta, 1.25);
  const plan = planFirstActivities(result.firstActivityByDomain);
  assert.equal(plan?.math.anchor, 5);
  assert.equal(plan?.reading.anchor, 7);
  assert.equal(plan?.writing.anchor, 7);
  assert.equal(plan?.social, undefined);
  await submit(tx, a, child.parentId, high);
  const ungraded = await loadDiscoveryOpening(tx, { ...child, gradeLevel: null }, access, false, now);
  assert.deepEqual(ungraded.firstActivityByDomain, { math: { measuredLevel: 5, reports: [] } });
  assert.equal(planFirstActivities(ungraded.firstActivityByDomain)?.math.source, "measurement");
  await tx.execute(sql`UPDATE learner_profiles SET baseline_completed_at=${old}`);
  assert.equal((await opening(tx)).firstActivityByDomain?.math.measuredLevel, undefined);
  await tx.execute(sql`UPDATE learner_profiles SET baseline_completed_at=${fresh}, tenant_id=${randomUUID()}`);
  assert.equal((await opening(tx)).priorTheta, undefined);
});

scenario("only an approved, matching Studio release can supply a previous subject measurement", async tx => {
  const sessionId = randomUUID(), reportId = randomUUID();
  const report = { schemaVersion: "aivo.discovery.results/1", id: reportId, sessionId, learnerId: child.id,
    learnerName: child.name, enrolledGrade: "7", completedAt: fresh, profileVersion: 1, supports: [],
    rows: [{ key: "row", domain: "English language arts", strand: "Reading", status: "measured_point",
      sourceRefs: [randomUUID()], result: "Reading", evidence: "Reviewed items", confidence: "Reviewed scale",
      nextStep: "Try at this level", measurement: {
        subjectKey: "reading", unit: "grade_equivalent", gradeLow: 8, gradeHigh: 8, intervalLow: 7, intervalHigh: 9,
        scaleKey: "test-scale", scaleVersion: "1", scaleDigest: "sha256:" + "a".repeat(64), releaseId: randomUUID(),
      } }],
  };
  await tx.execute(sql`INSERT INTO discovery_player_runs VALUES
    (${sessionId}, ${child.tenantId}, ${child.id}, 'review', ${reportId}, 1, ${JSON.stringify(report)}::jsonb, ${fresh})`);
  const reading = async () => (await opening(tx)).firstActivityByDomain?.reading.measuredLevel;
  assert.equal(await reading(), undefined);
  await tx.execute(sql`UPDATE discovery_player_runs SET phase='approved'`);
  assert.equal(await reading(), 8);
  await tx.execute(sql`UPDATE discovery_player_runs SET profile_version=2`);
  assert.equal(await reading(), undefined);
  await tx.execute(sql`UPDATE discovery_player_runs SET profile_version=1, report_id=${randomUUID()}`);
  assert.equal(await reading(), undefined);
});

scenario("no K–12 opener is inferred from an unknown, observational or adult enrollment", async tx => {
  for (const gradeLevel of [null, "PRE_K", "adult", "grade 777", "ungraded"]) {
    const result = await loadDiscoveryOpening(tx, { ...child, gradeLevel }, access, false, now);
    assert.equal(result.firstActivityByDomain, undefined);
    assert.equal(result.priorTheta, undefined);
  }
});
