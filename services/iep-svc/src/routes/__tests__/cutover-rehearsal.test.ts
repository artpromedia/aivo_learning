/**
 * Cohort cutover and rollback, rehearsed end to end on real Postgres (skips
 * cleanly when `AIVO_TEST_DATABASE_URL` is unset).
 *
 * Two synthetic districts migrate their legacy IEP store. Each step is
 * checked by reading the record back: what the dry run wrote (nothing
 * canonical), what apply wrote (rows with provenance, never an active
 * version), what parity reports when the legacy store moves afterwards, what
 * adoption builds on the migrated record, when the legacy writers may be
 * retired, and what rollback removes — and refuses to remove.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  districtSettings,
  hasLegacyIepDrift,
  legacyIepSourceDigest,
  iepGoals,
  iepPresentLevels,
  iepProfiles,
  iepRecords,
  iepServices,
  learners,
  spedAccommodations,
  spedGoals,
  spedIdMappings,
  spedIepPlans,
  spedIepVersions,
  spedMigrationReceipts,
  spedPresentLevels,
  spedTasks,
  users,
  verifyCanonicalIepCutoverReadiness,
  spedMigrationRuns,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import { LEGACY_SNAPSHOT_FORMAT, canonicalIdFor, type LegacyIepSnapshot } from "../../domain/migration-backfill.js";
import { PLATFORM_LEGACY_SOURCE } from "../../lib/migration-backfill.js";
import { seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";
import { auth } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const PLATFORM = { kind: "platform_legacy" } as const;

async function districtAdmin(s: TestStack, tenantId: string): Promise<string> {
  const [user] = await s.db.insert(users).values({ tenantId, name: "Synthetic District Admin", role: "DISTRICT_ADMIN", email: `da-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  return signJWT({ sub: user!.id, tenantId, role: "DISTRICT_ADMIN" }, "30m");
}

async function addLearner(s: TestStack, identity: SeededIdentity, name: string): Promise<string> {
  const [user] = await s.db.insert(users).values({ tenantId: identity.tenantId, name: `${name} (user)`, role: "LEARNER", email: `learner-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [learner] = await s.db.insert(learners).values({ tenantId: identity.tenantId, userId: user!.id, parentId: identity.guardian.id, name, gradeLevel: "4", schoolId: identity.schoolId }).returning();
  return learner!.id;
}

/** One legacy IEP in the platform store, with two goals, two present levels (one empty) and a service line. */
async function seedLegacyIep(s: TestStack, learnerId: string, lifecycleState: string) {
  const [profile] = await s.db
    .insert(iepProfiles)
    .values({ learnerId, lifecycleState, source: "authored", disabilityCategories: ["specific_learning_disability"], accommodations: ["Extended time", { name: "Preferential seating", description: "Near the point of instruction." }], reviewDate: new Date("2027-03-15T00:00:00Z"), placement: "general education with support" })
    .returning();
  await s.db.insert(iepPresentLevels).values([
    { iepProfileId: profile!.id, area: "reading", narrative: "Reads connected text at a third-grade level." },
    { iepProfileId: profile!.id, area: "math", narrative: null },
  ]);
  const goals = await s.db
    .insert(iepGoals)
    .values([
      { learnerId, iepProfileId: profile!.id, goalText: "Read grade-level passages at 90 words correct per minute.", domain: "reading", baseline: "40 wcpm", targetCriteria: "90 wcpm", currentProgress: 35 },
      { learnerId, iepProfileId: profile!.id, goalText: "Solve two-step word problems with 80% accuracy.", domain: "math", baseline: null, targetCriteria: null },
    ])
    .returning();
  await s.db.insert(iepServices).values({ iepProfileId: profile!.id, serviceType: "Speech-language therapy", providerRole: "slp", minutesPerWeek: 60, frequency: "2x weekly", location: "therapy room" });
  return { profileId: profile!.id, goalIds: goals.map((g) => g.id) };
}

const api = (s: TestStack, token: string) => ({
  post: (url: string, payload: Record<string, unknown> = {}) => s.app.inject({ method: "POST", url: `/api/iep/migration${url}`, headers: auth(token), payload }),
  get: (url: string) => s.app.inject({ method: "GET", url: `/api/iep/migration${url}`, headers: auth(token) }),
});

async function createRun(s: TestStack, token: string, sourceSystem: string = PLATFORM_LEGACY_SOURCE): Promise<string> {
  const res = await api(s, token).post("/runs", { sourceSystem });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

const canonicalPlans = (s: TestStack, tenantId: string) => s.db.select().from(spedIepPlans).where(eq(spedIepPlans.tenantId, tenantId));
const setCutoverFlag = async (s: TestStack, tenantId: string, on: boolean) => {
  await s.db
    .insert(districtSettings)
    .values({ tenantId, featureOverrides: { iepCanonicalCutover: on } })
    .onConflictDoUpdate({ target: districtSettings.tenantId, set: { featureOverrides: { iepCanonicalCutover: on } } });
};

describe("cohort cutover rehearsal", () => {
  it("compares UTC legacy edit times to the parity receipt independently of the reader's SQL time zone", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { bootstrap: false });
    const at = new Date("2026-07-01T12:00:00.000Z");
    const [record] = await s.db.insert(iepRecords).values({
      learnerId: identity.learnerId, status: "active", startDate: "2026-06-01", reviewDate: "2027-06-01",
      createdAt: new Date(at.getTime() - 2000), updatedAt: at,
    }).returning({ id: iepRecords.id });
    const inventory = { sourceSystem: "aivo_platform_legacy_iep", sourceFiles: [] };
    const digest = await legacyIepSourceDigest(s.db, identity.tenantId, at);
    const other = await seedIdentity(s.db, { bootstrap: false });
    await s.db.insert(iepRecords).values({ learnerId: other.learnerId, status: "active", startDate: "2026-06-01", reviewDate: "2027-06-01" });
    expect(await legacyIepSourceDigest(s.db, identity.tenantId, at)).toBe(digest);
    for (const zone of ["UTC", "America/Chicago", "Asia/Tokyo"]) {
      await s.db.transaction(async tx => {
        await tx.execute(sql`SELECT set_config('TimeZone', ${zone}, true)`);
        for (const offset of [-1, 0, 1]) {
          await tx.update(iepRecords).set({ updatedAt: new Date(at.getTime() + offset) }).where(eq(iepRecords.id, record!.id));
          expect(await hasLegacyIepDrift(tx, identity.tenantId, at, inventory, digest), zone + "/" + offset).toBe(offset > 0);
        }
      });
    }
    // A timestamp-only receipt can still block a genuinely later edit.
    expect(await hasLegacyIepDrift(s.db, identity.tenantId, at, inventory)).toBe(true);
    // A real content edit remains visible even if a writer saves an old local
    // wall clock. The receipt also covers a deletion with no remaining timestamp.
    await s.db.update(iepRecords).set({ status: "archived", updatedAt: new Date(at.getTime() - 86400000) })
      .where(eq(iepRecords.id, record!.id));
    expect(await hasLegacyIepDrift(s.db, identity.tenantId, at, inventory, digest)).toBe(true);
    await s.db.delete(iepRecords).where(eq(iepRecords.id, record!.id));
    expect(await hasLegacyIepDrift(s.db, identity.tenantId, at, inventory, digest)).toBe(true);
  });

  it("migrates a district with conflicts, adopts on the migrated record, detects drift, and refuses a rollback that would remove human work", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    // The identity's learner already has an EMPTY canonical plan head (a case manager was assigned).
    const identity = await seedIdentity(s.db, { app: s.app });
    const admin = await districtAdmin(s, identity.tenantId);
    const second = await addLearner(s, identity, "Second Synthetic Learner");
    const headed = await seedLegacyIep(s, identity.learnerId, "finalised");
    const fresh = await seedLegacyIep(s, second, "finalised");
    const closed = await seedLegacyIep(s, await addLearner(s, identity, "Third Synthetic Learner"), "archived");
    const [orphan] = await s.db.insert(iepGoals).values({ learnerId: second, iepProfileId: null, goalText: "A goal that names no IEP." }).returning();
    const plansBefore = await canonicalPlans(s, identity.tenantId);

    /* ---- dry run: inventories, queues conflicts, writes nothing canonical ---- */
    const runId = await createRun(s, admin);
    const dry = await api(s, admin).post(`/runs/${runId}/dry-run`, { source: PLATFORM });
    expect(dry.statusCode, dry.body).toBe(200);
    expect(dry.json().state).toBe("conflicts_pending");
    const kinds = (dry.json().createdConflicts as { kind: string; sourceId: string; id: string; detail: { accepts: string[] } }[]).map((c) => `${c.kind}:${c.sourceId}`).sort();
    expect(kinds).toEqual([`missing_reference:${orphan!.id}`, `version_mismatch:${headed.profileId}`].sort());
    expect(dry.json().sourceFiles.map((f: { name: string }) => f.name)).toEqual(expect.arrayContaining(["iep_profiles", "iep_goals", "iep_present_levels", "iep_services"]));
    expect(await canonicalPlans(s, identity.tenantId)).toHaveLength(plansBefore.length);
    expect(await s.db.select().from(spedIdMappings).where(eq(spedIdMappings.migrationRunId, runId))).toHaveLength(0);

    /* ---- the apply gate ---- */
    const early = await api(s, admin).post(`/runs/${runId}/apply`, { signedByName: "Synthetic District Admin", source: PLATFORM });
    expect(early.statusCode, early.body).toBe(409);
    expect(early.json().code).toBe("not_ready");

    const conflicts = dry.json().createdConflicts as { id: string; kind: string; detail: { accepts: string[] } }[];
    const headConflict = conflicts.find((c) => c.kind === "version_mismatch")!;
    expect(headConflict.detail.accepts).toContain("attach_to_existing_plan");
    const wrong = await api(s, admin).post(`/runs/${runId}/conflicts/${conflicts.find((c) => c.kind === "missing_reference")!.id}/resolve`, { resolution: "migrate_alongside", reason: "Not a choice this conflict offers." });
    expect(wrong.statusCode, wrong.body).toBe(400);
    expect(wrong.json().code).toBe("resolution_not_accepted");
    for (const [c, resolution] of [[headConflict, "attach_to_existing_plan"], [conflicts.find((c) => c.kind === "missing_reference")!, "skip_source"]] as const) {
      const res = await api(s, admin).post(`/runs/${runId}/conflicts/${c.id}/resolve`, { resolution, reason: "Reviewed with the SPED lead." });
      expect(res.statusCode, res.body).toBe(200);
    }

    /* ---- a source that moved after the dry run is not applied ---- */
    await s.db.update(iepGoals).set({ baseline: "42 wcpm" }).where(eq(iepGoals.id, fresh.goalIds[0]!));
    const moved = await api(s, admin).post(`/runs/${runId}/apply`, { signedByName: "Synthetic District Admin", source: PLATFORM });
    expect(moved.statusCode, moved.body).toBe(409);
    expect(moved.json().code).toBe("source_changed");
    expect(await canonicalPlans(s, identity.tenantId)).toHaveLength(plansBefore.length);
    const redo = await api(s, admin).post(`/runs/${runId}/dry-run`, { source: PLATFORM });
    expect(redo.json().state, redo.body).toBe("ready_to_apply");
    expect(redo.json().createdConflicts).toHaveLength(0); // the resolved conflicts were not re-queued

    /* ---- apply: a human district admin, exactly once ---- */
    const asCaseManager = await api(s, identity.caseManager.token).post(`/runs/${runId}/apply`, { signedByName: "Not An Admin", source: PLATFORM });
    expect(asCaseManager.statusCode).toBe(403);
    const applied = await api(s, admin).post(`/runs/${runId}/apply`, { signedByName: "Synthetic District Admin", source: PLATFORM });
    expect(applied.statusCode, applied.body).toBe(200);
    expect(applied.json().applied.plans).toBe(3);
    const again = await api(s, admin).post(`/runs/${runId}/apply`, { signedByName: "Synthetic District Admin", source: PLATFORM });
    expect(again.statusCode, again.body).toBe(409);

    // The record attached to the existing head; the two others got deterministic plans.
    const plans = await canonicalPlans(s, identity.tenantId);
    expect(plans).toHaveLength(plansBefore.length + 2);
    const freshPlanId = canonicalIdFor(identity.tenantId, PLATFORM_LEGACY_SOURCE, "iep_profiles", fresh.profileId, "sped_iep_plans");
    const freshPlan = plans.find((p) => p.id === freshPlanId)!;
    expect(freshPlan).toMatchObject({ lifecycleState: "draft", activeVersionId: null, source: "migration", sourceSystem: PLATFORM_LEGACY_SOURCE, sourceTable: "iep_profiles", sourceId: fresh.profileId, migrationRunId: runId, annualReviewDue: "2027-03-15", eligibilityPrimaryCategory: "specific_learning_disability" });
    expect(plans.find((p) => p.sourceId === closed.profileId)!.lifecycleState).toBe("archived");

    const versions = await s.db.select().from(spedIepVersions).where(eq(spedIepVersions.migrationRunId, runId));
    expect(versions).toHaveLength(3);
    expect(versions.every((v) => v.state === "historical" && v.reason === "migration" && v.activatedAt === null && v.contentHash !== "pending")).toBe(true);
    expect(versions.find((v) => v.sourceId === headed.profileId)!.planId).toBe(identity.planId);

    const goals = await s.db.select().from(spedGoals).where(and(eq(spedGoals.planId, freshPlanId), eq(spedGoals.migrationRunId, runId)));
    expect(goals.map((g) => g.sourceId).sort()).toEqual([...fresh.goalIds].sort());
    const gapGoal = goals.find((g) => g.sourceId === fresh.goalIds[1])!;
    expect({ baseline: gapGoal.baselineStatement, target: gapGoal.targetStatement }).toEqual({ baseline: "", target: "" }); // the gap is kept, not filled
    expect(goals.find((g) => g.sourceId === fresh.goalIds[0])!.baselineStatement).toBe("42 wcpm");
    expect(await s.db.select().from(spedPresentLevels).where(eq(spedPresentLevels.planId, freshPlanId))).toHaveLength(1); // the empty one was rejected
    expect((await s.db.select().from(spedAccommodations).where(eq(spedAccommodations.planId, freshPlanId))).map((a) => a.name).sort()).toEqual(["Extended time", "Preferential seating"]);

    // The service line is not invented into a prescription: it goes to a person.
    const [task] = await s.db.select().from(spedTasks).where(and(eq(spedTasks.tenantId, identity.tenantId), eq(spedTasks.dedupeKey, `migration_review:${freshPlanId}`)));
    const manual = (task!.payload as { manualEntry: { kind: string; detail: Record<string, unknown> }[] }).manualEntry;
    expect(manual.find((m) => m.kind === "service_line")!.detail).toMatchObject({ serviceType: "Speech-language therapy", minutesPerWeek: 60 });
    expect(manual.some((m) => m.kind === "legacy_progress")).toBe(true);

    const mappings = await s.db.select().from(spedIdMappings).where(eq(spedIdMappings.migrationRunId, runId));
    expect(mappings.find((m) => m.sourceId === fresh.profileId)).toMatchObject({ canonicalTable: "sped_iep_plans", canonicalId: freshPlanId });
    expect(mappings.find((m) => m.sourceId === headed.profileId)!.canonicalTable).toBe("sped_iep_versions");

    /* ---- parity, then readiness: in-force IEPs still need adoption ---- */
    const parity = await api(s, admin).post(`/runs/${runId}/parity`, { source: PLATFORM });
    expect(parity.statusCode, parity.body).toBe(200);
    expect(parity.json()).toMatchObject({ clean: true, findingCount: 0, sourceChangedSinceApply: false });
    const notReady = await api(s, admin).get("/cutover-readiness");
    expect(notReady.json()).toMatchObject({ ready: false, cutoverFlagOn: false, blockers: ["adoption_required:2"] });

    /* ---- adoption: the assigned case manager opens a draft from the migrated record ---- */
    const draft = await s.app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/draft`, headers: auth(identity.caseManager.token), payload: {} });
    expect(draft.statusCode, draft.body).toBe(201);
    const historical = versions.find((v) => v.sourceId === headed.profileId)!;
    expect(draft.json().adoptedFromVersionId).toBe(historical.id);
    expect(draft.json().version.state).toBe("draft");
    expect(draft.json().content.goals).toHaveLength(2);
    expect(draft.json().content.goals.every((g: { migrationRunId: string | null; source: string }) => g.migrationRunId === null && g.source === "human_entry")).toBe(true);
    const [untouched] = await s.db.select().from(spedIepVersions).where(eq(spedIepVersions.id, historical.id));
    expect({ state: untouched!.state, hash: untouched!.contentHash }).toEqual({ state: "historical", hash: historical.contentHash });

    /* ---- drift: a legacy write after migration is reported, not repaired ---- */
    await s.db.update(iepGoals).set({ goalText: "Read grade-level passages at 100 words correct per minute." }).where(eq(iepGoals.id, fresh.goalIds[0]!));
    const drift = await api(s, admin).post(`/runs/${runId}/parity`, { source: PLATFORM });
    expect(drift.json()).toMatchObject({ clean: false, sourceChangedSinceApply: true });
    expect(drift.json().findings).toEqual([expect.objectContaining({ kind: "source_changed_since_apply", canonicalTable: "sped_goals", sourceId: fresh.goalIds[0] })]);
    const [canonicalGoal] = await s.db.select().from(spedGoals).where(eq(spedGoals.id, drift.json().findings[0].canonicalId));
    expect(canonicalGoal!.statement).toBe("Read grade-level passages at 90 words correct per minute.");
    expect((await api(s, admin).get("/cutover-readiness")).json().blockers).toContain(`parity_drift:${runId}`);

    /* ---- rollback would remove the adoption draft's base: refused, nothing removed ---- */
    const blocked = await api(s, admin).post(`/runs/${runId}/rollback`, { reason: "Rehearsal." });
    expect(blocked.statusCode, blocked.body).toBe(409);
    expect(blocked.json().code).toBe("rollback_blocked");
    expect(await s.db.select().from(spedIepVersions).where(eq(spedIepVersions.migrationRunId, runId))).toHaveLength(3);
    expect(await s.db.select().from(spedIdMappings).where(eq(spedIdMappings.migrationRunId, runId))).toHaveLength(mappings.length);
    expect((await api(s, admin).get(`/runs/${runId}`)).json().state).toBe("applied");
  });

  it("cuts a district over from an exported snapshot and rolls it back: flag off first, then every migrated row removed, legacy store untouched", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { bootstrap: false });
    const admin = await districtAdmin(s, identity.tenantId);
    const WEB = "aivo_web_living_iep";
    // A closed record from the web Living IEP store, as its exporter writes it.
    const snapshot: LegacyIepSnapshot = {
      format: LEGACY_SNAPSHOT_FORMAT,
      sourceSystem: WEB,
      tenantId: identity.tenantId,
      orphans: [],
      records: [
        {
          sourceTable: "iep_profiles",
          sourceId: `web-profile-${crypto.randomUUID()}`,
          learnerId: identity.learnerId,
          lifecycleState: "archived",
          inForce: false,
          reviewDate: "2026-05-01T00:00:00.000Z",
          reevaluationDue: null,
          eligibilityPrimary: "autism",
          eligibilitySecondary: null,
          presentLevels: [{ sourceTable: "iep_plaafp", sourceId: "plaafp-1", area: "communication", narrative: "Uses two-word phrases to request." }],
          goals: [{ sourceTable: "iep_goals", sourceId: "goal-1", statement: "Request preferred items using a three-word phrase.", domain: "communication", baseline: "Two-word phrases", target: "Three-word phrases in 4 of 5 opportunities", progressPercent: 60 }],
          supports: [
            { sourceTable: "iep_accommodations", sourceId: "acc-1", kind: "accommodation", name: "Visual schedule", detail: "At the learner's desk.", enabled: true },
            { sourceTable: "iep_accommodations", sourceId: "acc-2", kind: "modification", name: "Reduced item count", detail: null, enabled: true },
            { sourceTable: "iep_accommodations", sourceId: "acc-3", kind: "accommodation", name: "Retired support", detail: null, enabled: false },
          ],
          assistiveTechnology: [],
          services: [],
          progress: [{ sourceTable: "iep_goal_progress", sourceId: "prog-1", goalSourceId: "goal-1", value: 60, origin: "manual", observedAt: "2026-02-01T00:00:00.000Z" }],
          signatures: [{ sourceTable: "iep_signatures", sourceId: "sig-1", role: "guardian", signedAt: "2025-05-01T00:00:00.000Z", validity: "valid", versionHash: "legacy-hash-1" }],
          unmapped: { signLangs: "English" },
        },
      ],
    };
    const source = { kind: "snapshot", snapshot } as const;
    const runId = await createRun(s, admin, WEB);

    // A snapshot for another tenant, or the wrong source system, is refused.
    const foreign = await api(s, admin).post(`/runs/${runId}/dry-run`, { source: { kind: "snapshot", snapshot: { ...snapshot, tenantId: crypto.randomUUID() } } });
    expect(foreign.statusCode, foreign.body).toBe(400);
    expect(foreign.json().issues).toContain("tenantId:differs-from-run");
    expect((await api(s, admin).post(`/runs/${runId}/dry-run`, { source: PLATFORM })).json().code).toBe("source_system_mismatch");

    const dry = await api(s, admin).post(`/runs/${runId}/dry-run`, { source });
    expect(dry.json().state, dry.body).toBe("ready_to_apply");
    expect(dry.json().report).toMatchObject({ plans: 1, adoptionRequired: 0, closedRecords: 1, rejected: [{ sourceTable: "iep_accommodations", sourceId: "acc-3", reason: "support_disabled_at_source" }] });
    const applied = await api(s, admin).post(`/runs/${runId}/apply`, { signedByName: "Synthetic District Admin", source });
    expect(applied.statusCode, applied.body).toBe(200);
    const planId = canonicalIdFor(identity.tenantId, WEB, "iep_profiles", snapshot.records[0]!.sourceId, "sped_iep_plans");
    const [plan] = await s.db.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId));
    expect(plan).toMatchObject({ lifecycleState: "archived", activeVersionId: null, sourceSystem: WEB });

    /* ---- ready: parity is clean and nothing in force is waiting ---- */
    expect((await api(s, admin).get("/cutover-readiness")).json().blockers).toEqual([`parity_not_run:${runId}`]);
    expect((await api(s, admin).post(`/runs/${runId}/parity`, { source })).json()).toMatchObject({ clean: true, findingCount: 0 });
    const ready = await api(s, admin).get("/cutover-readiness");
    expect(ready.json()).toMatchObject({ ready: true, blockers: [], cutoverFlagOn: false, migratedPlans: 1 });

    /* ---- cut over, then roll back in the only safe order ---- */
    await setCutoverFlag(s, identity.tenantId, true);
    expect((await api(s, admin).get("/cutover-readiness")).json().cutoverFlagOn).toBe(true);
    const whileRetired = await api(s, admin).post(`/runs/${runId}/rollback`, { reason: "Rehearsal." });
    expect(whileRetired.statusCode, whileRetired.body).toBe(409);
    expect(whileRetired.json().code).toBe("cutover_flag_on");
    expect(await s.db.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId))).toHaveLength(1);

    await setCutoverFlag(s, identity.tenantId, false);
    const rolledBack = await api(s, admin).post(`/runs/${runId}/rollback`, { reason: "Rehearsal: restore the pre-migration canonical state." });
    expect(rolledBack.statusCode, rolledBack.body).toBe(200);
    expect(rolledBack.json().removed).toEqual({ plans: 1, versions: 1, rows: 4, reviewTasks: 1, idMappings: 5 });
    expect(await s.db.select().from(spedIepPlans).where(eq(spedIepPlans.tenantId, identity.tenantId))).toHaveLength(0);
    expect(await s.db.select().from(spedIepVersions).where(eq(spedIepVersions.tenantId, identity.tenantId))).toHaveLength(0);
    expect(await s.db.select().from(spedGoals).where(eq(spedGoals.tenantId, identity.tenantId))).toHaveLength(0);
    expect(await s.db.select().from(spedIdMappings).where(eq(spedIdMappings.tenantId, identity.tenantId))).toHaveLength(0);
    expect(await s.db.select().from(spedTasks).where(and(eq(spedTasks.tenantId, identity.tenantId), eq(spedTasks.kind, "migration_review")))).toHaveLength(0);
    const receipts = await s.db.select().from(spedMigrationReceipts).where(eq(spedMigrationReceipts.runId, runId));
    expect(receipts.map((r) => r.runState).sort()).toEqual(["applied", "rolled_back"]);
    expect((await api(s, admin).get("/cutover-readiness")).json()).toMatchObject({ ready: false, blockers: ["no_applied_migration_run"] });
    expect((await api(s, admin).post(`/runs/${runId}/rollback`, { reason: "Twice." })).json().code).toBe("not_applied");

    /* ---- the same source migrates again onto the same ids ---- */
    const rerun = await createRun(s, admin, WEB);
    await api(s, admin).post(`/runs/${rerun}/dry-run`, { source });
    const reapplied = await api(s, admin).post(`/runs/${rerun}/apply`, { signedByName: "Synthetic District Admin", source });
    expect(reapplied.statusCode, reapplied.body).toBe(200);
    const [again] = await s.db.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId));
    expect(again).toMatchObject({ migrationRunId: rerun, lifecycleState: "archived" });
  });

  it("detects a swap between two learners with equal totals and refuses the existing clean cutover receipt", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const first = await seedIdentity(s.db, { bootstrap: false });
    const second = await addLearner(s, first, "Second synthetic learner");
    const admin = await districtAdmin(s, first.tenantId);
    const a = await seedLegacyIep(s, first.learnerId, "archived");
    const b = await seedLegacyIep(s, second, "archived");
    const runId = await createRun(s, admin);
    const request = api(s, admin);
    await request.post(`/runs/${runId}/dry-run`, { source: PLATFORM });
    expect((await request.post(`/runs/${runId}/apply`, { signedByName: "District Admin", source: PLATFORM })).statusCode).toBe(200);
    const parity = () => request.post(`/runs/${runId}/parity`, { source: PLATFORM });
    const inspect = async () => [
      (await request.get("/cutover-readiness")).json(),
      await verifyCanonicalIepCutoverReadiness(s.db, first.tenantId),
    ];
    const baseline = (await parity()).json();
    expect(baseline.clean).toBe(true);
    expect(baseline.learners).toHaveLength(2);
    for (const summary of baseline.learners) {
      expect(summary.expectedRows).toBeGreaterThan(0);
      expect(summary.canonicalRows).toBe(summary.expectedRows);
      expect(summary.driftCount).toBe(0);
    }
    for (const gate of await inspect()) expect(gate.ready).toBe(true);

    // This preserves district totals, per-learner counts and all instructional text.
    const [goalA] = await s.db.select().from(spedGoals).where(eq(spedGoals.sourceId, a.goalIds[0]!));
    const [goalB] = await s.db.select().from(spedGoals).where(eq(spedGoals.sourceId, b.goalIds[0]!));
    const owner = (goal: typeof goalA) => ({ learnerId: goal!.learnerId, planId: goal!.planId, versionId: goal!.versionId });
    await s.db.update(spedGoals).set(owner(goalB)).where(eq(spedGoals.id, goalA!.id));
    await s.db.update(spedGoals).set(owner(goalA)).where(eq(spedGoals.id, goalB!.id));
    for (const gate of await inspect()) expect(gate).toMatchObject({ ready: false, blockers: [`parity_drift:${runId}`] });
    const drift = (await parity()).json();
    expect(drift).toMatchObject({ clean: false, findingCount: 2 });
    expect(drift.findings.every((f: { detail: { fields: string[] } }) => f.detail.fields.join() === "learnerId,planId,versionId")).toBe(true);
    for (const summary of drift.learners) {
      expect(summary.canonicalRows).toBe(summary.expectedRows);
      expect(summary.driftCount).toBe(2);
    }
    await s.db.update(spedGoals).set(owner(goalA)).where(eq(spedGoals.id, goalA!.id));
    await s.db.update(spedGoals).set(owner(goalB)).where(eq(spedGoals.id, goalB!.id));
    expect((await parity()).json().learners).toEqual(baseline.learners);

    // A historical clean marker predates the ownership check and needs a fresh rehearsal.
    await s.db.update(spedMigrationRuns).set({ reconciliationReportRef: `parity:clean:0:${new Date().toISOString()}` }).where(eq(spedMigrationRuns.id, runId));
    for (const gate of await inspect()) expect(gate.blockers).toContain(`ownership_parity_required:${runId}`);
  });

  it("leaves the legacy store exactly as it found it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { bootstrap: false });
    const admin = await districtAdmin(s, identity.tenantId);
    const legacy = await seedLegacyIep(s, identity.learnerId, "finalised");
    const read = async () => ({
      profiles: await s.db.select().from(iepProfiles).where(eq(iepProfiles.id, legacy.profileId)),
      goals: await s.db.select().from(iepGoals).where(eq(iepGoals.iepProfileId, legacy.profileId)).orderBy(iepGoals.id),
      presentLevels: await s.db.select().from(iepPresentLevels).where(eq(iepPresentLevels.iepProfileId, legacy.profileId)).orderBy(iepPresentLevels.id),
      services: await s.db.select().from(iepServices).where(eq(iepServices.iepProfileId, legacy.profileId)),
    });
    const before = await read();
    const runId = await createRun(s, admin);
    await api(s, admin).post(`/runs/${runId}/dry-run`, { source: PLATFORM });
    expect((await api(s, admin).post(`/runs/${runId}/apply`, { signedByName: "Synthetic District Admin", source: PLATFORM })).statusCode).toBe(200);
    await api(s, admin).post(`/runs/${runId}/parity`, { source: PLATFORM });
    expect((await api(s, admin).post(`/runs/${runId}/rollback`, { reason: "Rehearsal." })).statusCode).toBe(200);
    expect(await read()).toEqual(before);
  });

  it("enforces signed non-dry-run receipts, live post-parity legacy drift (stale_parity_source_changed), and AIVO_KILL_IEP_CANONICAL_CUTOVER override", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identityA = await seedIdentity(s.db, { bootstrap: false });
    const identityB = await seedIdentity(s.db, { bootstrap: false });
    const adminA = await districtAdmin(s, identityA.tenantId);
    const adminB = await districtAdmin(s, identityB.tenantId);

    // Seed an archived legacy IEP so adoptionRequired is 0 once migrated & parity-checked
    const legacyA = await seedLegacyIep(s, identityA.learnerId, "archived");
    const runId = await createRun(s, adminA);
    expect((await api(s, adminA).post(`/runs/${runId}/dry-run`, { source: PLATFORM })).statusCode).toBe(200);
    expect(
      (await api(s, adminA).post(`/runs/${runId}/apply`, { signedByName: "District A Admin", source: PLATFORM }))
        .statusCode,
    ).toBe(200);
    expect((await api(s, adminA).post(`/runs/${runId}/parity`, { source: PLATFORM })).json().clean).toBe(true);

    // Fresh readiness: Tenant A is ready, Tenant B is unready
    const freshA = (await api(s, adminA).get("/cutover-readiness")).json();
    expect(freshA).toMatchObject({ ready: true, blockers: [], cutoverFlagOn: false });
    const freshB = (await api(s, adminB).get("/cutover-readiness")).json();
    expect(freshB).toMatchObject({ ready: false, blockers: ["no_applied_migration_run"], cutoverFlagOn: false });

    // Tamper receipt to dryRun=true -> blocks readiness with missing_migration_receipt
    await s.db
      .update(spedMigrationReceipts)
      .set({ dryRun: true })
      .where(eq(spedMigrationReceipts.runId, runId));
    expect((await api(s, adminA).get("/cutover-readiness")).json().blockers).toContain(
      `missing_migration_receipt:${runId}`,
    );
    await s.db
      .update(spedMigrationReceipts)
      .set({ dryRun: false })
      .where(eq(spedMigrationReceipts.runId, runId));
    expect((await api(s, adminA).get("/cutover-readiness")).json().ready).toBe(true);

    // Post-parity mutation on iep_present_levels.updatedAt -> stale_parity_source_changed
    const futureTs = new Date(Date.now() + 60_000);
    await s.db
      .update(iepPresentLevels)
      .set({ updatedAt: futureTs })
      .where(eq(iepPresentLevels.iepProfileId, legacyA.profileId));
    const staleAfterPl = (await api(s, adminA).get("/cutover-readiness")).json();
    expect(staleAfterPl.ready).toBe(false);
    expect(staleAfterPl.blockers).toContain(`stale_parity_source_changed:${runId}`);

    // Restore updatedAt to pre-parity, verify ready again, then insert post-parity iep_records row
    const pastTs = new Date(Date.now() - 60_000);
    await s.db
      .update(iepPresentLevels)
      .set({ updatedAt: pastTs })
      .where(eq(iepPresentLevels.iepProfileId, legacyA.profileId));
    expect((await api(s, adminA).get("/cutover-readiness")).json().ready).toBe(true);

    const [rec] = await s.db
      .insert(iepRecords)
      .values({
        learnerId: identityA.learnerId,
        status: "active",
        startDate: "2026-09-01",
        reviewDate: "2027-09-01",
        createdAt: futureTs,
        updatedAt: futureTs,
      })
      .returning();
    const staleAfterRecord = (await api(s, adminA).get("/cutover-readiness")).json();
    expect(staleAfterRecord.ready).toBe(false);
    expect(staleAfterRecord.blockers).toContain(`stale_parity_source_changed:${runId}`);
    await s.db.delete(iepRecords).where(eq(iepRecords.id, rec!.id));
    expect((await api(s, adminA).get("/cutover-readiness")).json().ready).toBe(true);

    // A deleted dependent row has no modified timestamp. Both the readiness
    // endpoint and identity-svc's flag gate must catch the inventory change.
    const [removedService] = await s.db.delete(iepServices)
      .where(eq(iepServices.iepProfileId, legacyA.profileId)).returning();
    expect(removedService).toBeDefined();
    expect((await api(s, adminA).get("/cutover-readiness")).json().blockers).toContain(
      `stale_parity_source_changed:${runId}`,
    );
    expect((await verifyCanonicalIepCutoverReadiness(s.db, identityA.tenantId)).blockers).toContain(
      `stale_parity_source_changed:${runId}`,
    );
    await s.db.insert(iepServices).values(removedService!);
    expect((await api(s, adminA).get("/cutover-readiness")).json().ready).toBe(true);

    // Enable cutover on Tenant A only; verify AIVO_KILL_IEP_CANONICAL_CUTOVER overrides immediately
    await setCutoverFlag(s, identityA.tenantId, true);
    expect((await api(s, adminA).get("/cutover-readiness")).json().cutoverFlagOn).toBe(true);
    expect((await api(s, adminB).get("/cutover-readiness")).json().cutoverFlagOn).toBe(false);

    process.env.AIVO_KILL_IEP_CANONICAL_CUTOVER = "true";
    try {
      expect((await api(s, adminA).get("/cutover-readiness")).json().cutoverFlagOn).toBe(false);
      // With kill switch engaged, emergency rollback is permitted even though DB override row is true
      const emergencyRollback = await api(s, adminA).post(`/runs/${runId}/rollback`, {
        reason: "Emergency kill-switch rollback rehearsal.",
      });
      expect(emergencyRollback.statusCode, emergencyRollback.body).toBe(200);
    } finally {
      delete process.env.AIVO_KILL_IEP_CANONICAL_CUTOVER;
    }
  });
});
