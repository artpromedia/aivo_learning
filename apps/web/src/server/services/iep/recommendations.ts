/**
 * Main Brain recommendation engine (ADR 0010, Phase 9).
 *
 * Continuously evaluates learner signals (CBM probes, tutor mastery movement,
 * caregiver/teacher/therapist observations, reassessments, engagement) against
 * the ACTIVE IEP and proposes evidence-backed, TYPED-PATCH recommendations.
 *
 * Recommendations are PROPOSALS ONLY: nothing here touches an active IEP.
 * Every row carries the typed patch, rationale, evidence references, worded
 * sufficiency, confidence, materiality, the policy-resolved approval
 * requirements, an expiry, and a replay-safe idempotency key. Approval routes
 * through decideRecommendation (policy-enforced, server-side) and application
 * through the atomic saga (services/iep/saga.ts).
 *
 * This engine supersedes the goal-target-only engine.ts loop — same signals,
 * generalized patches, and no auto-apply-on-vote.
 */
import { and, asc, desc, eq, lte } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner, readableLearnerIds } from "../../core/scope";
import { isReadScopedRole } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type AivoEvent, type ProbeRecordedPayload, type MasteryUpdatedPayload } from "../../events/types";
import { fourPointRule } from "../../brain/pedagogy";
import { loadApprovalPolicy } from "./approvals";
import { patchSchema, patchMateriality, patchAffects, validatePatchAgainstContent, type Patch } from "./patches";
import type { IepVersionContent } from "./versions";
import { assertLegacyIepWritesAllowed } from "./cutover";
import { createTask, queueNotifications } from "./notify";
import { startApplySaga } from "./saga";

export const RECOMMENDER_VERSION = "main-brain-reco-v1";
const DEFAULT_EXPIRY_DAYS = 45;

/* ── creation ──────────────────────────────────────────────────────────────── */

export interface CreateRecommendationInput {
  tenantId: string;
  learnerId: string;
  type: string;
  urgency?: "low" | "medium" | "high" | "urgent";
  title: string;
  rationale: string;
  sufficiencyText: string;
  confidence: number;
  patch: Patch;
  evidenceRefs: Array<{ kind: string; sourceId: string; note?: string }>;
  sourceEventIds?: string[];
  idempotencyKey: string;
  expiresInDays?: number;
  correlationId?: string;
}

/** The learner's ACTIVE profile + current version content, or null. */
async function activeIep(db: Db, tenantId: string, learnerId: string): Promise<{ profile: s.IepProfile; version: s.IepVersionRow; content: IepVersionContent } | null> {
  const profiles = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.learnerId, learnerId)));
  const profile = profiles.find((p) => ["active", "amendment_proposed", "amendment_review"].includes(p.lifecycleState));
  if (!profile || !profile.currentVersionId) return null;
  const [version] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.id, profile.currentVersionId)));
  if (!version) return null;
  return { profile, version, content: version.content as unknown as IepVersionContent };
}

/**
 * Create a recommendation (idempotent on idempotencyKey — replayed signals can
 * never duplicate). The patch is validated against the CURRENT active version;
 * an invalid patch is refused at creation time, not discovered at apply time.
 */
export async function createRecommendation(db: Db, input: CreateRecommendationInput): Promise<s.IepRecommendationRow | null> {
  const target = await activeIep(db, input.tenantId, input.learnerId);
  if (!target) return null; // recommendations only exist against an active IEP

  const patch = patchSchema.parse(input.patch);
  const patchErrors = validatePatchAgainstContent(patch, target.content);
  if (patchErrors.length > 0) {
    throw new Error(`recommendation patch invalid: ${patchErrors.map((e) => `${e.code}@${e.index}`).join(", ")}`);
  }

  const materiality = patchMateriality(patch);
  const affects = patchAffects(patch);
  const policy = await loadApprovalPolicy(db, input.tenantId);
  const changeClass = materiality === "material" ? policy.config.changeClasses.material : policy.config.changeClasses.minor;
  const requires = {
    amendment: changeClass.requiresAmendment,
    meeting: changeClass.requiresMeeting,
    consent: changeClass.requiresConsent,
    signature: changeClass.requiresSignature,
    pwn: changeClass.requiresPwn,
  };

  const team = await db
    .select()
    .from(s.iepTeamMembers)
    .where(and(eq(s.iepTeamMembers.tenantId, input.tenantId), eq(s.iepTeamMembers.profileId, target.profile.id), eq(s.iepTeamMembers.active, true)));
  const impactedRoles = [...new Set(team.map((m) => m.role))];

  const rows = await db
    .insert(s.iepRecommendations)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      profileId: target.profile.id,
      baseVersionId: target.version.id,
      type: input.type,
      urgency: input.urgency ?? "medium",
      materiality,
      title: input.title,
      rationale: input.rationale,
      sufficiencyText: input.sufficiencyText,
      confidence: Math.max(0, Math.min(1, input.confidence)),
      patch: patch as unknown as Record<string, unknown>[],
      affects,
      requires,
      evidenceRefs: input.evidenceRefs,
      impactedRoles,
      expiresAt: new Date(Date.now() + (input.expiresInDays ?? DEFAULT_EXPIRY_DAYS) * 86_400_000),
      modelVersion: RECOMMENDER_VERSION,
      policyVersion: `${policy.id}:${policy.version}`,
      sourceEventIds: input.sourceEventIds ?? [],
      idempotencyKey: input.idempotencyKey,
      correlationId: input.correlationId ?? "",
    })
    .onConflictDoNothing({ target: [s.iepRecommendations.idempotencyKey] })
    .returning();
  const reco = rows[0];
  if (!reco) return null; // idempotent replay

  await publish(db, {
    type: EVENTS.IEP_RECOMMENDATION_CREATED,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: "iep-recommender",
    payload: { recommendationId: reco.id, type: reco.type, materiality, affects, urgency: reco.urgency },
  });

  // Task + notify the decision-holders (approvers; parent when consent needed).
  const deciders = team.filter((m) => m.canApprove || (requires.consent && m.canConsent));
  for (const member of deciders) {
    await createTask(db, {
      tenantId: input.tenantId,
      assigneeId: member.personId,
      assigneeRole: member.role,
      learnerId: input.learnerId,
      profileId: target.profile.id,
      versionId: target.version.id,
      kind: "recommendation_pending",
      title: `AIVO recommendation: ${input.title.slice(0, 120)}`,
      body: input.rationale.slice(0, 400),
      deepLink: `/iep/recommendations?learner=${input.learnerId}&recommendation=${reco.id}`,
      sourceRef: reco.id,
      dedupeKey: `recommendation_pending:${member.personId}:${reco.id}`,
    });
  }
  await queueNotifications(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    kind: "recommendation_pending",
    subject: `New AIVO recommendation for review`,
    body: `${input.title}\n\n${input.sufficiencyText}`,
    deepLink: `/iep/recommendations?learner=${input.learnerId}&recommendation=${reco.id}`,
    recipients: deciders.map((m) => ({ personId: m.personId, role: m.role })),
    dedupePrefix: `recommendation:${reco.id}`,
  });

  return reco;
}

/* ── signal evaluators ─────────────────────────────────────────────────────── */

/**
 * CBM probes consistently above the aim line → propose raising the goal target
 * (typed patch, replay-safe on the probe count).
 */
async function onProbeRecorded(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as ProbeRecordedPayload;
  const [series] = await db.select().from(s.cbmSeries).where(eq(s.cbmSeries.id, p.seriesId));
  if (!series || !series.goalId) return;

  const probes = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, series.id)).orderBy(asc(s.cbmProbes.week));
  const scores = probes.map((x) => x.score);
  const totalWeeks = Math.max(scores.length, 12);
  if (fourPointRule(scores, series.baseline, series.goal, totalWeeks) !== "raise_goal") return;

  const target = await activeIep(db, event.tenantId, p.learnerId);
  if (!target) return;
  const goal = target.content.goals.find((g) => g.id === series.goalId);
  if (!goal) return;

  const currentTarget = parseInt(goal.target, 10) || 80;
  const nextTarget = Math.min(95, currentTarget + 5);
  if (nextTarget <= currentTarget) return;

  await createRecommendation(db, {
    tenantId: event.tenantId,
    learnerId: p.learnerId,
    type: "goal_target",
    urgency: "medium",
    title: `Raise the ${goal.domain} goal target to ${nextTarget}% — progress is ahead of the aim line`,
    rationale: `${scores.length} CBM probes on record with the last 4 above the aim line (baseline ${series.baseline}, current goal ${series.goal}). The learner is pacing ahead of the annual target; raising the bar keeps the goal ambitious and appropriate.`,
    sufficiencyText: `Based on ${scores.length} direct curriculum-based measurements — strong direct evidence. Team observations were not required for this trend-based proposal.`,
    confidence: Math.min(0.95, 0.5 + scores.length * 0.04),
    patch: [
      { op: "set_goal_field", goalId: goal.id!, field: "target", from: goal.target, to: `${nextTarget}%` },
    ],
    evidenceRefs: probes.slice(-6).map((probe) => ({ kind: "tutor_evidence", sourceId: probe.id, note: `week ${probe.week}: ${probe.score}` })),
    sourceEventIds: [event.id],
    idempotencyKey: `goal_target:${series.goalId}:${scores.length}`,
    correlationId: event.id,
  });
}

/**
 * Sustained mastery movement from tutor sessions → propose a monitoring or
 * scaffolding adjustment when the IEP's assumptions have drifted.
 */
async function onMasteryUpdated(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as MasteryUpdatedPayload;
  if (typeof p.after !== "number" || typeof p.before !== "number") return;
  const delta = p.after - p.before;
  if (Math.abs(delta) < 0.15) return; // only sustained, material movement

  const target = await activeIep(db, event.tenantId, p.learnerId);
  if (!target) return;
  const goal = target.content.goals.find((g) => g.domain.toLowerCase() === (p.subject ?? "").toLowerCase());
  if (!goal) return;

  const direction = delta > 0 ? "ahead of" : "behind";
  const level = Math.round(p.after * 100);
  await createRecommendation(db, {
    tenantId: event.tenantId,
    learnerId: p.learnerId,
    type: "tutor_scaffolding",
    urgency: delta < 0 ? "high" : "low",
    title:
      delta > 0
        ? `Reduce ${p.subject} scaffolding — tutor mastery is ${direction} the IEP assumption`
        : `Increase ${p.subject} scaffolding — tutor mastery is ${direction} the IEP assumption`,
    rationale: `Tutor mastery for ${p.subject} moved from ${Math.round(p.before * 100)}% to ${level}% (skill: ${p.skill}). The access plan's scaffolding level should track demonstrated mastery so instruction stays in the learner's zone.`,
    sufficiencyText: `Based on direct tutor-session mastery evidence for ${p.subject}. This adjusts tutor behavior only — the IEP document is unchanged.`,
    confidence: 0.7,
    patch: [
      {
        op: "access_plan_directive",
        key: "scaffolding_level",
        to: delta > 0 ? `reduced:${p.subject}` : `intensified:${p.subject}`,
        rationale: `mastery ${direction} plan (${Math.round(p.before * 100)}% → ${level}%)`,
      },
    ],
    evidenceRefs: [{ kind: "tutor_evidence", sourceId: event.id, note: `${p.subject}/${p.skill}: ${Math.round(p.before * 100)}% → ${level}%` }],
    sourceEventIds: [event.id],
    idempotencyKey: `tutor_scaffolding:${p.learnerId}:${p.subject}:${level}`,
    correlationId: event.id,
  });
}

/**
 * A caregiver observation on a learner with an active IEP → surface for the
 * team; repeated observations threshold into a formal review recommendation.
 */
async function onObservationCreated(db: Db, event: AivoEvent): Promise<void> {
  const learnerId = event.subjectId;
  if (!learnerId) return;
  const target = await activeIep(db, event.tenantId, learnerId);
  if (!target) return;

  // Threshold: 3+ observations since the current version was created.
  const observations = await db
    .select()
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, event.tenantId), eq(s.eventLog.type, EVENTS.CAREGIVER_OBSERVATION_CREATED), eq(s.eventLog.subjectId, learnerId)));
  const sinceVersion = observations.filter((o) => o.occurredAt >= target.version.createdAt);
  if (sinceVersion.length < 3) return;

  await createRecommendation(db, {
    tenantId: event.tenantId,
    learnerId,
    type: "meeting_request",
    urgency: "medium",
    title: "Schedule an IEP check-in — repeated caregiver observations since the current version",
    rationale: `${sinceVersion.length} caregiver observations were logged since the current IEP version was created. A team check-in can determine whether the observations indicate the plan needs revision.`,
    sufficiencyText: `Based on ${sinceVersion.length} caregiver-reported observations — informant evidence only; a meeting (not a document change) is proposed precisely because direct evidence is not yet on file.`,
    confidence: 0.6,
    patch: [
      {
        op: "set_monitoring",
        goalDomain: target.content.goals[0]?.domain ?? "general",
        method: "Team check-in review of caregiver-reported observations",
        cadence: "once, then reassess",
        decisionRule: "Meeting outcome decides whether a formal amendment is proposed.",
      },
    ],
    evidenceRefs: sinceVersion.slice(-5).map((o) => ({ kind: "parent_reported", sourceId: o.id, note: "caregiver observation" })),
    sourceEventIds: [event.id],
    idempotencyKey: `meeting_request:${learnerId}:${target.version.id}:${Math.floor(sinceVersion.length / 3)}`,
    correlationId: event.id,
  });
}

/**
 * A reassessment (new submitted assessment / baseline) on a learner with an
 * ACTIVE IEP → propose a reevaluation review (the initial-generation readiness
 * path ignores active learners, so this is the amendment-side counterpart).
 */
async function onReassessment(db: Db, event: AivoEvent): Promise<void> {
  const learnerId = event.subjectId || String((event.payload as Record<string, unknown>).learnerId ?? "");
  if (!learnerId) return;
  const target = await activeIep(db, event.tenantId, learnerId);
  if (!target) return;

  await createRecommendation(db, {
    tenantId: event.tenantId,
    learnerId,
    type: "reevaluation",
    urgency: "medium",
    title: "New assessment evidence arrived — review the IEP against it",
    rationale: "A new assessment was completed after the current IEP version was drafted. The team should review whether present levels, goals, or supports need to change in light of the new evidence.",
    sufficiencyText: "Triggered by a newly submitted assessment; the recommendation asks for human review rather than proposing specific edits because the delta has not been through team review.",
    confidence: 0.65,
    patch: [
      {
        op: "set_monitoring",
        goalDomain: target.content.goals[0]?.domain ?? "general",
        method: "Team review of newly submitted assessment evidence",
        cadence: "once",
        decisionRule: "Review outcome decides whether an amendment is proposed.",
      },
    ],
    evidenceRefs: [{ kind: "teacher_observed", sourceId: event.id, note: "new assessment submission" }],
    sourceEventIds: [event.id],
    idempotencyKey: `reevaluation:${learnerId}:${target.version.id}:${event.id}`,
    correlationId: event.id,
  });
}

/* ── decisions ─────────────────────────────────────────────────────────────── */

export type RecommendationDecision = "approve" | "modify" | "defer" | "reject" | "request_evidence";

export interface DecideRecommendationInput {
  recommendationId: string;
  decision: RecommendationDecision;
  note?: string;
  modifiedPatch?: unknown;
}

/**
 * Record a decision on a recommendation. Server-side policy enforcement:
 *  • the actor must be an ACTIVE team member on the learner's profile;
 *  • approve/modify/reject require approval authority (advisory members and
 *    plain reviewers cannot decide);
 *  • when the change class requires parent consent, application is blocked
 *    until a consent-holding parent has ALSO approved — a staff approval alone
 *    never applies it;
 *  • when it requires a meeting, a meeting record after the recommendation's
 *    creation must exist before application.
 * Approval never mutates the IEP inline — it starts the atomic apply saga.
 */
export async function decideRecommendation(db: Db, actor: Actor, learnerId: string, input: DecideRecommendationInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/recommendations/:id/decision");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [reco] = await db
    .select()
    .from(s.iepRecommendations)
    .where(and(eq(s.iepRecommendations.tenantId, actor.tenantId), eq(s.iepRecommendations.id, input.recommendationId)));
  if (!reco || reco.learnerId !== learnerId) throw new Error("recommendation_not_found");
  if (!["open", "deferred"].includes(reco.status)) throw new Error(`recommendation_not_decidable (status: ${reco.status})`);
  if (reco.expiresAt && reco.expiresAt.getTime() < Date.now()) throw new Error("recommendation_expired");

  const [member] = await db
    .select()
    .from(s.iepTeamMembers)
    .where(
      and(
        eq(s.iepTeamMembers.tenantId, actor.tenantId),
        eq(s.iepTeamMembers.profileId, reco.profileId),
        eq(s.iepTeamMembers.personId, actor.id),
        eq(s.iepTeamMembers.active, true),
      ),
    );
  if (!member) throw new Error("not_team_member");
  const decisive = input.decision === "approve" || input.decision === "modify" || input.decision === "reject";
  if (decisive && !(member.canApprove || member.canConsent)) throw new Error("no_decision_authority");
  if (member.advisory) throw new Error("advisory_members_cannot_decide");

  let patch = reco.patch as unknown as Patch;
  if (input.decision === "modify") {
    patch = patchSchema.parse(input.modifiedPatch);
  }

  await db.insert(s.iepRecommendationDecisions).values({
    tenantId: actor.tenantId,
    recommendationId: reco.id,
    learnerId,
    personId: actor.id,
    personRole: member.role,
    decision: input.decision,
    note: input.note?.trim() ?? "",
    modifiedPatch: input.decision === "modify" ? (patch as unknown as Record<string, unknown>[]) : [],
  });
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "decide_iep_recommendation",
    resource: `iep/recommendation/${reco.id}`,
    subjectId: learnerId,
    details: { decision: input.decision },
  });

  const requires = (reco.requires ?? {}) as { consent?: boolean; meeting?: boolean; signature?: boolean };
  let status = reco.status;
  let applied = false;
  let sagaRan = false;
  let awaiting: string[] = [];

  switch (input.decision) {
    case "reject":
      status = "rejected";
      break;
    case "defer":
      status = "deferred";
      break;
    case "request_evidence":
      status = "open"; // stays open, decision recorded for the timeline
      break;
    case "approve":
    case "modify": {
      // Compute the full approval chain server-side from recorded decisions.
      const decisions = await db
        .select()
        .from(s.iepRecommendationDecisions)
        .where(eq(s.iepRecommendationDecisions.recommendationId, reco.id));
      const team = await db
        .select()
        .from(s.iepTeamMembers)
        .where(and(eq(s.iepTeamMembers.tenantId, actor.tenantId), eq(s.iepTeamMembers.profileId, reco.profileId), eq(s.iepTeamMembers.active, true)));
      const approvals = new Set(
        decisions.filter((d) => d.decision === "approve" || d.decision === "modify").map((d) => d.personId),
      );
      const staffApproved = team.some((m) => m.canApprove && !m.canConsent && approvals.has(m.personId));
      const parentApproved = team.some((m) => m.canConsent && approvals.has(m.personId));
      if (!staffApproved) awaiting.push("staff approval");
      if (requires.consent && !parentApproved) awaiting.push("parent consent");
      if (requires.meeting) {
        const meetings = await db.select().from(s.iepMeetings).where(eq(s.iepMeetings.profileId, reco.profileId));
        const meetingAfter = meetings.some((m) => m.createdAt >= reco.createdAt);
        if (!meetingAfter) awaiting.push("team meeting record");
      }

      if (awaiting.length === 0) {
        status = input.decision === "modify" ? "modified" : "approved";
        await db
          .update(s.iepRecommendations)
          .set({
            status,
            patch: patch as unknown as Record<string, unknown>[],
            decidedBy: actor.id,
            decidedAt: new Date(),
            decisionNote: input.note?.trim() ?? "",
            updatedAt: new Date(),
          })
          .where(eq(s.iepRecommendations.id, reco.id));
        const saga = await startApplySaga(db, actor.tenantId, reco.id, actor.id);
        applied = saga.state === "completed";
        // The saga owns the terminal status (applied | superseded |
        // approved-awaiting-signatures | approved-retryable) — read it back
        // rather than overwriting what the saga journaled.
        const [fresh] = await db
          .select({ status: s.iepRecommendations.status })
          .from(s.iepRecommendations)
          .where(eq(s.iepRecommendations.id, reco.id));
        status = fresh?.status ?? status;
        sagaRan = true;
      } else {
        // Partial chain: keep open, record progress for the inbox UI.
        status = "open";
      }
      break;
    }
  }

  if (!sagaRan && !applied && status !== reco.status) {
    await db
      .update(s.iepRecommendations)
      .set({ status, decidedBy: actor.id, decidedAt: new Date(), decisionNote: input.note?.trim() ?? "", updatedAt: new Date() })
      .where(eq(s.iepRecommendations.id, reco.id));
  }

  await publish(db, {
    type: EVENTS.IEP_RECOMMENDATION_DECIDED,
    tenantId: actor.tenantId,
    subjectId: learnerId,
    source: "iep-recommender",
    payload: { recommendationId: reco.id, decision: input.decision, status, awaiting, applied },
  });

  return { recommendationId: reco.id, status, applied, awaiting };
}

/* ── expiry sweep ──────────────────────────────────────────────────────────── */

/** Archive expired recommendations (idempotent; call from cron or on reads). */
export async function expireRecommendations(db: Db, tenantId?: string): Promise<number> {
  const conds = [lte(s.iepRecommendations.expiresAt, new Date()), eq(s.iepRecommendations.status, "open")];
  if (tenantId) conds.push(eq(s.iepRecommendations.tenantId, tenantId));
  const rows = await db
    .update(s.iepRecommendations)
    .set({ status: "expired", updatedAt: new Date() })
    .where(and(...conds))
    .returning({ id: s.iepRecommendations.id, tenantId: s.iepRecommendations.tenantId, learnerId: s.iepRecommendations.learnerId });
  for (const row of rows) {
    await publish(db, {
      type: EVENTS.IEP_RECOMMENDATION_EXPIRED,
      tenantId: row.tenantId,
      subjectId: row.learnerId,
      source: "iep-recommender",
      payload: { recommendationId: row.id },
    });
  }
  return rows.length;
}

/* ── reads ─────────────────────────────────────────────────────────────────── */

export async function listRecommendations(db: Db, actor: Actor, filter: { learnerId?: string; status?: string } = {}) {
  await expireRecommendations(db, actor.tenantId);
  const conds = [eq(s.iepRecommendations.tenantId, actor.tenantId)];
  if (filter.learnerId) conds.push(eq(s.iepRecommendations.learnerId, filter.learnerId));
  if (filter.status) conds.push(eq(s.iepRecommendations.status, filter.status));
  const rows = await db
    .select()
    .from(s.iepRecommendations)
    .where(and(...conds))
    .orderBy(desc(s.iepRecommendations.createdAt));
  // Relationship-scope the list (parents/teachers see only their learners).
  //
  // O37: a parent or caregiver walking the tenant-wide inbox is scoped by
  // ONE read of the learners they may read (readableLearnerIds), never by a
  // per-row scope check. Per row, every recommendation about another
  // family's learner was a guardian-scope MISS, and each miss asked
  // family-svc for the parent's roster (bounded only by the 5 s per-parent
  // floor), so a parent who kept opening the inbox drove one roster fetch per
  // 5 s for learners that were never theirs. The set is the same rule the
  // per-row check applies (guardianIds, plus a caregiver's accepted grants).
  // A caregiver's grant counts even for a learner with no local row
  // (includeUnmirroredGrants), as caregiverHasAcceptedGrant did per row: the
  // rows are already scoped to the actor's tenant, so this shows nothing the
  // per-row check did not. A parent's learner the BFF has not mirrored yet
  // appears once any per-learner read (or the filtered read below) mirrors it.
  //
  // A read filtered to ONE learner keeps the per-learner check, so it still
  // mirrors a just-accepted learner on a miss. Other roles keep the per-row
  // check: it asks no guardian roster for them.
  if (isReadScopedRole(actor.role) && !filter.learnerId) {
    const readable = await readableLearnerIds(db, actor, { includeUnmirroredGrants: true });
    if (readable === null) return rows;
    return rows.filter((row) => readable.has(row.learnerId));
  }
  const visible: s.IepRecommendationRow[] = [];
  for (const row of rows) {
    if (await assertCanReadLearner(db, actor, row.learnerId)) visible.push(row);
  }
  return visible;
}

/* ── wiring ────────────────────────────────────────────────────────────────── */

export function registerRecommendationEngine(): void {
  subscribeDurable(EVENTS.PROBE_RECORDED, "iep-reco-on-probe", onProbeRecorded);
  subscribeDurable(EVENTS.MASTERY_UPDATED, "iep-reco-on-mastery", onMasteryUpdated);
  subscribeDurable(EVENTS.CAREGIVER_OBSERVATION_CREATED, "iep-reco-on-observation", onObservationCreated);
  subscribeDurable(EVENTS.ASSESSMENT_SUBMITTED, "iep-reco-on-reassessment", onReassessment);
  subscribeDurable(EVENTS.ASSESSMENT_BASELINE_COMPLETED, "iep-reco-on-rebaseline", onReassessment);
}
