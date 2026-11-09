/**
 * The family learning profile through the REAL route and database
 * (routes/family-learning-profile.ts → services/family-profile-projection.ts),
 * served as family-learning-profile/2.1: the 2.0 view plus `placementAreas`.
 *
 * Pins on the served body (validated against the contracts Zod schema):
 *   - the 2.0 shape, with exactly four Discovery areas; science / social
 *     studies placements are served out of blueprint, never as areas;
 *   - placement areas (BK-F3): the Discovery subjects read the served
 *     coverage, science / social studies their own placements, and the area
 *     set's bank half is the bank this database serves now;
 *   - θ / SE / measurement lineage never reach the wire (a placement's
 *     persisted measurement record carries them; the body has no such key);
 *   - a legacy low placement is `legacy_uncalibrated` with its stored level —
 *     never a near-enrollment band;
 *   - staleness is computed server-side from the revision's assessed_at;
 *   - the measured-from baseline supplies a synthesis revision's measurement
 *     dates (an acknowledgement refreshes neither them nor the placements);
 *   - SEL comes from the approved synthesis' adult facts with bundle-snapshot
 *     dates — never a grade, a score or a contributor id; no measured Speech
 *     section → communicationProfile null;
 *   - more than ten newer non-governing rows are counted, never a window;
 *   - every read is tenant-scoped (a foreign measured-from row or snapshot
 *     is never read);
 *   - the care-team view projects the SAME governing revision with the same
 *     area states — for a synthesis-governed revision too, where both views
 *     read the measured-from baseline's persisted coverage and evidence date
 *     (tenant-scoped: a foreign measured-from row is read by neither).
 *
 * DB-backed; skips without DATABASE_URL, fails under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 (test/helpers/db-gate.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// Skips without DATABASE_URL on ordinary runs; FAILS under
// AIVO_REQUIRE_DB_CERTIFICATION=1 instead of reporting a green skip.
const SKIP = dbSuiteSkip();

const DAY = 24 * 60 * 60 * 1000;

async function buildApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerFamilyLearningProfileRoutes } = await import("../src/routes/family-learning-profile.js");
  const { registerCareTeamLearningProfileRoutes } = await import("../src/routes/care-team-learning-profile.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerFamilyLearningProfileRoutes(app);
  await registerCareTeamLearningProfileRoutes(app);
  await app.ready();
  return app;
}

/** A persisted SubjectMeasurement — θ / SE / lineage are server-side facts. */
function measurement(subjectKey: "math" | "reading") {
  return {
    subjectKey,
    ...(subjectKey === "math" ? { area: "math" } : { area: "ela", subdomain: "reading" }),
    basis: "estimated",
    mode: "sgd",
    theta: -0.4217,
    standardError: 0.7133,
    information: 1.9654,
    independentCount: 6,
    supportedCount: 2,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    sufficiency: { level: "provisional", reasons: ["se_above_stop"], version: "evidence-sufficiency/1" },
    claim: {
      kind: "policy_band",
      value: null,
      lower: null,
      upper: null,
      resolution: null,
      unit: null,
      bandLabel: "4-6",
      storedPolicyLevel: null,
      reason: "no_artifact",
      artifact: null,
    },
    operational: { band: "5", policyVersion: "delivery-policy/1", clampedAtTarget: false, clampedAtFloor: false },
    supportedEvidence: { attempted: 2, helped: 1, promptTypes: ["hint"], conditionKeys: [] },
    lineage: {
      kernelVersion: "aivo-irt-kernel/1.0.0",
      estimatorVersion: "elo-sgd-3pl/1.0.0",
      sufficiencyVersion: "evidence-sufficiency/1",
      bankId: "baseline-core",
      bankVersion: "LINEAGE-BANK-VERSION-SECRET",
      bankContentHash: null,
      seed: 0,
      seedSource: "none",
    },
  };
}

const measuredPlacement = (subjectKey: "math" | "reading", at: string) => ({
  targetGrade: "7",
  currentIndependentLevel: "5",
  currentSupportedLevel: "5",
  currentInstructionalLevel: "5",
  confidence: null,
  evidenceSources: ["baseline_adaptive"],
  lastUpdatedAt: at,
  calibration: "band",
  bandLabel: "4-6",
  exactGradeEquivalent: null,
  precisionReason: "no_validated_cut_scores",
  precisionMethod: "grade-precision/2.0.0",
  cutScoreVersion: null,
  measurement: measurement(subjectKey),
});

const bandPlacement = (level: string, at: string) => ({
  targetGrade: "7",
  currentIndependentLevel: level,
  currentSupportedLevel: level,
  currentInstructionalLevel: level,
  confidence: 0.75,
  evidenceSources: ["baseline_adaptive"],
  lastUpdatedAt: at,
  calibration: "band",
  bandLabel: "5-7",
  exactGradeEquivalent: null,
  precisionReason: "no_validated_cut_scores",
});

async function harness() {
  const { createDb, tenants, users, learners, learnerTeachers } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const tenantId = randomUUID();
  const foreignTenantId = randomUUID();
  await db.insert(tenants).values([
    { id: tenantId, name: `t-${tenantId.slice(0, 8)}` },
    { id: foreignTenantId, name: `f-${foreignTenantId.slice(0, 8)}` },
  ] as any);
  const parentId = randomUUID();
  const teacherId = randomUUID();
  const learnerUserId = randomUUID();
  const teacherEmail = `t-${teacherId.slice(0, 8)}@x.test`;
  await db.insert(users).values([
    { id: parentId, tenantId, name: "Parent", email: `p-${parentId.slice(0, 8)}@x.test`, role: "PARENT" },
    { id: teacherId, tenantId, name: "Teacher", email: teacherEmail, role: "TEACHER", emailVerified: true },
    { id: learnerUserId, tenantId, name: "Kid", email: `k-${learnerUserId.slice(0, 8)}@x.test`, role: "LEARNER" },
  ] as any);
  const learnerId = randomUUID();
  await db.insert(learners).values({
    id: learnerId,
    tenantId,
    userId: learnerUserId,
    parentId,
    name: "Sam Example",
    gradeLevel: "7",
  } as any);
  await db.insert(learnerTeachers).values({
    tenantId,
    learnerId,
    teacherEmail,
    teacherUserId: teacherId,
    invitedBy: parentId,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);
  const app = await buildApp(db);
  const parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId }, "5m");
  const teacherToken = await signJWT({ sub: teacherId, role: "TEACHER", tenantId }, "5m");
  const insert = async (rows: Array<Record<string, unknown>>) => {
    const { learnerAdaptiveProfiles } = await import("@aivo/db");
    return db
      .insert(learnerAdaptiveProfiles)
      .values(
        rows.map((r) => ({
          tenantId,
          learnerId,
          enrolledGrade: "7",
          targetCurriculumGrade: "7",
          revisionReason: "baseline",
          reviewStatus: "approved",
          academicPlacements: {},
          ...r,
        })),
      )
      .returning();
  };
  const view = async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/${learnerId}/profile/family-view`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const { familyLearningProfileViewV2_1Schema } = await import("@aivo/aivo-intelligence-contracts/schema");
    const parsed = familyLearningProfileViewV2_1Schema.safeParse(res.json());
    assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
    return { res, body: res.json() as any };
  };
  const careTeam = () =>
    app.inject({
      method: "GET",
      url: `/api/assessments/learner/${learnerId}/profile/care-team-view`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
  const acknowledge = (revisionId: string) =>
    app.inject({
      method: "POST",
      url: `/api/assessments/learner/${learnerId}/profile/revisions/${revisionId}/acknowledge`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { decision: "approved", note: "Looks right" },
    });
  const close = async () => {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  };
  return { db, tenantId, foreignTenantId, learnerId, insert, view, careTeam, acknowledge, close };
}

function keysDeep(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysDeep(v, out));
  else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysDeep(v, out);
    }
  }
  return out;
}

test("2.0 wire: four areas, out-of-blueprint science / social studies, no θ / SE on the wire, no Speech section", { skip: SKIP }, async () => {
  const h = await harness();
  try {
    const assessedAt = new Date(Date.now() - 3 * DAY);
    const at = assessedAt.toISOString();
    const [rev] = await h.insert([
      {
        profileVersion: 1,
        assessedAt,
        assessmentStartedAt: new Date(assessedAt.getTime() - 30 * 60 * 1000),
        academicPlacements: {
          math: measuredPlacement("math", at),
          reading: measuredPlacement("reading", at),
          science: bandPlacement("6", at),
          "social-studies": bandPlacement("6", at),
        },
        synthesisProfile: {
          communicationProfile: { expressiveForms: ["spoken"], aacAvailable: false, bySetting: [] },
        },
      },
    ]);
    const { res, body } = await h.view();
    assert.equal(res.headers["cache-control"], "private, no-store");
    // Served as 2.1 (BK-F3): every 2.0 field below is unchanged.
    assert.equal(body.familyViewVersion, "family-learning-profile/2.1");
    assert.equal(body.revisionId, rev.id);
    assert.deepEqual(body.discovery.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"]);
    assert.equal(body.discovery.basis, "legacy_inferred");
    assert.deepEqual(body.assessment, {
      assessedAt: at,
      startedAt: new Date(assessedAt.getTime() - 30 * 60 * 1000).toISOString(),
    });
    for (const key of ["science", "social-studies"]) {
      const p = body.academicPlacements.find((x: any) => x.subjectKey === key);
      assert.equal(p.baselineScope, "out_of_blueprint", key);
      assert.equal(p.baselineArea, null, key);
    }
    const math = body.academicPlacements.find((x: any) => x.subjectKey === "math");
    assert.deepEqual(math.estimate, { independentCount: 6, supportedCount: 2, evidenceCount: 8 });
    assert.deepEqual(math.supportedEvidence, { conditionKeys: ["hint_given"] });
    assert.equal(math.evidence.assessedAt, at);
    assert.equal(math.evidence.stale, false);
    // θ / SE / lineage are in the stored record, never on the wire.
    const keys = keysDeep(body);
    for (const forbidden of ["theta", "standardError", "information", "lineage", "measurement", "measurementLineage"]) {
      assert.equal(keys.has(forbidden), false, `${forbidden} reached the wire`);
    }
    assert.equal(res.body.includes("-0.4217"), false);
    assert.equal(res.body.includes("LINEAGE-BANK-VERSION-SECRET"), false);
    // No measured Speech section exists: null, and the adult synthesis moves.
    assert.equal(body.communicationProfile, null);
    assert.deepEqual(body.reportedCommunication, { expressiveForms: ["spoken"], aacAvailable: false, bySetting: [] });

    // Placement areas: the bank half is the bank this database serves NOW
    // (THE serving rule), the rest follows the served coverage and placements.
    const { loadServedPlacementBank } = await import("../src/services/placement-area-bank.js");
    const served = await loadServedPlacementBank(h.db);
    assert.deepEqual(body.placementAreas.servedBank, served ? { bankId: served.bankId, bankVersion: served.bankVersion } : null);
    const rows = new Map<string, any>(body.placementAreas.areas.map((a: any) => [a.subject, a]));
    for (const subject of ["math", "reading", "writing", "speech", "social"]) assert.ok(rows.has(subject), `${subject} reported`);
    for (const [subject, key] of [["science", "science"], ["social-studies", "social-studies"]]) {
      assert.equal(rows.get(subject)?.reason, "placement_evidence", subject);
      assert.equal(rows.get(subject)?.placementSubjectKey, key, subject);
      assert.equal(rows.get(subject)?.discoveryArea, null, subject);
    }
    assert.equal(rows.get("writing")?.placementSubjectKey, null, "reading's placement never stands in for writing");
    // A bank subject without a placement is reported as such; any other subject has no row.
    for (const subject of served?.subjects ?? []) assert.ok(rows.has(subject), `${subject} from the served bank`);
    for (const [subject, row] of rows) {
      if (row.reason === "no_placement_yet") assert.ok(served?.subjects.includes(subject as any), `${subject} only with bank items`);
    }
  } finally {
    await h.close();
  }
});

test("legacy low placement: legacy_uncalibrated with the stored level, never a near-enrollment band", { skip: SKIP }, async () => {
  const h = await harness();
  try {
    await h.insert([
      {
        profileVersion: 1,
        academicPlacements: {
          math: {
            targetGrade: "7",
            currentIndependentLevel: "3",
            currentSupportedLevel: "4",
            currentInstructionalLevel: "4",
            confidence: 0.5,
            evidenceSources: ["baseline_adaptive"],
            lastUpdatedAt: "2025-01-15T00:00:00.000Z",
          },
        },
      },
    ]);
    const { body } = await h.view();
    const math = body.academicPlacements.find((p: any) => p.subjectKey === "math");
    assert.equal(math.precision.kind, "legacy_uncalibrated");
    assert.equal(math.precision.storedPolicyLevel, "3");
    assert.equal(math.precision.bandLabel, null);
    assert.equal(math.bandLabel, null);
    assert.equal(math.calibration, "band");
    assert.equal(math.source, "legacy");
    assert.equal(JSON.stringify(body.academicPlacements).includes("5-7"), false);
    // No recorded date: assessedAt unknown; staleness ages the stored row.
    assert.equal(body.assessment, null);
    assert.equal(math.evidence.assessedAt, null);
    assert.equal(math.evidence.stale, true);
  } finally {
    await h.close();
  }
});

test("staleness is server-side: evidence older than the policy window is flagged with staleSince", { skip: SKIP }, async () => {
  const { BASELINE_EVIDENCE_MAX_AGE_DAYS } = await import("@aivo/scoring");
  const h = await harness();
  try {
    const assessedAt = new Date(Date.now() - (BASELINE_EVIDENCE_MAX_AGE_DAYS + 5) * DAY);
    await h.insert([
      {
        profileVersion: 1,
        assessedAt,
        // lastUpdatedAt is recent (a rewrite) — the evidence date decides.
        academicPlacements: { math: measuredPlacement("math", new Date().toISOString()) },
      },
    ]);
    const { body } = await h.view();
    const math = body.academicPlacements.find((p: any) => p.subjectKey === "math");
    assert.equal(math.evidence.assessedAt, assessedAt.toISOString());
    assert.equal(math.evidence.stale, true);
    assert.equal(
      math.evidence.staleSince,
      new Date(assessedAt.getTime() + BASELINE_EVIDENCE_MAX_AGE_DAYS * DAY).toISOString(),
    );
  } finally {
    await h.close();
  }
});

test("a synthesis revision takes its measurement dates from the measured-from baseline; SEL from adult facts", { skip: SKIP }, async () => {
  const { assessmentBundleSnapshots } = await import("@aivo/db");
  const h = await harness();
  try {
    const assessedAt = new Date(Date.now() - 10 * DAY);
    const startedAt = new Date(assessedAt.getTime() - 20 * 60 * 1000);
    const [baseline] = await h.insert([
      {
        profileVersion: 1,
        assessedAt,
        assessmentStartedAt: startedAt,
        academicPlacements: { math: measuredPlacement("math", assessedAt.toISOString()) },
      },
    ]);
    const [snapshot] = await h.db
      .insert(assessmentBundleSnapshots)
      .values({
        tenantId: h.tenantId,
        learnerId: h.learnerId,
        contentHash: `sha256:${"b".repeat(64)}`,
        contributorSummary: [
          { contributorId: "CONTRIBUTOR-ID-SECRET", role: "parent", relationship: "parent", completedAt: "2026-09-12T18:00:00.000Z" },
          { contributorId: "CONTRIBUTOR-ID-SECRET-2", role: "teacher", relationship: "teacher", completedAt: "2026-09-15T10:00:00.000Z" },
        ],
      } as any)
      .returning();
    const [synthesis] = await h.insert([
      {
        profileVersion: 2,
        revisionReason: "evidence_synthesis",
        reviewedBy: randomUUID(),
        reviewedAt: new Date(),
        effectiveAt: new Date(),
        measuredFromRevisionId: baseline.id,
        bundleSnapshotId: snapshot.id,
        academicPlacements: baseline.academicPlacements,
        fieldProvenance: {
          // Each SEL fact list is shown only on its own adult sources.
          "synthesisProfile.strengths": {
            evidenceIds: ["EVIDENCE-ID-SECRET"],
            sourceRoles: ["parent"],
            settings: ["home"],
            contradiction: "none",
          },
          "synthesisProfile.regulationSupports": {
            evidenceIds: ["EVIDENCE-ID-SECRET"],
            sourceRoles: ["parent", "teacher"],
            settings: ["home", "classroom"],
            contradiction: "none",
          },
        },
        synthesisProfile: { strengths: ["Pattern spotting"], regulationSupports: ["Movement break"] },
      },
    ]);
    const first = await h.view();
    assert.equal(first.body.revisionId, synthesis.id);
    assert.deepEqual(first.body.assessment, { assessedAt: assessedAt.toISOString(), startedAt: startedAt.toISOString() });
    assert.notEqual(first.body.effectiveAt, assessedAt.toISOString());
    const math = first.body.academicPlacements.find((p: any) => p.subjectKey === "math");
    assert.equal(math.evidence.assessedAt, assessedAt.toISOString());
    const sel = first.body.selProfile;
    assert.deepEqual(sel.strengths, ["Pattern spotting"]);
    assert.deepEqual(sel.supports, ["Movement break"]);
    assert.deepEqual(sel.skills.find((s: any) => s.key === "regulation").sources, [
      { role: "caregiver", setting: "home", observedAt: "2026-09-12T18:00:00.000Z" },
      { role: "teacher", setting: "class", observedAt: "2026-09-15T10:00:00.000Z" },
    ]);
    const selKeys = keysDeep(sel);
    for (const forbidden of ["grade", "score", "gradeLevel", "bandLabel", "percentile", "theta"]) {
      assert.equal(selKeys.has(forbidden), false, `SEL carries ${forbidden}`);
    }
    assert.equal(first.res.body.includes("CONTRIBUTOR-ID-SECRET"), false);
    assert.equal(first.res.body.includes("EVIDENCE-ID-SECRET"), false);

    // An acknowledgement changes neither the measurement dates nor the placements.
    const ack = await h.acknowledge(synthesis.id);
    assert.equal(ack.statusCode, 200, ack.body);
    const after = await h.view();
    assert.deepEqual(after.body.assessment, first.body.assessment);
    assert.deepEqual(after.body.academicPlacements, first.body.academicPlacements);
    assert.equal(after.body.guardianAcknowledgement.decision, "approved");
  } finally {
    await h.close();
  }
});

test("more than ten newer non-governing revisions are counted; the newest pending is reported with its date", { skip: SKIP }, async () => {
  const h = await harness();
  try {
    const [v1] = await h.insert([{ profileVersion: 1, academicPlacements: { math: bandPlacement("5", new Date().toISOString()) } }]);
    const newer = await h.insert(
      Array.from({ length: 11 }, (_, i) => ({
        profileVersion: i + 2,
        revisionReason: "evidence_synthesis",
        reviewStatus: (i + 2) % 2 === 0 ? "pending_review" : "superseded",
      })),
    );
    const v12 = newer.find((r: any) => r.profileVersion === 12);
    const { body } = await h.view();
    assert.equal(body.revisionId, v1.id);
    assert.equal(body.newerRevisions.newerNonGoverningCount, 11);
    assert.deepEqual(body.newerRevisions.newestPending, {
      revisionId: v12.id,
      profileVersion: 12,
      createdAt: new Date(v12.createdAt).toISOString(),
    });
    assert.deepEqual(body.newerPendingRevision, { revisionId: v12.id, profileVersion: 12 });
  } finally {
    await h.close();
  }
});

test("tenant isolation: a foreign measured-from row and a foreign snapshot are never read", { skip: SKIP }, async () => {
  const { assessmentBundleSnapshots, learnerAdaptiveProfiles } = await import("@aivo/db");
  const h = await harness();
  try {
    // Same learner id under another tenant: a baseline with dates + persisted
    // coverage, and a bundle snapshot with dated contributors.
    const [foreignBaseline] = await h.db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId: h.foreignTenantId,
        learnerId: h.learnerId,
        profileVersion: 40,
        enrolledGrade: "7",
        targetCurriculumGrade: "7",
        revisionReason: "baseline",
        reviewStatus: "approved",
        assessedAt: new Date("2026-01-01T00:00:00.000Z"),
        academicPlacements: {},
      } as any)
      .returning();
    const [foreignSnapshot] = await h.db
      .insert(assessmentBundleSnapshots)
      .values({
        tenantId: h.foreignTenantId,
        learnerId: h.learnerId,
        contentHash: `sha256:${"c".repeat(64)}`,
        contributorSummary: [{ role: "parent", completedAt: "2026-09-12T18:00:00.000Z" }],
      } as any)
      .returning();
    const [own] = await h.insert([
      {
        profileVersion: 1,
        revisionReason: "evidence_synthesis",
        reviewedBy: randomUUID(),
        measuredFromRevisionId: foreignBaseline.id,
        bundleSnapshotId: foreignSnapshot.id,
        academicPlacements: { math: bandPlacement("5", new Date().toISOString()) },
        fieldProvenance: {
          "synthesisProfile.strengths": { evidenceIds: ["e"], sourceRoles: ["parent"], settings: ["home"] },
        },
        synthesisProfile: { strengths: ["Pattern spotting"] },
      },
    ]);
    const { body } = await h.view();
    assert.equal(body.revisionId, own.id, "the foreign approved v40 never governs");
    assert.equal(body.assessment, null, "the foreign measured-from row was not read");
    assert.equal(body.selProfile, null, "the foreign snapshot's dates were not read");
    assert.equal(body.newerRevisions.newerNonGoverningCount, 0);
  } finally {
    await h.close();
  }
});

test("care-team view projects the SAME governing revision as the family view, with the same area states", { skip: SKIP }, async () => {
  const h = await harness();
  try {
    const at = new Date().toISOString();
    const [governing] = await h.insert([
      {
        profileVersion: 1,
        assessedAt: new Date(at),
        academicPlacements: { math: measuredPlacement("math", at), reading: measuredPlacement("reading", at) },
      },
    ]);
    // A newer pending synthesis must not move either view.
    await h.insert([{ profileVersion: 2, revisionReason: "evidence_synthesis", reviewStatus: "pending_review" }]);
    const family = await h.view();
    const care = await h.careTeam();
    assert.equal(care.statusCode, 200, care.body);
    const team = care.json() as any;
    assert.equal(family.body.revisionId, governing.id);
    assert.equal(team.revisionId, family.body.revisionId);
    assert.equal(team.profileVersion, family.body.profileVersion);
    assert.deepEqual(
      team.areas.map((a: any) => [a.key, a.evidence.state]),
      family.body.discovery.areas.map((a: any) => [a.key, a.state]),
    );
  } finally {
    await h.close();
  }
});

test("a synthesis-governed revision: both views read the measured-from baseline's coverage and evidence dates", { skip: SKIP }, async () => {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH } = await import("../src/services/discovery-coverage-blueprint.js");
  const h = await harness();
  try {
    const assessedAt = new Date(Date.now() - 12 * DAY);
    const stampedAt = new Date(Date.now() - 2 * DAY).toISOString();
    // The baseline's persisted Discovery coverage (Speech / SEL are NOT the
    // legacy rule's not_started, so a view reading the legacy rule differs).
    const coverage = {
      bundleId: randomUUID(),
      coverageBlueprintVersion: "discovery-coverage/1",
      coverageBlueprintHash: DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH,
      status: "complete",
      resumable: false,
      breaksTaken: 1,
      basis: "persisted",
      areas: [
        { key: "math", state: "provisional", reason: "stopped_stable", itemsIndependent: 6, itemsNeeded: 4 },
        {
          key: "ela",
          state: "provisional",
          reason: "stopped_item_cap",
          itemsIndependent: 10,
          itemsNeeded: 8,
          subdomains: [
            { key: "reading", state: "sufficient", reason: "stopped_precise", itemsIndependent: 6, itemsNeeded: 4 },
            { key: "writing", state: "provisional", reason: "stopped_item_cap", itemsIndependent: 4, itemsNeeded: 4 },
          ],
        },
        { key: "speech", state: "unsupported", reason: "no_reviewed_speech_tasks", itemsIndependent: 0, itemsNeeded: 0 },
        { key: "sel", state: "provisional", reason: "adult_observation_only", itemsIndependent: 0, itemsNeeded: 4 },
      ],
      evaluatedAt: assessedAt.toISOString(),
    };
    const [baseline] = await h.insert([{ profileVersion: 1, assessedAt, discoveryCoverage: coverage }]);
    // A foreign-tenant row with the same learner id and coverage but another
    // date: naming it must never be read by either view.
    const [foreign] = await h.db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId: h.foreignTenantId,
        learnerId: h.learnerId,
        profileVersion: 40,
        enrolledGrade: "7",
        targetCurriculumGrade: "7",
        revisionReason: "baseline",
        reviewStatus: "approved",
        assessedAt: new Date("2026-01-01T00:00:00.000Z"),
        discoveryCoverage: coverage,
        academicPlacements: {},
      } as any)
      .returning();
    // The synthesis row carries the placements with a LATER stamp and no
    // coverage or measurement date of its own.
    const [synthesis] = await h.insert([
      {
        profileVersion: 2,
        revisionReason: "evidence_synthesis",
        reviewedBy: randomUUID(),
        reviewedAt: new Date(),
        effectiveAt: new Date(),
        measuredFromRevisionId: baseline.id,
        academicPlacements: {
          math: bandPlacement("5", stampedAt),
          reading: bandPlacement("5", stampedAt),
          writing: bandPlacement("5", stampedAt),
        },
      },
    ]);

    const family = await h.view();
    const care = await h.careTeam();
    assert.equal(care.statusCode, 200, care.body);
    const team = care.json() as any;
    assert.equal(family.body.revisionId, synthesis.id);
    assert.equal(team.revisionId, synthesis.id);
    assert.equal(family.body.discovery.basis, "persisted");
    assert.deepEqual(
      team.areas.map((a: any) => [a.key, a.evidence.state]),
      family.body.discovery.areas.map((a: any) => [a.key, a.state]),
    );
    assert.deepEqual(
      team.areas.map((a: any) => a.evidence.state),
      ["provisional", "provisional", "unsupported", "provisional"],
    );
    // Evidence dates: the measured-from baseline's assessed_at in both views.
    const familyMath = family.body.academicPlacements.find((p: any) => p.subjectKey === "math");
    assert.equal(familyMath.evidence.assessedAt, assessedAt.toISOString());
    for (const key of ["math", "ela"]) {
      assert.equal(team.areas.find((a: any) => a.key === key).evidence.assessedAt, assessedAt.toISOString(), key);
    }

    // Point the synthesis row at the foreign baseline: neither view reads it.
    await h.db
      .update(learnerAdaptiveProfiles)
      .set({ measuredFromRevisionId: foreign.id } as any)
      .where(eq(learnerAdaptiveProfiles.id, synthesis.id));
    const familyForeign = await h.view();
    const teamForeign = (await h.careTeam()).json() as any;
    assert.equal(familyForeign.body.discovery.basis, "legacy_inferred");
    assert.deepEqual(
      teamForeign.areas.map((a: any) => [a.key, a.evidence.state]),
      familyForeign.body.discovery.areas.map((a: any) => [a.key, a.state]),
    );
    assert.equal(teamForeign.areas.find((a: any) => a.key === "math").evidence.assessedAt, stampedAt);
  } finally {
    await h.close();
  }
});
