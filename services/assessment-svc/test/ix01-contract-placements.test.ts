/**
 * IX01 — contract pin for GET /api/baseline/:learnerId/placements (BX02
 * item 4): the live route's envelope and row shapes must match the frozen
 * fixture in @aivo/ui-state-contracts (FIXTURE_BASELINE_PLACEMENTS), key for
 * key. The fixture is what the frontends' contract stubs render, so a field
 * rename here without a fixture change is a frontend break — this suite is
 * the tripwire.
 *
 * DB-backed (db-gate contract: skips cleanly without a database; FAILS at
 * load under AIVO_REQUIRE_DB_CERTIFICATION=1 without one). Seeds the learner
 * directly (users + learners + parent_assessments, the same rows
 * baseline-measurement-persistence.test.ts seeds) and writes the alignment +
 * profile state a finalized BX02 run leaves behind — the route reads state,
 * so the shape pin needs no 300-item run.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  BASELINE_PLACEMENT_STATUSES,
  FIXTURE_BASELINE_PLACEMENTS,
} from "../../../packages/ui-state-contracts/src/payloads.ts";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let parentToken = "";
const tenantId = randomUUID();
const learnerId = randomUUID();
const userId = randomUUID();
const parentId = randomUUID();
const env: Record<string, string | undefined> = {};

function setEnv(name: string, value: string | undefined): void {
  if (!(name in env)) env[name] = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

/** "null" | "array" | typeof — the one shape vocabulary both sides use. */
function shapeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/**
 * Key sets must match EXACTLY (neither a missing nor an extra key), and each
 * key's primitive shape must agree wherever neither side is null (a nullable
 * field may legitimately be null on one side and populated on the other).
 */
function assertSameShape(actual: Record<string, unknown>, fixture: Record<string, unknown>, label: string): void {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(fixture).sort(), `${label}: key set`);
  for (const key of Object.keys(fixture)) {
    const a = shapeOf(actual[key]);
    const f = shapeOf(fixture[key]);
    if (a !== "null" && f !== "null") assert.equal(a, f, `${label}.${key}: shape`);
  }
}

before(async () => {
  if (SKIP) return;
  // The /api/baseline/* surface sits behind the adaptiveBaselineV2 flag.
  setEnv("AIVO_FEATURE_ADAPTIVE_BASELINE_V2", "true");
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();

  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'IX01 Placements Tenant', 'B2C_FAMILY')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'IX01 Learner User', 'LEARNER')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'IX01 Parent User', 'PARENT')`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level, curriculum_alignment)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'IX01 Placed Learner', '4', ${JSON.stringify({
      grade_band: "4",
      delivery_levels: { math: "3", reading: "4", science: "4" },
      // One subject per status so every enum member crosses the wire (including legacy "placed" derived to sufficient/provisional on read).
      delivery_levels_status: {
        math: "placed",
        reading: "placed",
        science: "placed",
        writing: "insufficient_items",
        coding: "not_measured",
        geography: "deferred",
        social: "observation",
        speech: "not_measured",
      },
    })}::jsonb)
  `);
  // Guardian consent — readiness fails closed without it (BD-1 item 2); the
  // fixture records it the way real onboarding does.
  await db.execute(sql`
    INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
    VALUES (${tenantId}, ${learnerId}, 'learner', 'child_data_collection', true, ${parentId}, 'parent', 'in_app_attestation')
  `);
  await db.execute(sql`
    INSERT INTO parent_assessments
      (tenant_id, learner_id, submitted_by, submitter_relationship,
       verified_education_decision_authority, communication_mode,
       device_interaction, response_method, responses, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, ${parentId}, 'parent',
       true, 'verbal', 'independent', 'touch_select', '{}'::jsonb, now())
  `);
  // The profile state a finalized run writes: per-subject measurements with
  // standardError (confidence source), sufficiency facts, and evidence counts.
  await db.execute(sql`
    INSERT INTO learner_profiles (tenant_id, learner_id, subject_estimates, baseline_completed_at)
    VALUES (${tenantId}, ${learnerId}, ${JSON.stringify({
      math: { basis: "estimated", standardError: 0.28, independentCount: 7, supportedCount: 2 },
      reading: { basis: "estimated", standardError: 0.32, independentCount: 6, supportedCount: 2 },
      science: { basis: "estimated", standardError: 0.64, independentCount: 4, supportedCount: 0 },
      writing: { basis: "floor", standardError: null, independentCount: 2, supportedCount: 0 },
    })}::jsonb, now())
  `);
  parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  const cleanups = [
    sql`DELETE FROM learner_profiles WHERE learner_id = ${learnerId}`,
    sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`,
    sql`DELETE FROM learners WHERE id = ${learnerId}`,
    sql`DELETE FROM users WHERE id IN (${userId}, ${parentId})`,
    sql`DELETE FROM tenants WHERE id = ${tenantId}`,
  ];
  for (const q of cleanups) {
    try {
      await db.execute(q);
    } catch {
      // Best-effort cleanup of a disposable test database.
    }
  }
  await app?.close?.();
});

test("placements route answers the frozen envelope + row shape (IX01 ↔ BX02 / C5)", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/baseline/${learnerId}/placements`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as typeof FIXTURE_BASELINE_PLACEMENTS;

  // Envelope: exactly the fixture's keys — learnerId, gradeBand,
  // baselineCompletedAt, placements, etc.
  assertSameShape(body as never, FIXTURE_BASELINE_PLACEMENTS as never, "envelope");
  assert.equal(body.learnerId, learnerId);
  assert.equal(body.gradeBand, "4");
  assert.equal(typeof body.baselineCompletedAt, "string", "a completed baseline carries its ISO instant");

  // Rows: every row carries exactly the fixture row's keys with the
  // fixture's primitive shapes, and the status enum is CLOSED.
  const fixtureRow = FIXTURE_BASELINE_PLACEMENTS.placements[0]!;
  assert.ok(body.placements.length >= FIXTURE_BASELINE_PLACEMENTS.placements.length, "route covers at least the fixture's subjects");
  for (const row of body.placements) {
    assertSameShape(row as never, fixtureRow as never, `row ${row.subjectKey}`);
    assert.ok(
      (BASELINE_PLACEMENT_STATUSES as readonly string[]).includes(row.status),
      `${row.subjectKey}: status "${row.status}" outside the closed set`,
    );
    // Contract §1.2: SEL/Speech rows never carry a band or a confidence.
    if (row.subjectKey === "social" || row.subjectKey === "speech") {
      assert.equal(row.deliveryBand, null, row.subjectKey);
      assert.equal(row.confidence, null, row.subjectKey);
    }
    // Confidence exists only on θ-measured rows.
    if (row.status !== "sufficient" && row.status !== "provisional") {
      assert.equal(row.confidence, null, row.subjectKey);
    }
  }

  // Every fixture subject answers (the route emits one row per tutor subject).
  const served = new Set(body.placements.map((p) => p.subjectKey));
  for (const p of FIXTURE_BASELINE_PLACEMENTS.placements) {
    assert.ok(served.has(p.subjectKey), `missing subject row: ${p.subjectKey}`);
  }
  // All six statuses actually crossed the wire in this seeding.
  const statuses = new Set(body.placements.map((p) => p.status));
  for (const s of BASELINE_PLACEMENT_STATUSES) assert.ok(statuses.has(s), `status never served: ${s}`);

  // Pre-C5 "placed" rows derive cleanly to sufficient vs provisional from subject_estimates.
  const by = Object.fromEntries(body.placements.map((p) => [p.subjectKey, p]));
  assert.equal(by.math!.status, "sufficient");
  assert.equal(by.math!.reason, null);
  assert.equal(by.math!.deliveryBand, "3");
  assert.equal(typeof by.math!.confidence, "number");
  assert.equal(by.math!.itemsSeen, 9, "independent + supported counts");
  assert.equal(by.science!.status, "provisional");
  assert.equal(by.science!.reason, "se_above_stop");
  assert.equal(by.writing!.status, "insufficient_items");
  assert.equal(by.writing!.reason, "below_min_items");
  assert.equal(by.writing!.deliveryBand, "4", "backfill serves the enrolled grade");
  assert.equal(by.coding!.status, "not_measured");
  assert.equal(by.geography!.status, "deferred");
});
