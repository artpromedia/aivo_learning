/**
 * Assessment-readiness engine (ADR 0010, Phase 3).
 *
 * A configurable policy decides which evidence must exist before the AI may
 * draft an IEP. Requirements are ASSIGNMENT-AWARE: a therapist assessment never
 * blocks a learner with no therapist on the care team, but blocks when the
 * policy demands it and an active assignment exists. The evaluator is
 * IDEMPOTENT — it upserts the per-(learner, evidenceType) checklist and only
 * moves the lifecycle when the computed readiness actually changed. When the
 * required set completes, it freezes an immutable evidence snapshot and emits
 * exactly one durable IEP_EVIDENCE_READY per evidence-set version (identical
 * evidence re-evaluations reuse the snapshot and emit nothing).
 *
 * Triggers (all converge on `evaluateReadiness`):
 *   • assessment completed / revised   (ASSESSMENT_SUBMITTED consumer)
 *   • baseline completed / invalidated (ASSESSMENT_BASELINE_COMPLETED consumer)
 *   • existing IEP ingested            (IEP_INGESTED consumer)
 *   • team member assigned / removed   (roster routes call evaluateReadiness)
 *   • requirement waived               (waiveRequirement below)
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type AivoEvent } from "../../events/types";
import {
  transitionLifecycle,
  SYSTEM_PRINCIPALS,
  type IepLifecycleState,
  isLifecycleState,
} from "./lifecycle";
import { assertLegacyIepWritesAllowed } from "./cutover";
import { persistEvidenceSnapshot, type SnapshotMissing } from "./snapshot";

/* ── evidence taxonomy + policy ────────────────────────────────────────────── */

export const EVIDENCE_TYPES = [
  "learner_baseline",
  "parent_assessment",
  "teacher_assessment",
  "caregiver_assessment",
  "therapist_assessment",
  "specialist_evaluation",
  "classroom_observation",
  "existing_iep",
  "learner_voice",
  "district_form",
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export interface ReadinessRule {
  evidenceType: EvidenceType;
  /** always = required; if_assigned = required only with an active matching assignment; optional = informative. */
  requirement: "always" | "if_assigned" | "optional";
  /** Evidence older than this is STALE and stops satisfying the requirement. */
  staleAfterDays?: number;
  responsibleRole?: string;
}

export interface ReadinessPolicy {
  id: string;
  name: string;
  version: number;
  rules: ReadinessRule[];
}

/** Code-level default applied when the tenant has no active policy row. */
export const DEFAULT_READINESS_POLICY: ReadinessPolicy = {
  id: "default",
  name: "AIVO default readiness policy",
  version: 1,
  rules: [
    { evidenceType: "learner_baseline", requirement: "always", staleAfterDays: 365, responsibleRole: "learner" },
    { evidenceType: "parent_assessment", requirement: "always", staleAfterDays: 365, responsibleRole: "parent" },
    { evidenceType: "teacher_assessment", requirement: "if_assigned", staleAfterDays: 365, responsibleRole: "teacher" },
    { evidenceType: "caregiver_assessment", requirement: "if_assigned", staleAfterDays: 365, responsibleRole: "caregiver" },
    { evidenceType: "therapist_assessment", requirement: "if_assigned", staleAfterDays: 365, responsibleRole: "therapist" },
    { evidenceType: "existing_iep", requirement: "optional", responsibleRole: "case_manager" },
    { evidenceType: "learner_voice", requirement: "optional", responsibleRole: "learner" },
    { evidenceType: "specialist_evaluation", requirement: "optional", responsibleRole: "specialist" },
    { evidenceType: "classroom_observation", requirement: "optional", responsibleRole: "teacher" },
    { evidenceType: "district_form", requirement: "optional", responsibleRole: "school_admin" },
  ],
};

function parseRules(raw: unknown): ReadinessRule[] {
  if (!Array.isArray(raw)) return [];
  const out: ReadinessRule[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const evidenceType = String(o.evidenceType ?? "");
    const requirement = String(o.requirement ?? "optional");
    if (!(EVIDENCE_TYPES as readonly string[]).includes(evidenceType)) continue;
    if (!["always", "if_assigned", "optional"].includes(requirement)) continue;
    out.push({
      evidenceType: evidenceType as EvidenceType,
      requirement: requirement as ReadinessRule["requirement"],
      staleAfterDays: typeof o.staleAfterDays === "number" && o.staleAfterDays > 0 ? o.staleAfterDays : undefined,
      responsibleRole: typeof o.responsibleRole === "string" ? o.responsibleRole : undefined,
    });
  }
  return out;
}

export async function loadReadinessPolicy(db: Db, tenantId: string): Promise<ReadinessPolicy> {
  const [row] = await db
    .select()
    .from(s.iepReadinessPolicies)
    .where(and(eq(s.iepReadinessPolicies.tenantId, tenantId), eq(s.iepReadinessPolicies.active, true)))
    .orderBy(desc(s.iepReadinessPolicies.policyVersion));
  if (!row) return DEFAULT_READINESS_POLICY;
  const rules = parseRules(row.rules);
  return {
    id: row.id,
    name: row.name,
    version: row.policyVersion,
    rules: rules.length > 0 ? rules : DEFAULT_READINESS_POLICY.rules,
  };
}

/* ── assignment resolution (relationship-scoped, never role-name-only) ─────── */

export interface TeamAssignments {
  parentIds: string[];
  caregiverIds: string[];
  teacherIds: string[];
  therapistIds: string[];
}

/**
 * Resolve the learner's ACTIVE care-team assignments from real relationships:
 * guardianship (people.role splits parent vs caregiver), ACCEPTED teacher
 * links, and the therapist caseload (service lines + session notes).
 */
export async function resolveAssignments(db: Db, tenantId: string, learnerId: string): Promise<TeamAssignments> {
  const [learner] = await db
    .select()
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  const guardianIds = learner?.guardianIds ?? [];

  const guardians = guardianIds.length
    ? await db.select().from(s.people).where(eq(s.people.tenantId, tenantId))
    : [];
  const guardianById = new Map(guardians.map((p) => [p.id, p]));
  const parentIds: string[] = [];
  const caregiverIds: string[] = [];
  for (const gid of guardianIds) {
    const person = guardianById.get(gid);
    // Unknown guardian rows default to parent (the stricter interpretation for consent).
    if (person?.role === "caregiver") caregiverIds.push(gid);
    else parentIds.push(gid);
  }

  const teacherLinks = await db
    .select()
    .from(s.learnerTeachers)
    .where(
      and(
        eq(s.learnerTeachers.tenantId, tenantId),
        eq(s.learnerTeachers.learnerId, learnerId),
        eq(s.learnerTeachers.status, "ACCEPTED"),
      ),
    );
  const teacherIds = [...new Set(teacherLinks.map((l) => l.teacherId))];

  const therapistIds = new Set<string>();
  const serviceRows = await db
    .select({ providerId: s.iepServices.providerId })
    .from(s.iepServices)
    .innerJoin(s.iepProfiles, eq(s.iepServices.profileId, s.iepProfiles.id))
    .where(and(eq(s.iepServices.tenantId, tenantId), eq(s.iepProfiles.learnerId, learnerId)));
  for (const r of serviceRows) if (r.providerId) therapistIds.add(r.providerId);
  const noteRows = await db
    .select({ therapistId: s.therapySessionNotes.therapistId })
    .from(s.therapySessionNotes)
    .where(and(eq(s.therapySessionNotes.tenantId, tenantId), eq(s.therapySessionNotes.learnerId, learnerId)));
  for (const r of noteRows) if (r.therapistId) therapistIds.add(r.therapistId);

  return { parentIds, caregiverIds, teacherIds, therapistIds: [...therapistIds] };
}

/* ── evaluation ────────────────────────────────────────────────────────────── */

export interface RequirementState {
  evidenceType: EvidenceType;
  required: boolean;
  status: "pending" | "in_progress" | "complete" | "stale" | "waived" | "not_applicable";
  responsibleRole: string;
  responsiblePersonId: string;
  sourceKind: string;
  sourceId: string;
  submittedVersion: number | null;
  submittedAt: Date | null;
  expiresAt: Date | null;
  waived: boolean;
  waiverReason: string;
}

export interface ReadinessReport {
  learnerId: string;
  profileId: string;
  lifecycleState: IepLifecycleState;
  policy: { id: string; name: string; version: number };
  requirements: RequirementState[];
  readinessPct: number;
  blocking: EvidenceType[];
  ready: boolean;
  evidenceSnapshotId?: string;
  evidenceSetVersion?: number;
}

const MS_DAY = 86_400_000;

interface EvidenceHit {
  sourceKind: string;
  sourceId: string;
  submittedVersion: number | null;
  submittedAt: Date | null;
  inProgress: boolean;
}

async function findEvidence(
  db: Db,
  tenantId: string,
  learnerId: string,
  type: EvidenceType,
): Promise<EvidenceHit | null> {
  switch (type) {
    case "learner_baseline": {
      const [row] = await db
        .select()
        .from(s.learnerBaselines)
        .where(and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)));
      if (!row) return null;
      if (row.total === 0) return { sourceKind: "learner_baseline", sourceId: row.id, submittedVersion: null, submittedAt: null, inProgress: true };
      return { sourceKind: "learner_baseline", sourceId: row.id, submittedVersion: null, submittedAt: row.completedAt, inProgress: false };
    }
    case "parent_assessment":
    case "caregiver_assessment":
    case "teacher_assessment":
    case "therapist_assessment":
    case "learner_voice": {
      const role =
        type === "learner_voice" ? "learner" : type.replace("_assessment", "");
      const rows = await db
        .select()
        .from(s.learnerAssessments)
        .where(
          and(
            eq(s.learnerAssessments.tenantId, tenantId),
            eq(s.learnerAssessments.learnerId, learnerId),
            eq(s.learnerAssessments.respondentRole, role),
          ),
        );
      const submitted = rows
        .filter((r) => r.submitted)
        .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0));
      if (submitted.length > 0) {
        const latest = submitted[0];
        return {
          sourceKind: "learner_assessment",
          sourceId: latest.id,
          submittedVersion: latest.submissionVersion,
          submittedAt: latest.submittedAt,
          inProgress: false,
        };
      }
      const draft = rows.find((r) => (r.completedSections as unknown[] | null)?.length);
      if (draft) return { sourceKind: "learner_assessment", sourceId: draft.id, submittedVersion: null, submittedAt: null, inProgress: true };
      return null;
    }
    case "existing_iep": {
      const [row] = await db
        .select()
        .from(s.iepIngestions)
        .where(
          and(
            eq(s.iepIngestions.tenantId, tenantId),
            eq(s.iepIngestions.learnerId, learnerId),
            eq(s.iepIngestions.status, "done"),
          ),
        )
        .orderBy(desc(s.iepIngestions.updatedAt));
      if (!row) return null;
      return { sourceKind: "iep_ingestion", sourceId: row.id, submittedVersion: null, submittedAt: row.completedAt, inProgress: false };
    }
    case "specialist_evaluation":
    case "classroom_observation":
    case "district_form":
      // No first-class store yet — satisfiable only via waiver; policy defaults mark these optional.
      return null;
  }
}

/** The learner's workflow profile: ACTIVE first, else the freshest non-archived head. */
async function findWorkflowProfile(db: Db, tenantId: string, learnerId: string): Promise<s.IepProfile | null> {
  const rows = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.learnerId, learnerId)))
    .orderBy(desc(s.iepProfiles.updatedAt));
  return rows.find((r) => r.status === "active") ?? rows.find((r) => r.status !== "archived") ?? null;
}

/** Idempotently ensure a workflow head exists — created in `evidence_collecting`. */
async function ensureWorkflowProfile(db: Db, tenantId: string, learnerId: string): Promise<s.IepProfile> {
  const existing = await findWorkflowProfile(db, tenantId, learnerId);
  if (existing) return existing;
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({
      tenantId,
      learnerId,
      status: "draft",
      lifecycleState: "evidence_collecting",
      reviewDate: new Date(Date.now() + 365 * MS_DAY),
      lastAutoUpdateAt: new Date(),
      lastAutoUpdateSource: "readiness engine — evidence collection opened",
    })
    .returning();
  await db.insert(s.iepLifecycleTransitions).values({
    tenantId,
    learnerId,
    profileId: profile.id,
    fromState: "evidence_collecting",
    toState: "evidence_collecting",
    actorId: SYSTEM_PRINCIPALS.readiness,
    actorRole: "system",
    reason: "workflow opened — evidence collection started",
  });
  return profile;
}

export interface EvaluateOptions {
  /** Event/correlation context recorded on transitions + the READY event. */
  correlationId?: string;
  sourceEvent?: string;
  /** When false, no workflow profile is created for a learner with no IEP activity. */
  createProfile?: boolean;
}

/**
 * The idempotent readiness evaluator. Safe to call repeatedly from any trigger;
 * repeated evaluation of unchanged evidence changes nothing and emits nothing.
 */
export async function evaluateReadiness(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: EvaluateOptions = {},
): Promise<ReadinessReport | null> {
  const policy = await loadReadinessPolicy(db, tenantId);
  let profile = opts.createProfile === false ? await findWorkflowProfile(db, tenantId, learnerId) : await ensureWorkflowProfile(db, tenantId, learnerId);
  if (!profile) return null;

  const assignments = await resolveAssignments(db, tenantId, learnerId);
  const existingReqs = await db
    .select()
    .from(s.iepEvidenceRequirements)
    .where(and(eq(s.iepEvidenceRequirements.tenantId, tenantId), eq(s.iepEvidenceRequirements.learnerId, learnerId)));
  const reqByType = new Map(existingReqs.map((r) => [r.evidenceType, r]));

  const now = Date.now();
  const states: RequirementState[] = [];

  for (const rule of policy.rules) {
    const prior = reqByType.get(rule.evidenceType);
    const assignedIds =
      rule.evidenceType === "parent_assessment" ? assignments.parentIds
      : rule.evidenceType === "caregiver_assessment" ? assignments.caregiverIds
      : rule.evidenceType === "teacher_assessment" ? assignments.teacherIds
      : rule.evidenceType === "therapist_assessment" ? assignments.therapistIds
      : [];
    const hasAssignment = assignedIds.length > 0;

    let required: boolean;
    if (rule.requirement === "always") required = true;
    else if (rule.requirement === "if_assigned") required = hasAssignment;
    else required = false;

    const hit = await findEvidence(db, tenantId, learnerId, rule.evidenceType);
    const waived = prior?.waived ?? false;

    let status: RequirementState["status"];
    let expiresAt: Date | null = null;
    if (hit && !hit.inProgress) {
      if (rule.staleAfterDays && hit.submittedAt) {
        expiresAt = new Date(hit.submittedAt.getTime() + rule.staleAfterDays * MS_DAY);
        status = expiresAt.getTime() < now ? "stale" : "complete";
      } else {
        status = "complete";
      }
    } else if (waived) {
      status = "waived";
    } else if (hit?.inProgress) {
      status = "in_progress";
    } else if (rule.requirement === "if_assigned" && !hasAssignment) {
      status = "not_applicable";
    } else {
      status = "pending";
    }

    states.push({
      evidenceType: rule.evidenceType,
      required,
      status,
      responsibleRole: rule.responsibleRole ?? "",
      responsiblePersonId: assignedIds[0] ?? "",
      sourceKind: hit?.sourceKind ?? "",
      sourceId: hit?.sourceId ?? "",
      submittedVersion: hit?.submittedVersion ?? null,
      submittedAt: hit?.submittedAt ?? null,
      expiresAt,
      waived,
      waiverReason: prior?.waiverReason ?? "",
    });
  }

  // Idempotent upsert of the checklist (unique on tenant+learner+evidenceType).
  for (const st of states) {
    const prior = reqByType.get(st.evidenceType);
    const values = {
      profileId: profile.id,
      evidenceType: st.evidenceType,
      required: st.required,
      responsibleRole: st.responsibleRole,
      responsiblePersonId: st.responsiblePersonId,
      status: st.status,
      sourceKind: st.sourceKind,
      sourceId: st.sourceId,
      submittedVersion: st.submittedVersion,
      submittedAt: st.submittedAt,
      expiresAt: st.expiresAt,
      updatedAt: new Date(),
    };
    if (prior) {
      await db.update(s.iepEvidenceRequirements).set(values).where(eq(s.iepEvidenceRequirements.id, prior.id));
    } else {
      await db.insert(s.iepEvidenceRequirements).values({ tenantId, learnerId, ...values });
    }
  }

  const requiredStates = states.filter((st) => st.required);
  const satisfied = requiredStates.filter((st) => st.status === "complete" || st.status === "waived");
  const blocking = requiredStates
    .filter((st) => st.status !== "complete" && st.status !== "waived")
    .map((st) => st.evidenceType);
  const readinessPct = requiredStates.length === 0 ? 100 : Math.round((satisfied.length / requiredStates.length) * 100);
  const ready = blocking.length === 0 && requiredStates.length > 0;

  let lifecycleState = (isLifecycleState(profile.lifecycleState) ? profile.lifecycleState : "draft") as IepLifecycleState;
  let evidenceSnapshotId: string | undefined;
  let evidenceSetVersion: number | undefined;

  if (ready && lifecycleState === "evidence_collecting") {
    const missing: SnapshotMissing[] = states
      .filter((st) => st.status !== "complete")
      .map((st) => ({
        evidenceType: st.evidenceType,
        status: st.status,
        required: st.required,
        ...(st.waived ? { waiverReason: st.waiverReason } : {}),
      }));
    const { snapshot, created, hash } = await persistEvidenceSnapshot(db, {
      tenantId,
      learnerId,
      profileId: profile.id,
      policy: { id: policy.id, version: policy.version, name: policy.name },
      missingEvidence: missing,
    });
    evidenceSnapshotId = snapshot.id;
    evidenceSetVersion = snapshot.evidenceSetVersion;

    await transitionLifecycle(db, tenantId, profile.id, "ready_for_generation", {
      actorId: SYSTEM_PRINCIPALS.readiness,
      actorRole: "system",
      reason: `required evidence complete (${satisfied.length}/${requiredStates.length})`,
      evidenceSnapshotId: snapshot.id,
      correlationId: opts.correlationId,
      sourceEvent: opts.sourceEvent,
    });
    lifecycleState = "ready_for_generation";

    // Exactly one durable READY event per evidence-set version: a reused
    // (identical-hash) snapshot means the event already went out.
    if (created) {
      await publish(db, {
        type: EVENTS.IEP_EVIDENCE_READY,
        tenantId,
        subjectId: learnerId,
        source: "iep-readiness",
        payload: {
          learnerId,
          profileId: profile.id,
          evidenceSetVersion: snapshot.evidenceSetVersion,
          evidenceSnapshotId: snapshot.id,
          snapshotHash: hash,
          policyId: policy.id,
          policyVersion: policy.version,
          correlationId: opts.correlationId ?? "",
        },
      });
    }
  } else if (!ready && lifecycleState === "ready_for_generation") {
    // Evidence regressed (revision, staleness, new required assignment) before
    // generation picked the learner up — fall back to collection.
    await transitionLifecycle(db, tenantId, profile.id, "evidence_collecting", {
      actorId: SYSTEM_PRINCIPALS.readiness,
      actorRole: "system",
      reason: `readiness regressed — blocking: ${blocking.join(", ")}`,
      correlationId: opts.correlationId,
      sourceEvent: opts.sourceEvent,
    });
    lifecycleState = "evidence_collecting";
  }

  return {
    learnerId,
    profileId: profile.id,
    lifecycleState,
    policy: { id: policy.id, name: policy.name, version: policy.version },
    requirements: states,
    readinessPct,
    blocking,
    ready,
    evidenceSnapshotId,
    evidenceSetVersion,
  };
}

/* ── waivers ───────────────────────────────────────────────────────────────── */

/**
 * Waive a requirement (case manager / admin action, audited). Waivers record
 * who + why, then re-evaluate readiness — which may complete the evidence set.
 */
export async function waiveRequirement(
  db: Db,
  actor: Actor,
  learnerId: string,
  evidenceType: EvidenceType,
  reason: string,
): Promise<ReadinessReport | null> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/activate");
  const trimmed = reason?.trim();
  if (!trimmed) throw new Error("waiver_reason_required");
  const profile = await findWorkflowProfile(db, actor.tenantId, learnerId);
  if (!profile) throw new Error("iep_not_found");

  const [existing] = await db
    .select()
    .from(s.iepEvidenceRequirements)
    .where(
      and(
        eq(s.iepEvidenceRequirements.tenantId, actor.tenantId),
        eq(s.iepEvidenceRequirements.learnerId, learnerId),
        eq(s.iepEvidenceRequirements.evidenceType, evidenceType),
      ),
    );
  const waiver = { waived: true, waiverReason: trimmed, waivedBy: actor.id, waivedAt: new Date(), updatedAt: new Date() };
  if (existing) {
    await db.update(s.iepEvidenceRequirements).set(waiver).where(eq(s.iepEvidenceRequirements.id, existing.id));
  } else {
    await db.insert(s.iepEvidenceRequirements).values({
      tenantId: actor.tenantId,
      learnerId,
      profileId: profile.id,
      evidenceType,
      required: true,
      status: "waived",
      ...waiver,
    });
  }
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "waive_iep_requirement",
    resource: `iep/requirement/${evidenceType}`,
    subjectId: learnerId,
    details: { reason: trimmed },
  });
  return evaluateReadiness(db, actor.tenantId, learnerId, { sourceEvent: "waiver" });
}

/** Revoke a waiver (audited) and re-evaluate. */
export async function revokeWaiver(
  db: Db,
  actor: Actor,
  learnerId: string,
  evidenceType: EvidenceType,
): Promise<ReadinessReport | null> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/activate");
  const [existing] = await db
    .select()
    .from(s.iepEvidenceRequirements)
    .where(
      and(
        eq(s.iepEvidenceRequirements.tenantId, actor.tenantId),
        eq(s.iepEvidenceRequirements.learnerId, learnerId),
        eq(s.iepEvidenceRequirements.evidenceType, evidenceType),
      ),
    );
  if (existing) {
    await db
      .update(s.iepEvidenceRequirements)
      .set({ waived: false, waiverReason: "", waivedBy: "", waivedAt: null, updatedAt: new Date() })
      .where(eq(s.iepEvidenceRequirements.id, existing.id));
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "revoke_iep_requirement_waiver",
      resource: `iep/requirement/${evidenceType}`,
      subjectId: learnerId,
    });
  }
  return evaluateReadiness(db, actor.tenantId, learnerId, { sourceEvent: "waiver_revoked" });
}

/* ── read model ────────────────────────────────────────────────────────────── */

/** The persisted readiness checklist (no side-effects — used by GET surfaces). */
export async function getReadinessReport(db: Db, tenantId: string, learnerId: string): Promise<ReadinessReport | null> {
  return evaluateReadiness(db, tenantId, learnerId, { createProfile: false, sourceEvent: "read" });
}

/* ── event wiring ──────────────────────────────────────────────────────────── */

/**
 * Durable consumers: every completed/revised assessment, finished baseline, and
 * completed ingestion re-evaluates readiness. Idempotent per event id via
 * subscribeDurable; the evaluator itself is idempotent on content.
 */
export function registerReadinessEngine(): void {
  const handler = (sourceEvent: string) => async (db: Db, event: AivoEvent) => {
    const learnerId = event.subjectId || String((event.payload as Record<string, unknown>).learnerId ?? "");
    if (!learnerId) return;
    await evaluateReadiness(db, event.tenantId, learnerId, {
      correlationId: event.id,
      sourceEvent: `${sourceEvent}:${event.id}`,
    });
  };
  subscribeDurable(EVENTS.ASSESSMENT_SUBMITTED, "iep-readiness-on-assessment", handler(EVENTS.ASSESSMENT_SUBMITTED));
  subscribeDurable(EVENTS.ASSESSMENT_BASELINE_COMPLETED, "iep-readiness-on-baseline", handler(EVENTS.ASSESSMENT_BASELINE_COMPLETED));
  subscribeDurable(EVENTS.IEP_INGESTED, "iep-readiness-on-ingestion", handler(EVENTS.IEP_INGESTED));
}
