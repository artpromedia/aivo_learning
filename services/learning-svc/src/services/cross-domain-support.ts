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
 * per-tenant `AIVO_FEATURE_CROSS_DOMAIN_SUPPORT` gate (default off).
 */
import { and, eq, gte, inArray, desc } from "drizzle-orm";
import { enqueueAdaptiveEvent, evidenceAdjudications, lessonSessions, mainBrainFindings } from "@aivo/db";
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

const SCORED = new Set(["mcq", "guided", "order", "speak", "exit", "manipulate", "ink", "pads", "move"]);

interface ShellLike {
  tutorSlug?: string;
  lesson?: { skillCode?: string; steps?: Array<{ id: string; kind: string; objectiveRole?: string; constructId?: string; isCheck?: boolean; purpose?: string }> };
  state?: { outcomes?: Array<{ stepId: string; kind: string; result: string; attempts: number; hintsUsed: number; practice?: string; answeredAt: string }>; responseMethod?: string };
  renderProfile?: { readAloudAuto?: boolean };
  graphSkillIds?: string[] | null;
  languages?: { instructionLanguage?: string } | null;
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
        supportsDelivered: shell.renderProfile?.readAloudAuto ? ["read_aloud"] : [],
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
  const observations = await loadSourceObservations(db, scope, input.now);
  const projection = projectSharedCapabilities(scope, observations, input.now);
  const plan = planCrossDomainSupport({
    target: { subject: policy.slug, skillId: targetSkillId },
    targetConstructs: policy.defaultTaskConstructs,
    relations: relations(),
    projection,
    hypotheses: await loadHypotheses(db, scope, targetSkillId),
    // The tenant opted in (gate). Learner/adult declines are not yet stored
    // anywhere this can read — see the evidence ledger's open items.
    controls: { crossDomainPermitted: true },
    now: input.now,
  });
  return { plan, receipt: receiptOf(plan) };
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
  const steps = new Map((input.shell.lesson?.steps ?? []).map((s) => [s.id, s]));
  const check = (input.shell.state?.outcomes ?? []).find((o) => {
    const step = steps.get(o.stepId);
    return step && !o.stepId.startsWith("xd-") && step.objectiveRole !== "bridge" && (step.isCheck || step.purpose === "independent_check");
  });
  const outcome = check ? trialOutcomeFor(check) : "not_observed";
  let n = 0;
  for (const a of actions) {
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
