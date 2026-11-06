/**
 * BD-1 — "Unblock the hand-off" contract tests (red-team 2026-11-06).
 *
 *   1. "I'm not sure" never blocks: a parent submission whose access trio is
 *      the explicit "unknown" value lands as a canonical row, counts as
 *      requirement grade, and READINESS FLIPS to canStart.
 *   2. Guardian consent gates /start (defence in depth beside the BFF): the
 *      typed 409 guardian_consent_required, no session row; recording
 *      consent unblocks.
 *   3. A caregiver submission never overwrites learners.functioningLevel /
 *      learners.communicationMode; the primary parent's does.
 *   4. The canonical-completion outbox rows commit WITH the submission (both
 *      audiences), and the reconciler backfills a row that has none.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let flagBefore: string | undefined;

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { provisionTestDatabase } = await import("@aivo/db");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  if (flagBefore === undefined) delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  else process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  await app?.close();
  if (teardown) await teardown();
});

async function seedFamily(opts: { withConsent?: boolean } = {}) {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `bd1-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        role,
        email: `bd1-${name.toLowerCase().replace(/\s+/g, "")}-${stamp}@test.local`,
      } as any)
      .returning();
    return u;
  };
  const parent = await mkUser("PARENT", "Parent");
  const caregiver = await mkUser("PARENT", "Caregiver");
  const learnerUser = await mkUser("LEARNER", "Kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel: "3",
    } as any)
    .returning();
  if (opts.withConsent !== false) {
    const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
    await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  }
  const { signJWT } = await import("@aivo/security");
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any);
  const caregiverToken = await signJWT({ sub: caregiver.id, role: "PARENT", tenantId: tenant.id } as any);
  return { tenant, parent, caregiver, learnerUser, learner, parentToken, caregiverToken };
}

test("BD-1.1: an all-unknown access trio submits, counts, and flips readiness", { skip: SKIP }, async () => {
  const { parentAssessments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
  const fam = await seedFamily();

  const blocked = await loadBaselineReadiness(db, { learnerId: fam.learner.id });
  assert.equal(blocked.readiness.canStart, false, "no parent assessment yet");

  // Exactly what the fixed web builder sends for "I'm not sure" on all three
  // access questions (BD-1 item 1): the explicit "unknown" value — never a
  // missing field, never a forced guess.
  const res = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {
      learnerId: fam.learner.id,
      communicationMode: "unknown",
      deviceInteraction: "unknown",
      responseMethod: "unknown",
      clientAssessmentId: `bd1-unsure-${fam.learner.id}`,
      additionalResponses: {},
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.ok(body.assessment?.id, "canonical row landed");
  // The access-compat proxy treats unknown as no signal → defaults.
  assert.equal(body.functioningLevel.level, "STANDARD");

  const [row] = await db
    .select()
    .from(parentAssessments)
    .where(eq(parentAssessments.id, body.assessment.id));
  assert.equal(row.communicationMode, "unknown");

  const ready = await loadBaselineReadiness(db, { learnerId: fam.learner.id });
  assert.equal(ready.readiness.canStart, true, JSON.stringify(ready.readiness.blockers));
});

test("BD-1.2: /start refuses with the typed consent 409 until consent is recorded", { skip: SKIP }, async () => {
  const { adaptiveBaselineSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily({ withConsent: false });

  // Requirement-grade parent row so consent is the ONLY blocker.
  const submit = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {
      learnerId: fam.learner.id,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
    },
  });
  assert.equal(submit.statusCode, 200, submit.body);

  const start = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/start`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(start.statusCode, 409, start.body);
  const refusal = start.json() as any;
  assert.equal(refusal.code, "guardian_consent_required");
  assert.equal(refusal.action, "record_consent");
  const rows = await db
    .select({ id: adaptiveBaselineSessions.id })
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.learnerId, fam.learner.id));
  assert.equal(rows.length, 0, "no session row was created");

  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, {
    learnerId: fam.learner.id,
    tenantId: fam.tenant.id,
    parentId: fam.parent.id,
  });
  const started = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/start`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(started.statusCode, 200, started.body);
});

test("BD-1.4: a caregiver submission records its view but never overwrites learners.*", { skip: SKIP }, async () => {
  const { learners, learnerCaregivers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily();

  // Primary parent first: pre_symbolic drives the access-compat fields.
  const parentSubmit = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {
      learnerId: fam.learner.id,
      communicationMode: "pre_symbolic",
      deviceInteraction: "partner_assisted",
      responseMethod: "partner_response",
    },
  });
  assert.equal(parentSubmit.statusCode, 200, parentSubmit.body);
  let [learnerRow] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  assert.equal(learnerRow.functioningLevel, "PRE_SYMBOLIC");
  assert.equal(learnerRow.communicationMode, "pre_symbolic");

  // An ACCEPTED caregiver submits a very different view — their row is
  // stored, the learner-scoped fields stay the primary parent's.
  await db.insert(learnerCaregivers).values({
    tenantId: fam.tenant.id,
    learnerId: fam.learner.id,
    caregiverUserId: fam.caregiver.id,
    caregiverEmail: "bd1-caregiver@test.local",
    invitedBy: fam.parent.id,
    status: "ACCEPTED",
  } as any);
  const caregiverSubmit = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fam.caregiverToken}` },
    payload: {
      learnerId: fam.learner.id,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "typing",
      submitterRelationship: "caregiver",
    },
  });
  assert.equal(caregiverSubmit.statusCode, 200, caregiverSubmit.body);
  [learnerRow] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  assert.equal(learnerRow.functioningLevel, "PRE_SYMBOLIC", "caregiver view must not overwrite");
  assert.equal(learnerRow.communicationMode, "pre_symbolic");
});

test("BD-1.5: outbox rows commit with the submission; the reconciler backfills missing ones", { skip: SKIP }, async () => {
  const { adaptiveEventOutbox, parentAssessments } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const { reconcileCanonicalCompletionOutbox } = await import(
    "../src/jobs/canonical-completion-reconciliation.js"
  );
  const fam = await seedFamily();

  const res = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {
      learnerId: fam.learner.id,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "voice",
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  const assessmentId = (res.json() as any).assessment.id as string;
  const keys = [
    `canonical:parent_assessments:${assessmentId}`,
    `canonical:parent_assessments:${assessmentId}:comms`,
  ];
  const rows = await db
    .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
  assert.equal(rows.length, 2, "both audiences enqueued atomically with the submission");

  // Simulate a pre-transactional-move row: a completed canonical assessment
  // with NO outbox rows. The reconciler enqueues them idempotently.
  await db
    .delete(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
  const stats = await reconcileCanonicalCompletionOutbox(db, console, { lookbackDays: 1 });
  assert.ok(stats.enqueued >= 1, JSON.stringify(stats));
  const restored = await db
    .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
  assert.equal(restored.length, 2, "reconciler restored both audiences");

  // Idempotent: a second sweep enqueues nothing for this assessment.
  const again = await reconcileCanonicalCompletionOutbox(db, console, { lookbackDays: 1 });
  const stillTwo = await db
    .select({ id: adaptiveEventOutbox.id })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
  assert.equal(stillTwo.length, 2);
  // (other families' rows may be enqueued by `again` — only OURS must not duplicate)
  void again;
  // The canonical row itself is untouched throughout.
  const [row] = await db
    .select({ id: parentAssessments.id })
    .from(parentAssessments)
    .where(eq(parentAssessments.id, assessmentId));
  assert.ok(row);
});
