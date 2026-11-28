import { describe, expect, it } from "vitest";
import {
  LEGACY_SNAPSHOT_FORMAT,
  canonicalIdFor,
  compareParity,
  conflictKey,
  planBackfill,
  signedAtSource,
  snapshotDigest,
  snapshotInventory,
  snapshotIssues,
  type CanonicalMigratedRow,
  type LegacyIepRecord,
  type LegacyIepSnapshot,
  type PlanningContext,
} from "./migration-backfill.js";

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LEARNER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SCHOOL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const RUN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const record = (over: Partial<LegacyIepRecord> = {}): LegacyIepRecord => ({
  sourceTable: "iep_profiles",
  sourceId: "p1",
  learnerId: LEARNER,
  lifecycleState: "active",
  inForce: true,
  reviewDate: "2027-01-10T00:00:00.000Z",
  reevaluationDue: null,
  eligibilityPrimary: "autism",
  eligibilitySecondary: null,
  presentLevels: [{ sourceTable: "iep_plaafp", sourceId: "pl1", area: "reading", narrative: "Reads at a second-grade level." }],
  goals: [{ sourceTable: "iep_goals", sourceId: "g1", statement: "Read 60 wcpm.", domain: "reading", baseline: "30 wcpm", target: "60 wcpm", progressPercent: 50 }],
  supports: [{ sourceTable: "iep_accommodations", sourceId: "a1", kind: "accommodation", name: "Extended time", detail: null, enabled: true }],
  assistiveTechnology: [],
  services: [{ sourceTable: "iep_services", sourceId: "s1", serviceType: "Speech", providerRole: null, minutesPerWeek: 30, frequency: "weekly", location: null }],
  progress: [],
  signatures: [{ sourceTable: "iep_signatures", sourceId: "sig1", role: "guardian", signedAt: "2026-01-10T00:00:00.000Z", validity: "valid", versionHash: "legacy-hash" }],
  unmapped: {},
  ...over,
});
const snapshot = (records: LegacyIepRecord[], orphans: LegacyIepSnapshot["orphans"] = []): LegacyIepSnapshot => ({ format: LEGACY_SNAPSHOT_FORMAT, sourceSystem: "aivo_web_living_iep", tenantId: TENANT, records, orphans });
const context = (over: Partial<PlanningContext> = {}): PlanningContext => ({
  runId: RUN,
  learnerScopes: new Map([[LEARNER, { tenantId: TENANT, districtId: TENANT, schoolId: SCHOOL, learnerId: LEARNER }]]),
  canonicalPlans: new Map(),
  resolutions: new Map(),
  landedVersions: new Map(),
  ...over,
});

describe("planBackfill", () => {
  it("never plans an active version: a signed, in-force legacy IEP awaits adoption", () => {
    const snap = snapshot([record()]);
    expect(signedAtSource(snap.records[0]!)).toBe(true);
    const plan = planBackfill(snap, context());
    expect(plan.conflicts).toEqual([]);
    expect(plan.plans).toHaveLength(1);
    expect(plan.plans[0]).toMatchObject({ lifecycleState: "draft", inForceAtSource: true, signedAtSource: true, attachedToExistingPlan: false });
    // Legacy signatures and service lines go to a person; they are not written as canonical facts.
    expect(plan.plans[0]!.manualEntry.map((m) => m.kind).sort()).toEqual(["legacy_progress", "legacy_signatures", "service_line"]);
    expect(plan.plans[0]!.rows.map((r) => r.canonicalTable).sort()).toEqual(["sped_accommodations", "sped_goals", "sped_present_levels"]);
  });

  it("is deterministic: the same source maps to the same canonical ids and the same plan", () => {
    const a = planBackfill(snapshot([record()]), context());
    const b = planBackfill(snapshot([record()]), context());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.plans[0]!.planId).toBe(canonicalIdFor(TENANT, "aivo_web_living_iep", "iep_profiles", "p1", "sped_iep_plans"));
    expect(a.plans[0]!.planId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a.plans[0]!.planId).not.toBe(canonicalIdFor("another-tenant", "aivo_web_living_iep", "iep_profiles", "p1", "sped_iep_plans"));
  });

  it("queues two in-force IEPs for one learner instead of choosing between them", () => {
    const snap = snapshot([record(), record({ sourceId: "p2", presentLevels: [], goals: [], supports: [], services: [], signatures: [] })]);
    const blocked = planBackfill(snap, context());
    expect(blocked.plans).toEqual([]);
    expect(blocked.conflicts.map((c) => c.kind)).toEqual(["conflicting_active_plans", "conflicting_active_plans"]);
    const resolved = planBackfill(snap, context({ resolutions: new Map([[conflictKey("conflicting_active_plans", "iep_profiles", "p1"), "migrate_alongside"], [conflictKey("conflicting_active_plans", "iep_profiles", "p2"), "migrate_as_closed"]]) }));
    expect(resolved.conflicts).toEqual([]);
    expect(resolved.plans.map((p) => [p.planProvenance.sourceId, p.lifecycleState])).toEqual([["p1", "draft"], ["p2", "archived"]]);
    expect(resolved.tallies.reconciled).toBe(2);
  });

  it("raises a conflict for an unknown learner, an open canonical plan, a duplicate goal and an orphan; ignores a resolution the conflict does not offer", () => {
    const snap = snapshot(
      [
        record({ goals: [{ sourceTable: "iep_goals", sourceId: "g1", statement: "Read 60 wcpm.", domain: null, baseline: null, target: null }, { sourceTable: "iep_goals", sourceId: "g2", statement: "read 60 WCPM.", domain: null, baseline: null, target: null }] }),
        record({ sourceId: "p9", learnerId: "not-a-platform-learner", inForce: false, presentLevels: [], goals: [], supports: [], services: [], signatures: [] }),
      ],
      [{ sourceTable: "iep_goal_progress", sourceId: "o1", kind: "progress", missing: "iep_goals gone" }],
    );
    const withHead = context({ canonicalPlans: new Map([[LEARNER, [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", lifecycleState: "evidence_collecting", versionCount: 0, sourceSystem: null, sourceTable: null, sourceId: null }]]]) });
    const plan = planBackfill(snap, withHead);
    expect(plan.conflicts.map((c) => c.kind).sort()).toEqual(["missing_reference", "orphaned_progress", "version_mismatch"]);
    expect(plan.conflicts.find((c) => c.kind === "version_mismatch")!.accepts).toContain("attach_to_existing_plan");

    // A plan head that already has content cannot receive the record.
    const withContent = context({ canonicalPlans: new Map([[LEARNER, [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", lifecycleState: "draft", versionCount: 1, sourceSystem: null, sourceTable: null, sourceId: null }]]]) });
    expect(planBackfill(snap, withContent).conflicts.find((c) => c.kind === "version_mismatch")!.accepts).toEqual(["skip_source", "migrate_as_closed"]);
    const ignored = planBackfill(snap, { ...withContent, resolutions: new Map([[conflictKey("version_mismatch", "iep_profiles", "p1"), "attach_to_existing_plan"]]) });
    expect(ignored.conflicts.some((c) => c.kind === "version_mismatch")).toBe(true);

    // Once the head conflict is settled, the duplicate goal inside the record surfaces.
    const attached = planBackfill(snap, { ...withHead, resolutions: new Map([[conflictKey("version_mismatch", "iep_profiles", "p1"), "attach_to_existing_plan"]]) });
    expect(attached.conflicts.map((c) => c.kind).sort()).toEqual(["duplicate_goal", "missing_reference", "orphaned_progress"]);
    expect(attached.plans[0]).toMatchObject({ planId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", attachedToExistingPlan: true });
  });

  it("keeps a gap a gap and rejects rows it cannot express", () => {
    const plan = planBackfill(
      snapshot([
        record({
          presentLevels: [{ sourceTable: "iep_plaafp", sourceId: "pl-empty", area: "math", narrative: "  " }],
          goals: [{ sourceTable: "iep_goals", sourceId: "g1", statement: "Count to 20.", domain: null, baseline: null, target: null }],
          supports: [{ sourceTable: "iep_accommodations", sourceId: "off", kind: "accommodation", name: "Old support", detail: null, enabled: false }],
        }),
      ]),
      context(),
    );
    expect(plan.rejected.map((r) => r.reason).sort()).toEqual(["present_level_without_narrative", "support_disabled_at_source"]);
    expect(plan.plans[0]!.rows.find((r) => r.canonicalTable === "sped_goals")!.values).toMatchObject({ domain: "", baselineStatement: "", targetStatement: "" });
  });
});

describe("snapshot inventory and validation", () => {
  it("digests do not depend on export order and move when a row changes", () => {
    const a = snapshot([record(), record({ sourceId: "p2", learnerId: LEARNER, presentLevels: [], goals: [], supports: [], services: [], signatures: [] })]);
    const reordered = snapshot([...a.records].reverse());
    expect(snapshotInventory(reordered)).toEqual(snapshotInventory(a));
    expect(snapshotDigest(reordered)).toBe(snapshotDigest(a));
    const changed = snapshot([record({ goals: [{ ...record().goals[0]!, baseline: "31 wcpm" }] }), a.records[1]!]);
    expect(snapshotDigest(changed)).not.toBe(snapshotDigest(a));
    expect(snapshotInventory(changed).find((f) => f.name === "iep_goals")!.sha256).not.toBe(snapshotInventory(a).find((f) => f.name === "iep_goals")!.sha256);
    expect(snapshotInventory(changed).find((f) => f.name === "iep_profiles")!.sha256).toBe(snapshotInventory(a).find((f) => f.name === "iep_profiles")!.sha256);
  });

  it("names what is wrong with a snapshot", () => {
    const expected = { tenantId: TENANT, sourceSystem: "aivo_web_living_iep" };
    expect(snapshotIssues(snapshot([record()]), expected)).toEqual([]);
    expect(snapshotIssues(null, expected)).toEqual(["snapshot:not-an-object"]);
    expect(snapshotIssues({ ...snapshot([record()]), format: "v0" }, expected)).toContain(`format:expected-${LEGACY_SNAPSHOT_FORMAT}`);
    expect(snapshotIssues(snapshot([record()]), { ...expected, tenantId: "other" })).toContain("tenantId:differs-from-run");
    expect(snapshotIssues(snapshot([record(), record()]), expected).some((i) => i.includes("duplicate-source-row:iep_profiles|p1"))).toBe(true);
    expect(snapshotIssues(snapshot([{ ...record(), inForce: "yes" as unknown as boolean }]), expected)).toContain("records[0].inForce:not-a-boolean");
  });
});

describe("compareParity", () => {
  const plan = planBackfill(snapshot([record()]), context());
  const p = plan.plans[0]!;
  const landed = (): CanonicalMigratedRow[] => [
    { canonicalTable: "sped_iep_plans", id: plan.plans[0]!.planId, sourceTable: "iep_profiles", sourceId: "p1", sourceDigest: plan.plans[0]!.planProvenance.sourceDigest, values: { ...p.scope, ...p.planValues } },
    { canonicalTable: "sped_iep_versions", id: plan.plans[0]!.versionId, sourceTable: "iep_profiles", sourceId: "p1", sourceDigest: p.versionProvenance.sourceDigest, values: { ...p.scope, planId: p.planId, planLearnerId: p.learnerId, planTenantId: p.scope.tenantId, planDistrictId: p.scope.districtId, planSchoolId: p.scope.schoolId } },
    ...plan.plans[0]!.rows.map((r) => ({ canonicalTable: r.canonicalTable, id: r.id, sourceTable: r.provenance.sourceTable, sourceId: r.provenance.sourceId, sourceDigest: r.provenance.sourceDigest, values: { ...p.scope, planId: p.planId, versionId: p.versionId, ...r.values } })),
  ];

  it("is clean when the canonical rows are what the transform planned", () => {
    expect(compareParity(plan, landed())).toEqual({ findings: [], compared: 5, learners: [{ learnerId: p.learnerId, expectedRows: 5, canonicalRows: 5, driftCount: 0 }] });
  });

  it("reports a missing row, edited migrated content, a moved source and a stray row — each as its own finding", () => {
    const rows = landed();
    const goal = rows.find((r) => r.canonicalTable === "sped_goals")!;
    goal.values.statement = "Edited in place.";
    const withoutAccommodation = rows.filter((r) => r.canonicalTable !== "sped_accommodations");
    withoutAccommodation.push({ canonicalTable: "sped_goals", id: "ffffffff-ffff-4fff-8fff-ffffffffffff", sourceTable: "iep_goals", sourceId: "gone", sourceDigest: "x", values: {} });
    const kinds = compareParity(plan, withoutAccommodation).findings.map((f) => `${f.kind}:${f.canonicalTable}`).sort();
    expect(kinds).toEqual(["content_differs:sped_goals", "missing_in_canonical:sped_accommodations", "unexpected_canonical_row:sped_goals"]);

    const moved = planBackfill(snapshot([record({ goals: [{ ...record().goals[0]!, statement: "Read 70 wcpm." }] })]), context());
    expect(compareParity(moved, landed()).findings).toEqual([expect.objectContaining({ kind: "source_changed_since_apply", canonicalTable: "sped_goals", sourceId: "g1" })]);
  });
});
