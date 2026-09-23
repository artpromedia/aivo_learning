/**
 * Recommendations are durable rows, never minted advice (2026-09 red-team
 * remediation). Pre-fix, GET /api/family/learners/:learnerId/recommendations
 * derived a "recommendation" from the weakest brain_states.masteryLevels
 * entry: id `rec-<subject>-<learnerId>`, a hard-coded "pacing" category and a
 * hard-coded "2 lessons/week → 4 short lessons/week" change. Nothing was
 * stored, so the parent-only respond route could never find those ids. Now the
 * only read is GET /api/family/recommendations/:learnerId (brain_recommendations
 * rows) and the synthesized path is gone. Runs vs Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The prose the retired route hard-coded — must never reach a parent again.
const FABRICATED = ["4 short lessons/week", "2 lessons/week", "below grade target"];

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  const { registerRecommendationRoutes } = await import("../src/routes/recommendations.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await registerRecommendationRoutes(app);
  await app.ready();
  return { app, db };
}
async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("recommendations: only durable brain_recommendations rows, never minted ids or hard-coded advice", { skip: SKIP }, async () => {
  // No recommendation-svc in this test topology: keep the decision on the
  // legacy-authoritative path (the flag defaults ON and would otherwise try
  // to reach the v2 service).
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "0";
  const { app, db } = await bootstrap();
  const { tenants, users, learners, brainStates, brainRecommendations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `rec-honest-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `rec-p-${stamp}@test.local` } as any).returning();
  const [stranger] = await db.insert(users).values({ tenantId: t.id, name: "S", role: "PARENT", email: `rec-s-${stamp}@test.local` } as any).returning();
  const [lu] = await db.insert(users).values({ tenantId: t.id, name: "Kid", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: lu.id, parentId: parent.id, name: "Kid" } as any).returning();

  // A weak mastery skill is exactly the input the retired route turned into
  // fabricated pacing advice.
  await db.insert(brainStates).values({ tenantId: t.id, learnerId: learner.id, masteryLevels: { math: { fractions: 40, counting: 90 } } } as any);

  const [pending] = await db
    .insert(brainRecommendations)
    .values({
      tenantId: t.id,
      learnerId: learner.id,
      type: "accommodation_add",
      status: "PENDING",
      title: "Add extra time on written work",
      description: "Kid finishes writing tasks after the timer more often than not.",
      payload: { currentValue: "standard time", proposedValue: "extra time (1.5x)" },
      evidence: { contributorRole: "teacher", contributorUserId: stranger.id, rationale: "Three timed tasks ran over this week." },
      sourceSignals: [{ source: "teacher_suggestion", contributorRole: "teacher", suggestedByUserId: stranger.id, summary: "Three timed tasks ran over this week." }],
    } as any)
    .returning();
  const [declined] = await db
    .insert(brainRecommendations)
    .values({
      tenantId: t.id,
      learnerId: learner.id,
      type: "tutor_suggestion",
      status: "DECLINED",
      title: "Try the science tutor",
      description: null,
      payload: { proposedValue: "spark" },
      evidence: {},
      sourceSignals: [],
      resolvedAt: new Date("2026-09-01T10:00:00Z"),
      resolvedBy: parent.id,
    } as any)
    .returning();

  const parentToken = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  const strangerToken = await tokenFor({ sub: stranger.id, tenantId: t.id, role: "PARENT" });

  // The real read: the seeded rows, by their own uuids, with the stored enum values.
  let res = await app.inject({ method: "GET", url: `/api/family/recommendations/${learner.id}`, headers: { authorization: `Bearer ${parentToken}` } });
  assert.equal(res.statusCode, 200, res.body);
  const rows = res.json() as Array<Record<string, unknown>>;
  assert.equal(rows.length, 2);
  assert.deepEqual(new Set(rows.map((r) => r.id)), new Set([pending.id, declined.id]));
  for (const r of rows) {
    assert.match(String(r.id), UUID);
    assert.ok(!String(r.id).startsWith("rec-"), `minted id leaked: ${r.id}`);
  }
  for (const phrase of FABRICATED) assert.ok(!res.body.includes(phrase), `fabricated advice leaked: ${phrase}`);
  assert.ok(!res.body.includes('"pacing"'), "the hard-coded pacing category must not be served");
  const pendingRow = rows.find((r) => r.id === pending.id)!;
  assert.equal(pendingRow.type, "accommodation_add");
  assert.equal(pendingRow.status, "PENDING");
  assert.deepEqual(pendingRow.payload, { currentValue: "standard time", proposedValue: "extra time (1.5x)" });
  assert.equal(rows.find((r) => r.id === declined.id)!.status, "DECLINED");

  // Same authorization as every learner-scoped read: a stranger is denied.
  res = await app.inject({ method: "GET", url: `/api/family/recommendations/${learner.id}`, headers: { authorization: `Bearer ${strangerToken}` } });
  assert.equal(res.statusCode, 403);

  // The synthesized path is gone — even with a weak skill on file it mints
  // nothing (404, no `rec-` id, no hard-coded change).
  res = await app.inject({ method: "GET", url: `/api/family/learners/${learner.id}/recommendations`, headers: { authorization: `Bearer ${parentToken}` } });
  assert.equal(res.statusCode, 404, res.body);
  assert.ok(!res.body.includes("rec-"), "minted id leaked from the retired path");
  for (const phrase of FABRICATED) assert.ok(!res.body.includes(phrase), `fabricated advice leaked: ${phrase}`);

  // A minted id was never respondable — the respond route only knows rows.
  // (Today it answers 500, not 404: the id is not a uuid and the lookup's
  // uuid cast fails before the not-found branch. Either way nothing is
  // decided, which is what matters here.)
  res = await app.inject({
    method: "POST",
    url: `/api/family/recommendations/${learner.id}/rec-math-${learner.id}/respond`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { action: "DECLINED" },
  });
  assert.ok(res.statusCode >= 400, `a minted id must never be decided (got ${res.statusCode}: ${res.body})`);
  assert.equal(
    (await db.select().from(brainRecommendations).where(eq(brainRecommendations.learnerId, learner.id))).filter((r) => r.status !== "PENDING").length,
    1,
    "only the seeded DECLINED row is decided",
  );

  // The listed id IS respondable, and the decision lands on the same row the read serves.
  res = await app.inject({
    method: "POST",
    url: `/api/family/recommendations/${learner.id}/${pending.id}/respond`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { action: "DECLINED", notes: "Not this term." },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().action, "DECLINED");
  const [after] = await db.select().from(brainRecommendations).where(eq(brainRecommendations.id, pending.id));
  assert.equal(after.status, "DECLINED");
  assert.equal(after.parentNotes, "Not this term.");
  assert.equal(after.resolvedBy, parent.id);

  await app.close();
});

/**
 * What an ADJUSTED decision really applies. The parent surfaces render the
 * parent's edited value as "applied" and a context-only note as an approval,
 * so both claims are pinned against the effect handler here:
 *   - an amend applies the EDITED value only when the client sends it under the
 *     payload key the handler reads first (`accommodation` for accommodation_add
 *     — recommendation-effects.ts reads `payload.accommodation ?? payload.proposedValue`);
 *     an amend that carries only `amendedTo` applies the ORIGINAL value;
 *   - an ADJUSTED with notes and no amendedPayload applies the ORIGINAL payload
 *     and stamps applied_at — there is no note-without-decision action.
 */
test("ADJUSTED: the edited value is applied only under the handler's key; a note-only ADJUSTED applies the original", { skip: SKIP }, async () => {
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "0";
  const { app, db } = await bootstrap();
  const { tenants, users, learners, brainStates, brainRecommendations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `rec-adjust-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `rec-adj-p-${stamp}@test.local` } as any).returning();
  const [lu] = await db.insert(users).values({ tenantId: t.id, name: "Kid", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: lu.id, parentId: parent.id, name: "Kid" } as any).returning();
  await db.insert(brainStates).values({ tenantId: t.id, learnerId: learner.id, activeAccommodations: [] } as any);
  const seed = async (accommodation: string) => {
    const [row] = await db
      .insert(brainRecommendations)
      .values({
        tenantId: t.id, learnerId: learner.id, type: "accommodation_add", status: "PENDING",
        title: `Add ${accommodation}`, description: null,
        // The shape the suggestions writer and the brain producer store: the domain key
        // alongside the generic proposedValue.
        payload: { accommodation, proposedValue: accommodation },
        evidence: {}, sourceSignals: [],
      } as any)
      .returning();
    return row;
  };
  const withKey = await seed("quiet room");
  const withoutKey = await seed("wobble seat");
  const noteOnly = await seed("visual timer");
  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  const accommodations = async () =>
    ((await db.select().from(brainStates).where(eq(brainStates.learnerId, learner.id)))[0].activeAccommodations as string[]);
  const rowOf = async (id: string) => (await db.select().from(brainRecommendations).where(eq(brainRecommendations.id, id)))[0];

  // The body the web client sends for an amend: the edit under amendedTo, proposedValue AND
  // the type's domain key. The handler applies the edit.
  let res = await app.inject({
    method: "POST",
    url: `/api/family/recommendations/${learner.id}/${withKey.id}/respond`,
    headers: { authorization: `Bearer ${token}` },
    payload: { action: "ADJUSTED", amendedPayload: { amendedTo: "noise-cancelling headphones", proposedValue: "noise-cancelling headphones", accommodation: "noise-cancelling headphones" }, notes: "noise-cancelling headphones" },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().effect?.applied, true);
  assert.deepEqual(res.json().effect?.changedFields, ["active_accommodations"]);
  let list = await accommodations();
  assert.ok(list.includes("noise-cancelling headphones"), `edited value not applied: ${JSON.stringify(list)}`);
  assert.ok(!list.includes("quiet room"), `original applied instead of the edit: ${JSON.stringify(list)}`);
  let after = await rowOf(withKey.id);
  assert.equal(after.status, "ADJUSTED");
  assert.equal((after.appliedPayload as Record<string, unknown>).accommodation, "noise-cancelling headphones");
  assert.equal((after.amendedPayload as Record<string, unknown>).amendedTo, "noise-cancelling headphones");
  assert.ok(after.appliedAt, "applied_at stamped");

  // The same amend carrying only `amendedTo` (the pre-fix client body): the handler reads the
  // row's own `accommodation` first, so the ORIGINAL is applied — the surface must never label
  // the edit as applied in that case (the adapter reads applied_payload, not the edit).
  res = await app.inject({
    method: "POST",
    url: `/api/family/recommendations/${learner.id}/${withoutKey.id}/respond`,
    headers: { authorization: `Bearer ${token}` },
    payload: { action: "ADJUSTED", amendedPayload: { amendedTo: "standing desk" }, notes: "standing desk" },
  });
  assert.equal(res.statusCode, 200, res.body);
  list = await accommodations();
  assert.ok(list.includes("wobble seat"), `original not applied: ${JSON.stringify(list)}`);
  assert.ok(!list.includes("standing desk"), `amendedTo alone must not reach the handler: ${JSON.stringify(list)}`);
  after = await rowOf(withoutKey.id);
  assert.equal((after.appliedPayload as Record<string, unknown>).accommodation, "wobble seat");

  // A note-only ADJUSTED (the web "Add context" action): no amendedPayload, the ORIGINAL is
  // applied, the note is stored, and the row is resolved + applied like an approval.
  res = await app.inject({
    method: "POST",
    url: `/api/family/recommendations/${learner.id}/${noteOnly.id}/respond`,
    headers: { authorization: `Bearer ${token}` },
    payload: { action: "ADJUSTED", notes: "He has speech therapy Tuesday mornings." },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().effect?.applied, true);
  list = await accommodations();
  assert.ok(list.includes("visual timer"), `note-only ADJUSTED must apply the original: ${JSON.stringify(list)}`);
  after = await rowOf(noteOnly.id);
  assert.equal(after.status, "ADJUSTED");
  assert.equal(after.parentNotes, "He has speech therapy Tuesday mornings.");
  assert.equal(after.amendedPayload, null);
  assert.ok(after.appliedAt, "a note-only ADJUSTED is an applied decision");
  assert.equal(after.resolvedBy, parent.id);

  await app.close();
});
