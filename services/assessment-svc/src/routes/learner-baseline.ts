import { FastifyInstance } from "fastify";
import {
  parentAssessments,
  teacherAssessments,
  learners,
  assessmentAttempts,
  assessmentResponses,
  iepProfiles,
  iepGoals,
  learnerProfiles,
  learnerInterestSignals,
  therapistAssessments,
  therapyGoals,
  caregiverObservations,
} from "@aivo/db";
import { callInternalService, verifyJWT, matchesLegacyInternalSecret } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { aiSvcHeaders } from "../lib/ai-svc-auth.js";
import { canAccessLearner } from "../lib/learner-access.js";
import { AuthorizationUnavailableError } from "../lib/profile-read-authorization.js";
import {
  resolveBaselineRunAuthority,
  sendRunAuthorityDenied,
  type BaselineRunActor,
} from "../lib/baseline-run-authority.js";
import { eq, desc, and, sql } from "drizzle-orm";
import {
  scoreInterests,
  type LearnerInterestProfile,
  type LearnerInterestSignal,
} from "@aivo/special-interest-engine";
import {
  DISCOVERY_ACCURACY_LOGIT_ESTIMATOR,
  deriveLearningProfile,
  deriveSubjectThetas,
} from "../services/learning-profile.js";
import { applyBaselineDeliveryLevel } from "../services/curriculum-alignment.js";
import { withoutNonAcademicSubjectThetas } from "../services/subject-measurement.js";
import { partitionChapterActivitiesPayload } from "../services/discovery-activity-validator.js";
import { normalizeBaselineItems } from "../services/baselineSurfaceNormalizer.js";
import {
  buildBaselineFallback,
  type BaselineFallbackReason,
} from "../services/baseline-fallback.js";
import { applySafetyGate, persistAudits } from "../services/baseline-safety-gate.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  loadBaselineReadiness,
  persistReadinessSnapshot,
  BASELINE_PREREQ_ERROR,
} from "../services/baseline-readiness.js";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { baselineReadinessBlockedTotal } from "../lib/metrics.js";
import {
  fetchCurriculumContext,
  resolveCurriculumContextsBySubject,
  chapterCurriculumEnrichment,
  baselineCurriculumEnrichment,
  attemptCurriculumColumns,
  BASELINE_SUBJECT_KEYS,
} from "../lib/curriculum-context.js";
import { assessmentRouteLog } from "../lib/route-log.js";

// ---- Sprint 02 adapter: problem-session ledger ----------------------------
// Flag-gated, fire-and-forget. Records a baseline-source problem session per
// completed discovery attempt. Failures are logged, never thrown, so the
// ledger cannot disrupt the baseline flow.
//
// SERVICE-authenticated with the canonical internal-service contract
// (@aivo/security callInternalService: x-service-token, x-internal-service:
// assessment-svc, x-aivo-audience: problem-session-svc, x-tenant-id = the
// learner's tenant), which problem-session-svc's enterprise auth hook
// resolves to a service identity. The historic bare content-type call was
// 401'd, so no baseline problem session was ever recorded.
const PROBLEM_SESSION_CALLER = "assessment-svc";
const PROBLEM_SESSION_AUDIENCE = "problem-session-svc";
/** Background (fire-and-forget) record: bounded, single attempt. */
const PROBLEM_SESSION_TIMEOUT_MS = 5_000;
const problemSessionLogger = createLogger("assessment-svc:problem-session-ledger");

/** Read per call so tests and runtime config changes are honoured. */
function problemSessionSvcUrl(): string {
  return process.env.PROBLEM_SESSION_SVC_URL ?? "http://localhost:3061";
}

function problemSessionLedgerEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function recordBaselineProblemSession(input: {
  tenantId: string;
  learnerId: string;
  attemptId: string;
  domain?: string;
}): Promise<void> {
  if (!problemSessionLedgerEnabled()) return;
  try {
    const result = await callInternalService({
      serviceName: PROBLEM_SESSION_CALLER,
      audience: PROBLEM_SESSION_AUDIENCE,
      url: `${problemSessionSvcUrl()}/api/problem-sessions`,
      method: "POST",
      tenantId: input.tenantId,
      idempotencyKey: `baseline-problem-session:${input.attemptId}`,
      timeoutMs: PROBLEM_SESSION_TIMEOUT_MS,
      retries: 0,
      body: {
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        subject: input.domain ?? "baseline",
        source: "baseline",
        sourceSessionId: input.attemptId,
        metadata: { sourceService: PROBLEM_SESSION_CALLER },
      },
    });
    if (!result.ok) {
      problemSessionLogger.warn("baseline problem-session create failed (non-blocking)", {
        attemptId: input.attemptId,
        status: result.status,
        error: result.error,
      });
    }
  } catch {
    // Swallow — ledger failures must never break the baseline flow.
  }
}

/**
 * Learner access for every route in this module. Each handler refuses unless
 * the caller is the internal SERVICE principal or passes the canonical
 * `canAccessLearner` policy (lib/learner-access.ts): the owner, a current
 * guardian seat, the learner's own session, platform support, and staff of
 * the learner's OWN tenant with a live relationship (teacher link; therapist
 * or caregiver progress read) or school scope (school / district admin,
 * SPED lead). Staff never cross tenants. A policy lookup that cannot decide
 * throws AuthorizationUnavailableError — the service's 503, never an allow.
 *
 * The two Discovery WRITES (chapter, complete) are the exception (O25): they
 * drive the learner's run, so they are decided by `resolveBaselineRunAuthority`
 * (lib/baseline-run-authority.ts), like the baseline-run writes — read access
 * is not permission to answer for a learner. See `authorizeDiscoveryWrite`.
 *
 * The SERVICE principal is the one `authenticate` mints after the internal
 * service token matched. It is recognised by identity, not by its role
 * string, so a bearer token that merely CLAIMS role "SERVICE" is an ordinary
 * caller and is decided (and refused) by the policy.
 */
const SERVICE_PRINCIPALS = new WeakSet<object>();

function isServicePrincipal(user: unknown): boolean {
  return typeof user === "object" && user !== null && SERVICE_PRINCIPALS.has(user);
}

/**
 * IEP context forwarded to ai-svc. FINALISED profiles only — drafts and
 * in-review uploads never steer generation. Presentation-relevant fields
 * (accommodations, communication, assistive tech) are forwarded;
 * recommendedFunctioningLevel is deliberately NOT — an imported document
 * must never steer ability/level (exported for tests).
 */
export async function loadIepContext(db: any, learnerDbId: string) {
  const [profile] = await db
    .select()
    .from(iepProfiles)
    .where(
      and(eq(iepProfiles.learnerId, learnerDbId), eq(iepProfiles.lifecycleState, "finalised")),
    )
    .orderBy(desc(iepProfiles.updatedAt))
    .limit(1);

  if (!profile) return null;

  const goals = await db
    .select()
    .from(iepGoals)
    .where(eq(iepGoals.learnerId, learnerDbId))
    .orderBy(desc(iepGoals.updatedAt))
    .limit(20);

  return {
    disabilityCategories: profile.disabilityCategories || [],
    accommodations: profile.accommodations || [],
    goals:
      profile.goals && Array.isArray(profile.goals) && profile.goals.length > 0
        ? profile.goals
        : goals.map((g: any) => ({
            domain: g.domain,
            description: g.goalText,
            baseline: g.baseline,
            target: g.targetCriteria,
          })),
    gradeLevel: profile.gradeLevel,
    communicationSystem: profile.communicationSystem,
    assistiveTechnology: profile.assistiveTechnology || [],
  };
}

function buildDistrictContext(learner: any) {
  if (!learner.districtId && !learner.districtName && !learner.curriculumFramework) {
    return null;
  }
  return {
    districtId: learner.districtId || null,
    districtName: learner.districtName || null,
    region: learner.region || null,
    country: learner.country || "US",
    gradeLevel: learner.gradeLevel || null,
    curriculumFramework: learner.curriculumFramework || null,
    curriculumAlignment: learner.curriculumAlignment || {},
  };
}

/**
 * Sprint 1 — surface the learner's enrollment ZIP code so ai-svc can
 * call curriculum-svc and ground the baseline prompt in district-
 * approved skill anchors. Returns null when no ZIP is on file; ai-svc
 * degrades gracefully and the existing district-framework label still
 * carries broad curriculum signal.
 */
function buildZipCode(learner: any): string | null {
  const raw = learner?.zipCode;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length >= 5 ? trimmed : null;
}

async function authenticate(req: any, reply: any) {
  // Internal service-to-service bypass: trusted callers (e.g. the
  // web-v2 BFF generating an AI baseline on behalf of a learner)
  // present a shared secret instead of a learner JWT. When the
  // INTERNAL_SERVICE_TOKEN env var is set and the header matches, we
  // mint a synthetic SERVICE principal and register it in
  // SERVICE_PRINCIPALS — the only principal the handlers admit without a
  // `canAccessLearner` decision.
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
  const presented = req.headers["x-service-token"];
  if (matchesLegacyInternalSecret(presented, internalToken)) {
    const principal = {
      sub: `service:${req.headers["x-internal-service"] || "unknown"}`,
      role: "SERVICE",
      tenantId: "*",
    };
    SERVICE_PRINCIPALS.add(principal);
    req.user = principal;
    return;
  }

  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`assessment-svc: ${name} must be set in production`);
  return devDefault;
}
const AI_SVC_URL = requireUrl("AI_SVC_URL", "http://localhost:3004");
const BRAIN_SVC_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:3002");

function buildParentAssessmentPayload(parentAssessment: any, learner: any) {
  return {
    communicationMode: parentAssessment.communicationMode,
    deviceInteraction: parentAssessment.deviceInteraction,
    responseMethod: parentAssessment.responseMethod,
    attentionSpan: parentAssessment.attentionSpan,
    diagnoses: parentAssessment.diagnoses,
    responses: parentAssessment.responses,
    functioningLevel: learner.functioningLevel || "STANDARD",
  };
}

/**
 * Load EVERY completed caregiver assessment for the learner, deduped
 * to one row per submitter (most recent wins). The baseline LLM prompt
 * needs to see ALL caregiver perspectives — parent + co-parent —
 * because their answers may differ (one says verbal, one says
 * minimally verbal) and that disagreement is signal, not noise.
 *
 * Co-parent input is OPTIONAL: when only one row exists, the prompt
 * builder simply renders one perspective and skips the disagreement
 * scaffolding. When zero exist (legacy), returns an empty array.
 */
async function loadCaregiverPerspectives(db: any, learnerDbId: string) {
  const rows = await db
    .select()
    .from(parentAssessments)
    .where(eq(parentAssessments.learnerId, learnerDbId))
    .orderBy(desc(parentAssessments.createdAt));

  const completed = rows.filter((r: any) => !!r.completedAt);
  if (completed.length === 0) return [];

  // One row per submitter (most recent). Rows without `submittedBy`
  // are legacy and treated as a single "anonymous" caregiver bucket
  // so we don't accidentally collapse two anonymous rows from the
  // same caregiver-pre-attribution era into separate perspectives.
  const seen = new Set<string>();
  const perspectives: any[] = [];
  for (const r of completed) {
    const key = r.submittedBy || "__legacy__";
    if (seen.has(key)) continue;
    seen.add(key);
    perspectives.push({
      submittedBy: r.submittedBy || null,
      submittedAt: r.completedAt instanceof Date ? r.completedAt.toISOString() : r.completedAt,
      communicationMode: r.communicationMode,
      deviceInteraction: r.deviceInteraction,
      responseMethod: r.responseMethod,
      attentionSpan: r.attentionSpan,
      diagnoses: r.diagnoses || [],
      responses: r.responses || {},
    });
  }
  return perspectives;
}

/**
 * Load the most recent completed teacher assessment for the learner,
 * if any. Teacher input is OPTIONAL — returns null when no row exists
 * and the prompt builder degrades gracefully.
 */
async function loadTeacherContext(db: any, learnerDbId: string) {
  const [row] = await db
    .select()
    .from(teacherAssessments)
    .where(eq(teacherAssessments.learnerId, learnerDbId))
    .orderBy(desc(teacherAssessments.createdAt))
    .limit(1);

  if (!row?.completedAt) return null;

  return {
    teacherRole: row.teacherRole || null,
    gradeLevel: row.gradeLevel || null,
    subjectArea: row.subjectArea || null,
    strengths: row.strengths || [],
    challenges: row.challenges || [],
    accommodations: row.accommodations || [],
    observations: row.observations || null,
    recommendedFocusAreas: row.recommendedFocusAreas || [],
    responses: row.responses || {},
    submittedAt: row.completedAt instanceof Date ? row.completedAt.toISOString() : row.completedAt,
  };
}

/**
 * Load EVERY completed therapist assessment for the learner, deduped to the
 * most recent per submitter — multiple therapists (speech, OT, behavioral…)
 * may each contribute, and the prompt renders one sub-block per discipline.
 * Therapist input is OPTIONAL: returns [] when none exist.
 */
async function loadTherapistContext(db: any, learnerDbId: string) {
  const rows = await db
    .select()
    .from(therapistAssessments)
    .where(eq(therapistAssessments.learnerId, learnerDbId))
    .orderBy(desc(therapistAssessments.createdAt))
    .limit(25);
  const completed = (rows || []).filter((r: any) => !!r.completedAt);
  if (completed.length === 0) return [];
  const bySubmitter = new Map<string, any>();
  for (const r of completed) {
    const key = r.submittedBy ?? r.id;
    if (!bySubmitter.has(key)) bySubmitter.set(key, r);
  }
  return Array.from(bySubmitter.values()).map((row: any) => ({
    therapyDiscipline: row.therapyDiscipline || null,
    areasOfFocus: row.areasOfFocus || [],
    strengths: row.strengths || [],
    challenges: row.challenges || [],
    sensoryNotes: row.sensoryNotes || null,
    communicationNotes: row.communicationNotes || null,
    regulationStrategies: row.regulationStrategies || [],
    recommendedAccommodations: row.recommendedAccommodations || [],
    observations: row.observations || null,
    responses: row.responses || {},
    submittedAt: row.completedAt instanceof Date ? row.completedAt.toISOString() : row.completedAt,
  }));
}

/**
 * Active therapist-authored goals (Sprint 6): the highest-signal therapist
 * artifact, surfaced to the prompt even before a formal assessment exists.
 */
async function loadTherapyGoals(db: any, learnerDbId: string) {
  const rows = await db
    .select()
    .from(therapyGoals)
    .where(and(eq(therapyGoals.learnerId, learnerDbId), eq(therapyGoals.status, "active")))
    .orderBy(desc(therapyGoals.updatedAt))
    .limit(20);
  return (rows || []).map((g: any) => ({
    goal: g.goalText,
    domain: g.domain || null,
    baseline: g.baseline || null,
    target: g.targetCriteria || null,
    currentProgress: g.currentProgress || null,
  }));
}

const OBSERVATION_NOTE_MAX = 280;

/**
 * Recent caregiver observation notes (Sprint 6) — real-world context for the
 * generator, distinct from the structured caregiver ASSESSMENT perspectives.
 * Notes are truncated so a long diary entry can't blow out the prompt.
 */
async function loadCaregiverObservations(db: any, learnerDbId: string) {
  const rows = await db
    .select()
    .from(caregiverObservations)
    .where(eq(caregiverObservations.learnerId, learnerDbId))
    .orderBy(desc(caregiverObservations.date))
    .limit(20);
  return (rows || []).map((o: any) => ({
    category: o.category || "General",
    mood: o.mood || null,
    notes: String(o.notes ?? "").slice(0, OBSERVATION_NOTE_MAX),
    date: o.date instanceof Date ? o.date.toISOString() : o.date,
  }));
}

/**
 * Load the learner's top special interests (slug + score) and the raw
 * signal stream so the ai-svc prompt can build math word problems
 * about Minecraft, reading passages about volcanoes, etc. Failure to
 * load is non-fatal — the pipeline degrades to "general themes".
 */
async function loadInterestProfile(db: any, learnerId: string) {
  try {
    const rows = await db
      .select()
      .from(learnerInterestSignals)
      .where(eq(learnerInterestSignals.learnerId, learnerId))
      .orderBy(desc(learnerInterestSignals.observedAt))
      .limit(200);
    if (!rows || rows.length === 0) return null;
    const signals: LearnerInterestSignal[] = rows.map((r: any) => ({
      slug: r.slug,
      source: r.source,
      polarity: r.polarity as 1 | 0 | -1,
      confidence: r.confidence,
      observedAt: (r.observedAt instanceof Date
        ? r.observedAt.toISOString()
        : r.observedAt) as string,
    }));
    const profile: LearnerInterestProfile = { learnerId, signals };
    const scored = scoreInterests(profile).slice(0, 5);
    if (scored.length === 0) return null;
    return {
      topInterests: scored.map((s) => ({ slug: s.slug, score: s.score })),
      // Hand the prompt a comma-separated string it can drop straight
      // into the system prompt; the existing prompt already reads an
      // `interests` list, so we keep the contract minimal.
      interestSlugs: scored.map((s) => s.slug),
    };
  } catch {
    return null;
  }
}

/**
 * Wave F (G9 — baseline completeness): server-side enrichment for the
 * generate-baseline LLM proxy. When the BFF supplies a learner id and
 * omits an optional input, load it from this service's DB so the flat-LLM
 * tier fuses the SAME nine sources as the discovery and native paths:
 * caregiver perspectives, teacher assessment, therapist assessments,
 * active therapy goals, caregiver observation notes, IEP, interest
 * profile, district context, and zip code. Any failure is swallowed so
 * enrichment can never turn a working parent-only baseline into a 5xx.
 *
 * Exported for the completeness test (test/baseline-proxy-enrichment) —
 * the G9 regression was exactly a source silently missing from one tier.
 */
export async function enrichBaselineForwardBody(
  db: any,
  learnerIdHint: unknown,
  incoming: Record<string, unknown>,
  log?: { warn: (obj: object, msg?: string) => void },
): Promise<Record<string, unknown>> {
  const forwardBody: Record<string, unknown> = { ...incoming };
  if (typeof learnerIdHint !== "string" || learnerIdHint.length === 0) {
    return forwardBody;
  }
  try {
    let [learner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, learnerIdHint))
      .limit(1);
    if (!learner) {
      [learner] = await db
        .select()
        .from(learners)
        .where(eq(learners.userId, learnerIdHint))
        .limit(1);
    }
    if (learner) {
      if (forwardBody.caregiver_perspectives == null) {
        forwardBody.caregiver_perspectives = await loadCaregiverPerspectives(db, learner.id);
      }
      if (forwardBody.teacher_assessment == null) {
        forwardBody.teacher_assessment = await loadTeacherContext(db, learner.id);
      }
      if (forwardBody.therapist_assessments == null) {
        forwardBody.therapist_assessments = await loadTherapistContext(db, learner.id);
      }
      if (forwardBody.therapy_goals == null) {
        forwardBody.therapy_goals = await loadTherapyGoals(db, learner.id);
      }
      if (forwardBody.caregiver_observations == null) {
        forwardBody.caregiver_observations = await loadCaregiverObservations(db, learner.id);
      }
      if (forwardBody.iep == null) {
        forwardBody.iep = await loadIepContext(db, learner.id);
      }
      if (forwardBody.interest_profile == null) {
        forwardBody.interest_profile = await loadInterestProfile(db, learner.id);
      }
      if (forwardBody.district == null) {
        forwardBody.district = buildDistrictContext(learner);
      }
      if (forwardBody.zip_code == null) {
        forwardBody.zip_code = buildZipCode(learner);
      }
      if (forwardBody.functioning_level == null) {
        forwardBody.functioning_level = learner.functioningLevel || "STANDARD";
      }
    }
  } catch (enrichErr: any) {
    log?.warn(
      { err: enrichErr?.message, learnerId: learnerIdHint },
      "[baseline-llm-proxy] context enrichment failed; forwarding caller payload as-is",
    );
  }
  return forwardBody;
}

// ---- GEN-ED Phase 7 (ASSESSMENT): per-item response extraction ------------

const ITEM_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DiscoveryItemResult {
  questionId: string;
  domain: string | null;
  /** The learner's answer as submitted; null when the client sent none. */
  response: unknown;
  correct: number | null;
  responseTimeMs: number | null;
  curriculumObjectiveId: string | null;
  standardRef: string | null;
  skillId: string | null;
}

function firstString(...vals: unknown[]): string | null {
  for (const v of vals) if (typeof v === "string" && v.length > 0) return v;
  return null;
}

function finiteMs(...vals: unknown[]): number | null {
  for (const v of vals) if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  return null;
}

/**
 * Extract per-item results from the `chapterResults` the client posts to
 * `discovery/:learnerId/complete`, for persistence as `assessment_responses`
 * rows. Chapter entries carry their per-item results under `items`
 * (`itemResults`/`results` tolerated so a client-side rename can't silently
 * zero the provenance trail). Everything is read from the submitted payload —
 * curriculum anchors (`curriculumObjectiveId`/`standardRef`/`skillId`, as
 * stamped by ai-svc grounding) are persisted when present and NEVER
 * fabricated. Items without a question id are skipped: they cannot be keyed.
 *
 * Exported for tests.
 */
export function extractDiscoveryItemResults(chapterResults: unknown): DiscoveryItemResult[] {
  const rows: DiscoveryItemResult[] = [];
  if (!Array.isArray(chapterResults)) return rows;
  for (const ch of chapterResults) {
    if (!ch || typeof ch !== "object") continue;
    const chapter = ch as Record<string, unknown>;
    const chapterDomain = firstString(chapter.domain);
    const rawItems = [chapter.items, chapter.itemResults, chapter.results].find(Array.isArray);
    if (!rawItems) continue;
    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const questionId = firstString(item.questionId, item.activityId, item.id);
      if (!questionId) continue;
      const response =
        item.response !== undefined
          ? item.response
          : item.answer !== undefined
            ? item.answer
            : item.selectedChoiceId !== undefined
              ? item.selectedChoiceId
              : null;
      const correct =
        typeof item.correct === "boolean" || typeof item.correct === "number"
          ? item.correct
            ? 1
            : 0
          : null;
      // The objective column is a uuid — a malformed client value degrades to
      // null rather than poisoning the whole batch insert.
      const rawObjectiveId = firstString(item.curriculumObjectiveId);
      rows.push({
        questionId: questionId.slice(0, 100),
        domain: firstString(item.domain) ?? chapterDomain,
        response,
        correct,
        responseTimeMs: finiteMs(item.responseTimeMs, item.latencyMs),
        curriculumObjectiveId:
          rawObjectiveId && ITEM_UUID_RE.test(rawObjectiveId) ? rawObjectiveId : null,
        standardRef: firstString(item.standardRef, item.standardCode)?.slice(0, 64) ?? null,
        skillId: firstString(item.skillId)?.slice(0, 128) ?? null,
      });
    }
  }
  return rows;
}

/**
 * Care-team readiness gate for the LEGACY/DISCOVERY baseline entries (ADR
 * 0014 Decision 3: "no less-governed path" — discovery must not start what
 * the adaptive baseline blocks). Consults the SAME canonical resolver as
 * baseline-run.ts and answers the SAME typed 409. Returns true when the
 * request was blocked (reply already sent).
 */
async function enforceLegacyReadinessGate(
  db: any,
  req: any,
  reply: any,
  learner: any,
  phase: "start" | "finalize",
): Promise<boolean> {
  const ctx = await loadBaselineReadiness(db, { learnerId: learner.id });
  const blocked =
    phase === "start"
      ? ctx.set.startGate === "strict" && !ctx.readiness.canStart
      : !ctx.readiness.canFinalize; // finalize is ALWAYS strict
  if (!blocked) return false;

  for (const b of ctx.readiness.blockers) {
    baselineReadinessBlockedTotal.increment(1, { reason: b.code });
  }
  const snap = await persistReadinessSnapshot(db, {
    learner,
    readiness: ctx.readiness,
    trigger: phase === "start" ? "baseline_start" : "baseline_finalize",
  });
  await emitAssessmentAudit({
    db,
    request: req,
    eventType: phase === "start" ? "BASELINE_START_BLOCKED" : "BASELINE_FINALIZE_BLOCKED",
    tenantId: learner.tenantId ?? null,
    learnerId: learner.id,
    resourceId: snap.id,
    resourceType: "baseline_readiness_snapshot",
    details: {
      entry: "legacy_discovery",
      requirementSetId: ctx.set.id,
      requirementSetVersion: ctx.set.version,
      policyHash: ctx.set.policyHash,
      blockerCodes: ctx.readiness.blockers.map((b) => b.code),
    },
  });
  reply.status(409).send({
    error: BASELINE_PREREQ_ERROR,
    code: BASELINE_PREREQ_ERROR,
    ...(phase === "finalize" ? { state: "pending_resolution" } : {}),
    readiness: ctx.readiness,
  });
  return true;
}

/**
 * BATCH-LLM BASELINE RETIREMENT (ADR 0014 Decision 5). The legacy batch
 * generation entry points — GET /api/assessments/learner/baseline/:learnerId
 * and the POST /api/ai/generate-baseline proxy — are retired from production
 * routing: the server-authoritative /api/baseline/* run with per-item
 * presentation (AIVO_BASELINE_ITEM_MODE) is the one production baseline.
 * They answer 410 Gone (same pattern as the retired client-authoritative
 * routes in learner-profile.ts) unless the migration-window escape hatch
 * AIVO_FEATURE_LEGACY_CLIENT_BASELINE=1 is set; the flag-ON path keeps the
 * Wave-1 readiness gate. The discovery status/chapter/complete routes REMAIN
 * — they are the active fallback experience, not a batch-LLM entry point.
 * Returns true when the request was answered (reply already sent).
 */
function legacyBatchBaselineRetired(reply: any): boolean {
  if (resolveEnterpriseFlags(process.env).legacyClientBaseline) return false;
  reply.status(410).send({
    error: "gone",
    message:
      "The batch LLM baseline generation API is retired. Use the server-authoritative /api/baseline/:learnerId/{start,respond,finalize} routes (per-item presentation is governed by AIVO_BASELINE_ITEM_MODE).",
    replacement: "/api/baseline/:learnerId",
  });
  return true;
}

/**
 * X34: the ONE answer the discovery status route gives for a learner it will
 * not describe — an id no learner row matches AND a learner the caller may
 * not reach. They used to differ (a shaped 200 "empty" status vs 403), so the
 * status code told a caller whether a learner id exists. Frozen, and copied
 * per reply, so the two cases cannot drift apart (the same pattern as the
 * family-svc quiz `QUIZ_NOT_AVAILABLE` contract).
 */
export const DISCOVERY_LEARNER_NOT_AVAILABLE = Object.freeze({
  status: 404 as const,
  body: Object.freeze({ error: "Learner not available" }),
});

function sendDiscoveryLearnerNotAvailable(reply: any) {
  return reply.status(DISCOVERY_LEARNER_NOT_AVAILABLE.status).send({ ...DISCOVERY_LEARNER_NOT_AVAILABLE.body });
}

/**
 * O25: the authority for the two Discovery WRITES — `chapter` (drives the run
 * and folds the learner's IEP, therapy and caregiver context into generation)
 * and `complete` (writes placement). They used to be decided by
 * `canAccessLearner`, a READ rule, so a linked teacher, a therapist or
 * caregiver with a progress read, or any district admin of the tenant could
 * drive the learner's Discovery. They are now decided exactly as the
 * baseline-run writes are (`resolveBaselineRunAuthority`): the learner's own
 * session, the primary parent or a current guardian seat, platform support,
 * and school staff only where the learner's ACTIVE policy permits proctoring.
 * A live contributor (teacher, therapist, caregiver) or an unpermitted proctor
 * gets the typed `assessment_capability_denied` refusal naming the adult
 * instrument. The internal SERVICE principal is unchanged (`actor` null: it
 * holds no learner capability).
 *
 * Existence (round-one review): an id no learner has, a malformed id, and a
 * learner the caller holds NO relationship to all get the one frozen
 * `DISCOVERY_LEARNER_NOT_AVAILABLE` answer the status route gives (X34,
 * 6b57bf5fe). They used to be 404 "Learner not found" vs 403, which told a
 * caller that the learner exists. The typed refusal goes only to a caller
 * with a current relationship, who already knows the learner exists.
 *
 * Returns null once the refusal has been sent.
 */
async function authorizeDiscoveryWrite(
  db: any,
  user: any,
  learnerId: string,
  reply: any,
): Promise<{ learner: any; actor: BaselineRunActor | null } | null> {
  if (!ITEM_UUID_RE.test(learnerId)) {
    sendDiscoveryLearnerNotAvailable(reply);
    return null;
  }
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  if (!learner) {
    sendDiscoveryLearnerNotAvailable(reply);
    return null;
  }
  if (isServicePrincipal(user)) return { learner, actor: null };

  const authority = await resolveBaselineRunAuthority(db, user, learner);
  if (!authority.allow) {
    if (authority.reason === "no_authority") sendDiscoveryLearnerNotAvailable(reply);
    else sendRunAuthorityDenied(reply, authority);
    return null;
  }
  const { actorId, actorRole, capability, performance } = authority;
  return { learner, actor: { actorId, actorRole, capability, performance } };
}

export async function registerLearnerBaselineRoutes(app: FastifyInstance) {
  // These legacy payloads have no named collection manifest. A migration
  // flag must not re-enable a first-item or completion bypass. Old status
  // reads and persisted historical records remain available.
  const unscopedWrites = new Set([
    "/api/assessments/learner/discovery/:learnerId/chapter",
    "/api/assessments/learner/discovery/:learnerId/complete",
    "/api/assessments/learner/baseline/:learnerId",
    "/api/ai/generate-baseline",
  ]);
  app.addHook("preHandler",async(req,reply)=>{
    if(unscopedWrites.has(req.routeOptions.url||""))
      return reply.code(410).send({code:"preparation_scope_required",error:"preparation_scope_required",replacement:"/api/baseline/:learnerId/start"});
  });

  app.get(
    "/api/assessments/learner/discovery/:learnerId/status",
    {
      schema: {
        tags: ["Discovery Adventure"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const notAvailable = () =>
        reply.status(DISCOVERY_LEARNER_NOT_AVAILABLE.status).send({ ...DISCOVERY_LEARNER_NOT_AVAILABLE.body });

      // X34: an unknown id (stale session, deleted learner, a malformed id)
      // and a learner the caller may not reach get the same frozen answer.
      // The route used to answer a shaped 200 "empty" status for the first
      // and 403 for the second — an existence oracle. No web or mobile client
      // in this repository calls this route (the shaped 200 was written for a
      // parent-dashboard badge that no longer reads it).
      if (!ITEM_UUID_RE.test(learnerId)) return notAvailable();
      let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) {
        [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
      }
      if (!learner) return notAvailable();

      if (!isServicePrincipal(user) && !(await canAccessLearner(db, user, learner))) {
        return notAvailable();
      }

      const [attempt] = await db
        .select()
        .from(assessmentAttempts)
        .where(eq(assessmentAttempts.learnerId, learner.id))
        .orderBy(desc(assessmentAttempts.createdAt))
        .limit(1);

      const completed = attempt?.status === "COMPLETED" && attempt?.type === "discovery_adventure";

      const [parentAss] = await db
        .select()
        .from(parentAssessments)
        .where(eq(parentAssessments.learnerId, learner.id))
        .orderBy(desc(parentAssessments.createdAt))
        .limit(1);

      let approvalStatus: string | null = null;
      try {
        const brainRes = await fetch(`${BRAIN_SVC_URL}/api/brain/${learner.id}`, {
          headers: { Authorization: req.headers.authorization as string },
        });
        if (brainRes.ok) {
          const brainData = (await brainRes.json()) as { approval_status?: string };
          approvalStatus = brainData.approval_status || null;
        }
      } catch {}

      // Sprint 4: an approved rebaseline request makes the baseline
      // startable again — surface it so clients re-offer the flow.
      let rebaselineRequested = false;
      try {
        const [profileRow] = await db
          .select({ rebaselineRequestedAt: learnerProfiles.rebaselineRequestedAt })
          .from(learnerProfiles)
          .where(eq(learnerProfiles.learnerId, learner.id))
          .limit(1);
        rebaselineRequested = !!profileRow?.rebaselineRequestedAt;
      } catch {}

      // Sprint 6: therapist input is an OPTIONAL enrichment (like teacher),
      // surfaced for UI affordances only — never a baseline gate.
      let therapistAssessmentCompleted = false;
      try {
        const [therapistRow] = await db
          .select({ completedAt: therapistAssessments.completedAt })
          .from(therapistAssessments)
          .where(eq(therapistAssessments.learnerId, learner.id))
          .orderBy(desc(therapistAssessments.createdAt))
          .limit(1);
        therapistAssessmentCompleted = !!therapistRow?.completedAt;
      } catch {}

      return reply.send({
        learnerId: learner.id,
        baselineCompleted: completed,
        parentAssessmentCompleted: !!parentAss?.completedAt,
        therapistAssessmentCompleted,
        assessmentId: attempt?.id || null,
        approvalStatus,
        rebaselineRequested,
      });
    },
  );

  app.post(
    "/api/assessments/learner/discovery/:learnerId/chapter",
    {
      schema: {
        tags: ["Discovery Adventure"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["chapter"],
          properties: {
            chapter: { type: "object" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const { chapter } = req.body as { chapter: any };

      // O25: decided by the run-write authority, not the read rule; an
      // unknown and an unreachable learner get the same answer.
      const authorized = await authorizeDiscoveryWrite(db, user, learnerId, reply);
      if (!authorized) {
        assessmentRouteLog.logger.warn(
          { learnerId, userSub: user?.sub, role: user?.role, statusCode: reply.statusCode },
          "[discovery/chapter] refused",
        );
        return reply;
      }
      const { learner } = authorized;

      assessmentRouteLog.logger.info(
        {
          learnerId,
          learnerDbId: learner.id,
          userSub: user?.sub,
          userRole: user?.role,
          learnerUserId: learner.userId,
          learnerParentId: learner.parentId,
          capability: authorized.actor?.capability ?? "service_principal",
        },
        "[discovery/chapter] received",
      );

      const [parentAssessment] = await db
        .select()
        .from(parentAssessments)
        .where(eq(parentAssessments.learnerId, learner.id))
        .orderBy(desc(parentAssessments.createdAt))
        .limit(1);

      if (!parentAssessment?.completedAt) {
        assessmentRouteLog.logger.warn(
          {
            learnerId,
            hasParentRow: !!parentAssessment,
            completedAt: parentAssessment?.completedAt,
          },
          "[discovery/chapter] parent assessment not completed",
        );
        return reply.status(403).send({
          error: "parent_assessment_required",
          message: "Parent assessment must be completed before baseline assessment can begin",
        });
      }

      // ADR 0014: the discovery entry consults the SAME readiness resolver
      // as the adaptive baseline — a strict unmet policy answers the same
      // typed 409 here, so no chapter is generated for a blocked learner.
      if (await enforceLegacyReadinessGate(db, req, reply, learner, "start")) return;

      const parentPayload = buildParentAssessmentPayload(parentAssessment, learner);
      const iepContext = await loadIepContext(db, learner.id);
      const districtContext = buildDistrictContext(learner);
      const interestProfile = await loadInterestProfile(db, learner.id);
      const caregiverPerspectives = await loadCaregiverPerspectives(db, learner.id);
      const teacherContext = await loadTeacherContext(db, learner.id);
      const therapistContext = await loadTherapistContext(db, learner.id);
      const therapyGoalRows = await loadTherapyGoals(db, learner.id);
      const observationNotes = await loadCaregiverObservations(db, learner.id);

      // GEN-ED Phase 7 — ground chapter generation in the SAME shared
      // brain-svc curriculum resolver the lesson/tutor paths consume.
      // Best-effort and additive: authoritative objectives ride along on the
      // ai-svc payload; resolver failure changes nothing else.
      const chapterSubject = firstString(chapter?.domain);
      const chapterContext = chapterSubject
        ? await fetchCurriculumContext(learner.id, chapterSubject)
        : null;

      try {
        const aiRes = await fetch(`${AI_SVC_URL}/api/ai/generate-discovery-chapter`, {
          method: "POST",
          headers: aiSvcHeaders(),
          body: JSON.stringify({
            parent_assessment: parentPayload,
            chapter,
            functioning_level: learner.functioningLevel || "STANDARD",
            iep: iepContext,
            district: districtContext,
            interest_profile: interestProfile,
            // Optional inputs — null/empty array when not on file.
            caregiver_perspectives: caregiverPerspectives,
            teacher_assessment: teacherContext,
            therapist_assessments: therapistContext,
            therapy_goals: therapyGoalRows,
            caregiver_observations: observationNotes,
            // Sprint 1 — curriculum grounding via ai-svc → curriculum-svc.
            zip_code: buildZipCode(learner),
            // GEN-ED Phase 7 — resolver-grounded objectives for this
            // chapter's subject (curriculum_objectives / curriculum_version_id
            // / curriculum_source). Empty unless authoritative; ai-svc ignores
            // the extra fields until its model is extended.
            ...chapterCurriculumEnrichment(chapterContext),
          }),
        });

        if (!aiRes.ok) {
          const err = await aiRes.text();
          return reply.status(502).send({ error: "AI generation failed", detail: err });
        }

        const data = (await aiRes.json()) as any;
        const { activities, rejectedActivities, totalValid } = partitionChapterActivitiesPayload(
          data.activities,
        );

        if (totalValid === 0) {
          assessmentRouteLog.logger.warn(
            {
              learnerId,
              chapterId: data.chapter_id,
              rejectedCount: rejectedActivities.length,
            },
            "[discovery/chapter] all generated activities rejected",
          );
          return reply.status(502).send({
            error: "ai_generated_invalid_activities",
            rejectedActivities,
          });
        }

        const personalizationLevel = rejectedActivities.length === 0 ? "full" : "partial";

        // Sprint 03 — surface-aware normalization. Coerces every activity into
        // an explicit LearnerSurfaceSpec so the renderer can pick the right
        // workspace (multiple_choice, scratchpad, geometry_workspace, ...).
        // Items with unknown / unsupported surfaces are dropped here and
        // logged so we can tune the prompt; the rest pass through unchanged.
        const surfaceNormalization = normalizeBaselineItems(
          Array.isArray(activities) ? (activities as unknown[]) : [],
        );
        const surfaceIssues = surfaceNormalization.issues;
        const surfaceErrors = surfaceIssues.filter((i) => i.severity === "error");
        const surfaceWarnings = surfaceIssues.filter((i) => i.severity === "warning");
        if (surfaceErrors.length > 0 || surfaceWarnings.length > 0) {
          assessmentRouteLog.logger.info(
            {
              learnerId,
              chapterId: data.chapter_id,
              errorCount: surfaceErrors.length,
              warningCount: surfaceWarnings.length,
              sample: surfaceIssues.slice(0, 5),
            },
            "[discovery/chapter] baseline surface normalization issues",
          );
        }
        const normalizedActivities = surfaceNormalization.items;

        return reply.send({
          generated: true,
          learnerId,
          functioningLevel: learner.functioningLevel,
          chapterId: data.chapter_id,
          personalizationLevel,
          source: "ai",
          activities: normalizedActivities,
          rejectedActivities,
          surfaceIssues,
          model: data.model,
        });
      } catch (e: any) {
        return reply.status(502).send({ error: "Failed to reach AI service", detail: e.message });
      }
    },
  );

  app.post(
    "/api/assessments/learner/discovery/:learnerId/complete",
    {
      schema: {
        tags: ["Discovery Adventure"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["chapterResults", "totalCorrect", "totalAttempts"],
          properties: {
            chapterResults: { type: "array" },
            totalCorrect: { type: "number" },
            totalAttempts: { type: "number" },
            xpEarned: { type: "number" },
            responseLatencies: { type: "array" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as any;

      // BX02 item 9: this route writes learner_profiles and delivery levels
      // from CLIENT-REPORTED accuracy — the server-scored finalizer
      // (/api/baseline/:learnerId/finalize) is the only production writer.
      // Every call is logged (flag on or off) so a lingering client is
      // visible; without the migration-window flag the route is gone.
      assessmentRouteLog.logger.warn(
        {
          event: "legacy_client_baseline_complete_called",
          learnerId,
          userSub: user?.sub,
          userRole: user?.role,
          legacyFlagOn: resolveEnterpriseFlags(process.env).legacyClientBaseline,
        },
        "[discovery/complete] client-counted baseline writer invoked (retired path)",
      );
      if (!resolveEnterpriseFlags(process.env).legacyClientBaseline) {
        return reply.status(410).send({
          error: "gone",
          message:
            "The client-counted Discovery completion is retired: placement is written only by the server-scored finalizer. Use /api/baseline/:learnerId/{start,respond,finalize}.",
          replacement: "/api/baseline/:learnerId",
        });
      }

      try {
        assessmentRouteLog.logger.info(
          {
            learnerId,
            userSub: user?.sub,
            userRole: user?.role,
            totalCorrect: body?.totalCorrect,
            totalAttempts: body?.totalAttempts,
            chapterCount: (body?.chapterResults || []).length,
          },
          "[discovery/complete] received",
        );

        // O25: decided by the run-write authority, not the read rule; an
        // unknown and an unreachable learner get the same answer.
        const authorized = await authorizeDiscoveryWrite(db, user, learnerId, reply);
        if (!authorized) {
          assessmentRouteLog.logger.warn(
            { learnerId, userSub: user?.sub, role: user?.role, statusCode: reply.statusCode },
            "[discovery/complete] refused",
          );
          return reply;
        }
        const { learner, actor } = authorized;

        const [parentCheck] = await db
          .select()
          .from(parentAssessments)
          .where(eq(parentAssessments.learnerId, learner.id))
          .orderBy(desc(parentAssessments.createdAt))
          .limit(1);

        if (!parentCheck?.completedAt) {
          assessmentRouteLog.logger.warn(
            { learnerId, hasParentRow: !!parentCheck },
            "[discovery/complete] parent assessment not completed",
          );
          return reply.status(403).send({
            error: "parent_assessment_required",
            message:
              "Parent assessment must be completed before baseline assessment can be completed",
          });
        }

        // ADR 0014: completion is the discovery path's finalize — re-check
        // the canonical readiness resolver (always strict at finalize) so a
        // mid-run revocation parks this run instead of committing placement.
        if (await enforceLegacyReadinessGate(db, req, reply, learner, "finalize")) return;

        // GEN-ED Phase 7 — re-resolve the curriculum context per assessed
        // subject at completion time, server-side (client-passed curriculum
        // ids are never trusted), and pin what grounded this attempt onto the
        // migration-0182 provenance columns. Resolver failure is non-fatal:
        // the attempt still persists, honestly labeled "unresolved".
        const assessedSubjects: string[] = [
          ...new Set(
            (body.chapterResults || [])
              .map((ch: any) => (typeof ch?.domain === "string" && ch.domain ? ch.domain : null))
              .filter((s: string | null): s is string => s !== null),
          ),
        ] as string[];
        const curriculumBySubject = await resolveCurriculumContextsBySubject(
          learner.id,
          assessedSubjects,
        );
        const curriculum = attemptCurriculumColumns(curriculumBySubject);

        const [attempt] = await db
          .insert(assessmentAttempts)
          .values({
            tenantId: learner.tenantId,
            learnerId: learner.id,
            type: "discovery_adventure",
            mode: "STANDARD",
            status: "COMPLETED",
            startedAt: new Date(),
            completedAt: new Date(),
            domainScores: Object.fromEntries(
              (body.chapterResults || []).map((ch: any) => [
                ch.domain,
                {
                  correct: ch.correct,
                  total: ch.total,
                  difficulty: ch.difficulty,
                  avgLatencyMs: ch.avgLatencyMs,
                },
              ]),
            ),
            metadata: {
              totalCorrect: body.totalCorrect,
              totalAttempts: body.totalAttempts,
              xpEarned: body.xpEarned || 0,
              chapterResults: body.chapterResults,
              // Process-aware signals captured by surface-driven activities
              // (geometry, scratchpad, math expression, etc.). Stored as
              // metadata so we don't require a destructive schema change.
              surfaceSignals: Array.isArray(body.surfaceSignals) ? body.surfaceSignals : [],
              // O25: who sent these client-counted results and under which
              // capability, as the baseline-run writes record it. A guardian's
              // submission is adult-mediated, never the learner's own;
              // null for the internal SERVICE principal.
              submittedBy: actor
                ? {
                    actorId: actor.actorId,
                    actorRole: actor.actorRole,
                    capability: actor.capability,
                    performance: actor.performance,
                  }
                : null,
              // GEN-ED Phase 7 honesty label: what actually grounded this
              // attempt. "unresolved"/"fallback" must never be read as
              // district alignment.
              curriculumGrounding: curriculum.curriculumGrounding,
            },
            curriculumSource: curriculum.curriculumSource,
            curriculumVersionId: curriculum.curriculumVersionId,
            curriculumObjectiveIds: curriculum.curriculumObjectiveIds,
            curriculumProvenance: curriculum.curriculumProvenance,
          })
          .returning();

        assessmentRouteLog.logger.info({ learnerId, attemptId: attempt.id }, "[discovery/complete] attempt inserted");

        // Audit the durable baseline-completion attempt (metadata only —
        // no per-item response content or correctness is recorded).
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "BASELINE_ASSESSMENT_COMPLETED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: attempt.id,
          resourceType: "assessment_attempt",
          details: {
            type: "discovery_adventure",
            chapterCount: (body.chapterResults || []).length,
          },
        });

        // GEN-ED Phase 7 — durable per-item rows for the discovery path
        // (previously the per-item results lived only inside the attempt's
        // metadata blob). Curriculum anchors come from the submitted item
        // payload as stamped by ai-svc grounding — never fabricated here.
        // Best-effort: a failed write logs and never breaks completion.
        const itemResults = extractDiscoveryItemResults(body.chapterResults);
        if (itemResults.length > 0) {
          try {
            await db.insert(assessmentResponses).values(
              itemResults.map((item) => ({
                attemptId: attempt.id,
                questionId: item.questionId,
                domain: item.domain,
                // `response` is NOT NULL jsonb — encode a client-omitted
                // answer as JSON null rather than SQL NULL.
                response: item.response === null ? sql`'null'::jsonb` : item.response,
                correct: item.correct,
                responseTimeMs: item.responseTimeMs,
                curriculumObjectiveId: item.curriculumObjectiveId,
                standardRef: item.standardRef,
                skillId: item.skillId,
              })),
            );
            assessmentRouteLog.logger.info(
              { learnerId, attemptId: attempt.id, itemCount: itemResults.length },
              "[discovery/complete] per-item responses persisted",
            );
          } catch (respErr: any) {
            assessmentRouteLog.logger.error(
              { learnerId, attemptId: attempt.id, err: respErr?.message },
              "[discovery/complete] per-item response persistence failed (non-fatal)",
            );
          }
        }

        // Sprint 02: fire-and-forget problem-session ledger record (flag-gated).
        void recordBaselineProblemSession({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          attemptId: attempt.id,
          domain: (body.chapterResults?.[0]?.domain as string | undefined) ?? undefined,
        });

        // ----------------------------------------------------------------
        // Derive + persist a LearningProfile artifact. The grade-level
        // placement (theta) is one output; the profile (modality fit,
        // processing speed, frustration tolerance, attention pattern) is
        // the more valuable one and is what the tutor-runtime + parent
        // dashboard will consume going forward.
        // ----------------------------------------------------------------
        let learningProfile: ReturnType<typeof deriveLearningProfile> | null = null;
        let subjectThetas: Record<string, number> = {};
        try {
          learningProfile = deriveLearningProfile(
            body.chapterResults || [],
            body.responseLatencies || [],
            Array.isArray(body.surfaceSignals) ? body.surfaceSignals : [],
          );
          // Per-subject θ (Wave C, G1): each Discovery chapter is a subject
          // domain — split the placement so math and reading land at their
          // own delivery bands. Empty when chapters are too small to split.
          // SEL / Speech chapters never carry an academic θ (contract §1.2,
          // P03-W1) — the rule every subject_thetas writer applies.
          subjectThetas = withoutNonAcademicSubjectThetas(deriveSubjectThetas(body.chapterResults || []));
          const hasSubjectThetas = Object.keys(subjectThetas).length > 0;
          await db
            .insert(learnerProfiles)
            .values({
              tenantId: learner.tenantId,
              learnerId: learner.id,
              attemptId: attempt.id,
              thetaPlacement: learningProfile.thetaPlacement,
              subjectThetas: hasSubjectThetas ? subjectThetas : null,
              modalityFit: learningProfile.modalityFit,
              processingSpeedMs: learningProfile.processingSpeedMs,
              frustrationRate: learningProfile.frustrationRate,
              attentionRunLength: learningProfile.attentionRunLength,
              frustrationTolerance: learningProfile.frustrationTolerance,
              itemsAdministered: learningProfile.itemsAdministered,
              subjectEstimates: null,
              baselineCompletedAt: new Date(),
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: learnerProfiles.learnerId,
              set: {
                attemptId: attempt.id,
                thetaPlacement: learningProfile.thetaPlacement,
                ...(hasSubjectThetas ? { subjectThetas } : {}),
                // subject_estimates describes the kernel run behind the row's
                // placement; this accuracy-logit run replaced that placement,
                // so an earlier kernel record must not sit beside it.
                subjectEstimates: null,
                modalityFit: learningProfile.modalityFit,
                processingSpeedMs: learningProfile.processingSpeedMs,
                frustrationRate: learningProfile.frustrationRate,
                attentionRunLength: learningProfile.attentionRunLength,
                frustrationTolerance: learningProfile.frustrationTolerance,
                itemsAdministered: learningProfile.itemsAdministered,
                baselineCompletedAt: new Date(),
                updatedAt: new Date(),
              },
            });
          assessmentRouteLog.logger.info(
            { learnerId, attemptId: attempt.id, theta: learningProfile.thetaPlacement },
            "[discovery/complete] learner_profile upserted",
          );
        } catch (profileErr: any) {
          assessmentRouteLog.logger.error(
            { learnerId, attemptId: attempt.id, err: profileErr?.message },
            "[discovery/complete] learner_profile upsert failed (non-fatal)",
          );
        }

        // Persist the θ-derived delivery level onto the learner's
        // curriculum_alignment BEFORE the brain clone below, so the cloned
        // brain state (which learning-svc reads at lesson-generation time)
        // carries the placement. Non-fatal by contract — logs on failure.
        //
        // This is the LEGACY client-counted Discovery chapter producer
        // (contract §5.10, §9 Q8): its θ is an accuracy logit over
        // client-reported chapter counts, not the server-scored IRT kernel.
        // The bands are stamped with that source + estimator label so no
        // reader mistakes them for kernel output, and it never contributes
        // Discovery coverage (it writes no profile revision and no coverage).
        if (learningProfile) {
          await applyBaselineDeliveryLevel(db, assessmentRouteLog.logger, {
            learnerId: learner.id,
            theta: learningProfile.thetaPlacement,
            subjectThetas: Object.keys(subjectThetas).length > 0 ? subjectThetas : null,
            source: "discovery_accuracy_logit",
            estimator: DISCOVERY_ACCURACY_LOGIT_ESTIMATOR,
          });
          // A completed discovery run satisfies any outstanding rebaseline
          // request (the profile upsert above refreshed the placement).
          try {
            await db
              .update(learnerProfiles)
              .set({ rebaselineRequestedAt: null })
              .where(eq(learnerProfiles.learnerId, learner.id));
          } catch (clearErr: any) {
            assessmentRouteLog.logger.warn(
              { learnerId, err: clearErr?.message },
              "[discovery/complete] rebaseline marker clear failed (non-fatal)",
            );
          }
        }

        let brainCloneStatus: string = "pending";
        let brainCloneError: string | null = null;
        let brainStateId: string | null = null;
        try {
          const cloneRes = await fetch(`${BRAIN_SVC_URL}/api/brain/clone`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: req.headers.authorization as string,
            },
            body: JSON.stringify({
              learner_id: learner.id,
              tenant_id: learner.tenantId,
              assessment_id: attempt.id,
              functioning_level: learner.functioningLevel || "STANDARD",
              discovery_results: {
                chapterResults: body.chapterResults || [],
                totalCorrect: body.totalCorrect || 0,
                totalAttempts: body.totalAttempts || 0,
                xpEarned: body.xpEarned || 0,
                responseLatencies: body.responseLatencies || [],
              },
            }),
          });

          if (cloneRes.ok) {
            const cloneData = (await cloneRes.json()) as any;
            brainCloneStatus = cloneData?.approval_status || cloneData?.approvalStatus || "cloned";
            brainStateId = cloneData?.brain_state_id || cloneData?.id || null;
            assessmentRouteLog.logger.info(
              { learnerId, attemptId: attempt.id, brainStateId, brainCloneStatus },
              "[discovery/complete] brain clone succeeded",
            );
          } else {
            brainCloneError = await cloneRes.text();
            brainCloneStatus = "failed";
            assessmentRouteLog.logger.error(
              { learnerId, attemptId: attempt.id, status: cloneRes.status, brainCloneError },
              "[discovery/complete] brain clone failed",
            );
          }
        } catch (cloneErr: any) {
          brainCloneError = cloneErr?.message || String(cloneErr);
          brainCloneStatus = "failed";
          assessmentRouteLog.logger.error(
            { learnerId, attemptId: attempt.id, err: brainCloneError },
            "[discovery/complete] brain clone request error",
          );
        }

        return reply.send({
          success: true,
          assessmentId: attempt.id,
          learnerId,
          functioningLevel: learner.functioningLevel,
          domainScores: attempt.domainScores,
          brainCloneStatus,
          brainStateId,
          brainCloneError,
          learningProfile,
        });
      } catch (err: any) {
        if (err instanceof AuthorizationUnavailableError) throw err;
        assessmentRouteLog.logger.error(
          { err: err?.message, stack: err?.stack, learnerId },
          "[discovery/complete] FAILED",
        );
        return reply
          .status(500)
          .send({ error: "internal_error", detail: err?.message || String(err) });
      }
    },
  );

  app.get(
    "/api/assessments/learner/baseline/:learnerId",
    {
      schema: {
        tags: ["Learner Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      // Retired from production routing (ADR 0014 Decision 5) — 410 unless
      // the legacyClientBaseline escape hatch is on.
      if (legacyBatchBaselineRetired(reply)) return;
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) {
        [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
      }
      if (!learner) return reply.status(404).send({ error: "Learner not found" });

      if (!isServicePrincipal(user) && !(await canAccessLearner(db, user, learner))) {
        return reply.status(403).send({ error: "Access denied" });
      }

      // ADR 0014: the legacy generation route consults the SAME readiness
      // resolver as the adaptive baseline. A strict unmet policy answers the
      // typed 409 (never the ungoverned "default questions" path).
      if (await enforceLegacyReadinessGate(db, req, reply, learner, "start")) return;

      const [parentAssessment] = await db
        .select()
        .from(parentAssessments)
        .where(eq(parentAssessments.learnerId, learner.id))
        .orderBy(desc(parentAssessments.createdAt))
        .limit(1);

      if (!parentAssessment) {
        return reply.send({
          generated: false,
          message: "No parent assessment found. Using default questions.",
          questions: null,
          subjects: null,
        });
      }

      const iepContext = await loadIepContext(db, learner.id);
      const districtContext = buildDistrictContext(learner);
      const interestProfile = await loadInterestProfile(db, learner.id);
      const caregiverPerspectives = await loadCaregiverPerspectives(db, learner.id);
      const teacherContext = await loadTeacherContext(db, learner.id);
      const therapistContext = await loadTherapistContext(db, learner.id);
      const therapyGoalRows = await loadTherapyGoals(db, learner.id);
      const observationNotes = await loadCaregiverObservations(db, learner.id);

      // GEN-ED Phase 7 — resolve the shared curriculum context per assessed
      // subject (the flat baseline spans every SUBJECTS key) so generation
      // can ground in the same published curriculum as the discovery path.
      // Parallel, best-effort, additive.
      const curriculumBySubject = await resolveCurriculumContextsBySubject(
        learner.id,
        BASELINE_SUBJECT_KEYS,
      );

      // Sprint 3 — graceful AI-failure fallback. When ai-svc is
      // unreachable, returns a non-2xx, or returns invalid JSON, we
      // serve the curated baseline bank with source:"fallback" instead
      // of a 502. The UI surfaces a "Using curated questions while we
      // generate personalized ones" notice; ops can dashboard the
      // fallback rate via the structured log line below.
      const fallback = (reason: BaselineFallbackReason, detail?: string) => {
        const payload = buildBaselineFallback({
          learnerId: learner.id,
          gradeLevel: learner.gradeLevel || null,
          functioningLevel: learner.functioningLevel || null,
          reason,
        });
        assessmentRouteLog.logger.warn(
          {
            learnerId: learner.id,
            reason,
            detail: detail ? detail.slice(0, 500) : undefined,
            questionsCount: payload.questions.length,
          },
          "[baseline] AI failed — serving fallback bank",
        );
        return reply.send(payload);
      };

      try {
        const aiRes = await fetch(`${AI_SVC_URL}/api/ai/generate-baseline`, {
          method: "POST",
          headers: aiSvcHeaders(),
          body: JSON.stringify({
            parent_assessment: {
              communicationMode: parentAssessment.communicationMode,
              deviceInteraction: parentAssessment.deviceInteraction,
              responseMethod: parentAssessment.responseMethod,
              attentionSpan: parentAssessment.attentionSpan,
              diagnoses: parentAssessment.diagnoses,
              responses: parentAssessment.responses,
              functioningLevel: learner.functioningLevel || "STANDARD",
            },
            functioning_level: learner.functioningLevel || "STANDARD",
            iep: iepContext,
            district: districtContext,
            interest_profile: interestProfile,
            // Optional inputs — null/empty array when not on file.
            caregiver_perspectives: caregiverPerspectives,
            teacher_assessment: teacherContext,
            therapist_assessments: therapistContext,
            therapy_goals: therapyGoalRows,
            caregiver_observations: observationNotes,
            // Sprint 1 — curriculum grounding via ai-svc → curriculum-svc.
            zip_code: buildZipCode(learner),
            // GEN-ED Phase 7 — resolver-grounded objectives per assessed
            // subject (curriculum_objectives / curriculum_version_id /
            // curriculum_source). Empty unless authoritative; ai-svc ignores
            // the extra fields until its model is extended.
            ...baselineCurriculumEnrichment(curriculumBySubject),
          }),
        });

        if (!aiRes.ok) {
          // The status only: an ai-svc error body (a 422 echoes its input)
          // can quote the learner context this request sent.
          await aiRes.text().catch(() => "");
          return fallback("ai_non_2xx", `http ${aiRes.status}`);
        }

        let data: any;
        try {
          data = await aiRes.json();
        } catch (e: any) {
          return fallback("ai_invalid_json", e?.message);
        }
        if (!data || !Array.isArray(data.questions) || data.questions.length < 14) {
          return fallback(
            "ai_too_few_questions",
            `received ${Array.isArray(data?.questions) ? data.questions.length : 0} questions`,
          );
        }

        // Sprint 4 — responsible-AI gate. Evaluate every generated
        // question; replace blocked items with fallback bank items;
        // persist verdicts to baseline_item_audits. Fail-open: if the
        // evaluator is unreachable the AI items ship as-is.
        const gated = await applySafetyGate({
          learnerId: learner.id,
          questions: data.questions,
          gradeLevel: learner.gradeLevel || null,
          functioningLevel: learner.functioningLevel || null,
          accommodations: iepContext?.accommodations
            ?.map((a: any) => (typeof a === "string" ? a : a?.type || a?.description))
            .filter(Boolean) as string[] | undefined,
          policyMode: "block",
        });

        if (gated.hadReplacements) {
          assessmentRouteLog.logger.warn(
            {
              learnerId: learner.id,
              blocked: gated.audits.filter((a) => a.shipped === "no").length,
              shipped: gated.questions.length,
            },
            "[baseline] responsible-AI replaced AI items with fallback bank",
          );
        }

        // Fire-and-forget audit write — must not block the response.
        void persistAudits({
          db,
          tenantId: learner.tenantId,
          learnerId: learner.id,
          audits: gated.audits,
          batchMetadata: { model: data.model, source: "ai" },
          log: assessmentRouteLog.logger,
        });

        return reply.send({
          generated: true,
          learnerId: learner.id,
          functioningLevel: learner.functioningLevel,
          source: gated.hadReplacements ? "ai+fallback" : "ai",
          safetyEvaluated: !gated.evaluatorSilent,
          questions: gated.questions,
          subjects: data.subjects,
          model: data.model,
        });
      } catch (e: any) {
        return fallback("ai_unreachable", e?.message);
      }
    },
  );

  // Sprint B1 — proxy used by the web-v2 BFF
  // (`apps/web-v2/lib/learner/baseline-llm.ts`) when the orchestrated
  // discovery-chapter path is unavailable or disabled. The web BFF has
  // the parent assessment in hand and posts it directly.
  //
  // The caregiver perspectives, teacher assessment, IEP, interest
  // profile, and district context live in THIS service's DB, not in
  // web-v2's store — so the BFF can't supply them. When the BFF passes
  // `learner_id`, this route enriches the payload with that context
  // server-side (best-effort, only filling fields the caller omitted)
  // before forwarding to ai-svc, so the flat-LLM tier folds in the same
  // caregiver/teacher signal as the Discovery Adventure path. It returns
  // the raw BaselineResponse so the BFF's zod validator + BANK fallback
  // can branch on the result.
  app.post(
    "/api/ai/generate-baseline",
    {
      schema: {
        tags: ["Baseline LLM"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["parent_assessment"],
          properties: {
            parent_assessment: { type: "object" },
            functioning_level: { type: "string" },
            learner_id: { type: "string" },
            iep: { type: "object", nullable: true },
            district: { type: "object", nullable: true },
            interest_profile: { type: "object", nullable: true },
            caregiver_perspectives: { type: "array", nullable: true },
            teacher_assessment: { type: "object", nullable: true },
            therapist_assessments: { type: "array", nullable: true },
            therapy_goals: { type: "array", nullable: true },
            caregiver_observations: { type: "array", nullable: true },
            zip_code: { type: "string", nullable: true },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      // Retired from production routing (ADR 0014 Decision 5) — 410 unless
      // the legacyClientBaseline escape hatch is on.
      if (legacyBatchBaselineRetired(reply)) return;
      try {
        const db = (app as any).db;
        // Forwarded payload starts from the caller's body; `learner_id`
        // is a routing hint for this service and is stripped before the
        // ai-svc call (ai-svc's BaselineRequest doesn't model it).
        const { learner_id: learnerIdHint, ...incoming } = (req.body ?? {}) as Record<
          string,
          unknown
        >;
        // The hint pulls the learner's IEP / therapy / caregiver context into
        // the prompt, so the caller must be allowed to reach that learner —
        // and enrichment then loads exactly the learner that was authorized,
        // never the raw hint. A hint that names no learner here enriches
        // nothing (as before); a lookup that fails is the 503, never a
        // forward.
        const user = (req as any).user;
        let authorizedLearnerId: string | undefined;
        if (typeof learnerIdHint === "string" && ITEM_UUID_RE.test(learnerIdHint)) {
          let hinted: any;
          try {
            [hinted] = await db.select().from(learners).where(eq(learners.id, learnerIdHint)).limit(1);
            if (!hinted) {
              [hinted] = await db.select().from(learners).where(eq(learners.userId, learnerIdHint)).limit(1);
            }
          } catch {
            throw new AuthorizationUnavailableError();
          }
          if (hinted) {
            if (!isServicePrincipal(user) && !(await canAccessLearner(db, user, hinted))) {
              assessmentRouteLog.logger.warn(
                { learnerId: hinted.id, userSub: user?.sub, role: user?.role },
                "[baseline-llm-proxy] access denied",
              );
              return reply.status(403).send({ error: "Access denied" });
            }
            authorizedLearnerId = hinted.id;
          }
        }
        const forwardBody = await enrichBaselineForwardBody(db, authorizedLearnerId, incoming, assessmentRouteLog.logger);

        const aiRes = await fetch(`${AI_SVC_URL}/api/ai/generate-baseline`, {
          method: "POST",
          headers: aiSvcHeaders(),
          body: JSON.stringify(forwardBody),
        });
        const text = await aiRes.text();
        reply.status(aiRes.status);
        const contentType = aiRes.headers.get("content-type") || "application/json";
        reply.header("content-type", contentType);
        return reply.send(text);
      } catch (e: any) {
        if (e instanceof AuthorizationUnavailableError) throw e;
        assessmentRouteLog.logger.error({ err: e?.message }, "[baseline-llm-proxy] ai-svc unreachable");
        return reply.status(502).send({
          error: "ai_unreachable",
          detail: e?.message ?? "unknown",
        });
      }
    },
  );
}
