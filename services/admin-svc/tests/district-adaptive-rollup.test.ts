/**
 * District adaptive read model (ADR 0011 Phase 11) against real Postgres:
 *   - district rows reconcile to school rows + unassigned, by construction;
 *   - re-running the rollup for the same day is idempotent (upsert);
 *   - small-cell suppression nulls counts below the threshold and lists
 *     the suppressed metrics (unavailable ≠ zero).
 * Requires DATABASE_URL; skipped otherwise.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import {
  createDb,
  districtAdaptiveDaily,
  learners,
  mainBrainFindings,
  schools,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import {
  refreshTenantAdaptiveDaily,
  suppressSmallCells,
} from "../src/lib/district-adaptive-rollup.js";

const DATABASE_URL = process.env.DATABASE_URL;

let db: Database;
const tenantId = randomUUID();
const schoolA = randomUUID();
const schoolB = randomUUID();
const parentId = randomUUID();
const learnerIds: string[] = [];

before(async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  db = createDb(DATABASE_URL);
  await db.insert(tenants).values({ id: tenantId, name: "rollup-test", type: "B2B_DISTRICT" });
  await db.insert(users).values({
    id: parentId,
    tenantId,
    name: "Rollup Parent",
    role: "PARENT",
    email: `rollup-${tenantId}@test.local`,
  });
  await db.insert(schools).values([
    { id: schoolA, tenantId, name: "School A" },
    { id: schoolB, tenantId, name: "School B" },
  ] as never);
  // 3 learners in school A, 2 in school B, 1 unassigned.
  for (const schoolId of [schoolA, schoolA, schoolA, schoolB, schoolB, null]) {
    const id = randomUUID();
    learnerIds.push(id);
    await db.insert(learners).values({
      id,
      tenantId,
      userId: parentId,
      parentId,
      name: `L-${id.slice(0, 6)}`,
      schoolId,
    });
  }
  // Open findings: regression for a school-A learner, barrier for school-B.
  await db.insert(mainBrainFindings).values([
    {
      tenantId,
      learnerId: learnerIds[0],
      schoolId: schoolA,
      subjectKey: "math",
      skillId: "s1",
      findingType: "sustained_regression",
      severity: "critical",
      confidence: 0.8,
      modelVersion: "test",
      policyVersion: "test",
      dedupKey: `t:${randomUUID()}`,
    },
    {
      tenantId,
      learnerId: learnerIds[3],
      schoolId: schoolB,
      subjectKey: "math",
      skillId: "s2",
      findingType: "access_barrier",
      severity: "warning",
      confidence: 0.7,
      modelVersion: "test",
      policyVersion: "test",
      dedupKey: `t:${randomUUID()}`,
    },
  ]);
});

after(async () => {
  if (!DATABASE_URL) return;
  await db.delete(districtAdaptiveDaily).where(eq(districtAdaptiveDaily.tenantId, tenantId));
  await db.delete(mainBrainFindings).where(eq(mainBrainFindings.tenantId, tenantId));
  for (const id of learnerIds) await db.delete(learners).where(eq(learners.id, id));
  await db.delete(schools).where(eq(schools.tenantId, tenantId));
  await db.delete(users).where(eq(users.id, parentId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
});

test("district row reconciles to school rows + unassigned, and reruns are idempotent", async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  await refreshTenantAdaptiveDaily(db, tenantId);
  // Idempotency: a second pass for the same day must not duplicate rows.
  await refreshTenantAdaptiveDaily(db, tenantId);

  const rows = await db
    .select()
    .from(districtAdaptiveDaily)
    .where(eq(districtAdaptiveDaily.tenantId, tenantId));
  const schoolRows = rows.filter((r) => r.schoolId !== null);
  const districtRows = rows.filter((r) => r.schoolId === null);
  assert.equal(districtRows.length, 1, "exactly one district row per day");
  assert.equal(schoolRows.length, 2, "one row per school per day");

  const district = districtRows[0]!;
  const sumSchools = (key: "learnersTotal" | "sustainedRegression" | "accessBarrier") =>
    schoolRows.reduce((acc, r) => acc + (r[key] ?? 0), 0);
  // 5 learners in schools + 1 unassigned = 6 in the district row.
  assert.equal(district.learnersTotal, 6);
  assert.equal(sumSchools("learnersTotal"), 5);
  assert.equal(district.sustainedRegression, sumSchools("sustainedRegression"));
  assert.equal(district.accessBarrier, sumSchools("accessBarrier"));
  assert.equal(district.sustainedRegression, 1);
  assert.equal(district.accessBarrier, 1);
  assert.ok(district.generatedAt, "rows carry generated_at");
  assert.equal(district.freshness, "fresh");
});

test("small-cell suppression nulls counts and lists them (never renders zero)", async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  const [row] = await db
    .select()
    .from(districtAdaptiveDaily)
    .where(and(eq(districtAdaptiveDaily.tenantId, tenantId), isNull(districtAdaptiveDaily.schoolId)));
  // Threshold above the population → everything but the population nulls.
  const suppressed = suppressSmallCells(row!, 50);
  assert.equal(suppressed.learnersTotal, 6);
  assert.equal(suppressed.sustainedRegression, null);
  assert.equal(suppressed.accessBarrier, null);
  const cells = suppressed.suppressedCells as string[];
  assert.ok(cells.includes("sustainedRegression"));
  // Below-threshold cells are marked suppressed — distinct from zero.
  const untouched = suppressSmallCells(row!, 2);
  assert.equal(untouched.sustainedRegression, 1);
});
