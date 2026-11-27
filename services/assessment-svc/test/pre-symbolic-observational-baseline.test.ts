/**
 * J4 — a PRE_SYMBOLIC learner at a school grade never draws scored multiple
 * choice: /start completes an observational session placed at the enrolled
 * grade with every academic subject not measured.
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
const tenantId = randomUUID();
let parentToken = "";
let parentId = "";

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { provisionTestDatabase, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
  await db.insert(tenants).values({ id: tenantId, name: "PreSymbolic Tenant", type: "B2C_FAMILY" } as any);
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "PreSymbolic Parent", role: "PARENT", email: `presym-${randomUUID()}@test.local` } as any)
    .returning();
  parentId = parent.id;
  parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  await app?.close();
  await teardown?.();
});

test("a PRE_SYMBOLIC Grade 4 learner gets the observational baseline, not scored items", { skip: SKIP }, async () => {
  const { users, learners, parentAssessments, adaptiveBaselineSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [lu] = await db
    .insert(users)
    .values({ tenantId, name: "PreSymbolic Kid", role: "LEARNER", email: `presym-kid-${randomUUID()}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: lu.id, parentId, name: "PreSymbolic Kid", gradeLevel: "Grade 4", functioningLevel: "PRE_SYMBOLIC" } as any)
    .returning();
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId, parentId });
  await db.insert(parentAssessments).values({
    tenantId,
    learnerId: learner.id,
    submittedBy: parentId,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "pre_symbolic",
    deviceInteraction: "assisted",
    responseMethod: "eye_gaze",
    responses: { a: 1 },
    completedAt: new Date(),
  } as any);

  const start = () =>
    app.inject({
      method: "POST",
      url: `/api/baseline/${learner.id}/start`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: {},
    });
  const res = await start();
  assert.equal(res.statusCode, 200, res.body.slice(0, 300));
  const body = res.json();
  assert.equal(body.done, true);
  assert.equal(body.mode, "pre_symbolic_observational_v1");
  assert.equal(body.itemsAnswered, 0);
  assert.equal(body.item, undefined, "no scored item is served");
  assert.deepEqual(body.placement, { gradeBand: "4", measuredBand: null, status: "not_measured" });

  const [row] = await db.select().from(learners).where(eq(learners.id, learner.id));
  const a = row.curriculumAlignment as Record<string, any>;
  assert.equal(a.delivery_level, "4");
  assert.equal(a.delivery_level_source, "pre_symbolic_observational");
  assert.equal(a.delivery_levels_status.math, "not_measured");
  assert.equal(a.measured_band_extended, undefined, "not labelled as a PreK learner");

  const sessions = await db.select().from(adaptiveBaselineSessions).where(eq(adaptiveBaselineSessions.learnerId, learner.id));
  assert.equal(sessions.length, 1);
  assert.equal((sessions[0].state as any).observational, "pre_symbolic_observational_v1");

  const replay = await start();
  assert.equal(replay.statusCode, 200, replay.body.slice(0, 300));
  assert.equal(replay.json().resumed, true);
});
