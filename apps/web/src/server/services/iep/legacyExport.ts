/**
 * Read-only export of one tenant's Living IEP store (migration-plan store #1)
 * as a legacy snapshot — the input `services/iep-svc` migrates from
 * (`POST /api/iep/migration/runs/:id/dry-run | apply | parity` with
 * `source: { kind: "snapshot", snapshot }`).
 *
 * This store lives in the web BFF's own database, which iep-svc cannot read,
 * so the export is the hand-off. It reads; it never writes. Rows are ordered
 * by id, so two exports of an unchanged store are identical — iep-svc refuses
 * to apply a snapshot whose digests differ from the one it dry-ran.
 *
 * The shape mirrors `services/iep-svc/src/domain/migration-backfill.ts`
 * (`LegacyIepSnapshot`); iep-svc validates every snapshot it is handed, so a
 * drift between the two is a refused dry run, not a silent mis-migration.
 *
 * Identity: this store keys tenants and learners by its own text ids. The
 * canonical plane uses the platform's uuids. `platformTenantId` is required;
 * `learnerIdMap` translates learner ids where they differ. A learner the map
 * (or the platform roster) does not know is NOT dropped here — it is exported
 * as it is and iep-svc raises a `missing_reference` conflict for a person to
 * resolve.
 *
 * Names are not exported: a signature carries its role, time, validity and
 * the version hash it was bound to, never the typed name.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";

export const LEGACY_SNAPSHOT_FORMAT = "aivo.iep.legacy-snapshot/v1";
export const WEB_LIVING_IEP_SOURCE = "aivo_web_living_iep";

/** Lifecycle states in which the Living IEP is the learner's in-force document. */
const IN_FORCE_STATES: ReadonlySet<string> = new Set(["active", "amendment_proposed", "amendment_review"]);

interface SourceRef {
  sourceTable: string;
  sourceId: string;
}

export interface LegacyIepRecordExport extends SourceRef {
  learnerId: string;
  lifecycleState: string;
  inForce: boolean;
  reviewDate: string | null;
  reevaluationDue: string | null;
  eligibilityPrimary: string | null;
  eligibilitySecondary: string | null;
  presentLevels: (SourceRef & { area: string; narrative: string | null })[];
  goals: (SourceRef & { statement: string; domain: string | null; baseline: string | null; target: string | null; standard: string | null; progressPercent: number | null; status: string | null })[];
  supports: (SourceRef & { kind: "accommodation" | "modification"; name: string; detail: string | null; enabled: boolean })[];
  assistiveTechnology: (SourceRef & { device: string; purpose: string | null })[];
  services: (SourceRef & { serviceType: string; providerRole: string | null; minutesPerWeek: number | null; frequency: string | null; location: string | null })[];
  progress: (SourceRef & { goalSourceId: string; value: number; origin: string | null; observedAt: string })[];
  signatures: (SourceRef & { role: string | null; signedAt: string; validity: string; versionHash: string })[];
  unmapped: Record<string, unknown>;
}

export interface LegacyIepSnapshotExport {
  format: typeof LEGACY_SNAPSHOT_FORMAT;
  sourceSystem: typeof WEB_LIVING_IEP_SOURCE;
  tenantId: string;
  records: LegacyIepRecordExport[];
  orphans: (SourceRef & { kind: "progress" | "goal" | "child"; missing: string })[];
}

export interface LegacyExportOptions {
  /** The platform (canonical) tenant uuid this web tenant corresponds to. */
  platformTenantId: string;
  /** Web learner id → platform learner uuid, where they differ. */
  learnerIdMap?: Readonly<Record<string, string>>;
}

const orNull = (v: string | null | undefined) => (v && v.trim() ? v : null);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

export async function exportLegacyIepSnapshot(db: Db, tenantId: string, opts: LegacyExportOptions): Promise<LegacyIepSnapshotExport> {
  const profiles = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.tenantId, tenantId)).orderBy(asc(s.iepProfiles.id));
  const profileIds = profiles.map((p) => p.id);
  const byTenant = <T extends { tenantId: unknown }>(table: T) => eq(table.tenantId as never, tenantId as never);

  const [plaafp, goals, supports, services, signatures, progress] = await Promise.all([
    db.select().from(s.iepPlaafp).where(byTenant(s.iepPlaafp)).orderBy(asc(s.iepPlaafp.id)),
    db.select().from(s.iepGoals).where(byTenant(s.iepGoals)).orderBy(asc(s.iepGoals.id)),
    db.select().from(s.iepAccommodations).where(byTenant(s.iepAccommodations)).orderBy(asc(s.iepAccommodations.id)),
    db.select().from(s.iepServices).where(byTenant(s.iepServices)).orderBy(asc(s.iepServices.id)),
    profileIds.length
      ? db.select().from(s.iepSignatures).where(and(byTenant(s.iepSignatures), inArray(s.iepSignatures.profileId, profileIds))).orderBy(asc(s.iepSignatures.id))
      : Promise.resolve([]),
    db.select().from(s.iepGoalProgress).where(byTenant(s.iepGoalProgress)).orderBy(asc(s.iepGoalProgress.id)),
  ]);

  const known = new Set(profileIds);
  const goalProfile = new Map(goals.map((g) => [g.id, g.profileId]));
  const orphans: LegacyIepSnapshotExport["orphans"] = [];
  for (const g of goals) if (!known.has(g.profileId)) orphans.push({ sourceTable: "iep_goals", sourceId: g.id, kind: "goal", missing: `iep_profiles ${g.profileId}` });
  for (const row of [...plaafp.map((r) => ["iep_plaafp", r] as const), ...supports.map((r) => ["iep_accommodations", r] as const), ...services.map((r) => ["iep_services", r] as const)]) {
    if (!known.has(row[1].profileId)) orphans.push({ sourceTable: row[0], sourceId: row[1].id, kind: "child", missing: `iep_profiles ${row[1].profileId}` });
  }
  for (const p of progress) {
    const profileId = goalProfile.get(p.goalId);
    if (!profileId || !known.has(profileId)) orphans.push({ sourceTable: "iep_goal_progress", sourceId: p.id, kind: "progress", missing: `iep_goals ${p.goalId}` });
  }

  const records: LegacyIepRecordExport[] = profiles.map((profile) => {
    const ownGoals = goals.filter((g) => g.profileId === profile.id);
    const ownGoalIds = new Set(ownGoals.map((g) => g.id));
    const unmapped: Record<string, unknown> = {};
    if (profile.schoolYear) unmapped.schoolYear = profile.schoolYear;
    if (profile.signLangs) unmapped.signLangs = profile.signLangs;
    if (profile.reevalDue && !ISO_DATE.test(profile.reevalDue)) unmapped.reevalDue = profile.reevalDue;
    return {
      sourceTable: "iep_profiles",
      sourceId: profile.id,
      learnerId: opts.learnerIdMap?.[profile.learnerId] ?? profile.learnerId,
      lifecycleState: profile.lifecycleState,
      inForce: IN_FORCE_STATES.has(profile.lifecycleState),
      reviewDate: profile.reviewDate ? new Date(profile.reviewDate).toISOString() : null,
      reevaluationDue: ISO_DATE.test(profile.reevalDue) ? profile.reevalDue : null,
      eligibilityPrimary: orNull(profile.eligibilityPrimary),
      eligibilitySecondary: orNull(profile.eligibilitySecondary),
      presentLevels: plaafp.filter((r) => r.profileId === profile.id).map((r) => ({ sourceTable: "iep_plaafp", sourceId: r.id, area: r.area, narrative: orNull(r.text) })),
      goals: ownGoals.map((g) => ({ sourceTable: "iep_goals", sourceId: g.id, statement: g.text, domain: orNull(g.domain), baseline: orNull(g.baseline), target: orNull(g.target), standard: orNull(g.standard), progressPercent: g.pct, status: orNull(g.statusKind) })),
      supports: supports
        .filter((r) => r.profileId === profile.id)
        .map((r) => ({ sourceTable: "iep_accommodations", sourceId: r.id, kind: r.kind === "modification" ? ("modification" as const) : ("accommodation" as const), name: r.name, detail: orNull(r.detail), enabled: r.enabled })),
      assistiveTechnology: [],
      services: services
        .filter((r) => r.profileId === profile.id)
        .map((r) => ({ sourceTable: "iep_services", sourceId: r.id, serviceType: r.name, providerRole: null, minutesPerWeek: r.minutesPerWeek, frequency: orNull(r.freq), location: orNull(r.setting) })),
      progress: progress
        .filter((p) => ownGoalIds.has(p.goalId))
        .map((p) => ({ sourceTable: "iep_goal_progress", sourceId: p.id, goalSourceId: p.goalId, value: p.value, origin: orNull(p.source), observedAt: new Date(p.observedAt).toISOString() })),
      signatures: signatures
        .filter((r) => r.profileId === profile.id)
        .map((r) => ({ sourceTable: "iep_signatures", sourceId: r.id, role: orNull(r.role), signedAt: new Date(r.signedAt).toISOString(), validity: r.validity, versionHash: r.versionHash })),
      unmapped,
    };
  });

  return { format: LEGACY_SNAPSHOT_FORMAT, sourceSystem: WEB_LIVING_IEP_SOURCE, tenantId: opts.platformTenantId, records, orphans };
}
