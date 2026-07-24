/**
 * Atomic learning-profile + IEP apply saga (ADR 0010, Phase 11).
 *
 * Applies an APPROVED recommendation as a versioned amendment: creates the
 * pending amendment version (before-state snapshotted), optionally waits for
 * amendment signatures per policy, applies the versioned IEP patch, applies
 * the learning-profile ops, rebuilds the tutor access plan, invalidates the
 * personalization cache, publishes domain events through the durable event
 * log, marks the recommendation applied, and notifies stakeholders.
 *
 * Every step is journaled on iep_apply_sagas; a crash resumes from the last
 * completed step; a hard failure COMPENSATES — the amendment version is
 * voided, live tables re-projected from the before-state, and the learning
 * profile restored — so the profile is never left updated while the IEP
 * amendment is unapplied (and vice versa).
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { transitionLifecycle, SYSTEM_PRINCIPALS } from "./lifecycle";
import { createVersion, projectVersionToLiveTables, getVersion, type IepVersionContent } from "./versions";
import { applyPatchToContent, applyProfileOps, patchSchema, type Patch, type PatchOp } from "./patches";
import { rebuildAccessPlan } from "./accessPlan";
import { completeTasks, createTask, queueNotifications } from "./notify";
import { bumpIepMetric } from "./metrics";

type SagaState =
  | "pending"
  | "amendment_created"
  | "awaiting_signatures"
  | "iep_applied"
  | "profile_applied"
  | "access_plan_rebuilt"
  | "events_published"
  | "completed"
  | "failed"
  | "compensated";

interface SagaStep {
  step: string;
  at: string;
  detail?: string;
}

async function journal(db: Db, sagaId: string, state: SagaState, step: SagaStep): Promise<void> {
  const [saga] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.id, sagaId));
  const steps = [...((saga?.steps as SagaStep[]) ?? []), step];
  await db
    .update(s.iepApplySagas)
    .set({ state, steps, updatedAt: new Date(), ...(state === "completed" ? { completedAt: new Date() } : {}) })
    .where(eq(s.iepApplySagas.id, sagaId));
}

export interface SagaResult {
  sagaId: string;
  state: SagaState;
  amendmentVersionId?: string;
  error?: string;
}

/**
 * Start (or resume) the apply saga for an approved recommendation. Idempotent:
 * one saga per recommendation (unique constraint); re-entry resumes from the
 * journaled state.
 */
export async function startApplySaga(db: Db, tenantId: string, recommendationId: string, actorId: string): Promise<SagaResult> {
  const [reco] = await db
    .select()
    .from(s.iepRecommendations)
    .where(and(eq(s.iepRecommendations.tenantId, tenantId), eq(s.iepRecommendations.id, recommendationId)));
  if (!reco) return { sagaId: "", state: "failed", error: "recommendation_not_found" };
  if (!["approved", "modified", "applying"].includes(reco.status)) {
    return { sagaId: "", state: "failed", error: `recommendation not approved (status: ${reco.status})` };
  }

  const inserted = await db
    .insert(s.iepApplySagas)
    .values({ tenantId, learnerId: reco.learnerId, recommendationId, state: "pending" })
    .onConflictDoNothing({ target: [s.iepApplySagas.recommendationId] })
    .returning();
  let [saga] = inserted;
  if (!saga) {
    const [existing] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.recommendationId, recommendationId));
    if (!existing) return { sagaId: "", state: "failed", error: "saga row vanished" };
    if (existing.state === "completed" || existing.state === "compensated") {
      return { sagaId: existing.id, state: existing.state as SagaState, amendmentVersionId: existing.amendmentVersionId || undefined };
    }
    saga = existing;
  }

  await db.update(s.iepRecommendations).set({ status: "applying", updatedAt: new Date() }).where(eq(s.iepRecommendations.id, reco.id));
  return runSaga(db, tenantId, saga.id, actorId);
}

async function runSaga(db: Db, tenantId: string, sagaId: string, actorId: string): Promise<SagaResult> {
  const [saga] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.id, sagaId));
  if (!saga) return { sagaId, state: "failed", error: "saga_not_found" };
  const [reco] = await db
    .select()
    .from(s.iepRecommendations)
    .where(and(eq(s.iepRecommendations.tenantId, tenantId), eq(s.iepRecommendations.id, saga.recommendationId)));
  if (!reco) return { sagaId, state: "failed", error: "recommendation_not_found" };

  const [profile] = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, reco.profileId)));
  if (!profile) return { sagaId, state: "failed", error: "profile_not_found" };

  let state = saga.state as SagaState;
  let amendmentVersionId = saga.amendmentVersionId;
  const patch: Patch = patchSchema.parse(reco.patch);
  const requires = (reco.requires ?? {}) as { signature?: boolean; pwn?: boolean };
  const iepOps = patch.filter((op) => op.op !== "profile_cell" && op.op !== "access_plan_directive");

  await db.update(s.iepApplySagas).set({ attempts: saga.attempts + 1, updatedAt: new Date() }).where(eq(s.iepApplySagas.id, sagaId));

  try {
    /* Step 1 — pending amendment version + before-state snapshot. */
    if (state === "pending") {
      // Staleness / optimistic concurrency: the base version must still be current.
      if (reco.baseVersionId && profile.currentVersionId !== reco.baseVersionId) {
        await db.update(s.iepRecommendations).set({ status: "superseded", updatedAt: new Date() }).where(eq(s.iepRecommendations.id, reco.id));
        await journal(db, sagaId, "failed", { step: "staleness_check", at: new Date().toISOString(), detail: "base version superseded" });
        return { sagaId, state: "failed", error: "base_version_superseded" };
      }
      const baseVersion = await getVersion(db, tenantId, profile.currentVersionId);
      if (!baseVersion) throw new Error("current version missing");
      const baseContent = baseVersion.content as unknown as IepVersionContent;

      const [brain] = await db
        .select()
        .from(s.brainStates)
        .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, reco.learnerId)));
      await db
        .update(s.iepApplySagas)
        .set({
          beforeState: {
            baseVersionId: baseVersion.id,
            baseVersionNumber: baseVersion.versionNumber,
            baseContentHash: baseVersion.versionHash,
            brainStateId: brain?.id ?? null,
            brainVersion: brain?.version ?? null,
          },
          updatedAt: new Date(),
        })
        .where(eq(s.iepApplySagas.id, sagaId));

      // Lifecycle: active → amendment_proposed → amendment_review.
      if (profile.lifecycleState === "active") {
        await transitionLifecycle(db, tenantId, profile.id, "amendment_proposed", {
          actorId,
          reason: `applying approved recommendation: ${reco.title.slice(0, 120)}`,
          correlationId: reco.correlationId,
          metadata: { recommendationId: reco.id },
        });
        await transitionLifecycle(db, tenantId, profile.id, "amendment_review", {
          actorId,
          reason: "amendment version being prepared",
          correlationId: reco.correlationId,
        });
      }

      const amendedContent = iepOps.length > 0 ? applyPatchToContent(baseContent, iepOps as Patch) : baseContent;
      const version = await createVersion(db, {
        tenantId,
        profileId: profile.id,
        learnerId: reco.learnerId,
        content: amendedContent,
        source: "amendment",
        createdByKind: "team",
        createdBy: actorId,
        changeSummary: `Amendment from approved recommendation: ${reco.title}`,
        evidenceSnapshotId: "",
        aiMeta: { recommendationId: reco.id, materiality: reco.materiality, recommender: reco.modelVersion },
      });
      amendmentVersionId = version.id;
      await db.update(s.iepApplySagas).set({ amendmentVersionId, updatedAt: new Date() }).where(eq(s.iepApplySagas.id, sagaId));
      await publish(db, {
        type: EVENTS.IEP_AMENDMENT_PROPOSED,
        tenantId,
        subjectId: reco.learnerId,
        source: "iep-saga",
        payload: { recommendationId: reco.id, versionId: version.id, materiality: reco.materiality },
      });
      state = "amendment_created";
      await journal(db, sagaId, state, { step: "amendment_created", at: new Date().toISOString(), detail: `version ${version.id}` });
    }

    /* Step 2 — signature wait (material changes per policy). */
    if (state === "amendment_created" || state === "awaiting_signatures") {
      if (requires.signature && amendmentVersionId) {
        const version = await getVersion(db, tenantId, amendmentVersionId);
        const team = await db
          .select()
          .from(s.iepTeamMembers)
          .where(and(eq(s.iepTeamMembers.tenantId, tenantId), eq(s.iepTeamMembers.profileId, profile.id), eq(s.iepTeamMembers.active, true)));
        const requiredSigners = team.filter((m) => m.signatureRequired);
        const signatures = await db
          .select()
          .from(s.iepSignatures)
          .where(and(eq(s.iepSignatures.tenantId, tenantId), eq(s.iepSignatures.profileId, profile.id)));
        const signedPersons = new Set(
          signatures
            .filter((sig) => sig.validity === "valid" && sig.versionId === amendmentVersionId && sig.versionHash === version?.versionHash)
            .map((sig) => sig.signerPersonId),
        );
        // Role-satisfaction (matches computeApprovalState): each signature-required
        // ROLE needs at least one member signed; duplicate members of a role
        // don't all have to act.
        const unsatisfiedRoles = [...new Set(requiredSigners.map((m) => m.role))].filter(
          (role) => !requiredSigners.some((m) => m.role === role && signedPersons.has(m.personId)),
        );
        const missing = requiredSigners.filter((m) => unsatisfiedRoles.includes(m.role) && !signedPersons.has(m.personId));
        if (missing.length > 0) {
          for (const member of missing) {
            await createTask(db, {
              tenantId,
              assigneeId: member.personId,
              assigneeRole: member.role,
              learnerId: reco.learnerId,
              profileId: profile.id,
              versionId: amendmentVersionId,
              kind: "signature_required",
              title: "Sign the IEP amendment",
              body: `Amendment "${reco.title}" is approved and needs your signature before it takes effect.`,
              deepLink: `/learners/${reco.learnerId}/iep?version=${amendmentVersionId}`,
              sourceRef: reco.id,
              dedupeKey: `signature_required:${member.personId}:${amendmentVersionId}`,
            });
          }
          if (state !== "awaiting_signatures") {
            state = "awaiting_signatures";
            await journal(db, sagaId, state, {
              step: "awaiting_signatures",
              at: new Date().toISOString(),
              detail: `waiting on ${missing.length} signature(s)`,
            });
          }
          return { sagaId, state, amendmentVersionId };
        }
      }
      state = "iep_applied"; // signatures satisfied (or not required) — proceed
    }

    /* Step 3 — apply the versioned IEP patch to the live tables. */
    if (state === "iep_applied") {
      if (amendmentVersionId && iepOps.length > 0) {
        const version = await getVersion(db, tenantId, amendmentVersionId);
        if (!version) throw new Error("amendment version missing");
        await projectVersionToLiveTables(db, tenantId, profile.id, reco.learnerId, version.content as unknown as IepVersionContent);
      }
      await journal(db, sagaId, "iep_applied", { step: "iep_applied", at: new Date().toISOString() });
      state = "profile_applied";
    }

    /* Step 4 — apply learning-profile ops (brain snapshot inside). */
    if (state === "profile_applied") {
      const result = await applyProfileOps(db, tenantId, reco.learnerId, patch, `iep-recommendation:${reco.id}`);
      await journal(db, sagaId, "profile_applied", {
        step: "profile_applied",
        at: new Date().toISOString(),
        detail: result ? `cells: ${result.changedCells.join(", ")}` : "no profile ops",
      });
      state = "access_plan_rebuilt";
    }

    /* Step 5 — rebuild the tutor access plan (+ personalization cache). */
    if (state === "access_plan_rebuilt") {
      const scaffolding: Record<string, string> = {};
      for (const op of patch) {
        if (op.op === "access_plan_directive") scaffolding[(op as Extract<PatchOp, { op: "access_plan_directive" }>).key] = String(op.to);
      }
      if (amendmentVersionId) await rebuildAccessPlan(db, tenantId, reco.learnerId, amendmentVersionId, scaffolding);
      await journal(db, sagaId, "access_plan_rebuilt", { step: "access_plan_rebuilt", at: new Date().toISOString() });
      state = "events_published";
    }

    /* Step 6 — domain events through the durable log. */
    if (state === "events_published") {
      await publish(db, {
        type: EVENTS.IEP_AMENDMENT_APPLIED,
        tenantId,
        subjectId: reco.learnerId,
        source: "iep-saga",
        payload: { recommendationId: reco.id, versionId: amendmentVersionId ?? "", materiality: reco.materiality, affects: reco.affects },
      });
      await publish(db, {
        type: EVENTS.IEP_RECOMMENDATION_APPLIED,
        tenantId,
        subjectId: reco.learnerId,
        source: "iep-saga",
        payload: { recommendationId: reco.id, versionId: amendmentVersionId ?? "" },
      });
      await journal(db, sagaId, "events_published", { step: "events_published", at: new Date().toISOString() });
      state = "completed";
    }

    /* Step 7 — finalize: version active, lifecycle back to active, notify. */
    if (state === "completed") {
      if (amendmentVersionId) {
        const priorActive = await db
          .select()
          .from(s.iepVersions)
          .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.profileId, profile.id), eq(s.iepVersions.status, "active")));
        for (const prior of priorActive) {
          if (prior.id === amendmentVersionId) continue;
          await db.update(s.iepVersions).set({ status: "superseded", supersededAt: new Date() }).where(eq(s.iepVersions.id, prior.id));
        }
        await db
          .update(s.iepVersions)
          .set({ status: "active", activatedAt: new Date() })
          .where(eq(s.iepVersions.id, amendmentVersionId));
      }
      const [freshProfile] = await db
        .select()
        .from(s.iepProfiles)
        .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profile.id)));
      if (freshProfile && freshProfile.lifecycleState === "amendment_review") {
        await transitionLifecycle(db, tenantId, profile.id, "active", {
          actorId: SYSTEM_PRINCIPALS.saga,
          actorRole: "system",
          reason: "amendment applied — profile returns to active",
          versionId: amendmentVersionId,
          metadata: { recommendationId: reco.id },
        });
      }
      await db
        .update(s.iepRecommendations)
        .set({ status: "applied", updatedAt: new Date() })
        .where(eq(s.iepRecommendations.id, reco.id));
      await journal(db, sagaId, "completed", { step: "completed", at: new Date().toISOString() });

      await completeTasks(db, tenantId, {
        learnerId: reco.learnerId,
        kinds: ["recommendation_pending", "signature_required", "amendment_proposed"],
        completedBy: SYSTEM_PRINCIPALS.saga,
      });
      const team = await db
        .select()
        .from(s.iepTeamMembers)
        .where(and(eq(s.iepTeamMembers.tenantId, tenantId), eq(s.iepTeamMembers.profileId, profile.id), eq(s.iepTeamMembers.active, true)));
      await queueNotifications(db, {
        tenantId,
        learnerId: reco.learnerId,
        kind: "recommendation_applied",
        subject: `IEP amendment applied: ${reco.title.slice(0, 100)}`,
        body: "The approved recommendation was applied as a new immutable IEP version. The learning profile and tutor access plan are updated together; the full change history is in the version timeline.",
        deepLink: `/learners/${reco.learnerId}/iep?version=${amendmentVersionId ?? ""}`,
        recipients: team.map((m) => ({ personId: m.personId, role: m.role })),
        dedupePrefix: `recommendation_applied:${reco.id}`,
      });
      await appendAudit(db, {
        tenantId,
        actorId,
        action: "apply_iep_recommendation",
        resource: `iep/recommendation/${reco.id}`,
        subjectId: reco.learnerId,
        details: { versionId: amendmentVersionId ?? "", materiality: reco.materiality, affects: reco.affects },
      });
      return { sagaId, state: "completed", amendmentVersionId: amendmentVersionId || undefined };
    }

    return { sagaId, state, amendmentVersionId: amendmentVersionId || undefined };
  } catch (err) {
    bumpIepMetric("sagaFailures");
    const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    await db.update(s.iepApplySagas).set({ state: "failed", error: message, updatedAt: new Date() }).where(eq(s.iepApplySagas.id, sagaId));

    // Compensate: restore the live tables + learning profile to before-state so
    // no half-applied change survives.
    try {
      const [freshSaga] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.id, sagaId));
      const before = (freshSaga?.beforeState ?? {}) as {
        baseVersionId?: string;
        brainStateId?: string | null;
        brainVersion?: number | null;
      };
      if (before.baseVersionId) {
        const baseVersion = await getVersion(db, tenantId, before.baseVersionId);
        if (baseVersion) {
          await projectVersionToLiveTables(db, tenantId, profile.id, reco.learnerId, baseVersion.content as unknown as IepVersionContent);
          await db
            .update(s.iepProfiles)
            .set({ currentVersionId: before.baseVersionId, updatedAt: new Date() })
            .where(eq(s.iepProfiles.id, profile.id));
        }
      }
      if (amendmentVersionId) {
        await db.update(s.iepVersions).set({ status: "void" }).where(eq(s.iepVersions.id, amendmentVersionId));
      }
      if (before.brainStateId && typeof before.brainVersion === "number") {
        // Restore the most recent pre-apply brain snapshot for this trigger.
        const snapshots = await db
          .select()
          .from(s.brainStateSnapshots)
          .where(and(eq(s.brainStateSnapshots.tenantId, tenantId), eq(s.brainStateSnapshots.learnerId, reco.learnerId), eq(s.brainStateSnapshots.trigger, `iep-recommendation:${reco.id}`)));
        const snap = snapshots.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        if (snap) {
          const data = snap.snapshot as { masteryLevels?: unknown; accommodations?: unknown; sensoryProfile?: unknown; activeTutors?: string[] };
          await db
            .update(s.brainStates)
            .set({
              masteryLevels: (data.masteryLevels ?? {}) as Record<string, number>,
              accommodations: (data.accommodations ?? []) as unknown[],
              sensoryProfile: (data.sensoryProfile ?? {}) as Record<string, unknown>,
              activeTutors: data.activeTutors ?? [],
              version: before.brainVersion + 2, // versions only move forward; restore = new version with old content
              updatedAt: new Date(),
            })
            .where(eq(s.brainStates.id, before.brainStateId));
        }
      }
      const [freshProfile] = await db
        .select()
        .from(s.iepProfiles)
        .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profile.id)));
      if (freshProfile && (freshProfile.lifecycleState === "amendment_review" || freshProfile.lifecycleState === "amendment_proposed")) {
        if (freshProfile.lifecycleState === "amendment_proposed") {
          await transitionLifecycle(db, tenantId, profile.id, "active", {
            actorId: SYSTEM_PRINCIPALS.saga,
            actorRole: "system",
            reason: "amendment compensated — profile restored to active",
          });
        } else {
          await transitionLifecycle(db, tenantId, profile.id, "active", {
            actorId: SYSTEM_PRINCIPALS.saga,
            actorRole: "system",
            reason: "amendment compensated — profile restored to active",
          });
        }
      }
      await db.update(s.iepApplySagas).set({ state: "compensated", updatedAt: new Date() }).where(eq(s.iepApplySagas.id, sagaId));
      await db
        .update(s.iepRecommendations)
        .set({ status: "approved", updatedAt: new Date() }) // stays approved — retryable
        .where(eq(s.iepRecommendations.id, reco.id));
      await journal(db, sagaId, "compensated", { step: "compensated", at: new Date().toISOString(), detail: message });
      return { sagaId, state: "compensated", error: message };
    } catch (compErr) {
      // Compensation itself failed — leave `failed` for the retry worker; audit loudly.
      await appendAudit(db, {
        tenantId,
        actorId: SYSTEM_PRINCIPALS.saga,
        actorRole: "system",
        action: "iep_saga_compensation_failed",
        resource: `iep/saga/${sagaId}`,
        subjectId: reco.learnerId,
        outcome: "Blocked",
        details: { error: message, compensationError: compErr instanceof Error ? compErr.message : String(compErr) },
      });
      return { sagaId, state: "failed", error: message };
    }
  }
}

/**
 * Resume sagas parked in `awaiting_signatures` (called after a signature is
 * captured) and retry `failed` sagas (called from the ops worker).
 */
export async function resumePendingSagas(db: Db, tenantId: string, learnerId?: string): Promise<number> {
  const conds = [eq(s.iepApplySagas.tenantId, tenantId)];
  if (learnerId) conds.push(eq(s.iepApplySagas.learnerId, learnerId));
  const rows = await db.select().from(s.iepApplySagas).where(and(...conds));
  let resumed = 0;
  for (const saga of rows) {
    if (saga.state !== "awaiting_signatures" && saga.state !== "failed") continue;
    if (saga.state === "failed" && saga.attempts >= 5) continue; // dead — needs human intervention
    await runSaga(db, tenantId, saga.id, SYSTEM_PRINCIPALS.saga);
    resumed += 1;
  }
  return resumed;
}
