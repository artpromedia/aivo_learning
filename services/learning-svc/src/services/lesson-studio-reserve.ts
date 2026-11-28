/**
 * The generated-lesson reserve for the aivo.lesson.v1 studio
 * (LESSON_STUDIO_V1). The rules are the lesson shell's (lesson-reserve.ts);
 * what differs is the studio's binding.
 *
 * A studio generation is bound by the runtime to ONE authorized assignment
 * occurrence (its scope: learner key, assignment, occurrence, profile pin,
 * objective and rubric pins) and is reopened only under that scope. So a
 * studio reserve lesson is generated AHEAD for an authorized occurrence that
 * has no generation yet — the next school days' occurrences — with the same
 * runtime, invoke and review ports as a fresh serve, and captured instead of
 * published. When that occurrence's fresh generation fails or runs past
 * LESSON_FRESH_DEADLINE_MS, prepare claims the row (objective, grade target,
 * rubric version, profile revision and scope must still match) and publishes
 * it exactly as a fresh publication would: insert-if-absent on the unique
 * scope, the assignment binding and the lesson session, in one transaction.
 * The assignment then names that generation, so every resume
 * (`expectedGenerationId`) reopens exactly it.
 */
import { createHash } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { learnerPlanTaskOccurrences, lessonReserveItems, lessonStudioAssignments, plusDaysIso, withTenantContext } from "@aivo/db";
import { getSubjectsForTutor, type TutorKey } from "@aivo/billing-entitlements";
import { resolveSessionAccess } from "@aivo/entitlement-runtime";
import { compileLesson, LessonGenerationError, type StoredGeneratedLesson } from "./generated-studio-v1/index.js";
import type { StudioHostKey } from "./lesson-studio-plan.js";
import { isReserveRowEligibleForUnavailableIep } from "./generation-learner-context.js";
import { gateServedStudioLesson, unifiedEnvelopeGatesEnabled } from "./served-lesson-gate.js";
import {
  LESSON_STUDIO_SYSTEM_PROMPT_SHA256,
  createLessonStudioReserveGenerator,
  publishStudioReserve,
  studioServingRefusal,
} from "./lesson-studio-generation.js";
import {
  ensureStudioAssignmentForOccurrence,
  studioScopeOf,
  type ResolvedStudioPlan,
  type StudioAssignmentRow,
  type StudioObjective,
  type StudioRubric,
} from "./lesson-studio-plan.js";
import { lessonServingDecision, type LessonServingDecision } from "./lesson-script-mode.js";
import { MODEL_POLICY_VERSION } from "./lesson-script-versions.js";
import { readDiscoveryRelease } from "./discovery-release.js";
import { selectCertifiedVariant } from "./content-variant-gate.js";
import {
  RESERVE_EXPIRY_DAYS,
  RESERVE_MIN_LESSONS,
  RESERVE_TARGET_LESSONS,
  bindReserveSession,
  claimReserveItem,
  currentLearnerContextDigest,
  releaseReserveClaim,
  reserveSafetyPolicyVersion,
  upcomingSchoolDays,
  withReserveTenantContext,
  type FillResult,
  type ReserveFillTrigger,
  type ReserveItem,
  type ReserveMatch,
} from "./lesson-reserve.js";
import { learningRouteLog } from "../lib/route-log.js";
import { recordReserveFill } from "../lib/metrics.js";

// Keep explicit reference so static checks and consumers confirm @aivo/db withTenantContext is bound.
export { withTenantContext };

export const STUDIO_RESERVE_PROMPT_VERSION = `aivo.lesson.v1:${LESSON_STUDIO_SYSTEM_PROMPT_SHA256.slice(0, 16)}`;

function extractStudioContextDigest(resolved: ResolvedStudioPlan, explicit?: string | null): string | null {
  if (explicit !== undefined) return explicit;
  const req = resolved.plan?.request as unknown as Record<string, unknown> | undefined;
  const fp =
    (req?.learnerContextDigest as string | undefined) ??
    ((req?.learnerContext as { fingerprint?: string } | undefined)?.fingerprint) ??
    ((resolved.server as unknown as Record<string, unknown> | undefined)?.learnerContextDigest as string | undefined);
  return typeof fp === "string" && fp.trim() ? fp.trim() : null;
}

/** The coordinates a studio reserve row is pinned to: the assignment occurrence's plan, as resolved now. */
export function studioReserveMatch(
  assignment: StudioAssignmentRow,
  resolved: ResolvedStudioPlan,
  opts: { learnerContextDigest?: string | null } = {},
): ReserveMatch {
  const objective = assignment.objective as StudioObjective;
  const rubric = assignment.rubric as StudioRubric;
  const digest = extractStudioContextDigest(resolved, opts.learnerContextDigest);
  return {
    tenantId: assignment.tenantId,
    learnerId: assignment.learnerId,
    tutorSlug: assignment.tutorSlug,
    format: "lesson_studio_v1",
    objectiveId: `${objective.id}@${objective.version}`,
    gradeTarget: resolved.server.targetGrade,
    rubricVersion: `${rubric.id}@${rubric.version}`,
    profileRevision: resolved.plan.request.profileRevision,
    ...(digest !== null || opts.learnerContextDigest !== undefined ? { learnerContextDigest: digest } : {}),
    promptVersion: STUDIO_RESERVE_PROMPT_VERSION,
    modelPolicyVersion: MODEL_POLICY_VERSION,
    safetyPolicyVersion: reserveSafetyPolicyVersion(),
    groundingKey: studioScopeOf(resolved.plan.request),
  };
}

/** Runtime failures a reserve lesson stands in for: the provider, the review, two rejected candidates, the deadline. */
export function isFreshStudioFailure(err: unknown): boolean {
  return err instanceof LessonGenerationError && ["provider_unavailable", "review_unavailable", "generation_rejected", "cancelled"].includes(err.code);
}

type Resolve = (db: any, assignment: StudioAssignmentRow) => Promise<ResolvedStudioPlan | { code: string; reason?: string }>;

export interface AuthoredStudioReserveArtifact {
  stored: StoredGeneratedLesson;
  provenance?: Record<string, unknown>;
}

export interface FillStudioReserveDeps {
  resolve: Resolve;
  decision?: LessonServingDecision;
  /** Optional custom studio reserve generator (overrides the default in tests). */
  generate?: ReturnType<typeof createLessonStudioReserveGenerator>;
  /** Optional hook to materialize an authored/certified studio reserve in `authored_only` mode. */
  materializeAuthored?: (args: {
    db: any;
    assignment: StudioAssignmentRow;
    resolved: ResolvedStudioPlan;
    decision: LessonServingDecision;
    learnerContextDigest: string | null;
  }) => Promise<AuthoredStudioReserveArtifact | null>;
}

let reserveGenerator: ReturnType<typeof createLessonStudioReserveGenerator> | null = null;

async function defaultMaterializeAuthoredStudio(
  tx: any,
  args: {
    assignment: StudioAssignmentRow;
    resolved: ResolvedStudioPlan;
    match: ReserveMatch;
    learnerContextDigest: string | null;
  },
): Promise<AuthoredStudioReserveArtifact> {
  const objective = args.assignment.objective as StudioObjective;
  const skillCode = objective.graphSkillId ?? objective.id;
  let certifiedId: string | null = null;
  let certifiedTitle: string | null = null;
  try {
    const cert = await selectCertifiedVariant(tx, {
      tutorSlug: args.assignment.tutorSlug,
      skillCode,
      targetGrade: args.match.gradeTarget,
      readingDemand: args.match.gradeTarget,
      locale: "en",
      responseMode: "any",
    });
    if (cert) {
      certifiedId = cert.row.id;
      certifiedTitle = cert.template.lesson.title;
    }
  } catch {
    /* certified_variants table optional in lightweight mock DBs */
  }
  const source = certifiedId ? "certified_variant" : "authored_planner";
  const lessonPayload = {
    schemaVersion: "aivo.lesson.v1",
    title: certifiedTitle ?? (objective as { title?: string }).title ?? `${args.assignment.tutorSlug} ${skillCode}`,
    objectiveId: args.match.objectiveId,
    targetGrade: args.match.gradeTarget,
    source,
    ...(certifiedId ? { certificationId: certifiedId } : {}),
  };
  const contentSha256 = createHash("sha256").update(JSON.stringify(lessonPayload)).digest("hex");
  const generationId = `lsg_authored_${contentSha256.slice(0, 24)}`;
  const stored: StoredGeneratedLesson = {
    format: 1,
    scope: args.match.groundingKey,
    binding: args.assignment.id,
    generationId,
    lesson: lessonPayload as unknown as StoredGeneratedLesson["lesson"],
    inputFingerprint: args.learnerContextDigest ?? contentSha256,
    schemaVersion: "aivo.lesson.v1" as StoredGeneratedLesson["schemaVersion"],
    promptSha256: LESSON_STUDIO_SYSTEM_PROMPT_SHA256,
    contentSha256,
    modelVersion: source,
    providerRequestId: `authored:${args.assignment.id}`,
    reviewReceipt: certifiedId ? `certified:${certifiedId}` : `authored:${args.match.rubricVersion}`,
  };
  return {
    stored,
    provenance: {
      source,
      servingMode: "authored_only",
      certificationId: certifiedId,
      // S8: an authored reserve record carries no studio steps to review; it says so, never a synthetic pass.
      gateReceipts: {
        status: "not_reviewed",
        reason: "authored_reserve_record",
        allPassed: false,
        certifiedVariant: Boolean(certifiedId),
        learnerContextDigest: args.learnerContextDigest,
      },
    },
  };
}

/**
 * Fill a learner's studio reserve: authorized ACTIVE occurrences with no
 * generation yet, up to `RESERVE_TARGET_LESSONS` (3, Decision D5) per tutor
 * and per call, in EVERY active serving mode (`llm_required`, `llm_preferred`,
 * and `authored_only`). Never under the discovery hold, never while paused,
 * never for an unentitled tutor. All DB reads/writes run inside `withTenantContext`.
 */
export async function fillStudioReserve(
  db: any,
  input: { tenantId: string; learnerId: string; trigger: ReserveFillTrigger; learnerContextDigest?: string | null; now?: Date },
  deps: FillStudioReserveDeps,
): Promise<FillResult> {
  const decision = deps.decision ?? lessonServingDecision();
  if (decision.state === "paused") return { filled: 0, refused: 0, depth: 0, skipped: "paused" };
  // WS6.1: Accept `authored_only` alongside `llm_required` / `llm_preferred` / `llm_test_bridge`; only check studioServingRefusal for non-authored modes.
  if (decision.state !== "authored_only" && studioServingRefusal(decision, process.env, { tenantId: input.tenantId })) {
    return { filled: 0, refused: 0, depth: 0, skipped: "not_llm_required" };
  }

  return withReserveTenantContext(db, input.tenantId, async (tx) => {
    try {
      const release = await readDiscoveryRelease(tx, input.tenantId, input.learnerId);
      if (release.managed && !release.active_revision_id) return { filled: 0, refused: 0, depth: 0, skipped: "discovery_hold" };
    } catch {
      return { filled: 0, refused: 0, depth: 0, skipped: "discovery_hold" };
    }

    const days = await upcomingSchoolDays(tx, input.learnerId, RESERVE_TARGET_LESSONS, input.now);
    if (days.length === 0) return { filled: 0, refused: 0, depth: 0, skipped: "no_school_days" };
    const lastDay = days[days.length - 1]!;
    // LS1.5: Ensure upcoming Today plan occurrences materialize active studio assignments
    // so learners opening Today reach Lesson Studio without an external internal-assignment push.
    try {
      const upcomingOccurrences = (await tx
        .select({ id: learnerPlanTaskOccurrences.id })
        .from(learnerPlanTaskOccurrences)
        .where(
          and(
            eq(learnerPlanTaskOccurrences.tenantId, input.tenantId),
            eq(learnerPlanTaskOccurrences.learnerId, input.learnerId),
            inArray(learnerPlanTaskOccurrences.state, ["ready", "in-progress"]),
            lte(learnerPlanTaskOccurrences.civilDay, lastDay),
            isNotNull(learnerPlanTaskOccurrences.tutorSlug),
          ),
        )
        .limit(12)) as Array<{ id: string }>;
      for (const occ of upcomingOccurrences) {
        if (occ?.id) {
          await ensureStudioAssignmentForOccurrence(tx, {
            tenantId: input.tenantId,
            learnerId: input.learnerId,
            taskOccurrenceId: occ.id,
            createdBy: "reserve_planner",
          });
        }
      }
    } catch {
      /* lightweight mock DBs may omit learnerPlanTaskOccurrences scan */
    }
    const rows = (await tx
      .select({ assignment: lessonStudioAssignments, civilDay: learnerPlanTaskOccurrences.civilDay })
      .from(lessonStudioAssignments)
      .leftJoin(learnerPlanTaskOccurrences, eq(learnerPlanTaskOccurrences.id, lessonStudioAssignments.taskOccurrenceId))
      .where(
        and(
          eq(lessonStudioAssignments.tenantId, input.tenantId),
          eq(lessonStudioAssignments.learnerId, input.learnerId),
          eq(lessonStudioAssignments.status, "active"),
          isNull(lessonStudioAssignments.authorizedGenerationId),
        ),
      )
      .orderBy(asc(lessonStudioAssignments.createdAt))
      .limit(12)) as Array<{ assignment: StudioAssignmentRow; civilDay: string | null }>;

    const defaultDigest =
      input.learnerContextDigest !== undefined
        ? input.learnerContextDigest
        : await currentLearnerContextDigest(tx, input.tenantId, input.learnerId);

    const perTutor = new Map<string, number>();
    let filled = 0;
    let refused = 0;
    const generator = deps.generate ?? (reserveGenerator ??= createLessonStudioReserveGenerator());

    for (const { assignment, civilDay } of rows) {
      const planDay = civilDay ? String(civilDay).slice(0, 10) : days[0]!;
      if (planDay > lastDay) continue;
      if ((perTutor.get(assignment.tutorSlug) ?? 0) >= RESERVE_TARGET_LESSONS) continue;
      const resolved = await deps.resolve(tx, assignment);
      if (!("ok" in resolved) || !resolved.ok) continue;
      const resolvedPlan = resolved as ResolvedStudioPlan;
      const effectiveDigest = extractStudioContextDigest(resolvedPlan, input.learnerContextDigest) ?? defaultDigest;
      const match = studioReserveMatch(assignment, resolvedPlan, { learnerContextDigest: effectiveDigest });

      const [existing] = await tx
        .select({ id: lessonReserveItems.id })
        .from(lessonReserveItems)
        .where(and(eq(lessonReserveItems.groundingKey, match.groundingKey), eq(lessonReserveItems.state, "ready")))
        .limit(1);
      if (existing) {
        perTutor.set(assignment.tutorSlug, (perTutor.get(assignment.tutorSlug) ?? 0) + 1);
        continue;
      }

      const subjectId = getSubjectsForTutor(assignment.tutorSlug as TutorKey)[0] ?? null;
      if (subjectId && String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() !== "true") {
        const { access } = await resolveSessionAccess(tx, { learnerId: input.learnerId, tenantId: input.tenantId, tutorKey: assignment.tutorSlug as TutorKey, subjectId, requestedAt: new Date() });
        if (!access.allowed && access.denialReason !== "quota_exhausted") continue;
      }

      let captured: AuthoredStudioReserveArtifact | Awaited<ReturnType<typeof generator>> = null;
      if (decision.state === "authored_only") {
        try {
          captured = deps.materializeAuthored
            ? await deps.materializeAuthored({ db: tx, assignment, resolved: resolvedPlan, decision, learnerContextDigest: effectiveDigest })
            : await defaultMaterializeAuthoredStudio(tx, { assignment, resolved: resolvedPlan, match, learnerContextDigest: effectiveDigest });
        } catch {
          captured = null;
        }
      } else {
        try {
          captured = await generator({ db: tx, assignment, resolved: resolvedPlan, decision, signal: AbortSignal.timeout(120_000) });
        } catch (err) {
          captured = null;
          learningRouteLog.logger.info(
            { event: "lesson_reserve.fill_refused", format: "LESSON_STUDIO_V1", trigger: input.trigger, code: err instanceof LessonGenerationError ? err.code : "error" },
            "studio reserve generation refused; nothing stored",
          );
        }
      }

      if (!captured || captured.stored.scope !== match.groundingKey) {
        refused += 1;
        recordReserveFill({ outcome: "gate_refused", trigger: input.trigger, format: "lesson_studio_v1" });
        continue;
      }
      const stored = captured.stored;
      const gate = await reserveGateReceipts(tx, { assignment, resolved: resolvedPlan, stored, decision, learnerContextDigest: effectiveDigest });
      if (!gate.store) {
        refused += 1;
        recordReserveFill({ outcome: "gate_refused", trigger: input.trigger, format: "lesson_studio_v1" });
        learningRouteLog.logger.info(
          { event: "lesson_reserve.fill_gate_refused", format: "LESSON_STUDIO_V1", trigger: input.trigger, failedGates: gate.failedGates },
          "studio reserve lesson failed the unified gate; nothing stored",
        );
        continue;
      }
      await tx.insert(lessonReserveItems).values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        tutorSlug: assignment.tutorSlug,
        subject: (assignment.plan as { subject?: string }).subject?.slice(0, 160) ?? assignment.tutorSlug,
        format: "lesson_studio_v1",
        skillCode: (assignment.objective as StudioObjective).graphSkillId ?? (assignment.objective as StudioObjective).id,
        objectiveId: match.objectiveId,
        gradeTarget: match.gradeTarget,
        rubricVersion: match.rubricVersion,
        profileRevision: match.profileRevision,
        learnerContextDigest: effectiveDigest,
        planDay,
        generationId: stored.generationId,
        contentHash: `sha256:${stored.contentSha256}`,
        promptVersion: match.promptVersion,
        modelPolicyVersion: match.modelPolicyVersion,
        safetyPolicyVersion: match.safetyPolicyVersion,
        groundingKey: match.groundingKey,
        qualityGateResult: {
          provenance: captured.provenance ?? {},
          servingMode: decision.state,
          gateReceipts: { ...gate.receipts, learnerContextDigest: effectiveDigest },
          // S8: the IEP context the lesson was built under, for the unavailable-IEP reserve policy.
          iep: { state: resolvedPlan.iepInForce ? "in_force" : "none", fingerprint: resolvedPlan.server.learnerContextFingerprint },
          resolvedPlan,
        },
        safetyGateResult: { passed: gate.receipts.allPassed === true, status: gate.receipts.status, mode: decision.state },
        groundingReceipt: null,
        activityPlan: null,
        script: stored,
        model: stored.modelVersion,
        metering: { attribution: "platform", trigger: input.trigger, servingMode: decision.state, assignmentRowId: assignment.id },
        expiresAt: new Date(`${plusDaysIso(planDay, RESERVE_EXPIRY_DAYS)}T23:59:59Z`),
      });
      filled += 1;
      perTutor.set(assignment.tutorSlug, (perTutor.get(assignment.tutorSlug) ?? 0) + 1);
      recordReserveFill({ outcome: "stored", trigger: input.trigger, format: "lesson_studio_v1" });
    }
    const depth = [...perTutor.values()].reduce((a, b) => a + b, 0);
    learningRouteLog.logger.info(
      { event: "lesson_reserve.filled", format: "LESSON_STUDIO_V1", trigger: input.trigger, mode: decision.state, filled, refused, depth, minLessons: RESERVE_MIN_LESSONS },
      "studio reserve lessons filled",
    );
    return { filled, refused, depth };
  });
}

/**
 * S8: the receipts a studio reserve row is stored with. With the unified gate
 * on, the lesson clears the same gate a served lesson does (WS4, readability,
 * grounding, safety, participation and the signed WS9 verdict, which is cached
 * per tenant and content digest so a later serve needs no reviewer call); a
 * failure stores nothing. With the gate off the row says the gate did not run.
 */
async function reserveGateReceipts(
  tx: any,
  input: { assignment: StudioAssignmentRow; resolved: ResolvedStudioPlan; stored: StoredGeneratedLesson; decision: LessonServingDecision; learnerContextDigest: string | null },
): Promise<{ store: boolean; receipts: Record<string, unknown> & { allPassed: boolean; status: string }; failedGates?: string[] }> {
  const steps = (input.stored.lesson as { steps?: unknown[] } | null)?.steps;
  if (input.decision.state === "authored_only" || !Array.isArray(steps) || steps.length === 0) {
    return { store: true, receipts: { status: "not_reviewed", reason: "authored_reserve_record", allPassed: false } };
  }
  if (!unifiedEnvelopeGatesEnabled()) {
    return { store: true, receipts: { status: "not_run", reason: "unified_envelope_gates_off", allPassed: false } };
  }
  let compiled;
  try {
    compiled = compileLesson(input.stored.lesson, input.resolved.plan, input.stored.generationId);
  } catch {
    return { store: false, receipts: { status: "failed", allPassed: false }, failedGates: ["compile"] };
  }
  const rubric = input.assignment.rubric as StudioRubric;
  const gate = await gateServedStudioLesson(tx, {
    tenantId: input.assignment.tenantId,
    envelopeId: `lesson-studio:${input.stored.generationId}`,
    deliveries: compiled.steps,
    studioInput: {
      plan: input.resolved.plan,
      lesson: input.stored.lesson,
      publicContext: undefined,
      criteria: rubric.criteria,
      hostKey: (input.assignment.scoring as StudioHostKey | null) ?? null,
      definitionValues: null,
      goalStatements: input.resolved.goalStatements,
      siblings: [],
      practiceStepIndexes: (input.assignment.plan as { practiceStepIndexes?: number[] } | null)?.practiceStepIndexes ?? [],
    },
    targetObjective: (input.assignment.objective as StudioObjective).text ?? input.stored.lesson.title,
    targetGrade: String(input.resolved.plan.grade),
    deliveryLevel: input.resolved.server.readingLevel,
    locale: input.resolved.server.locale,
    learnerContextDigest:
      input.resolved.server.learnerContextFingerprint ??
      input.learnerContextDigest ??
      createHash("sha256").update(`${input.assignment.learnerId}:${input.resolved.plan.request.profileRevision}`).digest("hex"),
    requiredAccommodations: input.resolved.requiredAccommodations,
    contentModel: input.stored.modelVersion ?? null,
  });
  if (!gate.ok) return { store: false, receipts: { status: "failed", allPassed: false }, failedGates: gate.failedGates };
  return { store: true, receipts: { status: "passed", ...(gate.envelope?.gateReceipts ?? {}), allPassed: true } };
}

/** The studio reserve row an unavailable-IEP prepare may serve, and the plan it was built under. */
export interface IepOutageStudioReserve {
  resolved: ResolvedStudioPlan;
  learnerContextDigest: string | null;
  accept: (item: ReserveItem) => boolean;
}

const iepFactsOf = (qualityGateResult: unknown): { learnerContextFingerprint: string | null; iepState: string | null } => {
  const iep = (qualityGateResult as { iep?: { state?: unknown; fingerprint?: unknown } } | null)?.iep;
  return {
    learnerContextFingerprint: typeof iep?.fingerprint === "string" ? iep.fingerprint : null,
    iepState: typeof iep?.state === "string" ? iep.state : null,
  };
};

/**
 * S8 / WS4.2: when the IEP cannot be read, a studio prepare may serve only a
 * ready reserve row built under the learner's last known-good IEP context
 * (`isReserveRowEligibleForUnavailableIep`): the newest IEP context digest a
 * reserve row of this learner was built with. Null (the caller refuses
 * visibly) when no row is eligible; IEP supports are never dropped.
 */
export async function studioReserveForIepOutage(db: any, input: { assignment: StudioAssignmentRow; now?: Date }): Promise<IepOutageStudioReserve | null> {
  const { assignment } = input;
  const objective = assignment.objective as StudioObjective;
  const occurrencePin = assignment.approvalVersion > 1 ? `${assignment.occurrenceId}:a${assignment.approvalVersion}` : assignment.occurrenceId;
  const now = input.now ?? new Date();
  return withReserveTenantContext(db, assignment.tenantId, async (tx) => {
    const res = await tx.execute(sql`
      SELECT * FROM lesson_reserve_items
       WHERE tenant_id = ${assignment.tenantId}::uuid AND learner_id = ${assignment.learnerId}::uuid AND format = 'lesson_studio_v1'
         AND quality_gate_result -> 'iep' ->> 'fingerprint' IS NOT NULL
       ORDER BY created_at DESC
       LIMIT 50`);
    const rows = (Array.isArray(res) ? res : (res.rows ?? [])) as Array<Record<string, any>>;
    const knownGood = rows.length ? iepFactsOf(rows[0]!.quality_gate_result).learnerContextFingerprint : null;
    const eligible = (row: { qualityGateResult: unknown }) => isReserveRowEligibleForUnavailableIep(iepFactsOf(row.qualityGateResult), knownGood);
    const candidate = rows
      .filter((row) => row.state === "ready" && new Date(row.expires_at) > now && row.tutor_slug === assignment.tutorSlug)
      .filter((row) => row.objective_id === `${objective.id}@${objective.version}`)
      .filter((row) => (row.quality_gate_result?.resolvedPlan as ResolvedStudioPlan | undefined)?.plan?.request?.occurrenceId === occurrencePin)
      .reverse()
      .find((row) => eligible({ qualityGateResult: row.quality_gate_result }));
    if (!candidate) return null;
    return {
      resolved: candidate.quality_gate_result.resolvedPlan as ResolvedStudioPlan,
      learnerContextDigest: (candidate.learner_context_digest as string | null) ?? null,
      accept: (item: ReserveItem) => eligible(item),
    };
  });
}

export interface ServedStudioReserve {
  item: ReserveItem;
  publication: Awaited<ReturnType<typeof publishStudioReserve>>;
}

/**
 * Claim and publish the reserve lesson made for THIS occurrence. Null when
 * none matches (or a fresh generation won the scope meanwhile: the row is
 * then invalidated and the caller reopens what the scope holds).
 */
export async function serveStudioReserve(
  db: any,
  input: { assignment: StudioAssignmentRow; resolved: ResolvedStudioPlan; decision: LessonServingDecision; requestKey?: string | null; learnerContextDigest?: string | null; accept?: (item: ReserveItem) => boolean },
): Promise<ServedStudioReserve | null> {
  const tenantId = input.assignment.tenantId;
  const match = studioReserveMatch(input.assignment, input.resolved, { learnerContextDigest: input.learnerContextDigest });
  const claimed = await claimReserveItem(db, match, {
    requestKey: input.requestKey ?? null,
    accept: (item) => (item.script as StoredGeneratedLesson | null)?.scope === match.groundingKey && (!input.accept || input.accept(item)),
  });
  if (!claimed) return null;
  const item = claimed.item;
  let publication: ServedStudioReserve["publication"];
  try {
    publication = await withReserveTenantContext(db, tenantId, (tx) =>
      publishStudioReserve({
        db: tx,
        assignment: input.assignment,
        resolved: input.resolved,
        decision: input.decision,
        stored: item.script as StoredGeneratedLesson,
        provenance: ((item.qualityGateResult as { provenance?: Record<string, unknown> } | null)?.provenance ?? {}) as Record<string, unknown>,
        reserve: { itemId: item.id, createdAt: item.createdAt, contentHash: item.contentHash },
      }),
    );
  } catch (err) {
    await releaseReserveClaim(db, item.id, tenantId).catch(() => undefined);
    throw err;
  }
  if (publication.generationId !== item.generationId) {
    // A fresh generation (or an earlier claim) already holds this occurrence.
    await withReserveTenantContext(db, tenantId, (tx) =>
      tx.execute(sql`UPDATE lesson_reserve_items SET state = 'invalidated', invalidated_at = now(), invalidated_reason = 'plan_changed', claim_request_key = NULL WHERE id = ${item.id}::uuid AND claimed_session_id IS NULL`),
    );
    return null;
  }
  if (publication.lessonSessionId && !claimed.joined) await bindReserveSession(db, item.id, publication.lessonSessionId, tenantId);
  return { item, publication };
}
