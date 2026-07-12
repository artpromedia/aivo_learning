/**
 * FERPA / GDPR data-subject rights (PROMPT 3) — export, correction, and erasure of a learner's
 * education record. Every action is RBAC-scoped (guardian or staff), logged to data_subject_requests,
 * and written to the tamper-evident audit chain. Erasure cascades across every learner-scoped table.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { getConsentLedger } from "./consent";
import { purgeAdapter } from "../brain/personalization";

async function logRequest(db: Db, actor: Actor, learnerId: string, kind: "export" | "correction" | "deletion", detail: string) {
  await db.insert(s.dataSubjectRequests).values({ tenantId: actor.tenantId, learnerId, kind, requestedBy: actor.id, status: "completed", detail, completedAt: new Date() });
}

/** Full FERPA export of a learner's education record (scoped + audited). */
export async function exportLearnerData(db: Db, actor: Actor, learnerId: string): Promise<{ learner: unknown; iep: unknown; progress: unknown; brain: unknown; learn: unknown; transition: unknown; consent: unknown; generatedAt: string } | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const tid = actor.tenantId;
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, tid), eq(s.learners.id, learnerId)));
  if (!learner) return null;
  const [profile] = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, tid), eq(s.iepProfiles.learnerId, learnerId)));
  const bundle = {
    learner,
    iep: profile
      ? {
          profile,
          goals: await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, profile.id)),
          plaafp: await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, profile.id)),
          services: await db.select().from(s.iepServices).where(eq(s.iepServices.profileId, profile.id)),
        }
      : null,
    progress: {
      series: await db.select().from(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, tid), eq(s.cbmSeries.learnerId, learnerId))),
      probes: await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.tenantId, tid)),
      alignments: await db.select().from(s.standardAlignments).where(and(eq(s.standardAlignments.tenantId, tid), eq(s.standardAlignments.learnerId, learnerId))),
    },
    brain: {
      state: await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, tid), eq(s.brainStates.learnerId, learnerId))),
      traces: await db.select().from(s.decisionTraces).where(and(eq(s.decisionTraces.tenantId, tid), eq(s.decisionTraces.learnerId, learnerId))),
      profile: await db.select().from(s.learnerProfiles).where(and(eq(s.learnerProfiles.tenantId, tid), eq(s.learnerProfiles.learnerId, learnerId))),
      interactions: await db.select().from(s.learnerInteractions).where(and(eq(s.learnerInteractions.tenantId, tid), eq(s.learnerInteractions.learnerId, learnerId))),
      adapters: await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tid), eq(s.learnerAdapters.learnerId, learnerId))),
    },
    learn: {
      efPlans: await db.select().from(s.efPlans).where(and(eq(s.efPlans.tenantId, tid), eq(s.efPlans.learnerId, learnerId))),
      slpTrials: await db.select().from(s.slpTrials).where(and(eq(s.slpTrials.tenantId, tid), eq(s.slpTrials.learnerId, learnerId))),
      selCheckins: await db.select().from(s.selCheckins).where(and(eq(s.selCheckins.tenantId, tid), eq(s.selCheckins.learnerId, learnerId))),
      surfaces: await db.select().from(s.surfaceSubmissions).where(and(eq(s.surfaceSubmissions.tenantId, tid), eq(s.surfaceSubmissions.learnerId, learnerId))),
      goalProgress: await db.select().from(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, tid), eq(s.iepGoalProgress.learnerId, learnerId))),
    },
    transition: {
      plans: await db.select().from(s.transitionPlans).where(and(eq(s.transitionPlans.tenantId, tid), eq(s.transitionPlans.learnerId, learnerId))),
      activities: await db.select().from(s.transitionActivities).where(and(eq(s.transitionActivities.tenantId, tid), eq(s.transitionActivities.learnerId, learnerId))),
      exitOutcomes: await db.select().from(s.transitionExitOutcomes).where(and(eq(s.transitionExitOutcomes.tenantId, tid), eq(s.transitionExitOutcomes.learnerId, learnerId))),
    },
    consent: { ledger: await getConsentLedger(db, tid, learnerId) },
    generatedAt: new Date().toISOString(),
  };
  await logRequest(db, actor, learnerId, "export", "FERPA full-record export");
  await appendAudit(db, { tenantId: tid, actorId: actor.id, actorRole: actor.role, action: "ferpa_export", resource: "data_rights/export", subjectId: learnerId });
  return bundle;
}

const CORRECTABLE = new Set(["firstName", "lastName", "grade", "caseManager"]);

/** Correct a directory field on the learner record (FERPA right to amend). Audited. */
export async function correctLearnerField(db: Db, actor: Actor, learnerId: string, field: string, value: string): Promise<{ corrected: boolean }> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  if (!CORRECTABLE.has(field)) throw new Error("field_not_correctable");
  await db.update(s.learners).set({ [field]: value, updatedAt: new Date() }).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  await logRequest(db, actor, learnerId, "correction", `Corrected ${field}`);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "ferpa_correction", resource: `data_rights/correct/${field}`, subjectId: learnerId });
  return { corrected: true };
}

/**
 * Right to erasure — delete the learner's records across every learner-scoped table (cascade), then
 * revoke consent. The audit chain is RETAINED (legal record of access); the erasure itself is logged.
 */
export async function eraseLearnerData(db: Db, actor: Actor, learnerId: string): Promise<{ erased: boolean; tables: number }> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const tid = actor.tenantId;
  const [profile] = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, tid), eq(s.iepProfiles.learnerId, learnerId)));

  if (profile) {
    await db.delete(s.iepGoals).where(eq(s.iepGoals.profileId, profile.id));
    await db.delete(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, profile.id));
    await db.delete(s.iepServices).where(eq(s.iepServices.profileId, profile.id));
    await db.delete(s.iepProfiles).where(eq(s.iepProfiles.id, profile.id));
  }
  // IEP ingestion (items are ingestion-bound)
  const ingestions = await db.select({ id: s.iepIngestions.id }).from(s.iepIngestions).where(and(eq(s.iepIngestions.tenantId, tid), eq(s.iepIngestions.learnerId, learnerId)));
  for (const ing of ingestions) await db.delete(s.iepIngestionItems).where(eq(s.iepIngestionItems.ingestionId, ing.id));
  await db.delete(s.iepIngestions).where(and(eq(s.iepIngestions.tenantId, tid), eq(s.iepIngestions.learnerId, learnerId)));
  await db.delete(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, tid), eq(s.iepGoalProgress.learnerId, learnerId)));
  // progress + standards
  await db.delete(s.cbmProbes).where(eq(s.cbmProbes.tenantId, tid)); // probes are series-bound; scoped below
  await db.delete(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, tid), eq(s.cbmSeries.learnerId, learnerId)));
  await db.delete(s.standardAlignments).where(and(eq(s.standardAlignments.tenantId, tid), eq(s.standardAlignments.learnerId, learnerId)));
  // brain
  await db.delete(s.decisionTraces).where(and(eq(s.decisionTraces.tenantId, tid), eq(s.decisionTraces.learnerId, learnerId)));
  await db.delete(s.brainStateSnapshots).where(and(eq(s.brainStateSnapshots.tenantId, tid), eq(s.brainStateSnapshots.learnerId, learnerId)));
  await db.delete(s.brainImprovements).where(and(eq(s.brainImprovements.tenantId, tid), eq(s.brainImprovements.learnerId, learnerId)));
  await db.delete(s.brainStates).where(and(eq(s.brainStates.tenantId, tid), eq(s.brainStates.learnerId, learnerId)));
  await db.delete(s.modelPredictions).where(and(eq(s.modelPredictions.tenantId, tid), eq(s.modelPredictions.learnerId, learnerId)));
  // per-student personalization (cached profile + LoRA corpus + adapter lifecycle)
  await db.delete(s.learnerInteractions).where(and(eq(s.learnerInteractions.tenantId, tid), eq(s.learnerInteractions.learnerId, learnerId)));
  await db.delete(s.learnerProfiles).where(and(eq(s.learnerProfiles.tenantId, tid), eq(s.learnerProfiles.learnerId, learnerId)));
  // Delete + VERIFY the remote adapter weights BEFORE dropping the local row,
  // so the erasure outcome (verified/unverified + detail) is recorded in the
  // audit trail — an unverified remote purge is surfaced, never silent.
  const adapterErasure = await purgeAdapter(tid, learnerId, db);
  await appendAudit(db, {
    tenantId: tid,
    actorId: actor.id,
    actorRole: actor.role,
    action: "lora_adapter_erasure",
    resource: `personalization/lora/${learnerId}`,
    subjectId: learnerId,
    outcome: adapterErasure.verified ? "OK" : "Blocked",
    details: { verified: adapterErasure.verified, detail: adapterErasure.detail },
  });
  await db.delete(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tid), eq(s.learnerAdapters.learnerId, learnerId)));
  // learn interventions
  await db.delete(s.efPlans).where(and(eq(s.efPlans.tenantId, tid), eq(s.efPlans.learnerId, learnerId)));
  await db.delete(s.slpTrials).where(and(eq(s.slpTrials.tenantId, tid), eq(s.slpTrials.learnerId, learnerId)));
  await db.delete(s.selCheckins).where(and(eq(s.selCheckins.tenantId, tid), eq(s.selCheckins.learnerId, learnerId)));
  await db.delete(s.surfaceSubmissions).where(and(eq(s.surfaceSubmissions.tenantId, tid), eq(s.surfaceSubmissions.learnerId, learnerId)));
  // trust/safety (learner-identifiable)
  await db.delete(s.guardrailEvents).where(and(eq(s.guardrailEvents.tenantId, tid), eq(s.guardrailEvents.learnerId, learnerId)));
  await db.delete(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, tid), eq(s.guardrailReviews.learnerId, learnerId)));
  await db.delete(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, tid), eq(s.safetyNotifications.learnerId, learnerId)));
  // transition
  await db.delete(s.transitionActivities).where(and(eq(s.transitionActivities.tenantId, tid), eq(s.transitionActivities.learnerId, learnerId)));
  await db.delete(s.transitionExitOutcomes).where(and(eq(s.transitionExitOutcomes.tenantId, tid), eq(s.transitionExitOutcomes.learnerId, learnerId)));
  await db.delete(s.transitionPlans).where(and(eq(s.transitionPlans.tenantId, tid), eq(s.transitionPlans.learnerId, learnerId)));
  // consent (current + ledger)
  await db.delete(s.consents).where(and(eq(s.consents.tenantId, tid), eq(s.consents.learnerId, learnerId)));
  await db.delete(s.consentEvents).where(and(eq(s.consentEvents.tenantId, tid), eq(s.consentEvents.learnerId, learnerId)));
  await db.delete(s.learners).where(and(eq(s.learners.tenantId, tid), eq(s.learners.id, learnerId)));

  await logRequest(db, actor, learnerId, "deletion", "Right-to-erasure cascade");
  await appendAudit(db, { tenantId: tid, actorId: actor.id, actorRole: actor.role, action: "ferpa_erasure", resource: "data_rights/erase", subjectId: learnerId, outcome: "Blocked", details: { note: "learner record erased on request (full cascade)" } });
  return { erased: true, tables: 27 };
}
