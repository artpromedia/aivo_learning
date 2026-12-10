/**
 * BD-2 — adult answers reach discovery as PRESENTATION ONLY.
 *
 * Pure: the deterministic canonical-row derivation (AAC, response method,
 * read-aloud, extended time, breaks, sensory, interests; "unknown" is no
 * signal) and the precedence merge (IEP/official > approved revision >
 * primary parent > teacher/therapist > caregiver) with per-field sources.
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL/DATABASE_URL): the ADR
 * 0009 Rule A pin — two learners identical except for heavy access answers
 * start with IDENTICAL θ seeds and identical item pools. Access context
 * changes presentation and pacing only; it never feeds theta, item
 * difficulty or scoring. A teacher report cannot supply missing
 * enrollment or set the initial ability estimate.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  deriveAccessFromCanonicalRow,
  mergeAccessTiers,
} from "../src/services/baseline-access-context.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

// ── pure: canonical-row derivation ──────────────────────────────────────────

test("pure: canonical row → presentation signals (deterministic, no LLM)", () => {
  const signals = deriveAccessFromCanonicalRow({
    communicationMode: "aac_device",
    deviceInteraction: "partner_assisted",
    responseMethod: "partner_response",
    attentionSpan: "very_short",
    responses: {
      sections: {
        accommodations: { readAloud: true, extendedTime: true, known: ["frequent breaks"] },
        sensory: { sensitivities: ["loud sounds", "busy screens"] },
        interests: ["dinosaurs", "trains"],
      },
    },
  });
  assert.equal(signals.requiresAAC, true);
  assert.equal(signals.requiresReadAloud, true);
  assert.equal(signals.responseMode, "partner");
  assert.equal(signals.extendedTime, true);
  assert.equal(signals.breaksPreferred, true);
  assert.equal(signals.sensory.reducedAudio, true);
  assert.equal(signals.sensory.reducedMotion, true);
  assert.deepEqual(signals.interests, ["dinosaurs", "trains"]);
  // Structurally presentation-only: nothing score- or difficulty-shaped.
  for (const value of Object.values(signals)) {
    assert.notEqual(typeof value, "number", "no numeric (score-shaped) field may exist");
  }
});

test('pure: "unknown" access answers are NO SIGNAL — defaults, not supports', () => {
  const signals = deriveAccessFromCanonicalRow({
    communicationMode: "unknown",
    deviceInteraction: "unknown",
    responseMethod: "unknown",
    responses: { sections: {} },
  });
  assert.equal(signals.requiresAAC, false);
  assert.equal(signals.requiresReadAloud, false);
  assert.equal(signals.responseMode, null);
  assert.equal(signals.extendedTime, false);
  assert.equal(signals.breaksPreferred, false);
});

test("pure: precedence merge records the highest-precedence declarer per field", () => {
  const merged = mergeAccessTiers([
    { source: "iep_official", signals: { requiresReadAloud: true } },
    { source: "approved_revision", signals: { responseMode: "switch_scan" } },
    {
      source: "primary_parent",
      signals: { requiresReadAloud: true, requiresAAC: true, responseMode: "touch" },
    },
    { source: "caregiver", signals: { extendedTime: true } },
  ]);
  assert.equal(merged.requiresReadAloud, true);
  assert.equal(merged.fieldSources.requiresReadAloud, "iep_official", "IEP wins over parent");
  assert.equal(merged.responseMode, "switch_scan");
  assert.equal(merged.fieldSources.responseMode, "approved_revision");
  assert.equal(merged.requiresAAC, true);
  assert.equal(merged.fieldSources.requiresAAC, "primary_parent");
  assert.equal(merged.extendedTime, true);
  assert.equal(merged.fieldSources.extendedTime, "caregiver");
});

// ── DB-backed: Rule A pin + enrollment boundary ────────────────────────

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

async function seedFamily(opts: { gradeLevel?: string | null; accessHeavy?: boolean } = {}) {
  const { tenants, users, learners, parentAssessments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `bac-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `bac-${name}-${stamp}@test.local` } as any)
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
      gradeLevel: opts.gradeLevel === undefined ? "3" : opts.gradeLevel,
    } as any)
    .returning();
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  await db.insert(parentAssessments).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: opts.accessHeavy ? "aac_device" : "verbal",
    deviceInteraction: opts.accessHeavy ? "partner_assisted" : "independent",
    responseMethod: opts.accessHeavy ? "partner_response" : "touch_select",
    responses: opts.accessHeavy
      ? {
          sections: {
            accommodations: { readAloud: true, extendedTime: true },
            sensory: { sensitivities: ["loud sounds"] },
            interests: ["volcanoes"],
          },
        }
      : {},
    completedAt: new Date(),
  } as any);
  const { signJWT } = await import("@aivo/security");
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any);
  return { tenant, parent, learner, parentToken };
}

async function startAndReadState(fam: Awaited<ReturnType<typeof seedFamily>>) {
  const { adaptiveBaselineSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/start`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 200, res.body);
  const sessionId = (res.json() as any).sessionId as string;
  const [row] = await db
    .select({ state: adaptiveBaselineSessions.state })
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.id, sessionId));
  return { sessionId, state: row.state as any };
}

test("db: heavy access answers shape PRESENTATION only — θ seed identical, pool unsteered", { skip: SKIP }, async () => {
  const plain = await seedFamily({ accessHeavy: false });
  const heavy = await seedFamily({ accessHeavy: true });
  const a = await startAndReadState(plain);
  const b = await startAndReadState(heavy);

  // Rule A: the adult answers never move the measurement inputs — the θ seed
  // comes from the enrolled grade alone (both grade 3 → identical).
  assert.equal(a.state.run.theta, b.state.run.theta, "θ seed must be identical");
  // The item pool is a deterministic function of (learner, grade, bank) —
  // never of the access answers: rebuilding the heavy learner's snapshot
  // from its persisted bankParams reproduces the pinned hash exactly.
  const { resolveBaselineSnapshot } = await import("../src/services/baseline-bank-provider.js");
  const rebuilt = await resolveBaselineSnapshot(db, {
    learnerId: heavy.learner.id,
    ...b.state.bankParams,
  });
  assert.equal(rebuilt.itemPoolSnapshotHash, b.state.bankRef.itemPoolSnapshotHash);
  // The read-aloud need engages the PRESENTATION lever (the lightReading
  // tie-break the explicit readingDifficulty flag pulls) — allowed; theta
  // and difficulty untouched.
  assert.equal(b.state.run.readingDifficulty, true);
  assert.equal(a.state.run.readingDifficulty, false);

  // …while the PRESENTATION context carries them, with per-field sources.
  const ctx = b.state.accessContext;
  assert.equal(ctx.requiresAAC, true);
  assert.equal(ctx.requiresReadAloud, true);
  assert.equal(ctx.extendedTime, true);
  assert.equal(ctx.sensory.reducedAudio, true);
  assert.deepEqual(ctx.interests, ["volcanoes"]);
  assert.equal(ctx.fieldSources.requiresAAC, "primary_parent");
  const plainCtx = a.state.accessContext;
  assert.equal(plainCtx.requiresAAC, false);
  assert.equal(plainCtx.extendedTime, false);
});

test("db: a teacher grade cannot substitute for verified enrollment", { skip: SKIP }, async () => {
  const { teacherAssessments } = await import("@aivo/db");
  const fam = await seedFamily({ gradeLevel: null });
  await db.insert(teacherAssessments).values({
    tenantId: fam.tenant.id,
    learnerId: fam.learner.id,
    submittedBy: fam.parent.id,
    gradeLevel: "2",
    instrumentVersion: "teacher-v2",
    observations: "Reads simple sentences.",
    strengths: [],
    challenges: [],
    responses: {},
    completedAt: new Date(),
    updatedAt: new Date(),
  } as any);
  const started = await startAndReadState(fam);
  // Without prior measurement or enrollment, the estimate stays neutral.
  assert.equal(started.state.run.theta, 0);
  assert.equal(started.state.bankParams.gradeBand, null);

  // The same grade from enrollment still supplies the starting hypothesis.
  const enrolled = await startAndReadState(await seedFamily({ gradeLevel: "2" }));
  assert.equal(enrolled.state.bankParams.gradeBand, "2");
  assert.ok(
    Math.abs(enrolled.state.run.theta - -1.1) < 1e-9,
    `θ seed from verified enrollment, got ${enrolled.state.run.theta}`,
  );
});
