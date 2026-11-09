/**
 * Cross-domain learning support — learning-svc's part (prepare + completion).
 *
 * Reuses the existing owners; adds no store:
 *   - SOURCE evidence = this learner's own committed lesson-shell outcomes
 *     (`lesson_sessions`, tenant + learner scoped), with F1 adjudications
 *     applied (a retracted answer is excluded, a re-graded one uses the
 *     corrected verdict). Ids only leave this module — never raw answers;
 *   - TRANSFER HYPOTHESES = the learner-scoped Main Brain findings
 *     (`main_brain_findings`, finding_type `transfer_hypothesis`) that
 *     recommendation-svc owns; read here so the planner does not re-offer a
 *     strategy the target evidence rejected;
 *   - TRIAL OUTCOMES leave through the transactional outbox
 *     (`learning.transfer_trial` → recommendation-svc), in the completion
 *     transaction, idempotent per (session, relation).
 *
 * The target lesson is resolved by its own authority BEFORE this runs; the
 * plan never changes the target, blocks it or credits it. Behind the
 * per-tenant `AIVO_FEATURE_CROSS_DOMAIN_SUPPORT` gate (default on; kill
 * switch AIVO_KILL_CROSS_DOMAIN_SUPPORT).
 */
import { and, eq, gte, inArray, desc, isNull } from "drizzle-orm";
import {
  consents,
  crossDomainSupportControls,
  enqueueAdaptiveEvent,
  evidenceAdjudications,
  learningContentReviews,
  lessonSessions,
  lessonShellEvents,
  mainBrainFindings,
} from "@aivo/db";
import {
  CROSS_DOMAIN_RELATIONS,
  planCrossDomainSupport,
  projectSharedCapabilities,
  subjectAccessPolicyForTask,
  trialOutcomeFor,
  type CrossDomainRelation,
  type CrossDomainSupportPlan,
  type SourceObservation,
  type TransferHypothesis,
} from "@aivo/pedagogy";
import { normalizeCurriculumSkillId } from "@aivo/skill-graphs";
import { relationIsServable } from "@aivo/pedagogy";
import { baseRelationCatalogue, noBridgeItem, relationItems } from "./content-review/cross-domain-items.js";
import { deriveItemState, loadReviewerSubjects } from "./content-review/status.js";
import { getSkillCatalogue } from "./skill-catalogue.js";

const WINDOW_DAYS = 90;
const MAX_SESSIONS = 60;

let relationsOverride: readonly CrossDomainRelation[] | null = null;
/** Test hook: serve a FIXTURE relation set (null restores the shipped catalogue). */
export function setCrossDomainRelationsForTests(relations: readonly CrossDomainRelation[] | null): void {
  relationsOverride = relations;
}
function relations(): readonly CrossDomainRelation[] {
  return relationsOverride ?? CROSS_DOMAIN_RELATIONS;
}

/**
 * The relation catalogue with each relation's review state taken from the
 * qualified human review record (`learning_content_reviews`, kind
 * `cross_domain_relation`) for its CURRENT digest — the only way a relation
 * becomes `reviewed`. The code-level review flag is never trusted to be
 * `reviewed` by itself; an edit to a relation returns it to `proposed`.
 * A reviewed relation must be re-reviewed a year after its latest approval.
 */
export async function effectiveRelations(db: any): Promise<CrossDomainRelation[]> {
  if (relationsOverride) return [...relationsOverride];
  const base = baseRelationCatalogue();
  const items = relationItems(base);
  let rows: any[] = [];
  try {
    rows = await db
      .select()
      .from(learningContentReviews)
      .where(and(eq(learningContentReviews.contentKind, "cross_domain_relation"), inArray(learningContentReviews.contentKey, base.map((r) => r.id))));
  } catch {
    rows = []; // unreadable review record → nothing is reviewed (fail closed)
  }
  const subjects = await loadReviewerSubjects(db);
  return base.map((r) => {
    const item = items.find((i) => i.key === r.id);
    if (!item) return { ...r, review: { status: "proposed" as const, reviewer: null, reviewBy: null } };
    const state = deriveItemState(item, rows, subjects);
    if (state.status !== "reviewed" || state.approvals.length === 0) {
      return { ...r, review: { status: r.review.status === "retired" ? "retired" as const : "proposed" as const, reviewer: null, reviewBy: null } };
    }
    const latest = [...state.approvals].sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))[0]!;
    return {
      ...r,
      review: {
        status: "reviewed" as const,
        reviewer: {
          reviewerId: state.approvals.map((a) => a.reviewerName).join("; "),
          role: state.approvals.map((a) => a.qualification).join("; "),
          decidedAt: latest.reviewedAt,
          rubricVersion: `learning-content-review/v1:${item.digest.slice(0, 16)}`,
        },
        reviewBy: new Date(new Date(latest.reviewedAt).getTime() + 365 * 86_400_000).toISOString(),
      },
    };
  });
}

export interface CrossDomainPermission {
  permitted: boolean;
  reason: "granted" | "no_consent_record" | "consent_declined_or_revoked" | "consent_expired" | "declined_by_learner_or_adult" | "error";
  declinedRelationIds: string[];
  declinedSupports: string[];
}

const PERSONALIZATION_CONSENT_TYPES = ["child_data_collection", "ai_personalization"] as const;

/**
 * Whether THIS learner's other-subject evidence may shape their lessons
 * now. Two authorities, both fail closed:
 *   - the canonical consent ledger (`consents`): the latest decision of each
 *     consent type that authorizes `runtime-personalization`
 *     (@aivo/aivo-intelligence-contracts CONSENT_TYPE_PURPOSES). At least one
 *     must be an active grant, and none may be a later decline/revocation;
 *     no record, an expired grant or a read error → not permitted;
 *   - the learner's / adult's own controls (`cross_domain_support_controls`):
 *     an active `all` decline turns it off; `relation` / `support` declines
 *     remove just that relation or support.
 */
export async function crossDomainPermission(db: any, scope: { tenantId: string; learnerId: string }, now: Date): Promise<CrossDomainPermission> {
  const none = { declinedRelationIds: [] as string[], declinedSupports: [] as string[] };
  try {
    const rows: Array<Record<string, any>> = await db
      .select()
      .from(consents)
      .where(and(eq(consents.subjectId, scope.learnerId), inArray(consents.consentType, [...PERSONALIZATION_CONSENT_TYPES])))
      .orderBy(desc(consents.createdAt));
    const latest = new Map<string, Record<string, any>>();
    for (const r of rows) if (!latest.has(r.consentType)) latest.set(r.consentType, r);
    if (latest.size === 0) return { permitted: false, reason: "no_consent_record", ...none };
    const decisions = [...latest.values()];
    if (decisions.some((r) => r.granted !== true || r.revokedAt != null)) return { permitted: false, reason: "consent_declined_or_revoked", ...none };
    const active = decisions.some(
      (r) =>
        (r.effectiveFrom == null || new Date(r.effectiveFrom).getTime() <= now.getTime()) &&
        (r.effectiveUntil == null || new Date(r.effectiveUntil).getTime() > now.getTime()),
    );
    if (!active) return { permitted: false, reason: "consent_expired", ...none };

    const controls: Array<{ scope: string; target: string | null }> = await db
      .select({ scope: crossDomainSupportControls.scope, target: crossDomainSupportControls.target })
      .from(crossDomainSupportControls)
      .where(
        and(
          eq(crossDomainSupportControls.tenantId, scope.tenantId),
          eq(crossDomainSupportControls.learnerId, scope.learnerId),
          isNull(crossDomainSupportControls.revokedAt),
        ),
      );
    const declinedRelationIds = controls.filter((c) => c.scope === "relation" && c.target).map((c) => c.target!);
    const declinedSupports = controls.filter((c) => c.scope === "support" && c.target).map((c) => c.target!);
    if (controls.some((c) => c.scope === "all")) return { permitted: false, reason: "declined_by_learner_or_adult", declinedRelationIds, declinedSupports };
    return { permitted: true, reason: "granted", declinedRelationIds, declinedSupports };
  } catch {
    return { permitted: false, reason: "error", ...none };
  }
}

const SCORED = new Set(["mcq", "guided", "order", "speak", "exit", "manipulate", "ink", "pads", "move"]);

interface ShellLike {
  tutorSlug?: string;
  lesson?: { skillCode?: string; steps?: Array<{ id: string; kind: string; objectiveRole?: string; constructId?: string; isCheck?: boolean; purpose?: string }> };
  state?: { outcomes?: Array<{ stepId: string; kind: string; result: string; attempts: number; hintsUsed: number; practice?: string; answeredAt: string }>; responseMethod?: string };
  renderProfile?: { readAloudAuto?: boolean };
  graphSkillIds?: string[] | null;
  languages?: { instructionLanguage?: string } | null;
}

/**
 * What was delivered on one item: a per-step record decides; with none, an
 * item served where read-aloud was not even available was read by the
 * learner, and an item served with read-aloud available but unrecorded is
 * UNKNOWN (kept as skill evidence, kept out of the access facets).
 */
function deliveryOf(record: "delivered" | "not_delivered" | undefined, readAloudAvailable: boolean): { supportsDelivered: string[]; deliveryKnown: boolean } {
  if (record === "delivered") return { supportsDelivered: ["read_aloud"], deliveryKnown: true };
  if (record === "not_delivered") return { supportsDelivered: [], deliveryKnown: true };
  return readAloudAvailable ? { supportsDelivered: [], deliveryKnown: false } : { supportsDelivered: [], deliveryKnown: true };
}

/** This learner's qualified source observations across their other lessons. */
export async function loadSourceObservations(
  db: any,
  scope: { tenantId: string; learnerId: string },
  now: Date,
  opts: { excludeSessionId?: string } = {},
): Promise<SourceObservation[]> {
  const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);
  const rows: Array<{ id: string; sessionData: unknown }> = await db
    .select({ id: lessonSessions.id, sessionData: lessonSessions.sessionData })
    .from(lessonSessions)
    .where(and(eq(lessonSessions.tenantId, scope.tenantId), eq(lessonSessions.learnerId, scope.learnerId), gte(lessonSessions.startedAt, since)))
    .orderBy(desc(lessonSessions.startedAt))
    .limit(MAX_SESSIONS);
  // Per-step support delivery records (support_delivery_reported events):
  // the ONLY evidence that read-aloud was actually delivered on an item.
  const delivered = new Map<string, "delivered" | "not_delivered">();
  const sessionIds = rows.map((r) => r.id).filter((id) => id !== opts.excludeSessionId);
  if (sessionIds.length) {
    const events: Array<{ sessionId: string; stepId: string | null; payload: any; createdAt: Date }> = await db
      .select({ sessionId: lessonShellEvents.lessonSessionId, stepId: lessonShellEvents.stepId, payload: lessonShellEvents.payload, createdAt: lessonShellEvents.createdAt })
      .from(lessonShellEvents)
      .where(
        and(
          eq(lessonShellEvents.learnerId, scope.learnerId),
          eq(lessonShellEvents.eventType, "support_delivery_reported"),
          inArray(lessonShellEvents.lessonSessionId, sessionIds),
        ),
      );
    for (const e of events.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
      if (!e.stepId || e.payload?.supportKey !== "read_aloud" || e.payload?.stale) continue;
      const state = String(e.payload?.state ?? "");
      if (state === "presented" || state === "used" || state === "restored") delivered.set(`${e.sessionId}:${e.stepId}`, "delivered");
      else if (state === "unavailable") delivered.set(`${e.sessionId}:${e.stepId}`, "not_delivered");
    }
  }
  const out: SourceObservation[] = [];
  for (const row of rows) {
    if (row.id === opts.excludeSessionId) continue;
    const shell = (row.sessionData as { lessonShell?: ShellLike } | null)?.lessonShell;
    if (!shell?.tutorSlug || !shell.lesson || !shell.state) continue;
    const policy = subjectAccessPolicyForTask({ tutorSlug: shell.tutorSlug, skillCode: shell.lesson.skillCode ?? null });
    const primary = shell.graphSkillIds?.[0] ? normalizeCurriculumSkillId(shell.graphSkillIds[0]) : null;
    if (!policy) continue;
    const steps = new Map((shell.lesson.steps ?? []).map((s) => [s.id, s]));
    for (const o of shell.state.outcomes ?? []) {
      if (!SCORED.has(o.kind)) continue;
      const step = steps.get(o.stepId);
      const skillId = step?.objectiveRole === "bridge" && step.constructId ? normalizeCurriculumSkillId(step.constructId) : primary;
      if (!skillId) continue;
      out.push({
        evidenceId: `${row.id}:${o.stepId}`,
        ...scope,
        subject: policy.slug,
        skillId,
        result: o.result === "correct" || o.result === "incorrect" || o.result === "support" ? o.result : "accepted",
        independence: o.practice === "guided" ? "guided" : o.hintsUsed > 0 || o.attempts > 1 ? "supported" : "independent",
        ...deliveryOf(delivered.get(`${row.id}:${o.stepId}`), Boolean(shell.renderProfile?.readAloudAuto)),
        observedAt: o.answeredAt,
        valid: true,
      });
    }
  }
  if (out.length === 0) return out;
  // F1 corrections: retracted evidence is excluded, re-graded evidence uses the corrected truth.
  const adjudications: Array<{ ref: string; adjudication: string; corrected: unknown }> = await db
    .select({ ref: evidenceAdjudications.evidenceRef, adjudication: evidenceAdjudications.adjudication, corrected: evidenceAdjudications.corrected })
    .from(evidenceAdjudications)
    .where(and(eq(evidenceAdjudications.learnerId, scope.learnerId), inArray(evidenceAdjudications.evidenceRef, out.map((o) => o.evidenceId))));
  const byRef = new Map(adjudications.map((a) => [a.ref, a]));
  return out.map((o) => {
    const a = byRef.get(o.evidenceId);
    if (!a) return o;
    if (a.adjudication === "retract") return { ...o, valid: false };
    const correct = (a.corrected as { correct?: unknown } | null)?.correct;
    if (a.adjudication === "correct" && typeof correct === "boolean") return { ...o, result: correct ? "correct" : "incorrect" };
    return o;
  });
}

async function loadHypotheses(db: any, scope: { tenantId: string; learnerId: string }, targetSkillId: string): Promise<TransferHypothesis[]> {
  const rows: Array<{ currentState: unknown }> = await db
    .select({ currentState: mainBrainFindings.currentState })
    .from(mainBrainFindings)
    .where(
      and(
        eq(mainBrainFindings.tenantId, scope.tenantId),
        eq(mainBrainFindings.learnerId, scope.learnerId),
        eq(mainBrainFindings.findingType, "transfer_hypothesis"),
        eq(mainBrainFindings.skillId, targetSkillId),
        eq(mainBrainFindings.status, "open"),
      ),
    );
  return rows.map((r) => (r.currentState as { hypothesis?: TransferHypothesis } | null)?.hypothesis).filter((h): h is TransferHypothesis => Boolean(h));
}

/** The server-held receipt persisted with the serve (ids and decisions only — no learner prose). */
export interface CrossDomainReceipt {
  schema: CrossDomainSupportPlan["schema"];
  target: CrossDomainSupportPlan["target"];
  pins: CrossDomainSupportPlan["pins"];
  actions: Array<{
    kind: string;
    relationId: string | null;
    relationVersion: number | null;
    sourceSkillId: string | null;
    supports: string[];
    sourceEvidenceIds: string[];
    provisional: boolean;
  }>;
  considered: CrossDomainSupportPlan["considered"];
  uncertainty: CrossDomainSupportPlan["uncertainty"];
  assessmentSupports: string[];
  creditPolicy: "none";
  /** Why other-subject evidence was (not) used: consent + learner/adult controls. */
  permission?: { permitted: boolean; reason: CrossDomainPermission["reason"] };
}

export function receiptOf(plan: CrossDomainSupportPlan, rels: readonly CrossDomainRelation[] = relations()): CrossDomainReceipt {
  return {
    schema: plan.schema,
    target: plan.target,
    pins: plan.pins,
    actions: plan.actions.map((a) => ({
      kind: a.kind,
      relationId: a.relationId,
      relationVersion: a.relationVersion,
      sourceSkillId: a.relationId ? (rels.find((r) => r.id === a.relationId)?.source.skillId ?? null) : null,
      supports: [...a.supports],
      sourceEvidenceIds: [...a.sourceEvidenceIds],
      provisional: a.provisional,
    })),
    considered: plan.considered,
    uncertainty: plan.uncertainty,
    assessmentSupports: [...plan.assessmentSupports],
    creditPolicy: "none",
  };
}

/**
 * Plan cross-domain support for a target lesson whose skill the target
 * authority already resolved. Null when the served lesson has no canonical
 * target skill (nothing to bind a plan to).
 */
export async function planCrossDomainForPrepare(
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlug: string; skillCode: string | null; graphSkillIds: readonly string[]; now: Date },
): Promise<{ plan: CrossDomainSupportPlan; receipt: CrossDomainReceipt } | null> {
  const targetSkillId = input.graphSkillIds[0] ? normalizeCurriculumSkillId(input.graphSkillIds[0]) : null;
  const policy = subjectAccessPolicyForTask({ tutorSlug: input.tutorSlug, skillCode: input.skillCode });
  if (!targetSkillId || !policy) return null;
  const scope = { tenantId: input.tenantId, learnerId: input.learnerId };
  const permission = await crossDomainPermission(db, scope, input.now);
  const rels = await effectiveRelations(db);
  // Without permission no other-subject evidence is even read.
  const observations = permission.permitted ? await loadSourceObservations(db, scope, input.now) : [];
  const projection = projectSharedCapabilities(scope, observations, input.now);
  const plan = planCrossDomainSupport({
    target: { subject: policy.slug, skillId: targetSkillId },
    targetConstructs: policy.defaultTaskConstructs,
    relations: rels,
    projection,
    hypotheses: permission.permitted ? await loadHypotheses(db, scope, targetSkillId) : [],
    controls: {
      crossDomainPermitted: permission.permitted,
      declinedRelationIds: permission.declinedRelationIds,
      declinedSupports: permission.declinedSupports,
    },
    now: input.now,
  });
  return { plan, receipt: { ...receiptOf(plan, rels), permission: { permitted: permission.permitted, reason: permission.reason } } };
}

/**
 * At completion (inside the completion transaction): one transfer-trial
 * outbox row per served relation bridge, scored from the TARGET lesson's
 * own independent check. Idempotent per (session, relation).
 */
export async function emitTransferTrials(
  tx: any,
  input: { sessionId: string; tenantId: string; learnerId: string; receipt: CrossDomainReceipt | null | undefined; shell: ShellLike; now: Date },
): Promise<number> {
  const actions = (input.receipt?.actions ?? []).filter((a) => a.relationId && a.sourceSkillId);
  if (!input.receipt || actions.length === 0) return 0;
  // Permission is re-checked at completion: a consent withdrawal or a decline
  // made during the lesson stops the trial from being recorded (the lesson's
  // own evidence still reaches its owner through its own outbox rows).
  const permission = await crossDomainPermission(tx, { tenantId: input.tenantId, learnerId: input.learnerId }, input.now);
  if (!permission.permitted) return 0;
  const declined = new Set(permission.declinedRelationIds);
  const steps = new Map((input.shell.lesson?.steps ?? []).map((s) => [s.id, s]));
  const check = (input.shell.state?.outcomes ?? []).find((o) => {
    const step = steps.get(o.stepId);
    return step && !o.stepId.startsWith("xd-") && step.objectiveRole !== "bridge" && (step.isCheck || step.purpose === "independent_check");
  });
  const outcome = check ? trialOutcomeFor(check) : "not_observed";
  let n = 0;
  for (const a of actions) {
    if (declined.has(a.relationId!)) continue;
    const res = await enqueueAdaptiveEvent(tx, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventType: "learning.transfer_trial",
      aggregateType: "lesson_session",
      aggregateId: input.sessionId,
      payload: {
        trialId: `${input.sessionId}:${a.relationId}`,
        sessionId: input.sessionId,
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        relationId: a.relationId,
        relationVersion: a.relationVersion,
        sourceSkillId: a.sourceSkillId,
        targetSkillId: input.receipt.target.skillId,
        targetSubject: input.receipt.target.subject,
        sourceEvidenceIds: a.sourceEvidenceIds,
        outcome,
        targetEvidenceIds: check ? [`${input.sessionId}:${check.stepId}`] : [],
        context: {
          supports: [...new Set([...a.supports, ...input.receipt.assessmentSupports])],
          responseMethod: input.shell.state?.responseMethod ?? null,
          instructionLanguage: input.shell.languages?.instructionLanguage ?? "en",
        },
        at: input.now.toISOString(),
      },
      sourceService: "learning-svc",
      audience: "recommendation-svc",
      targetPath: "/api/recommendations/internal/transfer-trials",
      idempotencyKey: `transfer-trial:${input.sessionId}:${a.relationId}`,
    });
    if (res.enqueued) n += 1;
  }
  return n;
}


/**
 * The full-topic cross-domain review ledger from the LIVE review record:
 * every catalogue skill is reviewed_relation (a servable relation names it),
 * no_valid_bridge (a qualified reviewer's current decision), proposed_only,
 * or not_reviewed. The same denominators as the committed ledger
 * (scripts/curriculum/cross-domain-coverage.mjs), with DB decisions applied.
 */
export async function crossDomainCoverage(db: any, now: Date = new Date()) {
  const catalogue = getSkillCatalogue();
  const rels = await effectiveRelations(db);
  const decisionRows: any[] = await db.select().from(learningContentReviews).where(eq(learningContentReviews.contentKind, "cross_domain_no_bridge"));
  const noBridge = new Set<string>();
  const subjects = await loadReviewerSubjects(db);
  for (const key of new Set(decisionRows.map((r) => r.contentKey as string))) {
    const item = noBridgeItem(key, rels);
    if (item && deriveItemState(item, decisionRows, subjects).status === "reviewed") noBridge.add(item.key);
  }
  const reviewed = new Set<string>();
  const proposed = new Set<string>();
  for (const r of rels) {
    const bucket = relationIsServable(r, now) ? reviewed : r.review.status === "retired" ? null : proposed;
    if (!bucket) continue;
    bucket.add(r.source.skillId);
    bucket.add(r.target.skillId);
  }
  const STATUSES = ["reviewed_relation", "no_valid_bridge", "proposed_relation_only", "not_reviewed"] as const;
  const bySubject: Record<string, Record<string, number>> = {};
  const totals: Record<string, number> = { required: 0, reviewed_relation: 0, no_valid_bridge: 0, proposed_relation_only: 0, not_reviewed: 0 };
  for (const skill of catalogue.skills) {
    const status = reviewed.has(skill.id) ? "reviewed_relation" : noBridge.has(skill.id) ? "no_valid_bridge" : proposed.has(skill.id) ? "proposed_relation_only" : "not_reviewed";
    const b = (bySubject[skill.subject] ??= { required: 0, reviewed_relation: 0, no_valid_bridge: 0, proposed_relation_only: 0, not_reviewed: 0 });
    b.required += 1;
    b[status] += 1;
    totals.required += 1;
    totals[status] += 1;
  }
  return {
    schema: "cross-domain-coverage/v1",
    catalogueState: catalogue.state,
    statuses: STATUSES,
    totals,
    fullReady: catalogue.state === "available" && totals.required > 0 && totals.reviewed_relation + totals.no_valid_bridge === totals.required,
    bySubject,
    relations: rels.map((r) => ({ id: r.id, kind: r.kind, source: r.source.skillId, target: r.target.skillId, review: r.review.status, servable: relationIsServable(r, now) })),
  };
}
