/**
 * BD-2 item 4 / owner decision H-3 — presentation-field approval.
 *
 *   - The learner's PRIMARY PARENT may approve a pending revision's
 *     PRESENTATION fields (homeschool families without a school reviewer
 *     still get accommodations applied).
 *   - A presentation approval NEVER changes any placement-affecting field:
 *     reviewStatus stays pending_review, academicPlacements are untouched,
 *     and the revision still does not govern (selectGoverningRevision null).
 *   - The parent still CANNOT perform the placement review (403).
 *   - The baseline access-context loader reads the presentation-approved
 *     revision's accessProfile for PRESENTATION fields only.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;

before(async () => {
  if (SKIP) return;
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
  await app?.close();
  if (teardown) await teardown();
});

async function seed() {
  const { tenants, users, learners, learnerAdaptiveProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `ppa-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `ppa-${name}-${stamp}@test.local` } as any)
      .returning();
    return u;
  };
  const parent = await mkUser("PARENT", "parent");
  const learnerUser = await mkUser("LEARNER", "kid");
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
  const placements = {
    math: { targetGrade: "3", currentIndependentLevel: "2" },
  };
  const [revision] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      profileVersion: 1,
      enrolledGrade: "3",
      targetCurriculumGrade: "3",
      academicPlacements: placements,
      accessProfile: { requiresReadAloud: true, requiresAAC: true, responseMode: "partner" },
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    } as any)
    .returning();
  const { signJWT } = await import("@aivo/security");
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any);
  return { tenant, parent, learner, revision, placements, parentToken };
}

test("primary parent approves PRESENTATION fields only — placements untouched, revision never governs", { skip: SKIP }, async () => {
  const { learnerAdaptiveProfiles, selectGoverningRevision } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seed();

  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/${fam.learner.id}/profile/revisions/${fam.revision.id}/review`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { action: "approve_presentation", note: "Looks right for how she communicates." },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.reviewStatus, "pending_review", "placement review state unchanged");
  assert.ok(body.presentationApprovedAt);

  const [row] = await db
    .select()
    .from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.id, fam.revision.id));
  assert.equal(row.reviewStatus, "pending_review");
  assert.equal(row.reviewedBy, null, "the placement reviewer fields are untouched");
  assert.equal(row.effectiveAt, null, "a presentation approval never makes the revision govern");
  assert.deepEqual(row.academicPlacements, fam.placements, "placements byte-identical");
  assert.equal(row.presentationApprovedBy, fam.parent.id);

  const governing = await selectGoverningRevision(db, {
    tenantId: fam.tenant.id,
    learnerId: fam.learner.id,
  });
  assert.equal(governing, null, "selectGoverningRevision still answers none");

  // A second presentation approval is a typed conflict, not a rewrite.
  const again = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/${fam.learner.id}/profile/revisions/${fam.revision.id}/review`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { action: "approve_presentation" },
  });
  assert.equal(again.statusCode, 409);
});

test("the parent still cannot perform the PLACEMENT review", { skip: SKIP }, async () => {
  const fam = await seed();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/${fam.learner.id}/profile/revisions/${fam.revision.id}/review`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { action: "approve" },
  });
  assert.equal(res.statusCode, 403, res.body);
});

test("the access-context loader reads presentation-approved revisions for PRESENTATION fields", { skip: SKIP }, async () => {
  const { loadBaselineAccessContext } = await import("../src/services/baseline-access-context.js");
  const fam = await seed();

  const before = await loadBaselineAccessContext(db, fam.learner.id, fam.tenant.id, fam.parent.id);
  assert.equal(before.requiresReadAloud, false, "pending revision contributes nothing yet");

  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/${fam.learner.id}/profile/revisions/${fam.revision.id}/review`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { action: "approve_presentation" },
  });
  assert.equal(res.statusCode, 200, res.body);

  const after = await loadBaselineAccessContext(db, fam.learner.id, fam.tenant.id, fam.parent.id);
  assert.equal(after.requiresReadAloud, true);
  assert.equal(after.requiresAAC, true);
  assert.equal(after.responseMode, "partner");
  assert.equal(after.fieldSources.requiresReadAloud, "presentation_approved_revision");
  assert.equal(after.sources.presentationApprovedOnly, true);
});
