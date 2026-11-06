/**
 * BX10 phase 2 item 5 — the Lesson Shell follows the state's order (DB-backed).
 *
 * A homeschooled grade-2 child whose ZIP resolves (brain-svc stubbed with the
 * contract §B.2 shape) to the SYNTHETIC `us-zz` fixture state — the only
 * state with ingested standards; no TEKS text or code is used. Against a
 * real Postgres:
 *   1. prepare teaches the state's NEXT standard (ZZ.M.2.1 → 2.NBT.A.1), not
 *      the generic walk's pick; the session provenance records
 *      `stateStandard` {stateCode, code, order, framework, provenance} and the
 *      resolver's `zip_jurisdiction` tier; the coverage cell is judged under
 *      the SERVED framework (us-zz-fixture → typed `unsupported`), not the
 *      learner's label;
 *   2. a CCSS-proxy state (ccss_proxy_for_va) keeps the normal walk and the
 *      us-ccss coverage cell.
 *
 * Skipped when DATABASE_URL is unset.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { signJWT } from "@aivo/security";
import { crosswalkCode } from "../src/services/state-order-focus.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = randomUUID().slice(0, 8);

const FIXTURE = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../packages/content-pack/data/us-zz/catalogue.json", import.meta.url)),
    "utf8",
  ),
) as { stateStandards: { stateCode: string; framework: string }; skills: Array<Record<string, any>> };

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;
function installBrainStub(context: Record<string, unknown>) {
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.includes("/curriculum-context")) {
      return new Response(JSON.stringify(context), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  }) as FetchFn;
}

let db: any;
let closeDbFn: any;
let app: any;
const ids: Record<string, string> = {};

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod as any;
  const [tenant] = await db.insert(tenants).values({ name: `BX10 ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "BX10 Parent", role: "PARENT", email: `bx10-p-${RUN}@test.local` }).returning();
  const [child] = await db.insert(users).values({ tenantId: tenant.id, name: "BX10 Learner", role: "LEARNER", email: `bx10-l-${RUN}@test.local` }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "BX10 Learner", gradeLevel: "2", schoolingMode: "homeschool" })
    .returning();
  await db.insert(brainStates).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "2", delivery_levels: { math: "2" } },
    approvalStatus: "approved",
    version: 1,
  });
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: tenant.id, thetaPlacement: 0, subjectThetas: { math: 0 } });
  await db.insert(subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  });
  Object.assign(ids, {
    tenantId: tenant.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" }),
  });
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (app) await app.close();
  if (!db) return;
  const d = (await import("@aivo/db")) as any;
  const { eq, inArray } = await import("drizzle-orm");
  const safe = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch {
      /* best-effort cleanup */
    }
  };
  const sessions = await db.select({ id: d.lessonSessions.id }).from(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId));
  const sessionIds = sessions.map((r: any) => r.id);
  if (sessionIds.length) {
    for (const t of [d.adaptiveExplainabilityEvents, d.adaptiveLessonPlans, d.adaptiveNextActionDecisions]) {
      await safe(() => db.delete(t).where(inArray(t.lessonSessionId, sessionIds)));
    }
  }
  await safe(() => db.delete(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId)));
  await safe(() => closeDbFn(db));
});

function zipContext(zip: Record<string, unknown>): Record<string, unknown> {
  return {
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    timezone: "America/Chicago",
    subject: "math",
    schoolingMode: "homeschool",
    deliveryMode: "homeschool_adaptive",
    curriculumSource: "jurisdictional_curriculum",
    curriculumSourceTier: "zip_jurisdiction",
    curriculumSourceId: "00001",
    sourceStatus: "standards_catalogue",
    gradeLevel: "2",
    calendarState: "not_applicable",
    standards: [],
    objectiveDetails: [],
    zipJurisdiction: { tier: "zip_jurisdiction", status: "resolved", zip: "00001", candidates: [], ...zip },
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"d".repeat(64)}`,
    provenance: {
      schoolingMode: "homeschool",
      deliveryMode: "homeschool_adaptive",
      curriculumSource: "jurisdictional_curriculum",
      sourceTier: "zip_jurisdiction",
      zipJurisdiction: { status: "resolved", state: zip.state, framework: zip.framework, provenance: zip.provenance },
      degradationReason: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  };
}

function usZzStateOrder() {
  return {
    stateCode: FIXTURE.stateStandards.stateCode,
    framework: FIXTURE.stateStandards.framework,
    subject: "math",
    gradeBand: "2",
    standards: FIXTURE.skills
      .filter((s) => s.gradeBand === "2")
      .map((s) => ({
        code: s.stateCode,
        order: s.stateOrder,
        skillId: s.id,
        label: s.label,
        crosswalk: s.crosswalk,
        crosswalkCodes: (s.crosswalk as string[]).map((c) => crosswalkCode(c)).filter(Boolean),
      })),
  };
}

async function prepare(context: Record<string, unknown>) {
  installBrainStub(context);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${ids.parentToken}` },
      payload: { learnerId: ids.learnerId, tutorSlug: "nova" },
    });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    const body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
    const d = (await import("@aivo/db")) as any;
    const { eq } = await import("drizzle-orm");
    const [session] = await db.select().from(d.lessonSessions).where(eq(d.lessonSessions.id, body.sessionId));
    const [planRow] = await db.select().from(d.adaptiveLessonPlans).where(eq(d.adaptiveLessonPlans.lessonSessionId, body.sessionId));
    return { body, session, planRow, prov: session.curriculumProvenance as Record<string, any> };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("1. a homeschooled child on the us-zz ZIP is taught the state's next standard; provenance + served cell follow it", { skip: SKIP }, async () => {
  const { session, planRow, prov } = await prepare(
    zipContext({
      state: "ZZ",
      framework: "us-zz-fixture",
      provenance: "state_standards",
      stateStandardsIngested: true,
      contentSource: "state_standards",
      stateOrder: usZzStateOrder(),
    }),
  );
  assert.equal(session.curriculumSource, "jurisdictional_curriculum");
  assert.equal(prov.sourceTier, "zip_jurisdiction");
  assert.equal((planRow.targetStandard as any).targetSkillId, "ccss-math.2.NBT.A.1", "ZZ.M.2.1 (order 4) crosswalks to 2.NBT.A.1");
  assert.deepEqual(prov.stateStandard, {
    stateCode: "ZZ",
    code: "ZZ.M.2.1",
    order: 4,
    framework: "us-zz-fixture",
    provenance: "state_standards",
    crosswalkCodes: ["2.NBT.A.1"],
  });
  const qualification = (planRow.instructionContract as any).sources.qualification;
  assert.equal(qualification.cellState, "unsupported", "no committed cell names a state pack: typed unsupported");
});

test("2. a CCSS-proxy state keeps the normal walk and the us-ccss cell", { skip: SKIP }, async () => {
  const { planRow, prov } = await prepare(
    zipContext({ state: "VA", framework: "us-ccss", provenance: "ccss_proxy_for_va", stateStandardsIngested: false, contentSource: "ccss_catalogue", stateOrder: null }),
  );
  assert.equal(prov.stateStandard, undefined);
  // The promoted Wave-1 graph's generic grade-2 pick (2026-11-06).
  assert.equal((planRow.targetStandard as any).targetSkillId, "ccss-math.2.MD.D.10", "the generic walk's pick");
  const qualification = (planRow.instructionContract as any).sources.qualification;
  assert.equal(qualification.cellRef, "aivo-tutor/math/K-2/en/US/us-ccss");
});
