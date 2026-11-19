/**
 * B3 — concept intake against real Postgres (same harness as the other
 * DB-backed suites). Synthetic learners.
 *
 *   - resolved: "plant and animal cells" in Spark → the concept, honest
 *     content/review status, the concept entry check, next action;
 *   - ambiguous: bare "cells" in Spark → the minimum clarification
 *     (living vs battery), spreadsheet cells never offered in science;
 *   - unresolved: an unmapped request records ONE de-duplicated, tenant-
 *     scoped coverage request (count increments, no learner identity) and
 *     answers honestly; another tutor's concept is named, not fabricated;
 *   - every coverage write is audited without repeating the request text;
 *   - invalid input → 400; unknown tutor → 404;
 *   - adult read models refuse learner callers.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
let reviewLock: ContentReviewLockHandle | undefined;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seedFamily() {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b3-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `b3-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `b3-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" } as any).returning();
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
  };
}

async function resolve(fam: any, payload: unknown) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/learners/${fam.learnerId}/concepts/resolve`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  await boot();
});
after(async () => {
  if (SKIP) return;
  try {
    await app?.close?.();
    if (db && closeDb) await closeDb(db);
  } finally {
    await reviewLock?.release();
  }
});

test("resolved: plant and animal cells in Spark, with honest content and entry-check status", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await resolve(fam, { text: "Can you teach me plant and animal cells?", tutorSlug: "spark" });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "resolved");
  assert.equal(r.body.concept.conceptId, "science.cells.plant-animal");
  assert.equal(r.body.concept.reviewStatus, "draft_pending_review");
  assert.equal(r.body.concept.hasReviewedContent, false);
  assert.equal(r.body.concept.objectiveRefs[0].applicability, "illustrative");
  assert.equal(r.body.entryCheck.policyVersion, "EC-SCI-CELLS@v1");
  assert.deepEqual(r.body.next, { action: "prepare_lesson", tutorSlug: "spark", conceptId: "science.cells.plant-animal" });
});

test("ambiguous: bare 'cells' asks before any durable change; spreadsheet cells never offered in science", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await resolve(fam, { text: "cells", tutorSlug: "spark" });
  assert.equal(r.body.status, "ambiguous");
  assert.deepEqual(r.body.options.map((o: any) => o.conceptId).sort(), ["science.cells.plant-animal", "science.electricity.battery-cells"]);
  const { conceptCoverageRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  assert.equal((await db.select().from(conceptCoverageRequests).where(eq(conceptCoverageRequests.tenantId, fam.tenantId))).length, 0);
});

test("unresolved: one de-duplicated coverage request per tenant, no learner identity; nothing fabricated", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const a = await resolve(fam, { text: "Plate tectonics!", tutorSlug: "spark" });
  const b = await resolve(fam, { text: "plate   tectonics", tutorSlug: "spark" });
  assert.equal(a.body.status, "unresolved");
  assert.equal(a.body.reason, "no_mapping");
  assert.equal(b.body.coverageRequest.id, a.body.coverageRequest.id);
  assert.equal(b.body.coverageRequest.requestCount, 2);
  const { conceptCoverageRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(conceptCoverageRequests).where(eq(conceptCoverageRequests.tenantId, fam.tenantId));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].normalizedText, "plate tectonics");
  assert.equal("learnerId" in rows[0], false, "a coverage request carries no learner identity");
  // Release gate: every coverage write is audited (actor-accountable), and
  // the audit row never repeats the child's own words.
  const { auditEvents } = await import("@aivo/db");
  const { and: andOp } = await import("drizzle-orm");
  const audits = await db
    .select()
    .from(auditEvents)
    .where(andOp(eq(auditEvents.tenantId, fam.tenantId), eq(auditEvents.eventType, "CONCEPT_COVERAGE_REQUESTED")));
  assert.equal(audits.length, 2, "one audit row per coverage write (opened, then re-counted)");
  assert.ok(audits.every((a: any) => a.resourceType === "concept_coverage_request" && a.resourceId === rows[0].id));
  assert.ok(!JSON.stringify(audits).toLowerCase().includes("tectonics"), "the request text is not copied into the audit log");

  const other = await resolve(fam, { text: "spreadsheet cells", tutorSlug: "spark" });
  assert.equal(other.body.status, "unresolved");
  assert.equal(other.body.reason, "outside_tutor_domain");
  assert.equal(other.body.otherDomainOptions[0].conceptId, "coding.spreadsheets.cells");
});

test("a mapped concept without content is reported unavailable, never faked", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await resolve(fam, { text: "photosynthesis", tutorSlug: "spark" });
  assert.equal(r.body.status, "resolved");
  // Photosynthesis maps onto an existing graph skill; whether prepare can
  // teach it depends on content — prepare answers concept_content_unavailable
  // when nothing teaches it (see adaptive-teaching-prepare.integration).
  assert.equal(r.body.concept.hasReviewedContent, false);
  assert.equal(r.body.entryCheck.available, false);
});

test("validation and scoping", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  assert.equal((await resolve(fam, { text: "" })).status, 400);
  assert.equal((await resolve(fam, { text: "x".repeat(500) })).status, 400);
  assert.equal((await resolve(fam, { text: "cells", tutorSlug: "nobody" })).status, 404);
  const asLearner = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${fam.learnerId}/adaptive/frontiers`,
    headers: { authorization: `Bearer ${fam.learnerToken}` },
  });
  assert.ok([403].includes(asLearner.statusCode), `learner caller refused (${asLearner.statusCode})`);
  const asParent = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${fam.learnerId}/adaptive/frontiers`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(asParent.statusCode, 200);
  assert.deepEqual(asParent.json().frontiers, []);
});
