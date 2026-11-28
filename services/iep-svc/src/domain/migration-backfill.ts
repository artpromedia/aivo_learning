/**
 * Legacy IEP → canonical backfill: the snapshot format and the PURE transform.
 *
 * A legacy store (the platform `iep_*` family, or the web BFF's Living IEP
 * database) is read into ONE neutral snapshot shape. Everything after that —
 * inventory digests, conflict detection, the planned canonical rows, parity —
 * is computed from the snapshot by the functions here, with no database and
 * no clock, so a dry run and the apply that follows it are the same
 * computation over the same bytes.
 *
 * What the transform will not do (each is a decision a person owns):
 *   - It never produces an `active` version. A migrated legacy IEP lands as a
 *     `historical` version — the immutable record of what the legacy store
 *     held. An IEP that was in force at the source is flagged for ADOPTION:
 *     the team opens a canonical draft from that record and takes it through
 *     the normal review / signature / activation gates. Legacy signatures are
 *     evidence about the legacy document; they do not sign canonical content.
 *   - It never invents a required legal field. A legacy goal with no baseline
 *     lands with an empty baseline (the draft's submit check names the gap);
 *     a legacy service line, which cannot be expressed as a canonical
 *     prescription without inventing session structure, dates and group size,
 *     is carried verbatim into a review task for manual structured entry.
 *   - It never picks between competing records. Two in-force legacy IEPs for
 *     one learner, a learner the platform does not know, a legacy record
 *     colliding with a canonical plan that people already wrote — each is a
 *     conflict a district admin resolves with a recorded choice and reason.
 */
import { createHash } from "node:crypto";
import type { MigrationConflictKind } from "@aivo/iep-contracts";
import { stableStringify } from "../lib/canonical-json.js";

export const LEGACY_SNAPSHOT_FORMAT = "aivo.iep.legacy-snapshot/v1";

/** The two stores this adapter understands (DATA_MIGRATION_PLAN.md stores #2 and #1). */
export const LEGACY_SOURCE_SYSTEMS = ["aivo_platform_legacy_iep", "aivo_web_living_iep"] as const;
export type LegacySourceSystem = (typeof LEGACY_SOURCE_SYSTEMS)[number];

interface SourceRef {
  sourceTable: string;
  sourceId: string;
}

export interface LegacyPresentLevel extends SourceRef {
  area: string;
  narrative: string | null;
}
export interface LegacyGoal extends SourceRef {
  statement: string;
  domain: string | null;
  baseline: string | null;
  target: string | null;
  standard?: string | null;
  /** Blended 0–100 value the legacy store kept on the goal. Never a measurement. */
  progressPercent?: number | null;
  status?: string | null;
}
export interface LegacySupport extends SourceRef {
  kind: "accommodation" | "modification";
  name: string;
  detail: string | null;
  /** `false` when the legacy store had the item switched off. */
  enabled?: boolean;
}
export interface LegacyAssistiveTechnology extends SourceRef {
  device: string;
  purpose: string | null;
}
export interface LegacyService extends SourceRef {
  serviceType: string;
  providerRole: string | null;
  minutesPerWeek: number | null;
  frequency: string | null;
  location: string | null;
}
export interface LegacyProgressEntry extends SourceRef {
  goalSourceId: string;
  value: number;
  origin: string | null;
  observedAt: string;
}
export interface LegacySignature extends SourceRef {
  role: string | null;
  signedAt: string;
  validity: string;
  /** The legacy version hash the signature was bound to ("" on pre-binding rows). */
  versionHash: string;
}

/** One legacy IEP head with everything that hung off it. */
export interface LegacyIepRecord extends SourceRef {
  learnerId: string;
  /** Lifecycle exactly as the source stored it. */
  lifecycleState: string;
  /** The source treated this as the learner's live IEP. */
  inForce: boolean;
  reviewDate: string | null;
  reevaluationDue: string | null;
  eligibilityPrimary: string | null;
  eligibilitySecondary: string | null;
  presentLevels: LegacyPresentLevel[];
  goals: LegacyGoal[];
  supports: LegacySupport[];
  assistiveTechnology: LegacyAssistiveTechnology[];
  services: LegacyService[];
  progress: LegacyProgressEntry[];
  signatures: LegacySignature[];
  /** Source fields with no canonical home, kept so the report can name them. */
  unmapped: Record<string, unknown>;
}

export interface LegacyOrphan extends SourceRef {
  /** What the row pointed at that the source no longer has. */
  missing: string;
  kind: "progress" | "goal" | "child";
}

export interface LegacyIepSnapshot {
  format: typeof LEGACY_SNAPSHOT_FORMAT;
  sourceSystem: LegacySourceSystem;
  tenantId: string;
  records: LegacyIepRecord[];
  orphans: LegacyOrphan[];
}

/* --------------------------------- Digests ---------------------------------- */

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** SHA-256 of a source row exactly as exported (key order never matters). */
export function rowDigest(row: unknown): string {
  return sha256(stableStringify(row));
}

/**
 * Deterministic canonical id for a source row: the same legacy id maps to the
 * same canonical id on every dry run, apply and re-apply, in every process.
 * Formatted as a version-5-shaped UUID so it fits the `uuid` columns.
 */
export function canonicalIdFor(tenantId: string, sourceSystem: string, sourceTable: string, sourceId: string, canonicalTable: string): string {
  const hex = sha256(`aivo:iep-migration:v1|${tenantId}|${sourceSystem}|${sourceTable}|${sourceId}|${canonicalTable}`).slice(0, 32).split("");
  hex[12] = "5";
  hex[16] = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

export interface SourceFileDigest {
  name: string;
  sha256: string;
  rows: number;
}

/** Every source row of a snapshot, flattened to (table, id, row). */
function sourceRows(snapshot: LegacyIepSnapshot): { table: string; id: string; row: unknown }[] {
  const rows: { table: string; id: string; row: unknown }[] = [];
  for (const record of snapshot.records) {
    const { presentLevels, goals, supports, assistiveTechnology, services, progress, signatures, ...head } = record;
    rows.push({ table: record.sourceTable, id: record.sourceId, row: head });
    for (const child of [...presentLevels, ...goals, ...supports, ...assistiveTechnology, ...services, ...progress, ...signatures]) {
      rows.push({ table: child.sourceTable, id: child.sourceId, row: child });
    }
  }
  for (const orphan of snapshot.orphans) rows.push({ table: orphan.sourceTable, id: orphan.sourceId, row: orphan });
  return rows;
}

/**
 * The inventory a run records: per source table, a row count and one digest
 * over that table's row digests (ordered by source id, so export order is
 * irrelevant). Apply recomputes it and refuses a source that moved.
 */
export function snapshotInventory(snapshot: LegacyIepSnapshot): SourceFileDigest[] {
  const byTable = new Map<string, string[]>();
  for (const { table, id, row } of sourceRows(snapshot)) {
    const list = byTable.get(table) ?? [];
    list.push(`${id}:${rowDigest(row)}`);
    byTable.set(table, list);
  }
  return [...byTable.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, digests]) => ({ name, sha256: sha256(digests.sort().join("\n")), rows: digests.length }));
}

export function snapshotDigest(snapshot: LegacyIepSnapshot): string {
  return sha256(stableStringify({ format: snapshot.format, sourceSystem: snapshot.sourceSystem, tenantId: snapshot.tenantId, files: snapshotInventory(snapshot) }));
}

/* -------------------------------- Validation -------------------------------- */

const isString = (v: unknown): v is string => typeof v === "string";
const nonEmpty = (v: unknown): v is string => isString(v) && v.trim().length > 0;

/** Shape problems in a supplied snapshot. An empty list means it can be planned. */
export function snapshotIssues(input: unknown, expected: { tenantId: string; sourceSystem: string }): string[] {
  const issues: string[] = [];
  const snap = input as Partial<LegacyIepSnapshot> | null;
  if (!snap || typeof snap !== "object") return ["snapshot:not-an-object"];
  if (snap.format !== LEGACY_SNAPSHOT_FORMAT) issues.push(`format:expected-${LEGACY_SNAPSHOT_FORMAT}`);
  if (!(LEGACY_SOURCE_SYSTEMS as readonly string[]).includes(snap.sourceSystem ?? "")) issues.push("sourceSystem:unknown");
  if (snap.sourceSystem !== expected.sourceSystem) issues.push("sourceSystem:differs-from-run");
  if (snap.tenantId !== expected.tenantId) issues.push("tenantId:differs-from-run");
  if (!Array.isArray(snap.records)) return [...issues, "records:not-an-array"];
  if (!Array.isArray(snap.orphans)) issues.push("orphans:not-an-array");
  const seen = new Set<string>();
  const ref = (path: string, r: Partial<SourceRef> | null | undefined) => {
    if (!r || !nonEmpty(r.sourceTable) || !nonEmpty(r.sourceId)) return void issues.push(`${path}:source-ref-missing`);
    const key = `${r.sourceTable}|${r.sourceId}`;
    if (seen.has(key)) issues.push(`${path}:duplicate-source-row:${key}`);
    seen.add(key);
  };
  snap.records.forEach((record, i) => {
    const at = `records[${i}]`;
    ref(at, record);
    if (!nonEmpty(record?.learnerId)) issues.push(`${at}.learnerId:missing`);
    if (!isString(record?.lifecycleState)) issues.push(`${at}.lifecycleState:missing`);
    if (typeof record?.inForce !== "boolean") issues.push(`${at}.inForce:not-a-boolean`);
    for (const key of ["presentLevels", "goals", "supports", "assistiveTechnology", "services", "progress", "signatures"] as const) {
      const list = record?.[key] as Partial<SourceRef>[] | undefined;
      if (!Array.isArray(list)) issues.push(`${at}.${key}:not-an-array`);
      else list.forEach((child, j) => ref(`${at}.${key}[${j}]`, child));
    }
  });
  (Array.isArray(snap.orphans) ? snap.orphans : []).forEach((orphan, i) => ref(`orphans[${i}]`, orphan));
  return issues.slice(0, 50);
}

/* ---------------------------------- Planning --------------------------------- */

export interface LearnerScope {
  tenantId: string;
  districtId: string;
  schoolId: string;
  learnerId: string;
}

export interface ExistingCanonicalPlan {
  id: string;
  lifecycleState: string;
  /** How many versions the plan has; a plan head with none is an empty shell. */
  versionCount: number;
  /** Provenance of the plan row, when a migration wrote it. */
  sourceSystem: string | null;
  sourceTable: string | null;
  sourceId: string | null;
}

export interface PlanningContext {
  runId: string;
  /** learnerId → resolved scope, or `null` when the tenant has no such learner (or no school for it). */
  learnerScopes: ReadonlyMap<string, LearnerScope | null>;
  /** learnerId → the tenant's canonical plans for that learner. */
  canonicalPlans: ReadonlyMap<string, readonly ExistingCanonicalPlan[]>;
  /** Conflict key → the resolution a person already recorded for it. */
  resolutions: ReadonlyMap<string, string>;
  /**
   * Canonical version id → plan id, for legacy records a migration has
   * already landed. Such a record is planned where it already is, so parity
   * and a repeated run see the same plan the apply wrote.
   */
  landedVersions: ReadonlyMap<string, string>;
}

/** Resolutions a person may choose; anything else leaves the conflict blocking. */
export const CONFLICT_RESOLUTIONS = ["skip_source", "migrate_as_closed", "migrate_alongside", "attach_to_existing_plan"] as const;
export type ConflictResolution = (typeof CONFLICT_RESOLUTIONS)[number];

export interface PlannedConflict {
  /** Stable across dry runs: the same disagreement is the same queue item. */
  key: string;
  kind: MigrationConflictKind;
  sourceTable: string;
  sourceId: string;
  description: string;
  detail: Record<string, unknown>;
  /** Resolutions that settle this conflict. */
  accepts: readonly ConflictResolution[];
}

type Provenance = { sourceSystem: string; sourceTable: string; sourceId: string; migrationRunId: string; sourceDigest: string };

export interface PlannedRow {
  canonicalTable: "sped_present_levels" | "sped_goals" | "sped_accommodations" | "sped_modifications" | "sped_assistive_technology";
  id: string;
  values: Record<string, unknown>;
  provenance: Provenance;
}

export interface ManualEntryItem extends SourceRef {
  kind: "service_line" | "legacy_progress" | "unmapped_fields" | "legacy_signatures";
  detail: Record<string, unknown>;
}

export interface PlannedPlan {
  learnerId: string;
  scope: LearnerScope;
  planId: string;
  versionId: string;
  /**
   * Set when a person chose to land the legacy record on the learner's
   * existing, still-empty canonical plan head: no plan row is written, and
   * the team already assigned to that plan adopts the record there.
   */
  attachedToExistingPlan: boolean;
  /** `draft` awaits adoption; `archived` is a closed historical record. */
  lifecycleState: "draft" | "archived";
  inForceAtSource: boolean;
  signedAtSource: boolean;
  planValues: Record<string, unknown>;
  planProvenance: Provenance;
  versionProvenance: Provenance;
  rows: PlannedRow[];
  /** What a person must enter by hand; carried into the plan's review task. */
  manualEntry: ManualEntryItem[];
}

export interface RejectedRow extends SourceRef {
  reason: string;
}

export interface BackfillTallies {
  inventoried: number;
  mapped: number;
  imported: number;
  rejected: number;
  conflicts: number;
  reconciled: number;
}

export interface BackfillPlan {
  plans: PlannedPlan[];
  conflicts: PlannedConflict[];
  rejected: RejectedRow[];
  /** Records left out because a person resolved their conflict as `skip_source`. */
  skipped: SourceRef[];
  tallies: BackfillTallies;
}

const text = (v: string | null | undefined) => (v ?? "").trim();
const clip = (v: string, max: number) => (v.length > max ? v.slice(0, max) : v);
/** `YYYY-MM-DD` from an ISO timestamp or date; `null` when it is not one. */
const dateOnly = (v: string | null | undefined): string | null => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(v ?? "");
  return m && !Number.isNaN(Date.parse(m[1]!)) ? m[1]! : null;
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A signature that still vouches for the legacy document the source has now. */
export function signedAtSource(record: LegacyIepRecord): boolean {
  return record.signatures.some((s) => s.validity === "valid" && s.versionHash !== "");
}

export function conflictKey(kind: MigrationConflictKind, sourceTable: string, sourceId: string): string {
  return `${kind}|${sourceTable}|${sourceId}`;
}

/**
 * Plan the backfill of one snapshot. Pure: the same snapshot and context give
 * the same plan, conflicts, ids and tallies every time.
 */
export function planBackfill(snapshot: LegacyIepSnapshot, ctx: PlanningContext): BackfillPlan {
  const conflicts: PlannedConflict[] = [];
  const rejected: RejectedRow[] = [];
  const skipped: SourceRef[] = [];
  const plans: PlannedPlan[] = [];
  let reconciled = 0;
  const provenance = (ref: SourceRef, row: unknown): Provenance => ({ sourceSystem: snapshot.sourceSystem, sourceTable: ref.sourceTable, sourceId: ref.sourceId, migrationRunId: ctx.runId, sourceDigest: rowDigest(row) });
  const idFor = (ref: SourceRef, canonicalTable: string) => canonicalIdFor(snapshot.tenantId, snapshot.sourceSystem, ref.sourceTable, ref.sourceId, canonicalTable);

  /** Raise a conflict, or report how a person already settled it. */
  const settle = (conflict: PlannedConflict): ConflictResolution | null => {
    const chosen = ctx.resolutions.get(conflict.key);
    if (chosen && (conflict.accepts as readonly string[]).includes(chosen)) {
      reconciled += 1;
      return chosen as ConflictResolution;
    }
    conflicts.push(conflict);
    return null;
  };

  for (const orphan of snapshot.orphans) {
    // An orphan cannot be migrated anywhere; a person acknowledges that it stays behind.
    const resolution = settle({
      key: conflictKey(orphan.kind === "progress" ? "orphaned_progress" : "missing_reference", orphan.sourceTable, orphan.sourceId),
      kind: orphan.kind === "progress" ? "orphaned_progress" : "missing_reference",
      sourceTable: orphan.sourceTable,
      sourceId: orphan.sourceId,
      description: `Legacy ${orphan.kind} row points at ${orphan.missing}, which the source no longer has.`,
      detail: { missing: orphan.missing },
      accepts: ["skip_source"],
    });
    if (resolution) skipped.push({ sourceTable: orphan.sourceTable, sourceId: orphan.sourceId });
  }

  const inForceByLearner = new Map<string, LegacyIepRecord[]>();
  for (const record of snapshot.records) {
    if (!record.inForce) continue;
    inForceByLearner.set(record.learnerId, [...(inForceByLearner.get(record.learnerId) ?? []), record]);
  }

  for (const record of snapshot.records) {
    const scope = UUID_RE.test(record.learnerId) ? (ctx.learnerScopes.get(record.learnerId) ?? null) : null;
    if (!scope) {
      const resolution = settle({
        key: conflictKey("missing_reference", record.sourceTable, record.sourceId),
        kind: "missing_reference",
        sourceTable: record.sourceTable,
        sourceId: record.sourceId,
        description: "The legacy IEP names a learner this tenant's roster does not have (or one with no school).",
        detail: { learnerId: record.learnerId },
        accepts: ["skip_source"],
      });
      if (resolution) skipped.push({ sourceTable: record.sourceTable, sourceId: record.sourceId });
      continue;
    }

    // Lands as a closed record unless it was in force at the source.
    let lifecycleState: PlannedPlan["lifecycleState"] = record.inForce ? "draft" : "archived";

    const rivals = inForceByLearner.get(record.learnerId) ?? [];
    if (record.inForce && rivals.length > 1) {
      const resolution = settle({
        key: conflictKey("conflicting_active_plans", record.sourceTable, record.sourceId),
        kind: "conflicting_active_plans",
        sourceTable: record.sourceTable,
        sourceId: record.sourceId,
        description: "The source holds more than one in-force IEP for this learner. Choose, for each, whether it is the live record, a closed record, or left behind.",
        detail: { learnerId: record.learnerId, inForceSourceIds: rivals.map((r) => r.sourceId).sort() },
        accepts: ["skip_source", "migrate_as_closed", "migrate_alongside"],
      });
      if (!resolution) continue;
      if (resolution === "skip_source") {
        skipped.push({ sourceTable: record.sourceTable, sourceId: record.sourceId });
        continue;
      }
      if (resolution === "migrate_as_closed") lifecycleState = "archived";
    }

    let planId = idFor(record, "sped_iep_plans");
    let attachedToExistingPlan = false;
    const landedOn = ctx.landedVersions.get(idFor(record, "sped_iep_versions"));
    if (landedOn && landedOn !== planId) {
      planId = landedOn;
      attachedToExistingPlan = true;
    }
    // A canonical plan people already work in for this learner. A plan this
    // same source row produced earlier is not a rival — it is this record.
    const rivalCanonical = (ctx.canonicalPlans.get(record.learnerId) ?? []).filter((p) => p.id !== planId && p.lifecycleState !== "archived" && p.lifecycleState !== "superseded");
    if (lifecycleState === "draft" && rivalCanonical.length > 0 && !landedOn) {
      const resolution = settle({
        key: conflictKey("version_mismatch", record.sourceTable, record.sourceId),
        kind: "version_mismatch",
        sourceTable: record.sourceTable,
        sourceId: record.sourceId,
        description: "The learner already has an open canonical IEP plan. Migrating this in-force legacy IEP as a second open plan would give the learner two plans to author.",
        detail: { learnerId: record.learnerId, canonicalPlanIds: rivalCanonical.map((p) => p.id).sort(), canonicalStates: rivalCanonical.map((p) => p.lifecycleState), canonicalVersionCounts: rivalCanonical.map((p) => p.versionCount) },
        // An empty plan head (a case manager was assigned, nothing authored
        // yet) can receive the legacy record; a plan with content cannot.
        accepts: rivalCanonical.length === 1 && rivalCanonical[0]!.versionCount === 0 ? ["attach_to_existing_plan", "skip_source", "migrate_as_closed"] : ["skip_source", "migrate_as_closed"],
      });
      if (!resolution) continue;
      if (resolution === "skip_source") {
        skipped.push({ sourceTable: record.sourceTable, sourceId: record.sourceId });
        continue;
      }
      if (resolution === "attach_to_existing_plan") {
        planId = rivalCanonical[0]!.id;
        attachedToExistingPlan = true;
      } else {
        lifecycleState = "archived";
      }
    }

    const { presentLevels, goals, supports, assistiveTechnology, services, progress, signatures, ...head } = record;
    const versionId = idFor(record, "sped_iep_versions");
    const rows: PlannedRow[] = [];
    const manualEntry: ManualEntryItem[] = [];

    for (const pl of presentLevels) {
      if (!text(pl.narrative)) {
        rejected.push({ sourceTable: pl.sourceTable, sourceId: pl.sourceId, reason: "present_level_without_narrative" });
        continue;
      }
      rows.push({ canonicalTable: "sped_present_levels", id: idFor(pl, "sped_present_levels"), values: { area: clip(text(pl.area) || "unspecified", 120), narrative: text(pl.narrative) }, provenance: provenance(pl, pl) });
    }

    const statements = new Map<string, string>();
    for (const goal of goals) {
      if (!text(goal.statement)) {
        rejected.push({ sourceTable: goal.sourceTable, sourceId: goal.sourceId, reason: "goal_without_statement" });
        continue;
      }
      const duplicateOf = statements.get(text(goal.statement).toLowerCase());
      if (duplicateOf) {
        const resolution = settle({
          key: conflictKey("duplicate_goal", goal.sourceTable, goal.sourceId),
          kind: "duplicate_goal",
          sourceTable: goal.sourceTable,
          sourceId: goal.sourceId,
          description: "This goal repeats another goal's statement on the same legacy IEP.",
          detail: { duplicateOfSourceId: duplicateOf, recordSourceId: record.sourceId },
          accepts: ["skip_source", "migrate_alongside"],
        });
        if (!resolution) continue;
        if (resolution === "skip_source") {
          skipped.push({ sourceTable: goal.sourceTable, sourceId: goal.sourceId });
          continue;
        }
      } else {
        statements.set(text(goal.statement).toLowerCase(), goal.sourceId);
      }
      rows.push({
        canonicalTable: "sped_goals",
        id: idFor(goal, "sped_goals"),
        // Empty where the source had nothing: the gap is named at submit, never filled here.
        values: { statement: text(goal.statement), domain: clip(text(goal.domain), 80), baselineStatement: text(goal.baseline), targetStatement: text(goal.target), standardRefs: [], skillRefs: [], objectivesRequired: false },
        provenance: provenance(goal, goal),
      });
      if (goal.progressPercent !== null && goal.progressPercent !== undefined) {
        manualEntry.push({ kind: "legacy_progress", sourceTable: goal.sourceTable, sourceId: goal.sourceId, detail: { blendedPercent: goal.progressPercent, status: goal.status ?? null, note: "Blended legacy percentage — not a measurement; not replayed into progress." } });
      }
    }

    for (const support of supports) {
      if (support.enabled === false) {
        rejected.push({ sourceTable: support.sourceTable, sourceId: support.sourceId, reason: "support_disabled_at_source" });
        continue;
      }
      if (!text(support.name)) {
        rejected.push({ sourceTable: support.sourceTable, sourceId: support.sourceId, reason: "support_without_name" });
        continue;
      }
      rows.push(
        support.kind === "modification"
          ? { canonicalTable: "sped_modifications", id: idFor(support, "sped_modifications"), values: { name: clip(text(support.name), 200), description: text(support.detail), curriculumImpact: "", settings: [] }, provenance: provenance(support, support) }
          : { canonicalTable: "sped_accommodations", id: idFor(support, "sped_accommodations"), values: { name: clip(text(support.name), 200), description: text(support.detail), contexts: [], settings: [] }, provenance: provenance(support, support) },
      );
    }

    for (const at of assistiveTechnology) {
      if (!text(at.device)) {
        rejected.push({ sourceTable: at.sourceTable, sourceId: at.sourceId, reason: "assistive_technology_without_device" });
        continue;
      }
      rows.push({ canonicalTable: "sped_assistive_technology", id: idFor(at, "sped_assistive_technology"), values: { device: clip(text(at.device), 200), purpose: text(at.purpose), kind: "device", settings: [] }, provenance: provenance(at, at) });
    }

    for (const service of services) {
      manualEntry.push({ kind: "service_line", sourceTable: service.sourceTable, sourceId: service.sourceId, detail: { serviceType: service.serviceType, providerRole: service.providerRole, minutesPerWeek: service.minutesPerWeek, frequency: service.frequency, location: service.location } });
    }
    const progressByGoal = new Map<string, LegacyProgressEntry[]>();
    for (const entry of progress) progressByGoal.set(entry.goalSourceId, [...(progressByGoal.get(entry.goalSourceId) ?? []), entry]);
    for (const [goalSourceId, entries] of progressByGoal) {
      const latest = [...entries].sort((a, b) => a.observedAt.localeCompare(b.observedAt)).at(-1)!;
      manualEntry.push({ kind: "legacy_progress", sourceTable: latest.sourceTable, sourceId: goalSourceId, detail: { entries: entries.length, latestValue: latest.value, latestObservedAt: latest.observedAt, note: "Blended legacy percentages — not measurements; not replayed into progress." } });
    }
    if (signatures.length > 0) {
      manualEntry.push({ kind: "legacy_signatures", sourceTable: record.sourceTable, sourceId: record.sourceId, detail: { count: signatures.length, valid: signatures.filter((s) => s.validity === "valid").length, note: "Signatures on the legacy document. They do not sign canonical content." } });
    }
    if (Object.keys(record.unmapped ?? {}).length > 0) {
      manualEntry.push({ kind: "unmapped_fields", sourceTable: record.sourceTable, sourceId: record.sourceId, detail: { fields: Object.keys(record.unmapped).sort() } });
    }

    const planProvenance = provenance(record, head);
    plans.push({
      learnerId: record.learnerId,
      scope,
      planId,
      versionId,
      attachedToExistingPlan,
      lifecycleState,
      inForceAtSource: record.inForce,
      signedAtSource: signedAtSource(record),
      planValues: {
        annualReviewDue: dateOnly(record.reviewDate),
        reevaluationDue: dateOnly(record.reevaluationDue),
        // Eligibility is a team decision. The legacy label is carried as the
        // record the source held; it is not re-decided or re-dated here.
        eligibilityPrimaryCategory: text(record.eligibilityPrimary) ? clip(text(record.eligibilityPrimary), 80) : null,
        eligibilitySecondaryCategory: text(record.eligibilitySecondary) ? clip(text(record.eligibilitySecondary), 80) : null,
      },
      planProvenance,
      versionProvenance: planProvenance,
      rows,
      manualEntry,
    });
  }

  const inventoried = snapshotInventory(snapshot).reduce((n, f) => n + f.rows, 0);
  const mapped = plans.reduce((n, p) => n + 1 + p.rows.length, 0);
  return { plans, conflicts, rejected, skipped, tallies: { inventoried, mapped, imported: 0, rejected: rejected.length, conflicts: conflicts.length, reconciled } };
}

/* ----------------------------------- Parity ---------------------------------- */

export interface ParityFinding {
  kind: "missing_in_canonical" | "content_differs" | "source_changed_since_apply" | "unexpected_canonical_row";
  canonicalTable: string;
  canonicalId: string;
  sourceTable?: string;
  sourceId?: string;
  detail?: Record<string, unknown>;
}

export interface CanonicalMigratedRow {
  canonicalTable: string;
  id: string;
  sourceTable: string | null;
  sourceId: string | null;
  sourceDigest: string | null;
  /** The same fields the transform planned, as the canonical row holds them now. */
  values: Record<string, unknown>;
}

/**
 * Compare what the legacy source says NOW with what the run wrote. Three
 * things can be wrong, and each is reported, never repaired: a planned row
 * the canonical plane does not have, a canonical row whose migrated fields
 * no longer match the transform of its source row, and a source row that
 * changed after the run read it (a legacy write after migration — drift).
 */
export function compareParity(plan: BackfillPlan, canonical: readonly CanonicalMigratedRow[], sourceLearners: readonly string[] = []) {
  const findings: ParityFinding[] = [];
  const have = new Map(canonical.map((row) => [`${row.canonicalTable}|${row.id}`, row]));
  const expected = new Set<string>();
  const perLearner = new Map<string, { learnerId: string; expectedRows: number; canonicalRows: number; driftCount: number }>();
  for (const learnerId of [...sourceLearners, ...plan.plans.map((p) => p.learnerId)]) {
    perLearner.set(learnerId, { learnerId, expectedRows: 0, canonicalRows: 0, driftCount: 0 });
  }
  for (const row of canonical) {
    const owner = perLearner.get(String(row.values.learnerId));
    if (owner) owner.canonicalRows++;
  }
  const check = (learnerId: string, canonicalTable: string, id: string, values: Record<string, unknown>, prov: Provenance) => {
    const summary = perLearner.get(learnerId)!;
    summary.expectedRows++;
    const key = `${canonicalTable}|${id}`;
    expected.add(key);
    const row = have.get(key);
    const ref = { canonicalTable, canonicalId: id, sourceTable: prov.sourceTable, sourceId: prov.sourceId };
    if (!row) {
      findings.push({ kind: "missing_in_canonical", ...ref });
    } else if (row.sourceDigest !== prov.sourceDigest) {
      findings.push({ kind: "source_changed_since_apply", ...ref });
    } else {
      const differing = Object.keys(values).filter((field) => stableStringify(values[field] ?? null) !== stableStringify(row.values[field] ?? null));
      if (row.sourceId !== prov.sourceId) differing.push("sourceId");
      if (row.sourceTable !== prov.sourceTable) differing.push("sourceTable");
      if (!differing.length) return;
      findings.push({ kind: "content_differs", ...ref, detail: { fields: differing.sort() } });
    }
    summary.driftCount++;
    const other = row && row.values.learnerId !== learnerId ? perLearner.get(String(row.values.learnerId)) : undefined;
    if (other) other.driftCount++;
  };
  for (const p of plan.plans) {
    if (!p.attachedToExistingPlan) check(p.learnerId, "sped_iep_plans", p.planId, { ...p.scope, ...p.planValues }, p.planProvenance);
    check(p.learnerId, "sped_iep_versions", p.versionId, {
      ...p.scope, planId: p.planId, planLearnerId: p.learnerId, planTenantId: p.scope.tenantId,
      planDistrictId: p.scope.districtId, planSchoolId: p.scope.schoolId,
    }, p.versionProvenance);
    for (const row of p.rows) {
      check(p.learnerId, row.canonicalTable, row.id, { ...p.scope, planId: p.planId, versionId: p.versionId, ...row.values }, row.provenance);
    }
  }
  for (const row of canonical) {
    if (expected.has(`${row.canonicalTable}|${row.id}`)) continue;
    findings.push({ kind: "unexpected_canonical_row", canonicalTable: row.canonicalTable, canonicalId: row.id, sourceTable: row.sourceTable ?? undefined, sourceId: row.sourceId ?? undefined });
    const owner = perLearner.get(String(row.values.learnerId));
    if (owner) owner.driftCount++;
  }
  return { findings, compared: expected.size, learners: [...perLearner.values()].sort((a, b) => a.learnerId.localeCompare(b.learnerId)) };
}
