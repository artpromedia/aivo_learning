/**
 * Admin lifecycle analytics (ADR 0010, Phase 14). Aggregate, learner-safe
 * metrics for the oversight surfaces — counts by lifecycle state, readiness,
 * generation health, review/approval/signature completion, recommendation
 * pipeline, overdue reviews, and workflow durations. Tenant-scoped for
 * district/school admins; cross-tenant reads are structurally impossible here
 * because every query keys on the actor's own tenantId.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { IEP_LIFECYCLE_STATES } from "./lifecycle";

export interface IepLifecycleAnalytics {
  countsByLifecycleState: Record<string, number>;
  readiness: { learnersTracked: number; ready: number; blocked: number; avgReadinessPct: number };
  generation: { queued: number; running: number; succeeded: number; failed: number; deadLetter: number; avgLatencyMs: number };
  review: { inTeamReview: number; changesRequested: number; approvalPending: number; signaturePending: number; approved: number };
  signatures: { validSignatures: number; voidedSignatures: number; awaitingSigners: number };
  recommendations: Record<string, number> & { byMateriality?: never };
  recommendationsByMateriality: Record<string, number>;
  reviews: { overdue: number; dueIn30Days: number };
  workflow: { avgDaysEvidenceToDraft: number | null; avgDaysDraftToActive: number | null };
  notifications: { pending: number; delivered: number; failed: number };
  tasks: { open: number; completed: number };
  sagas: { completed: number; awaiting: number; failed: number; compensated: number };
}

const MS_DAY = 86_400_000;
const avg = (xs: number[]): number | null => (xs.length === 0 ? null : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10);

export async function getIepLifecycleAnalytics(db: Db, actor: Actor): Promise<IepLifecycleAnalytics> {
  const tenantId = actor.tenantId;
  const [profiles, requirements, generations, signatures, signers, recommendations, notifications, tasks, sagas, transitions] = await Promise.all([
    db.select().from(s.iepProfiles).where(eq(s.iepProfiles.tenantId, tenantId)),
    db.select().from(s.iepEvidenceRequirements).where(eq(s.iepEvidenceRequirements.tenantId, tenantId)),
    db.select().from(s.iepGenerations).where(eq(s.iepGenerations.tenantId, tenantId)),
    db.select().from(s.iepSignatures).where(eq(s.iepSignatures.tenantId, tenantId)),
    db.select().from(s.iepSigners).where(and(eq(s.iepSigners.tenantId, tenantId), eq(s.iepSigners.required, true), eq(s.iepSigners.signed, false))),
    db.select().from(s.iepRecommendations).where(eq(s.iepRecommendations.tenantId, tenantId)),
    db.select().from(s.iepNotificationOutbox).where(eq(s.iepNotificationOutbox.tenantId, tenantId)),
    db.select().from(s.iepTasks).where(eq(s.iepTasks.tenantId, tenantId)),
    db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.tenantId, tenantId)),
    db.select().from(s.iepLifecycleTransitions).where(eq(s.iepLifecycleTransitions.tenantId, tenantId)),
  ]);

  const countsByLifecycleState: Record<string, number> = Object.fromEntries(IEP_LIFECYCLE_STATES.map((st) => [st, 0]));
  for (const p of profiles) countsByLifecycleState[p.lifecycleState] = (countsByLifecycleState[p.lifecycleState] ?? 0) + 1;

  // Readiness: per learner, share of required rows complete/waived.
  const byLearner = new Map<string, { total: number; satisfied: number }>();
  for (const r of requirements) {
    if (!r.required) continue;
    const cur = byLearner.get(r.learnerId) ?? { total: 0, satisfied: 0 };
    cur.total += 1;
    if (r.status === "complete" || r.status === "waived") cur.satisfied += 1;
    byLearner.set(r.learnerId, cur);
  }
  const pcts = [...byLearner.values()].map((v) => (v.total === 0 ? 100 : Math.round((v.satisfied / v.total) * 100)));
  const readiness = {
    learnersTracked: byLearner.size,
    ready: pcts.filter((p) => p === 100).length,
    blocked: pcts.filter((p) => p < 100).length,
    avgReadinessPct: pcts.length === 0 ? 0 : Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length),
  };

  const generation = {
    queued: generations.filter((g) => g.status === "queued").length,
    running: generations.filter((g) => g.status === "running").length,
    succeeded: generations.filter((g) => g.status === "succeeded").length,
    failed: generations.filter((g) => g.status === "failed").length,
    deadLetter: generations.filter((g) => g.status === "dead_letter").length,
    avgLatencyMs: Math.round(avg(generations.filter((g) => g.latencyMs > 0).map((g) => g.latencyMs)) ?? 0),
  };

  const review = {
    inTeamReview: countsByLifecycleState.team_review ?? 0,
    changesRequested: countsByLifecycleState.changes_requested ?? 0,
    approvalPending: countsByLifecycleState.approval_pending ?? 0,
    signaturePending: countsByLifecycleState.signature_pending ?? 0,
    approved: countsByLifecycleState.approved ?? 0,
  };

  const signatureStats = {
    validSignatures: signatures.filter((sig) => sig.validity === "valid").length,
    voidedSignatures: signatures.filter((sig) => sig.validity === "voided").length,
    awaitingSigners: signers.length,
  };

  const recoCounts: Record<string, number> = {};
  const recoMateriality: Record<string, number> = {};
  for (const r of recommendations) {
    recoCounts[r.status] = (recoCounts[r.status] ?? 0) + 1;
    recoMateriality[r.materiality] = (recoMateriality[r.materiality] ?? 0) + 1;
  }

  const now = Date.now();
  const activeProfiles = profiles.filter((p) => p.status === "active");
  const reviews = {
    overdue: activeProfiles.filter((p) => p.reviewDate.getTime() < now).length,
    dueIn30Days: activeProfiles.filter((p) => p.reviewDate.getTime() >= now && p.reviewDate.getTime() <= now + 30 * MS_DAY).length,
  };

  // Workflow durations from the transition log.
  const byProfile = new Map<string, s.IepLifecycleTransitionRow[]>();
  for (const t of transitions) {
    const list = byProfile.get(t.profileId) ?? [];
    list.push(t);
    byProfile.set(t.profileId, list);
  }
  const evidenceToDraft: number[] = [];
  const draftToActive: number[] = [];
  for (const list of byProfile.values()) {
    list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const ready = list.find((t) => t.toState === "ready_for_generation");
    const draft = list.find((t) => t.toState === "draft");
    const active = list.find((t) => t.toState === "active");
    if (ready && draft && draft.createdAt >= ready.createdAt) evidenceToDraft.push((draft.createdAt.getTime() - ready.createdAt.getTime()) / MS_DAY);
    if (draft && active && active.createdAt >= draft.createdAt) draftToActive.push((active.createdAt.getTime() - draft.createdAt.getTime()) / MS_DAY);
  }

  return {
    countsByLifecycleState,
    readiness,
    generation,
    review,
    signatures: signatureStats,
    recommendations: recoCounts,
    recommendationsByMateriality: recoMateriality,
    reviews,
    workflow: { avgDaysEvidenceToDraft: avg(evidenceToDraft), avgDaysDraftToActive: avg(draftToActive) },
    notifications: {
      pending: notifications.filter((n) => n.status === "pending").length,
      delivered: notifications.filter((n) => n.status === "delivered" || n.status === "read").length,
      failed: notifications.filter((n) => n.status === "failed").length,
    },
    tasks: {
      open: tasks.filter((t) => t.status === "open").length,
      completed: tasks.filter((t) => t.status === "completed").length,
    },
    sagas: {
      completed: sagas.filter((x) => x.state === "completed").length,
      awaiting: sagas.filter((x) => x.state === "awaiting_signatures" || x.state === "pending").length,
      failed: sagas.filter((x) => x.state === "failed").length,
      compensated: sagas.filter((x) => x.state === "compensated").length,
    },
  };
}
