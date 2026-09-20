/**
 * Automatic generation orchestrator (ADR 0010, Phase 6).
 *
 * A durable consumer of IEP_EVIDENCE_READY that drives:
 *   lock → idempotency check → `generating` → draft (AI) → validate →
 *   persist draft + child rows + v0 version (transactional) → configure team →
 *   `team_review` → tasks + notifications. Failures record retry state with a
 *   human-facing correlation ref (GEN-XXXX-XX) and never lose inputs; retries
 *   resume with the SAME idempotency key so a duplicate draft is impossible.
 *
 * Nobody copies AI output into a wizard: the draft lands directly in the
 * canonical Living IEP document tables plus an immutable v0 version whose AI
 * authorship is recorded separately from any later human edit.
 */
import { and, eq, lte } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type AivoEvent, type IepEvidenceReadyPayload } from "../../events/types";
import { transitionLifecycle, SYSTEM_PRINCIPALS, IepLifecycleError } from "./lifecycle";
import { IEP_PROMPT_VERSION, type EvidenceSnapshotPayload } from "./snapshot";
import { draftIep, type IepDraftDocument } from "./drafter";
import { hasThirdPartyAiConsent } from "../compliance/consent";
import { createVersion, projectVersionToLiveTables, type IepVersionContent } from "./versions";
import { configureTeamForProfile } from "./approvals";
import { createTask, queueNotifications } from "./notify";
import { recordGenerationOutcome, bumpIepMetric } from "./metrics";
import { assertLegacyIepWritesAllowed } from "./cutover";

const CONSUMER_ID = "iep-generation-orchestrator";
export const GENERATION_MAX_ATTEMPTS = 3;

/** Human-facing failure reference, e.g. GEN-8F42-MR. */
export function correlationRef(seed: string): string {
  const h = createHash("sha256").update(seed).digest("hex").toUpperCase();
  return `GEN-${h.slice(0, 4)}-${h.slice(4, 6)}`;
}

export function generationIdempotencyKey(profileId: string, evidenceSetVersion: number, snapshotHash: string): string {
  return createHash("sha256")
    .update(`${profileId}:${evidenceSetVersion}:${snapshotHash}:${IEP_PROMPT_VERSION}`)
    .digest("hex");
}

/** Map the validated draft document into immutable version content. */
export function versionContentFromDraft(doc: IepDraftDocument): IepVersionContent {
  return {
    summary: doc.summary,
    plaafp: doc.plaafp.map((p) => ({
      area: p.area,
      icon: p.icon,
      text: p.text,
      provenance: p.provenance,
      sufficiency: p.sufficiency,
      conflictFields: p.conflictFields,
    })),
    strengths: doc.strengths,
    needs: doc.needs,
    goals: doc.goals.map((g) => ({
      id: randomUUID(),
      domain: g.domain,
      standard: g.standard,
      text: g.text,
      baseline: g.baseline,
      target: g.target,
      measure: g.measure,
      criteria: g.criteria,
      reviewCadence: g.reviewCadence,
      responsible: g.responsible,
      objectives: g.objectives,
      evidenceRefs: g.evidenceRefs,
      confidence: g.confidence,
    })),
    accommodations: doc.accommodations.map((a) => ({
      id: randomUUID(),
      name: a.name,
      detail: a.detail,
      kind: a.kind,
      rationale: a.rationale,
      evidenceRefs: a.evidenceRefs,
      enabled: true,
    })),
    services: doc.services.map((sv) => ({
      id: randomUUID(),
      name: sv.name,
      serviceType: sv.serviceType,
      minutesPerWeek: sv.minutesPerWeek,
      freq: sv.freq,
      setting: sv.setting,
      providerId: "",
      providerName: "",
      rationale: sv.rationale,
      evidenceRefs: sv.evidenceRefs,
    })),
    assistiveTech: doc.assistiveTech,
    progressMonitoring: doc.progressMonitoring,
    transition: doc.transition,
    behaviorSupports: [],
    risks: doc.risks,
    conflicts: doc.conflicts,
    questions: doc.questions,
    sufficiencyText: doc.sufficiencyText,
  };
}

/* ── the run ───────────────────────────────────────────────────────────────── */

export interface RunGenerationResult {
  status: "succeeded" | "failed" | "skipped";
  generationId?: string;
  versionId?: string;
  correlationRef?: string;
  error?: string;
}

/**
 * Execute (or resume) one generation for an evidence snapshot. Idempotent:
 * the unique idempotency key means a replayed event or concurrent worker
 * observes the existing row and either skips (done/running) or resumes
 * (failed with attempts remaining).
 */
export async function runGeneration(
  db: Db,
  tenantId: string,
  payload: { learnerId: string; profileId: string; evidenceSnapshotId: string; evidenceSetVersion: number; snapshotHash: string; correlationId?: string },
): Promise<RunGenerationResult> {
  const { learnerId, profileId, evidenceSnapshotId } = payload;
  const idempotencyKey = generationIdempotencyKey(profileId, payload.evidenceSetVersion, payload.snapshotHash);

  // Acquire the evidence-set lock: exactly one row per idempotency key ever
  // exists; the insert is the lock acquisition.
  const inserted = await db
    .insert(s.iepGenerations)
    .values({
      tenantId,
      learnerId,
      profileId,
      evidenceSnapshotId,
      idempotencyKey,
      status: "queued",
      maxAttempts: GENERATION_MAX_ATTEMPTS,
      promptVersion: IEP_PROMPT_VERSION,
      correlationRef: correlationRef(idempotencyKey),
    })
    .onConflictDoNothing({ target: [s.iepGenerations.idempotencyKey] })
    .returning();

  let generation = inserted[0];
  if (!generation) {
    const [existing] = await db
      .select()
      .from(s.iepGenerations)
      .where(eq(s.iepGenerations.idempotencyKey, idempotencyKey));
    if (!existing) return { status: "failed", error: "generation row vanished" };
    if (existing.status === "succeeded" || existing.status === "running" || existing.status === "dead_letter") {
      return { status: "skipped", generationId: existing.id, versionId: existing.resultVersionId || undefined };
    }
    if (existing.attempts >= existing.maxAttempts) {
      return { status: "skipped", generationId: existing.id, correlationRef: existing.correlationRef };
    }
    generation = existing;
  }

  // Claim the run (optimistic: only one worker flips queued/failed → running).
  const claimed = await db
    .update(s.iepGenerations)
    .set({ status: "running", attempts: generation.attempts + 1, startedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(s.iepGenerations.id, generation.id), eq(s.iepGenerations.status, generation.status)))
    .returning();
  if (claimed.length === 0) return { status: "skipped", generationId: generation.id };
  generation = claimed[0];

  // Move the workflow into `generating` (legal from ready_for_generation or
  // generation_failed; on a retry the profile may already be `generating`).
  try {
    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profileId)));
    if (profile && profile.lifecycleState !== "generating") {
      await transitionLifecycle(db, tenantId, profileId, "generating", {
        actorId: SYSTEM_PRINCIPALS.orchestrator,
        actorRole: "system",
        reason: `generation attempt ${generation.attempts} of ${generation.maxAttempts}`,
        evidenceSnapshotId,
        correlationId: payload.correlationId,
        sourceEvent: EVENTS.IEP_EVIDENCE_READY,
      });
    }
  } catch (err) {
    if (!(err instanceof IepLifecycleError)) throw err;
    // A conflicting state (e.g. team already reviewing a manual draft) aborts quietly.
    await db
      .update(s.iepGenerations)
      .set({ status: "failed", error: `lifecycle: ${err.message}`, updatedAt: new Date() })
      .where(eq(s.iepGenerations.id, generation.id));
    return { status: "failed", generationId: generation.id, error: err.message };
  }

  await publish(db, {
    type: EVENTS.IEP_GENERATION_STARTED,
    tenantId,
    subjectId: learnerId,
    source: "iep-orchestrator",
    payload: { generationId: generation.id, profileId, evidenceSnapshotId, attempt: generation.attempts },
  });

  try {
    const [snapshotRow] = await db
      .select()
      .from(s.iepEvidenceSnapshots)
      .where(and(eq(s.iepEvidenceSnapshots.tenantId, tenantId), eq(s.iepEvidenceSnapshots.id, evidenceSnapshotId)));
    if (!snapshotRow) throw new Error("evidence snapshot not found");
    const snapshot = snapshotRow.payload as unknown as EvidenceSnapshotPayload;

    // Read the third-party-AI permission here, where the Db is: a failed read
    // resolves to false, which keeps the draft on the grounded evidence-only
    // path rather than disclosing a child's evidence snapshot on a guess.
    const thirdPartyAiConsent = await hasThirdPartyAiConsent(db, tenantId, learnerId).catch(() => false);
    const result = await draftIep(snapshot, { tenantId, learnerId, thirdPartyAiConsent });

    // Persist: v0 version + live child tables + provenance, transactionally.
    const content = versionContentFromDraft(result.document);
    const version = await createVersion(db, {
      tenantId,
      profileId,
      learnerId,
      content,
      source: "ai_draft",
      createdByKind: "ai",
      createdBy: SYSTEM_PRINCIPALS.orchestrator,
      changeSummary: `AI draft generated from evidence set v${payload.evidenceSetVersion} (${result.model})`,
      evidenceSnapshotId,
      aiMeta: {
        model: result.model,
        promptVersion: result.promptVersion,
        grounded: result.grounded,
        confidence: result.document.confidence,
        sufficiencyText: result.document.sufficiencyText,
        risks: result.document.risks,
        conflicts: result.document.conflicts,
        questions: result.document.questions,
        qualityGate: result.qualityGate,
      },
    });
    await projectVersionToLiveTables(db, tenantId, profileId, learnerId, content);

    // PLAAFP evidence chips for the live tables (provenance drill-down).
    const plaafpRows = await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, profileId));
    for (const section of content.plaafp) {
      const row = plaafpRows.find((p) => p.area === section.area);
      if (!row) continue;
      for (const prov of section.provenance as Array<{ kind: string; sourceId: string }>) {
        await db.insert(s.iepPlaafpEvidence).values({
          tenantId,
          plaafpId: row.id,
          label: prov.kind.replace(/_/g, " "),
          sourceEventId: prov.sourceId ?? "",
        });
      }
    }

    // Team + signer roster from active relationships + policy.
    const team = await configureTeamForProfile(db, tenantId, learnerId, profileId);

    await db
      .update(s.iepGenerations)
      .set({
        status: "succeeded",
        model: result.model,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        latencyMs: result.latencyMs,
        safety: result.safety,
        qualityGate: result.qualityGate,
        resultVersionId: version.id,
        completedAt: new Date(),
        error: "",
        updatedAt: new Date(),
      })
      .where(eq(s.iepGenerations.id, generation.id));

    // generating → draft → team_review (draft is the recorded intermediate).
    await transitionLifecycle(db, tenantId, profileId, "draft", {
      actorId: SYSTEM_PRINCIPALS.orchestrator,
      actorRole: "system",
      reason: "AI draft persisted as immutable v0",
      versionId: version.id,
      evidenceSnapshotId,
      correlationId: payload.correlationId,
    });
    await transitionLifecycle(db, tenantId, profileId, "team_review", {
      actorId: SYSTEM_PRINCIPALS.orchestrator,
      actorRole: "system",
      reason: "draft ready — team review opened",
      versionId: version.id,
      evidenceSnapshotId,
      correlationId: payload.correlationId,
    });

    // Notify + task every ACTIVE team member (advisory members get informed too).
    const [learner] = await db
      .select()
      .from(s.learners)
      .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
    const learnerName = learner ? `${learner.firstName} ${learner.lastName}` : "your learner";
    const activeTeam = team.filter((m) => m.active);
    for (const member of activeTeam) {
      const isParent = member.role === "parent";
      await createTask(db, {
        tenantId,
        assigneeId: member.personId,
        assigneeRole: member.role,
        learnerId,
        profileId,
        versionId: version.id,
        kind: member.advisory ? "draft_ready" : "review_assigned",
        title: member.advisory
          ? `Draft IEP ready for ${learnerName} — review and add observations`
          : `Review ${learnerName}'s draft IEP`,
        body: "AIVO generated a draft from the completed evidence set. Every statement links to its evidence; the team reviews and decides.",
        deepLink: isParent ? `/parent/learners/${learnerId}/iep` : `/learners/${learnerId}/iep?version=${version.id}`,
        sourceRef: generation.id,
      });
    }
    await queueNotifications(db, {
      tenantId,
      learnerId,
      kind: "draft_ready",
      subject: `Draft IEP ready for ${learnerName}`,
      body: "AIVO combined the completed assessments, baseline results, and learning profile into a draft IEP. Nothing takes effect until the team reviews, approves, and signs.",
      deepLink: `/learners/${learnerId}/iep?version=${version.id}`,
      recipients: activeTeam.map((m) => ({ personId: m.personId, role: m.role })),
      dedupePrefix: `draft_ready:${version.id}`,
    });

    await appendAudit(db, {
      tenantId,
      actorId: SYSTEM_PRINCIPALS.orchestrator,
      actorRole: "system",
      action: "generate_iep_draft",
      resource: `iep/version/${version.id}`,
      subjectId: learnerId,
      details: { generationId: generation.id, model: result.model, grounded: result.grounded, evidenceSetVersion: payload.evidenceSetVersion },
    });
    recordGenerationOutcome(true, result.latencyMs);
    await publish(db, {
      type: EVENTS.IEP_GENERATION_SUCCEEDED,
      tenantId,
      subjectId: learnerId,
      source: "iep-orchestrator",
      payload: { generationId: generation.id, profileId, versionId: version.id },
    });
    await publish(db, {
      type: EVENTS.IEP_DRAFT_CREATED,
      tenantId,
      subjectId: learnerId,
      source: "iep-orchestrator",
      payload: { profileId, versionId: version.id, evidenceSnapshotId, generationId: generation.id },
    });

    return { status: "succeeded", generationId: generation.id, versionId: version.id };
  } catch (err) {
    recordGenerationOutcome(false, 0);
    const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    const exhausted = generation.attempts >= generation.maxAttempts;
    await db
      .update(s.iepGenerations)
      .set({
        status: exhausted ? "dead_letter" : "failed",
        error: message,
        nextRetryAt: exhausted ? null : new Date(Date.now() + 2 ** generation.attempts * 60_000),
        updatedAt: new Date(),
      })
      .where(eq(s.iepGenerations.id, generation.id));

    try {
      await transitionLifecycle(db, tenantId, profileId, "generation_failed", {
        actorId: SYSTEM_PRINCIPALS.orchestrator,
        actorRole: "system",
        reason: `generation attempt ${generation.attempts} failed: ${message.slice(0, 200)}`,
        evidenceSnapshotId,
        correlationId: payload.correlationId,
        metadata: { correlationRef: generation.correlationRef },
      });
    } catch {
      /* profile may already be in generation_failed from a racing worker */
    }

    await publish(db, {
      type: EVENTS.IEP_GENERATION_FAILED,
      tenantId,
      subjectId: learnerId,
      source: "iep-orchestrator",
      payload: {
        generationId: generation.id,
        profileId,
        attempt: generation.attempts,
        maxAttempts: generation.maxAttempts,
        correlationRef: generation.correlationRef,
        exhausted,
      },
    });

    if (exhausted) {
      // Human-assistance queue: task the case-manager + school admin with the correlation ref.
      const staff = await db.select().from(s.people).where(eq(s.people.tenantId, tenantId));
      const responders = staff.filter((p) => ["sped_lead", "case_manager", "school_admin"].includes(p.role)).slice(0, 3);
      for (const person of responders) {
        await createTask(db, {
          tenantId,
          assigneeId: person.id,
          assigneeRole: person.role,
          learnerId,
          profileId,
          kind: "generation_failed",
          title: `IEP generation needs help (ref ${generation.correlationRef})`,
          body: `Automatic IEP generation failed ${generation.maxAttempts} times. All evidence inputs are intact. Reference ${generation.correlationRef} when contacting support.`,
          deepLink: `/learners/${learnerId}/iep/readiness`,
          sourceRef: generation.id,
        });
      }
    }

    await appendAudit(db, {
      tenantId,
      actorId: SYSTEM_PRINCIPALS.orchestrator,
      actorRole: "system",
      action: "iep_generation_failed",
      resource: `iep/generation/${generation.id}`,
      subjectId: learnerId,
      outcome: "Blocked",
      details: { attempt: generation.attempts, correlationRef: generation.correlationRef },
    });

    return { status: "failed", generationId: generation.id, correlationRef: generation.correlationRef, error: message };
  }
}

/** Retry worker: re-runs failed generations whose backoff elapsed. */
export async function retryFailedGenerations(db: Db, limit = 10): Promise<number> {
  const due = await db
    .select()
    .from(s.iepGenerations)
    .where(and(eq(s.iepGenerations.status, "failed"), lte(s.iepGenerations.nextRetryAt, new Date())))
    .limit(limit);
  let retried = 0;
  for (const generation of due) {
    const [snapshot] = await db
      .select()
      .from(s.iepEvidenceSnapshots)
      .where(eq(s.iepEvidenceSnapshots.id, generation.evidenceSnapshotId));
    if (!snapshot) continue;
    await runGeneration(db, generation.tenantId, {
      learnerId: generation.learnerId,
      profileId: generation.profileId,
      evidenceSnapshotId: generation.evidenceSnapshotId,
      evidenceSetVersion: snapshot.evidenceSetVersion,
      snapshotHash: snapshot.contentHash,
    });
    retried += 1;
  }
  return retried;
}

/** Manual retry (staff action from the failure card). Resets the attempt budget when exhausted. */
export async function retryGeneration(db: Db, tenantId: string, learnerId: string, generationId: string, actorId: string): Promise<RunGenerationResult> {
  // Guarded here, NOT inside runGeneration/retryFailedGenerations: those also
  // run from the background retry sweep, which has no HTTP response to 410 —
  // this is the one manual, request-triggered entry point (the generation
  // POST route).
  await assertLegacyIepWritesAllowed(tenantId, "POST /api/iep/plans/:planId/versions");
  // learnerId is the AUTHORIZED learner from the route's scope check — binding
  // the lookup to it means a caller cannot retry another learner's generation
  // by supplying a foreign generationId from the same tenant.
  const [generation] = await db
    .select()
    .from(s.iepGenerations)
    .where(
      and(
        eq(s.iepGenerations.tenantId, tenantId),
        eq(s.iepGenerations.learnerId, learnerId),
        eq(s.iepGenerations.id, generationId),
      ),
    );
  if (!generation) return { status: "failed", error: "generation_not_found" };
  if (generation.status === "succeeded" || generation.status === "running") {
    return { status: "skipped", generationId: generation.id, versionId: generation.resultVersionId || undefined };
  }
  if (generation.status === "dead_letter" || generation.attempts >= generation.maxAttempts) {
    await db
      .update(s.iepGenerations)
      .set({ status: "failed", maxAttempts: generation.attempts + GENERATION_MAX_ATTEMPTS, updatedAt: new Date() })
      .where(eq(s.iepGenerations.id, generation.id));
  }
  const [snapshot] = await db
    .select()
    .from(s.iepEvidenceSnapshots)
    .where(eq(s.iepEvidenceSnapshots.id, generation.evidenceSnapshotId));
  if (!snapshot) return { status: "failed", error: "snapshot_not_found" };
  await appendAudit(db, {
    tenantId,
    actorId,
    action: "retry_iep_generation",
    resource: `iep/generation/${generation.id}`,
    subjectId: generation.learnerId,
  });
  return runGeneration(db, tenantId, {
    learnerId: generation.learnerId,
    profileId: generation.profileId,
    evidenceSnapshotId: generation.evidenceSnapshotId,
    evidenceSetVersion: snapshot.evidenceSetVersion,
    snapshotHash: snapshot.contentHash,
  });
}

/* ── event wiring ──────────────────────────────────────────────────────────── */

export function registerGenerationOrchestrator(): void {
  subscribeDurable(
    EVENTS.IEP_EVIDENCE_READY,
    CONSUMER_ID,
    async (db: Db, event: AivoEvent) => {
      const p = event.payload as unknown as IepEvidenceReadyPayload;
      if (!p?.learnerId || !p?.profileId || !p?.evidenceSnapshotId) return;
      await runGeneration(db, event.tenantId, {
        learnerId: p.learnerId,
        profileId: p.profileId,
        evidenceSnapshotId: p.evidenceSnapshotId,
        evidenceSetVersion: p.evidenceSetVersion,
        snapshotHash: p.snapshotHash,
        correlationId: p.correlationId || event.id,
      });
    },
    { maxAttempts: 1 }, // runGeneration manages its own retry budget + failure states
  );
}
