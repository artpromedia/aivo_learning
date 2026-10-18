/**
 * F1 — correction incident store, state machine and dry-run impact scan
 * (docs/product-success/feature-contracts.md#f1).
 *
 * Everything here is append/transition only on the incident tables; the
 * evidence tables it READS (`mastery_observation_intake`,
 * `mastery_observations`, `lesson_sessions`, `gradebook_entries`,
 * `main_brain_findings`, `profile_recommendations_v2`, `notification_tasks`)
 * are never written by this module.
 */
import { and, asc, eq, gt, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import {
  LEARNING_CORRECTION_TRANSITIONS,
  contentServingQuarantines,
  evidenceAdjudications,
  gradebookEntries,
  learningCorrectionImpactRecords,
  learningCorrectionImpactReports,
  learningCorrectionIncidents,
  lessonSessions,
  mainBrainFindings,
  masteryObservationAdjudications,
  masteryObservationIntake,
  masteryObservations,
  notificationTasks,
  profileRecommendationsV2,
  type LearningCorrectionIncidentKind,
  type LearningCorrectionIncidentStatus,
} from "@aivo/db";

export class CorrectionConflict extends Error {
  constructor(
    public readonly code:
      | "STALE_VERSION"
      | "ILLEGAL_TRANSITION"
      | "INCIDENT_NOT_FOUND"
      | "INCIDENT_CLOSED"
      | "AUTHORITATIVE_REFS_REQUIRED"
      | "JOBS_INCOMPLETE"
      | "REVIEW_PENDING"
      | "IMPACT_REQUIRED",
    message: string,
    public readonly httpStatus = 409,
  ) {
    super(message);
  }
}

export type IncidentRow = typeof learningCorrectionIncidents.$inferSelect;

export interface AffectedRef {
  contentVersion?: string;
  generatedScriptId?: string;
  templateId?: string;
  itemIds?: string[];
  rubricVersion?: string;
  scorerVersion?: string;
  subject?: string;
  skillIds?: string[];
}

export const CONTENT_VERSION_RE = /^cv1:[0-9a-f]{64}$/;

export function validateAffectedRef(kind: LearningCorrectionIncidentKind, ref: unknown): string | null {
  if (!ref || typeof ref !== "object") return "affectedRef must be an object";
  const r = ref as AffectedRef;
  switch (kind) {
    case "content_version":
      if (!r.contentVersion || !CONTENT_VERSION_RE.test(r.contentVersion))
        return "affectedRef.contentVersion must be a cv1:<sha256> digest";
      break;
    case "generated_script":
      if (!r.generatedScriptId) return "affectedRef.generatedScriptId required";
      break;
    case "rubric_version":
      if (!r.rubricVersion) return "affectedRef.rubricVersion required";
      break;
    case "scorer_version":
      if (!r.scorerVersion) return "affectedRef.scorerVersion required";
      break;
    default:
      return "unknown incident kind";
  }
  if (r.itemIds !== undefined && (!Array.isArray(r.itemIds) || r.itemIds.some((i) => typeof i !== "string" || !i)))
    return "affectedRef.itemIds must be string[]";
  return null;
}

export async function getIncident(db: any, id: string): Promise<IncidentRow | null> {
  const [row] = await db.select().from(learningCorrectionIncidents).where(eq(learningCorrectionIncidents.id, id)).limit(1);
  return row ?? null;
}

export async function findIncidentByKey(db: any, incidentKey: string): Promise<IncidentRow | null> {
  const [row] = await db
    .select()
    .from(learningCorrectionIncidents)
    .where(eq(learningCorrectionIncidents.incidentKey, incidentKey))
    .limit(1);
  return row ?? null;
}

/**
 * Optimistic, server-owned transition. Refuses a stale `expectedVersion`
 * (STALE_VERSION) and any move the state machine does not allow
 * (ILLEGAL_TRANSITION). Returns the updated row.
 */
export async function transitionIncident(
  db: any,
  input: {
    id: string;
    expectedVersion: number;
    to: LearningCorrectionIncidentStatus;
    patch?: Partial<typeof learningCorrectionIncidents.$inferInsert>;
  },
): Promise<IncidentRow> {
  const current = await getIncident(db, input.id);
  if (!current) throw new CorrectionConflict("INCIDENT_NOT_FOUND", "incident not found", 404);
  if (current.version !== input.expectedVersion) {
    throw new CorrectionConflict("STALE_VERSION", `expected version ${input.expectedVersion}, incident is at ${current.version}`);
  }
  const allowed = LEARNING_CORRECTION_TRANSITIONS[current.status as LearningCorrectionIncidentStatus] ?? [];
  if (!allowed.includes(input.to)) {
    throw new CorrectionConflict("ILLEGAL_TRANSITION", `${current.status} → ${input.to} is not allowed`);
  }
  const [updated] = await db
    .update(learningCorrectionIncidents)
    .set({ ...(input.patch ?? {}), status: input.to, version: current.version + 1, updatedAt: new Date() })
    .where(and(eq(learningCorrectionIncidents.id, input.id), eq(learningCorrectionIncidents.version, input.expectedVersion)))
    .returning();
  if (!updated) throw new CorrectionConflict("STALE_VERSION", "incident changed concurrently");
  return updated;
}

/* ───────────────────────── impact scan (dry run) ───────────────────────── */

export interface ImpactRecord {
  recordKind: string;
  recordId: string;
  tenantId: string | null;
  learnerId: string | null;
  classification: "known_affected" | "uncertain_lineage" | "already_corrected" | "unaffected";
  lineage: Record<string, unknown>;
}

export interface ImpactScanResult {
  reportId: string;
  runNo: number;
  coverage: "complete" | "partial";
  counts: Record<string, number>;
  scope: Record<string, unknown>;
}

export const DEFAULT_SCAN_CAP = 5_000;

/** Item event id exactly as mastery-svc's intake derives it. */
export function intakeItemEventId(observationId: string, itemId: string, capturedAt: string): string {
  return `${observationId}:item:${itemId}:${capturedAt}`;
}

/**
 * Dry-run impact scan. Finds direct evidence and downstream projections
 * for the incident's affected reference inside its serving window, and
 * classifies each record. Bounded by `scanCap`: when the cap is reached the
 * report is `partial` and says which source was cut.
 */
export async function runImpactScan(
  db: any,
  incident: IncidentRow,
  options: { scanCap?: number; now?: Date } = {},
): Promise<ImpactScanResult> {
  const scanCap = options.scanCap ?? DEFAULT_SCAN_CAP;
  const ref = incident.affectedRef as AffectedRef;
  const windowStart = incident.servingWindowStart;
  const windowEnd = incident.servingWindowEnd ?? (options.now ?? new Date());
  const tenantFilter = incident.tenantId;

  const records = new Map<string, ImpactRecord>();
  const scope: Record<string, unknown> = {
    kind: incident.kind,
    affectedRef: ref,
    window: { start: windowStart.toISOString(), end: windowEnd.toISOString() },
    tenantId: tenantFilter,
    sources: [] as string[],
    truncated: [] as string[],
  };
  let truncated = false;
  const add = (r: ImpactRecord) => {
    if (records.size >= scanCap) {
      truncated = true;
      return false;
    }
    records.set(`${r.recordKind}:${r.recordId}`, r);
    return true;
  };
  const affectedItemIds = new Set(ref.itemIds ?? []);

  // ── 1. direct evidence: intake batches + item observations ─────────────
  const eventIds = new Set<string>();
  const sessionIds = new Set<string>();
  const learnerIds = new Set<string>();
  const learnerTenant = new Map<string, string | null>();

  const intakeWhere = [
    eq(masteryObservationIntake.status, "accepted"),
    gte(masteryObservationIntake.receivedAt, windowStart),
    lte(masteryObservationIntake.receivedAt, windowEnd),
    ...(tenantFilter ? [eq(masteryObservationIntake.tenantId, tenantFilter)] : []),
  ];
  let intakeRows: Array<typeof masteryObservationIntake.$inferSelect> = [];
  if (incident.kind === "content_version") {
    (scope.sources as string[]).push("mastery_observation_intake.content_version");
    intakeRows = await db
      .select()
      .from(masteryObservationIntake)
      .where(and(...intakeWhere, eq(masteryObservationIntake.contentVersion, ref.contentVersion!)))
      .orderBy(asc(masteryObservationIntake.receivedAt))
      .limit(scanCap + 1);
  } else if (incident.kind === "generated_script" || incident.kind === "rubric_version") {
    (scope.sources as string[]).push(`lesson_sessions.${incident.kind}`);
    const sessionRows: Array<{ id: string; learnerId: string; tenantId: string }> = await db
      .select({ id: lessonSessions.id, learnerId: lessonSessions.learnerId, tenantId: lessonSessions.tenantId })
      .from(lessonSessions)
      .where(
        and(
          gte(lessonSessions.startedAt, windowStart),
          lte(lessonSessions.startedAt, windowEnd),
          ...(tenantFilter ? [eq(lessonSessions.tenantId, tenantFilter)] : []),
          incident.kind === "generated_script"
            ? eq(lessonSessions.generatedScriptId, ref.generatedScriptId!)
            : eq(sql`${lessonSessions.sessionData}->'stagePlan'->'grading'->>'rubricVersion'`, ref.rubricVersion!),
        ),
      )
      .limit(scanCap + 1);
    for (const s of sessionRows) {
      sessionIds.add(s.id);
      learnerIds.add(s.learnerId);
      learnerTenant.set(s.learnerId, s.tenantId);
      add({
        recordKind: "lesson_session",
        recordId: s.id,
        tenantId: s.tenantId,
        learnerId: s.learnerId,
        classification: "known_affected",
        lineage: { via: incident.kind, ref: ref.generatedScriptId ?? ref.rubricVersion },
      });
    }
    if (sessionIds.size > 0) {
      intakeRows = await db
        .select()
        .from(masteryObservationIntake)
        .where(and(eq(masteryObservationIntake.status, "accepted"), inArray(masteryObservationIntake.sessionId, [...sessionIds])))
        .limit(scanCap + 1);
    }
  }

  for (const row of intakeRows) {
    learnerIds.add(row.learnerId);
    learnerTenant.set(row.learnerId, row.tenantId);
    if (row.sessionId) sessionIds.add(row.sessionId);
    const payload = (row.payload ?? {}) as { observations?: Array<{ itemId?: string; capturedAt?: string }> };
    const items = Array.isArray(payload.observations) ? payload.observations : [];
    const affectedItems = items.filter(
      (o) => o?.itemId && o?.capturedAt && (affectedItemIds.size === 0 || affectedItemIds.has(o.itemId)),
    );
    if (affectedItems.length === 0) {
      add({
        recordKind: "intake_batch",
        recordId: row.observationId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        classification: "unaffected",
        lineage: { via: "content_version", note: "batch carries none of the affected items" },
      });
      continue;
    }
    add({
      recordKind: "intake_batch",
      recordId: row.observationId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      classification: "known_affected",
      lineage: { via: incident.kind, contentVersion: row.contentVersion, itemIds: affectedItems.map((o) => o.itemId) },
    });
    for (const o of affectedItems) eventIds.add(intakeItemEventId(row.observationId, o.itemId!, o.capturedAt!));
  }

  if (incident.kind === "scorer_version") {
    (scope.sources as string[]).push("mastery_observations.model_version");
    const obsRows: Array<{ eventId: string | null; learnerId: string; tenantId: string | null }> = await db
      .select({ eventId: masteryObservations.eventId, learnerId: masteryObservations.learnerId, tenantId: masteryObservations.tenantId })
      .from(masteryObservations)
      .where(
        and(
          eq(masteryObservations.modelVersion, ref.scorerVersion!),
          gte(masteryObservations.createdAt, windowStart),
          lte(masteryObservations.createdAt, windowEnd),
          ...(tenantFilter ? [eq(masteryObservations.tenantId, tenantFilter)] : []),
        ),
      )
      .limit(scanCap + 1);
    for (const o of obsRows) {
      learnerIds.add(o.learnerId);
      learnerTenant.set(o.learnerId, o.tenantId);
      if (o.eventId) eventIds.add(o.eventId);
      else
        add({
          recordKind: "mastery_observation",
          recordId: `no-event-id:${o.learnerId}`,
          tenantId: o.tenantId,
          learnerId: o.learnerId,
          classification: "uncertain_lineage",
          lineage: { via: "scorer_version", note: "observation carries no event id; cannot be adjudicated by reference" },
        });
    }
  }

  // ── 2. item observations: present (known) vs missing (uncertain), already corrected ──
  if (eventIds.size > 0) {
    const ids = [...eventIds];
    const present: Array<{ eventId: string | null; learnerId: string; tenantId: string | null; skillId: string }> = [];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const rows = await db
        .select({
          eventId: masteryObservations.eventId,
          learnerId: masteryObservations.learnerId,
          tenantId: masteryObservations.tenantId,
          skillId: masteryObservations.skillId,
        })
        .from(masteryObservations)
        .where(inArray(masteryObservations.eventId, chunk));
      present.push(...rows);
    }
    const corrected = new Set<string>();
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const rows: Array<{ eventId: string }> = await db
        .select({ eventId: masteryObservationAdjudications.eventId })
        .from(masteryObservationAdjudications)
        .where(inArray(masteryObservationAdjudications.eventId, chunk));
      for (const r of rows) corrected.add(r.eventId);
    }
    const presentIds = new Set(present.map((p) => p.eventId!));
    for (const p of present) {
      learnerIds.add(p.learnerId);
      if (!learnerTenant.has(p.learnerId)) learnerTenant.set(p.learnerId, p.tenantId);
      add({
        recordKind: "mastery_observation",
        recordId: p.eventId!,
        tenantId: p.tenantId,
        learnerId: p.learnerId,
        classification: corrected.has(p.eventId!) ? "already_corrected" : "known_affected",
        lineage: { skillId: p.skillId, via: incident.kind },
      });
    }
    for (const id of ids) {
      if (presentIds.has(id)) continue;
      add({
        recordKind: "mastery_observation",
        recordId: id,
        tenantId: null,
        learnerId: null,
        classification: "uncertain_lineage",
        lineage: { via: incident.kind, note: "intake batch names the item but the owner holds no observation under this event id" },
      });
    }
  }

  // ── 3. legacy sessions in the window without an accepted intake row ────
  if (incident.kind === "content_version" && ref.subject) {
    (scope.sources as string[]).push("lesson_sessions.legacy_without_intake");
    const legacy: Array<{ id: string; learnerId: string; tenantId: string }> = await db
      .select({ id: lessonSessions.id, learnerId: lessonSessions.learnerId, tenantId: lessonSessions.tenantId })
      .from(lessonSessions)
      .where(
        and(
          gte(lessonSessions.startedAt, windowStart),
          lte(lessonSessions.startedAt, windowEnd),
          eq(lessonSessions.subject, ref.subject),
          eq(lessonSessions.status, "COMPLETED"),
          ...(tenantFilter ? [eq(lessonSessions.tenantId, tenantFilter)] : []),
          isNull(sql`${lessonSessions.sessionData}->'completionObservation'`),
        ),
      )
      .limit(scanCap + 1);
    for (const s of legacy) {
      if (sessionIds.has(s.id)) continue;
      add({
        recordKind: "lesson_session",
        recordId: s.id,
        tenantId: s.tenantId,
        learnerId: s.learnerId,
        classification: "uncertain_lineage",
        lineage: { via: "legacy_completion", note: "count-only completion carries no content version; cannot prove which beats were served" },
      });
    }
  }

  // ── 4. unaffected: other versions in the window for the same subject (count only) ──
  let unaffectedCount = 0;
  if (incident.kind === "content_version") {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(masteryObservationIntake)
      .where(and(...intakeWhere, ne(masteryObservationIntake.contentVersion, ref.contentVersion!)));
    unaffectedCount = Number(row?.n ?? 0);
  }

  // ── 5. downstream projections for affected learners ────────────────────
  const affectedLearners = [...learnerIds];
  if (affectedLearners.length > 0) {
    (scope.sources as string[]).push("gradebook_entries", "main_brain_findings", "profile_recommendations_v2", "notification_tasks");
    for (let i = 0; i < affectedLearners.length; i += 200) {
      const chunk = affectedLearners.slice(i, i + 200);
      const gb: Array<{ id: string; learnerId: string; tenantId: string }> = await db
        .select({ id: gradebookEntries.id, learnerId: gradebookEntries.learnerId, tenantId: gradebookEntries.tenantId })
        .from(gradebookEntries)
        .where(
          and(
            inArray(gradebookEntries.learnerId, chunk),
            ...(ref.subject ? [eq(gradebookEntries.subject, ref.subject)] : []),
          ),
        );
      for (const g of gb)
        add({ recordKind: "gradebook_entry", recordId: g.id, tenantId: g.tenantId, learnerId: g.learnerId, classification: "known_affected", lineage: { via: "projection_of_affected_learner" } });
    }
    if (eventIds.size > 0) {
      const ids = [...eventIds];
      const findings: Array<{ id: string; learnerId: string; tenantId: string }> = await db
        .select({ id: mainBrainFindings.id, learnerId: mainBrainFindings.learnerId, tenantId: mainBrainFindings.tenantId })
        .from(mainBrainFindings)
        .where(
          and(
            inArray(mainBrainFindings.learnerId, affectedLearners.slice(0, 1000)),
            eq(mainBrainFindings.status, "open"),
            sql`${mainBrainFindings.evidenceIds} ?| ${sql.raw(`ARRAY[${ids.slice(0, 1000).map((v) => `'${v.replace(/'/g, "''")}'`).join(",")}]::text[]`)}`,
          ),
        );
      const findingIds: string[] = [];
      for (const f of findings) {
        findingIds.push(f.id);
        add({ recordKind: "finding", recordId: f.id, tenantId: f.tenantId, learnerId: f.learnerId, classification: "known_affected", lineage: { via: "cites_affected_evidence" } });
      }
      if (findingIds.length > 0) {
        const recs: Array<{ id: string; learnerId: string; tenantId: string }> = await db
          .select({ id: profileRecommendationsV2.id, learnerId: profileRecommendationsV2.learnerId, tenantId: profileRecommendationsV2.tenantId })
          .from(profileRecommendationsV2)
          .where(inArray(profileRecommendationsV2.findingId, findingIds));
        for (const r of recs)
          add({ recordKind: "recommendation", recordId: r.id, tenantId: r.tenantId, learnerId: r.learnerId, classification: "known_affected", lineage: { via: "derived_from_affected_finding" } });
        const tasks: Array<{ id: string; learnerId: string | null; tenantId: string }> = await db
          .select({ id: notificationTasks.id, learnerId: notificationTasks.learnerId, tenantId: notificationTasks.tenantId })
          .from(notificationTasks)
          .where(and(inArray(notificationTasks.findingId, findingIds), inArray(notificationTasks.status, ["pending", "delivered", "read"])));
        for (const t of tasks)
          add({ recordKind: "notification_task", recordId: t.id, tenantId: t.tenantId, learnerId: t.learnerId, classification: "known_affected", lineage: { via: "notifies_affected_finding" } });
      }
    }
  }

  if (truncated || intakeRows.length > scanCap) (scope.truncated as string[]).push("record_cap");

  // ── persist report + records ───────────────────────────────────────────
  const counts: Record<string, number> = {
    knownAffected: 0,
    uncertainLineage: 0,
    alreadyCorrected: 0,
    unaffected: unaffectedCount,
    learners: learnerIds.size,
    tenants: new Set([...learnerTenant.values()].filter(Boolean)).size,
  };
  for (const r of records.values()) {
    if (r.classification === "known_affected") counts.knownAffected += 1;
    else if (r.classification === "uncertain_lineage") counts.uncertainLineage += 1;
    else if (r.classification === "already_corrected") counts.alreadyCorrected += 1;
    else counts.unaffected += 1;
  }
  const coverage = truncated || intakeRows.length > scanCap ? "partial" : "complete";

  return db.transaction(async (tx: any) => {
    const [{ maxRun }] = await tx
      .select({ maxRun: sql<number>`coalesce(max(${learningCorrectionImpactReports.runNo}), 0)::int` })
      .from(learningCorrectionImpactReports)
      .where(eq(learningCorrectionImpactReports.incidentId, incident.id));
    const runNo = Number(maxRun ?? 0) + 1;
    const [report] = await tx
      .insert(learningCorrectionImpactReports)
      .values({ incidentId: incident.id, runNo, coverage, scanCap, counts, scope })
      .returning();
    const rows = [...records.values()].map((r) => ({
      incidentId: incident.id,
      reportId: report.id,
      recordKind: r.recordKind,
      recordId: r.recordId,
      tenantId: r.tenantId,
      learnerId: r.learnerId,
      classification: r.classification,
      lineage: r.lineage,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      await tx.insert(learningCorrectionImpactRecords).values(rows.slice(i, i + 500)).onConflictDoNothing();
    }
    return { reportId: report.id, runNo, coverage, counts, scope } as ImpactScanResult;
  });
}

/** Latest impact report for an incident (or null). */
export async function latestImpactReport(db: any, incidentId: string) {
  const [row] = await db
    .select()
    .from(learningCorrectionImpactReports)
    .where(eq(learningCorrectionImpactReports.incidentId, incidentId))
    .orderBy(sql`${learningCorrectionImpactReports.runNo} desc`)
    .limit(1);
  return row ?? null;
}

/* ───────────────────────── quarantine fan-out ──────────────────────────── */

export async function applyQuarantine(
  db: any,
  incident: IncidentRow,
  input: { createdBy: string; reason: string; replacementRef?: Record<string, unknown> | null; savedWorkPolicy?: string },
): Promise<Array<typeof contentServingQuarantines.$inferSelect>> {
  const ref = incident.affectedRef as AffectedRef;
  const scopes: Array<[string, string]> = [];
  if (ref.contentVersion) scopes.push(["content_version", ref.contentVersion]);
  if (ref.generatedScriptId) scopes.push(["generated_script", ref.generatedScriptId]);
  if (ref.templateId) scopes.push(["template", ref.templateId]);
  if (ref.rubricVersion) scopes.push(["rubric_version", ref.rubricVersion]);
  if (ref.scorerVersion) scopes.push(["scorer_version", ref.scorerVersion]);
  const created: Array<typeof contentServingQuarantines.$inferSelect> = [];
  for (const [scopeKind, scopeValue] of scopes) {
    const [row] = await db
      .insert(contentServingQuarantines)
      .values({
        incidentId: incident.id,
        scopeKind,
        scopeValue,
        status: "active",
        replacementRef: input.replacementRef ?? null,
        savedWorkPolicy: input.savedWorkPolicy ?? "keep_saved_work",
        reason: input.reason,
        createdBy: input.createdBy,
      })
      .onConflictDoNothing()
      .returning();
    if (row) created.push(row);
  }
  return created;
}

export async function liftQuarantines(db: any, incidentId: string, liftedBy: string): Promise<number> {
  const rows = await db
    .update(contentServingQuarantines)
    .set({ status: "lifted", liftedBy, liftedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(contentServingQuarantines.incidentId, incidentId), eq(contentServingQuarantines.status, "active")))
    .returning({ id: contentServingQuarantines.id });
  return rows.length;
}

/* ───────────────────────── adjudications ───────────────────────────────── */

export interface AdjudicationInput {
  learnerId: string;
  tenantId?: string | null;
  evidenceKind: "mastery_observation" | "intake_batch" | "lesson_session_item";
  evidenceRef: string;
  adjudication: "retract" | "correct" | "annotate" | "uphold";
  original?: Record<string, unknown>;
  corrected?: { correct: boolean | null } | null;
  reason: string;
}

export async function recordAdjudications(
  db: any,
  incident: IncidentRow,
  actor: { actorId: string; actorRole: string; authority: string },
  inputs: AdjudicationInput[],
): Promise<{ recorded: number; duplicates: number }> {
  const ref = incident.affectedRef as AffectedRef;
  let recorded = 0;
  let duplicates = 0;
  for (const a of inputs) {
    const [row] = await db
      .insert(evidenceAdjudications)
      .values({
        incidentId: incident.id,
        tenantId: a.tenantId ?? incident.tenantId ?? null,
        learnerId: a.learnerId,
        evidenceKind: a.evidenceKind,
        evidenceRef: a.evidenceRef,
        adjudication: a.adjudication,
        original: a.original ?? {},
        corrected: a.corrected ?? null,
        reason: a.reason,
        actorId: actor.actorId,
        actorRole: actor.actorRole,
        authority: actor.authority,
        contentVersion: ref.contentVersion ?? null,
        rubricVersion: ref.rubricVersion ?? null,
        scorerVersion: ref.scorerVersion ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: evidenceAdjudications.id });
    if (row) recorded += 1;
    else duplicates += 1;
  }
  return { recorded, duplicates };
}

/** Learner ids with undelivered retract/correct adjudications after a cursor. */
export async function pendingAdjudicationLearners(
  db: any,
  incidentId: string,
  afterLearnerId: string | null,
  limit: number,
): Promise<string[]> {
  const rows: Array<{ learnerId: string }> = await db
    .selectDistinct({ learnerId: evidenceAdjudications.learnerId })
    .from(evidenceAdjudications)
    .where(
      and(
        eq(evidenceAdjudications.incidentId, incidentId),
        inArray(evidenceAdjudications.adjudication, ["retract", "correct"]),
        eq(evidenceAdjudications.evidenceKind, "mastery_observation"),
        ...(afterLearnerId ? [gt(evidenceAdjudications.learnerId, afterLearnerId)] : []),
      ),
    )
    .orderBy(asc(evidenceAdjudications.learnerId))
    .limit(limit);
  return rows.map((r) => r.learnerId);
}
