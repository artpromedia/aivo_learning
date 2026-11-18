/**
 * Main Brain monitoring orchestrator (ADR 0011 §4, Phase 5).
 *
 * Two entry points, both durable:
 *   - `evaluateLearner` — event-driven, invoked after evidence is committed
 *     (the /candidates route awaits it; delivery to that route is
 *     outbox-retried by producers, so evaluation inherits the retry).
 *   - `registerMainBrainMonitor` — fleet-safe scheduled reconciliation
 *     (@aivo/scheduling advisory lock + run ledger) that sweeps learners
 *     with recent or stale evidence, so missed events, prolonged plateaus,
 *     baseline age, and unprocessed learners are still detected.
 *
 * The orchestrator:
 *   1. builds per-skill evidence windows from learner_skill_mastery +
 *      adaptive_mastery_evidence (distinct sessions, support split,
 *      barrier counts) — see "Evidence sources" below;
 *   2. classifies each window with the versioned deterministic rules;
 *   3. upserts canonical findings (open-state dedup; auto-resolution when
 *      evidence recovers);
 *   4. checkpoints the learner's observed state;
 *   5. feeds actionable findings into the SAME recommendation pipeline as
 *      every other signal source (source "monitor" / "regression_check"),
 *      including dedup + care-team notification.
 *
 * Evidence sources (D1). The knowledge-tracing model is off in production
 * (AIVO_MASTERY_MODEL_ENABLED unset), so learner_skill_mastery holds only
 * baseline anchor seeds there. Per skill:
 *   - a real (non-`baseline:`) learner_skill_mastery row ⇒ the model
 *     window, as before (evidenceSource "mastery_model");
 *   - otherwise the window is derived from adaptive_mastery_evidence, the
 *     per-session × skill evidence learning-svc ALWAYS writes
 *     (evidenceSource "lesson_evidence"). Mapping: mastered_independent =
 *     independent success; unsupported (rung ≤ 1, no hints) emerging /
 *     prerequisite_gap = independent non-success; supported outcomes and
 *     access_barrier never enter the p-series; p-series = per-session
 *     independent success, rolling mean over the last max(2, minSessions)
 *     sessions; "declining" needs ≥ 2 failing sessions. Full mapping:
 *     lesson-evidence-window.ts.
 *   - baseline seeds stay their own windows (evidenceSource "baseline_seed").
 * Thresholds, rules, finding shape, versions and dedup are identical for
 * every source; the source is stamped on findings (current_state / trend
 * jsonb) and checkpoint skill states.
 */
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  adaptiveMasteryEvidence,
  appendAudit,
  auditEvents,
  brainStates,
  caregiverObservations,
  learnerCaregivers,
  learnerObservedStateCheckpoints,
  learnerParents,
  learnerSettings,
  learnerSkillMastery,
  learnerTeachers,
  learnerTherapists,
  learners,
  mainBrainFindings,
} from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
  type SafeCronHandle,
} from "@aivo/scheduling";
import {
  MONITOR_MODEL_VERSION,
  MONITOR_POLICY_VERSION,
  buildExplanation,
  classifySkill,
  severityFor,
  thresholdsFor,
  type MonitorClassification,
  type MonitorThresholds,
  type SkillWindow,
} from "./monitor-rules.js";
import {
  LESSON_EVIDENCE_WINDOW_VERSION,
  deriveLessonEvidenceWindow,
  independentEstimate,
  isBaselineAnchorSkill,
  summarizeSubjectSessions,
  type LessonEvidenceRow,
} from "./lesson-evidence-window.js";
import { generateRecommendations } from "./recommendation-generator.js";
import {
  buildDownwardDeliveryCandidates,
  buildRebaselineCandidate,
  dedupeAgainstPending,
} from "./progression-candidates.js";
import { notifyCareTeamOfPending } from "./recommendation-notifier.js";
import {
  MONITOR_AGENT_VERSION,
  isMonitorAgentKilled,
  resolveMonitorAgentTenantMode,
  runMonitorAgent,
  sanitizeAgentAnnotation,
  scrubMonitorPii,
  type AgentRunOptions,
  type MonitorAgentContext,
} from "./monitor-agent.js";
import { buildSubjectRollups, loadCurriculumStandardTargets } from "./subject-rollups.js";
import type { LearnerSignal } from "./recommendation-evidence-builder.js";
import type { RecommendationStore } from "./recommendation-store.js";
import { SupportCaseService } from "./support-cases/service.js";
import { DrizzleSupportCaseStore } from "./support-cases/store.js";
import { makeDbAccessProbe } from "./support-cases/sweep.js";

/**
 * F5 — ACTIONABLE findings also raise a support-case signal (in-process,
 * same db). Repeated findings for the same (learner, category, subject,
 * skill) MERGE into the open case; a notification fans out only on case
 * creation and escalation, never per attempt.
 */
const SUPPORT_CASE_CATEGORY: Partial<Record<MonitorClassification, "access_failure" | "instructional_plateau" | "repeated_uncertainty">> = {
  access_barrier: "access_failure",
  plateau: "instructional_plateau",
  prerequisite_gap: "instructional_plateau",
  sustained_regression: "repeated_uncertainty",
};

async function raiseSupportCaseSignal(
  db: Database,
  log: LoggerLike,
  input: {
    tenantId: string;
    schoolId: string | null;
    learnerId: string;
    findingType: MonitorClassification;
    findingId: string;
    subjectKey: string;
    skillId: string;
    now: Date;
  },
): Promise<void> {
  const category = SUPPORT_CASE_CATEGORY[input.findingType];
  if (!category) return;
  try {
    const service = new SupportCaseService({
      store: new DrizzleSupportCaseStore(db),
      hasAccess: makeDbAccessProbe(db),
    });
    const result = await service.ingestSignal(
      {
        tenantId: input.tenantId,
        schoolId: input.schoolId,
        learnerId: input.learnerId,
        category,
        subjectKey: input.subjectKey,
        skillId: input.skillId,
        evidence: { findingIds: [input.findingId] },
        urgency:
          input.findingType === "sustained_regression" || input.findingType === "access_barrier"
            ? "elevated"
            : "routine",
        source: "recommendation-svc",
      },
      input.now,
    );
    log.info(
      {
        event: "support_case.signal",
        learnerId: input.learnerId,
        caseId: result.case.id,
        created: result.created,
        signalCount: result.case.signalCount,
        findingType: input.findingType,
      },
      "[main-brain-monitor] support case signal recorded",
    );
  } catch (err) {
    // The finding + recommendation stand; the case signal is retried by the
    // next evaluation of this learner (open-dedup makes that idempotent).
    log.warn(
      { err, learnerId: input.learnerId },
      "[main-brain-monitor] support case signal failed",
    );
  }
}

const EVIDENCE_WINDOW_DAYS = 45;

interface LoggerLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
  error?: (obj: object, msg?: string) => void;
}

export interface MonitorFindingResult {
  learnerId: string;
  created: number;
  resolved: number;
  recommendationsCreated: number;
  checkpointVersion?: number;
  shadowEvaluated?: boolean;
  agentMode?: "off" | "shadow" | "active" | "unavailable" | "invalid";
  agentAnnotationsAttached?: number;
}

interface SkillWindowSet {
  windows: SkillWindow[];
  /** Lesson-evidence windows: the evidence row ids each window cites. */
  evidenceIdsBySkill: Map<string, string[]>;
  /** Every lesson evidence row in the window (all skills, with response
   *  counts) — the downward delivery-level rule summarises it per subject
   *  session. */
  evidenceRows: LessonEvidenceRow[];
}

/**
 * Build per-skill windows for one learner from the canonical stores.
 *
 * Per skill (D1): a REAL `learner_skill_mastery` row (mastery model on)
 * keeps the model window; baseline anchor seeds (`baseline:<subject>`)
 * stay as their own windows; every other skill with lesson evidence in the
 * window gets a window derived from `adaptive_mastery_evidence`
 * (lesson-evidence-window.ts) — the source production always writes.
 */
async function buildSkillWindows(
  db: Database,
  learnerId: string,
  now: Date,
  thresholdsForSubject: (subjectKey: string) => MonitorThresholds,
): Promise<SkillWindowSet> {
  const since = new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000);
  const skillRows = await db
    .select()
    .from(learnerSkillMastery)
    .where(eq(learnerSkillMastery.learnerId, learnerId));
  const evidenceRows: LessonEvidenceRow[] = await db
    .select({
      id: adaptiveMasteryEvidence.id,
      skillId: adaptiveMasteryEvidence.skillId,
      subjectKey: adaptiveMasteryEvidence.subjectKey,
      sessionId: adaptiveMasteryEvidence.lessonSessionId,
      outcome: adaptiveMasteryEvidence.outcome,
      supportLevel: adaptiveMasteryEvidence.supportLevel,
      hintsUsed: adaptiveMasteryEvidence.hintsUsed,
      createdAt: adaptiveMasteryEvidence.createdAt,
      attempted: adaptiveMasteryEvidence.attempted,
      correct: adaptiveMasteryEvidence.correct,
    })
    .from(adaptiveMasteryEvidence)
    .where(
      and(
        eq(adaptiveMasteryEvidence.learnerId, learnerId),
        gte(adaptiveMasteryEvidence.createdAt, since),
      ),
    )
    .orderBy(asc(adaptiveMasteryEvidence.createdAt));

  const bySkill = new Map<
    string,
    {
      sessions: Set<string>;
      barriers: number;
      gaps: number;
      lastAt: Date | null;
      subjectKey: string | null;
    }
  >();
  for (const row of evidenceRows) {
    const entry = bySkill.get(row.skillId) ?? {
      sessions: new Set<string>(),
      barriers: 0,
      gaps: 0,
      lastAt: null,
      subjectKey: null,
    };
    entry.sessions.add(row.sessionId);
    if (row.outcome === "access_barrier") entry.barriers += 1;
    if (row.outcome === "prerequisite_gap") entry.gaps += 1;
    if (!entry.lastAt || row.createdAt > entry.lastAt) entry.lastAt = row.createdAt;
    entry.subjectKey = entry.subjectKey ?? row.subjectKey;
    bySkill.set(row.skillId, entry);
  }

  // Mastery-model path (unchanged): one window per learner_skill_mastery row.
  const windows: SkillWindow[] = skillRows.map((row) => {
    const ev = bySkill.get(row.skillId);
    return {
      skillId: row.skillId,
      subjectKey: row.subject,
      p: row.pMastery,
      nObs: row.nObs,
      independentObs: row.independentObs ?? 0,
      supportedObs: row.supportedObs ?? 0,
      accessBarrierCount: Math.max(row.accessBarrierCount ?? 0, ev?.barriers ?? 0),
      recentP: Array.isArray(row.recentP) ? (row.recentP as number[]) : [],
      trend: row.lastTrend,
      distinctSessions: ev?.sessions.size ?? 0,
      uncertainty: row.uncertainty ?? null,
      lastEvidenceAt: ev?.lastAt ?? row.updatedAt,
      prerequisiteGapSignal: (ev?.gaps ?? 0) >= 2 && row.pMastery < 0.5,
      evidenceSource: isBaselineAnchorSkill(row.skillId) ? "baseline_seed" : "mastery_model",
    } satisfies SkillWindow;
  });

  // Lesson-evidence path: every evidenced skill WITHOUT a real model row.
  const modelSkills = new Set(
    skillRows.filter((r) => !isBaselineAnchorSkill(r.skillId)).map((r) => r.skillId),
  );
  const evidenceBySkill = new Map<string, LessonEvidenceRow[]>();
  for (const row of evidenceRows) {
    if (modelSkills.has(row.skillId)) continue;
    const list = evidenceBySkill.get(row.skillId) ?? [];
    list.push(row);
    evidenceBySkill.set(row.skillId, list);
  }
  const evidenceIdsBySkill = new Map<string, string[]>();
  for (const [skillId, rows] of evidenceBySkill) {
    const derived = deriveLessonEvidenceWindow(
      skillId,
      rows,
      thresholdsForSubject(rows[0].subjectKey),
    );
    windows.push(derived.window);
    evidenceIdsBySkill.set(skillId, derived.evidenceIds);
  }
  return { windows, evidenceIdsBySkill, evidenceRows };
}

/** Finding types that auto-resolve when the classification moves on. */
const RESOLVABLE: ReadonlySet<MonitorClassification> = new Set([
  "sustained_regression",
  "plateau",
  "access_barrier",
  "prerequisite_gap",
  "stale_evidence",
  "volatile",
]);

/** Finding types that propose action through the recommendation pipeline. */
const ACTIONABLE: ReadonlySet<MonitorClassification> = new Set([
  "sustained_regression",
  "access_barrier",
  "plateau",
  "prerequisite_gap",
]);

function dedupKeyForFinding(
  type: MonitorClassification,
  subjectKey: string,
  skillId?: string | null,
): string {
  return skillId ? `${type}:${subjectKey}:${skillId}` : `${type}:${subjectKey}`;
}

function sanitizeStructuredKeys(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 25)) {
    const safeKey = String(k).slice(0, 64);
    if (typeof v === "boolean" || typeof v === "number") {
      out[safeKey] = v;
    } else if (typeof v === "string") {
      out[safeKey] = scrubMonitorPii(v, 160);
    } else if (Array.isArray(v)) {
      out[safeKey] = v
        .slice(0, 20)
        .map((item) =>
          typeof item === "string"
            ? scrubMonitorPii(item, 120)
            : typeof item === "number" || typeof item === "boolean"
              ? item
              : null,
        )
        .filter((item) => item !== null);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

async function loadGovernedLearnerContext(
  db: Database,
  learner: {
    id: string;
    tenantId: string;
    gradeLevel: string | number | null;
    curriculumAlignment: unknown;
  },
  now: Date,
): Promise<
  Pick<
    MonitorAgentContext,
    "governedProfile" | "accessPlan" | "activeRelationships" | "observations"
  >
> {
  const alignment =
    learner.curriculumAlignment &&
    typeof learner.curriculumAlignment === "object" &&
    !Array.isArray(learner.curriculumAlignment)
      ? (learner.curriculumAlignment as Record<string, unknown>)
      : {};
  const governedProfile: Record<string, unknown> = {
    gradeLevel: learner.gradeLevel ?? null,
    gradeBand: typeof alignment.grade_band === "string" ? alignment.grade_band.slice(0, 32) : null,
    deliveryLevel:
      typeof alignment.delivery_level === "string" ? alignment.delivery_level.slice(0, 32) : null,
  };

  let accessPlan: Record<string, unknown> | null = null;
  try {
    const [settingsRow] = await db
      .select({
        accommodations: learnerSettings.accommodations,
        tutorPreferences: learnerSettings.tutorPreferences,
      })
      .from(learnerSettings)
      .where(eq(learnerSettings.learnerId, learner.id))
      .limit(1);
    const [brainRow] = await db
      .select({
        sensoryProfile: brainStates.sensoryProfile,
        activeAccommodations: brainStates.activeAccommodations,
        functioningLevelProfile: brainStates.functioningLevelProfile,
      })
      .from(brainStates)
      .where(and(eq(brainStates.learnerId, learner.id), eq(brainStates.tenantId, learner.tenantId)))
      .limit(1);
    const planParts: Record<string, unknown> = {};
    const settingsAccom = sanitizeStructuredKeys(settingsRow?.accommodations);
    if (settingsAccom) planParts.accommodations = settingsAccom;
    const tutorPrefs = sanitizeStructuredKeys(settingsRow?.tutorPreferences);
    if (tutorPrefs) planParts.tutorPreferences = tutorPrefs;
    const sensory = sanitizeStructuredKeys(brainRow?.sensoryProfile);
    if (sensory) planParts.sensoryProfile = sensory;
    const functioning = sanitizeStructuredKeys(brainRow?.functioningLevelProfile);
    if (functioning) planParts.functioningLevelProfile = functioning;
    if (Array.isArray(brainRow?.activeAccommodations)) {
      planParts.activeAccommodations = (brainRow.activeAccommodations as unknown[])
        .slice(0, 25)
        .map((item) => (typeof item === "string" ? scrubMonitorPii(item, 120) : null))
        .filter((item): item is string => Boolean(item));
    }
    if (Object.keys(planParts).length > 0) {
      accessPlan = planParts;
    }
  } catch {
    accessPlan = null;
  }

  const activeRelationships: Array<{ role: string }> = [];
  const relQueries: Array<{ role: string; load: () => Promise<unknown[]> }> = [
    {
      role: "parent",
      load: () =>
        db
          .select({ id: learnerParents.id })
          .from(learnerParents)
          .where(
            and(
              eq(learnerParents.learnerId, learner.id),
              eq(learnerParents.tenantId, learner.tenantId),
            ),
          )
          .limit(5),
    },
    {
      role: "teacher",
      load: () =>
        db
          .select({ id: learnerTeachers.id })
          .from(learnerTeachers)
          .where(
            and(
              eq(learnerTeachers.learnerId, learner.id),
              eq(learnerTeachers.tenantId, learner.tenantId),
            ),
          )
          .limit(5),
    },
    {
      role: "therapist",
      load: () =>
        db
          .select({ id: learnerTherapists.id })
          .from(learnerTherapists)
          .where(
            and(
              eq(learnerTherapists.learnerId, learner.id),
              eq(learnerTherapists.tenantId, learner.tenantId),
            ),
          )
          .limit(5),
    },
    {
      role: "caregiver",
      load: () =>
        db
          .select({ id: learnerCaregivers.id })
          .from(learnerCaregivers)
          .where(
            and(
              eq(learnerCaregivers.learnerId, learner.id),
              eq(learnerCaregivers.tenantId, learner.tenantId),
            ),
          )
          .limit(5),
    },
  ];
  for (const rel of relQueries) {
    try {
      const rows = await rel.load();
      if (Array.isArray(rows) && rows.length > 0) {
        activeRelationships.push({ role: rel.role });
      }
    } catch {
      // Optional context table unavailable in lightweight test harnesses.
    }
  }

  let observations: MonitorAgentContext["observations"] = [];
  try {
    const since = new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000);
    const obsRows = await db
      .select({
        category: caregiverObservations.category,
        notes: caregiverObservations.notes,
      })
      .from(caregiverObservations)
      .where(
        and(
          eq(caregiverObservations.learnerId, learner.id),
          eq(caregiverObservations.tenantId, learner.tenantId),
          gte(caregiverObservations.createdAt, since),
        ),
      )
      .orderBy(desc(caregiverObservations.createdAt))
      .limit(10);
    observations = obsRows.map((o) => ({
      role: "caregiver",
      category: scrubMonitorPii(String(o.category ?? "General"), 64),
      notes: scrubMonitorPii(String(o.notes ?? ""), 1500),
    }));
  } catch {
    observations = [];
  }

  return {
    governedProfile,
    accessPlan,
    activeRelationships,
    observations,
  };
}

/**
 * Evaluate one learner: classify, upsert/resolve findings, checkpoint the
 * observed state, and derive recommendations. Idempotent: re-running with
 * the same evidence changes nothing (open-state dedup on findings AND
 * recommendations).
 */
export async function evaluateLearner(
  db: Database,
  store: RecommendationStore,
  log: LoggerLike,
  learnerId: string,
  now: Date = new Date(),
  agentOptions: AgentRunOptions = {},
): Promise<MonitorFindingResult> {
  const result: MonitorFindingResult = {
    learnerId,
    created: 0,
    resolved: 0,
    recommendationsCreated: 0,
    shadowEvaluated: false,
    agentMode: "off",
    agentAnnotationsAttached: 0,
  };
  const [learner] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      schoolId: learners.schoolId,
      districtId: learners.districtId,
      gradeLevel: learners.gradeLevel,
      curriculumAlignment: learners.curriculumAlignment,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return result;

  const { windows, evidenceIdsBySkill, evidenceRows } = await buildSkillWindows(
    db,
    learnerId,
    now,
    (subjectKey) => thresholdsFor(subjectKey, learner.gradeLevel),
  );
  if (windows.length === 0) return result;

  const openFindings = await db
    .select()
    .from(mainBrainFindings)
    .where(and(eq(mainBrainFindings.learnerId, learnerId), eq(mainBrainFindings.status, "open")));
  const openByKey = new Map(openFindings.map((f) => [f.dedupKey, f]));

  const monitorSignals: LearnerSignal[] = [];
  const classifications = new Map<string, MonitorClassification>();

  for (const window of windows) {
    const t = thresholdsFor(window.subjectKey, learner.gradeLevel);
    const cls = classifySkill(window, t, now);
    classifications.set(window.skillId, cls.type);
    const key = dedupKeyForFinding(cls.type, window.subjectKey, window.skillId);

    // Auto-resolve stale open findings for this skill whose type no longer
    // matches (e.g. regression recovered, barrier removed).
    for (const [openKey, open] of openByKey) {
      if (open.skillId === window.skillId && openKey !== key && RESOLVABLE.has(open.findingType as MonitorClassification)) {
        await db
          .update(mainBrainFindings)
          .set({
            status: "resolved",
            resolvedAt: now,
            resolvedReason: `classification_changed:${cls.type}`,
            updatedAt: now,
          })
          .where(eq(mainBrainFindings.id, open.id));
        openByKey.delete(openKey);
        result.resolved += 1;
      }
    }

    // Only durable, reportable states become findings (progress milestones
    // included; transient "progressing" is reported in aggregates, not as a
    // finding row).
    const findingWorthy =
      RESOLVABLE.has(cls.type) ||
      cls.type === "mastered_independent" ||
      cls.type === "rebaseline_due";
    if (!findingWorthy) continue;
    if (openByKey.has(key)) continue; // already open — dedup

    const explanation = buildExplanation({
      type: cls.type,
      subjectKey: window.subjectKey,
      skillId: window.skillId,
      detail: cls.detail,
      confidence: cls.confidence,
      windowDays: EVIDENCE_WINDOW_DAYS,
      independentObs: window.independentObs,
      supportedObs: window.supportedObs,
      accessBarrierCount: window.accessBarrierCount,
    });
    const [inserted] = await db
      .insert(mainBrainFindings)
      .values({
        id: randomUUID(),
        tenantId: learner.tenantId,
        schoolId: learner.schoolId ?? null,
        districtId: learner.districtId ?? null,
        learnerId,
        subjectKey: window.subjectKey,
        skillId: window.skillId,
        findingType: cls.type,
        severity: severityFor(cls.type),
        confidence: cls.confidence,
        evidenceSufficiency:
          window.nObs >= 8 ? "strong" : window.nObs >= 5 ? "adequate" : "minimal",
        currentState: {
          p: independentEstimate(window),
          trend: window.trend,
          independentObs: window.independentObs,
          supportedObs: window.supportedObs,
          evidenceSource: window.evidenceSource ?? "mastery_model",
        },
        priorState: { recentP: window.recentP },
        trend: {
          series: window.recentP,
          trend: window.trend,
          distinctSessions: window.distinctSessions,
          evidenceSource: window.evidenceSource ?? "mastery_model",
          ...(window.evidenceSource === "lesson_evidence"
            ? {
                windowVersion: LESSON_EVIDENCE_WINDOW_VERSION,
                independentSessions: window.independentSessions ?? 0,
              }
            : {}),
        },
        evidenceIds: evidenceIdsBySkill.get(window.skillId) ?? [],
        contributingFactors: [],
        explanation,
        proposedAction: ACTIONABLE.has(cls.type) ? "review_recommendation" : null,
        requiredAudience: ["parent", "teacher"],
        iepRelevant: false,
        modelVersion: MONITOR_MODEL_VERSION,
        policyVersion: MONITOR_POLICY_VERSION,
        dedupKey: key,
        windowStart: new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000),
        windowEnd: now,
      })
      .onConflictDoNothing()
      .returning({ id: mainBrainFindings.id });
    if (!inserted) continue;
    result.created += 1;

    // Actionable findings feed the recommendation pipeline as monitor
    // signals — the SAME validated path all other evidence uses — and
    // raise the F5 support-case signal (one open case per learner/key).
    if (ACTIONABLE.has(cls.type)) {
      await raiseSupportCaseSignal(db, log, {
        tenantId: learner.tenantId,
        schoolId: learner.schoolId ?? null,
        learnerId,
        findingType: cls.type,
        findingId: inserted.id,
        subjectKey: window.subjectKey,
        skillId: window.skillId,
        now,
      });
      monitorSignals.push({
        source: cls.type === "sustained_regression" ? "regression_check" : "monitor",
        metric: cls.type === "sustained_regression" ? "mastery_signal" : `monitor_${cls.type}`,
        value:
          cls.type === "sustained_regression"
            ? -Math.abs((cls.detail.rel as number) ?? 0.2)
            : cls.confidence,
        summary: explanation.teacher ?? `${cls.type} for ${window.subjectKey}`,
        occurredAt: now.toISOString(),
        metadata: {
          findingId: inserted.id,
          subjectKey: window.subjectKey,
          skillId: window.skillId,
          drop: cls.detail.drop,
          previousMastery: window.recentP.length > 0 ? Math.max(...window.recentP) : null,
          currentMastery: independentEstimate(window),
          nObs: window.nObs,
          trend: window.trend,
          confidence: cls.confidence,
          evidenceSource: window.evidenceSource ?? "mastery_model",
        },
      });
    }
  }

  // Observed-state checkpoint (only when something was observed). The
  // rollup carries the FULL documented SubjectRollup shape (GL-A6-4):
  // counters from classifications, mean uncertainty + evidence age from
  // the windows, and standards-weighted fields against the learner's
  // assigned PUBLISHED curriculum version — null (with a null version
  // pin) when no such frame exists, never fabricated.
  let targetsBySubject: Awaited<ReturnType<typeof loadCurriculumStandardTargets>>;
  try {
    targetsBySubject = await loadCurriculumStandardTargets(
      db,
      { id: learnerId, schoolId: learner.schoolId, districtId: learner.districtId },
      now,
    );
  } catch (err) {
    // No frame ⇒ honest nulls. Logged so a broken curriculum read is
    // visible instead of quietly degrading every checkpoint.
    log.warn({ learnerId, err }, "curriculum_targets_load_failed");
    targetsBySubject = new Map();
  }
  const subjectRollups = buildSubjectRollups({
    windows,
    classifications,
    targetsBySubject,
    now,
  });
  const [latestCp] = await db
    .select({ version: learnerObservedStateCheckpoints.version })
    .from(learnerObservedStateCheckpoints)
    .where(eq(learnerObservedStateCheckpoints.learnerId, learnerId))
    .orderBy(desc(learnerObservedStateCheckpoints.version))
    .limit(1);
  const cpVersion = (latestCp?.version ?? 0) + 1;
  await db.insert(learnerObservedStateCheckpoints).values({
    tenantId: learner.tenantId,
    learnerId,
    version: cpVersion,
    subjectRollups,
    skillStates: Object.fromEntries(
      windows.map((w) => [
        w.skillId,
        {
          // Null only for a lesson-evidence window with no independent
          // session: supported/barrier-only evidence is not ability zero.
          p: independentEstimate(w),
          n: w.nObs,
          independent: w.independentObs,
          supported: w.supportedObs,
          trend: w.trend,
          barrier: w.accessBarrierCount,
          uncertainty: w.uncertainty ?? null,
          source: w.evidenceSource ?? "mastery_model",
        },
      ]),
    ),
    evidenceWindow: {
      from: new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000).toISOString(),
      to: now.toISOString(),
    },
    modelVersion: MONITOR_MODEL_VERSION,
    trigger: "monitor",
  });
  result.checkpointVersion = cpVersion;

  // Bounded agent synthesis (Phase 6): flag- and scorecard-gated, shadow
  // by default, NEVER authoritative — validated proposals attach as
  // annotations on the finding's explanation; an unavailable or invalid
  // agent changes nothing (the deterministic result above stands).
  const tenantAgentMode = await resolveMonitorAgentTenantMode(
    db,
    learner.tenantId,
    agentOptions.env,
  );
  if (tenantAgentMode !== "off") {
    try {
      const currentFindings = await db
        .select()
        .from(mainBrainFindings)
        .where(
          and(eq(mainBrainFindings.learnerId, learnerId), eq(mainBrainFindings.status, "open")),
        );
      const annotatableFindings = currentFindings.filter(
        (f) => f.findingType !== "transfer_hypothesis",
      );
      const allAlreadyAnnotated =
        tenantAgentMode === "active" &&
        result.created === 0 &&
        annotatableFindings.length > 0 &&
        annotatableFindings.every((f) => {
          const ann = (f.explanation as Record<string, unknown> | null)?.agentAnnotation as
            | Record<string, unknown>
            | undefined;
          return Boolean(ann && ann.modelVersion === MONITOR_AGENT_VERSION);
        });

      if (annotatableFindings.length > 0 && !allAlreadyAnnotated) {
        const priorRecs = await store.listByLearner(learnerId);
        const governedContext = await loadGovernedLearnerContext(db, learner, now);
        const allowedEvidenceSet = new Set<string>(currentFindings.map((f) => f.id));
        for (const ids of evidenceIdsBySkill.values()) {
          for (const id of ids) allowedEvidenceSet.add(id);
        }
        const agentResult = await runMonitorAgent(
          db,
          log,
          {
            learnerId,
            tenantId: learner.tenantId,
            governedProfile: governedContext.governedProfile,
            observedSkillStates: Object.fromEntries(
              windows.map((w) => [
                w.skillId,
                {
                  p: independentEstimate(w),
                  n: w.nObs,
                  trend: w.trend,
                  barrier: w.accessBarrierCount,
                },
              ]),
            ),
            accessPlan: governedContext.accessPlan,
            activeRelationships: governedContext.activeRelationships,
            openFindings: currentFindings.map((f) => ({
              id: f.id,
              findingType: f.findingType,
              subjectKey: f.subjectKey,
              skillId: f.skillId,
              confidence: f.confidence,
            })),
            previousRecommendations: priorRecs
              .slice(0, 20)
              .map((r) => ({ id: r.id, type: r.type, status: r.status })),
            observations: governedContext.observations,
            allowedEvidenceIds: [...allowedEvidenceSet],
          },
          agentOptions,
        );
        result.agentMode = agentResult.mode;
        result.shadowEvaluated = agentResult.shadowEvaluated === true;
        let attachedCount = 0;

        if (
          agentResult.mode === "active" &&
          !isMonitorAgentKilled(agentOptions.env) &&
          (await resolveMonitorAgentTenantMode(db, learner.tenantId, agentOptions.env)) === "active"
        ) {
          for (const proposal of agentResult.proposals) {
            if (isMonitorAgentKilled(agentOptions.env)) break;
            const target = annotatableFindings.find(
              (f) =>
                f.subjectKey === proposal.subjectKey &&
                (proposal.skillId == null || f.skillId === proposal.skillId),
            );
            if (!target) continue;
            const sanitized = sanitizeAgentAnnotation({
              findingType: proposal.findingType,
              explanation: proposal.explanation,
              conflicts: proposal.conflicts,
              possibleContributingFactors: proposal.possibleContributingFactors,
              proposedAction: proposal.proposedAction,
              requiredAudience: proposal.requiredAudience,
              modelVersion: proposal.modelVersion,
              promptVersion: proposal.promptVersion,
            });
            if (!sanitized) continue;
            const existingExplanation =
              target.explanation && typeof target.explanation === "object"
                ? (target.explanation as Record<string, unknown>)
                : {};
            if (JSON.stringify(existingExplanation.agentAnnotation) === JSON.stringify(sanitized)) {
              continue;
            }
            await db
              .update(mainBrainFindings)
              .set({
                explanation: {
                  ...existingExplanation,
                  agentAnnotation: sanitized,
                },
                promptVersion: proposal.promptVersion,
                updatedAt: now,
              })
              .where(eq(mainBrainFindings.id, target.id));
            target.explanation = {
              ...existingExplanation,
              agentAnnotation: sanitized,
            };
            attachedCount += 1;
          }
        }
        result.agentAnnotationsAttached = attachedCount;

        if (
          agentResult.shadowEvaluated ||
          agentResult.mode === "active" ||
          agentResult.killedMidSweep ||
          agentResult.mode === "invalid" ||
          agentResult.mode === "unavailable"
        ) {
          try {
            await appendAudit(db, "audit_events", auditEvents, {
              tenantId: learner.tenantId,
              userId: null,
              onBehalfOfId: null,
              eventType:
                agentResult.mode === "active" && attachedCount > 0
                  ? "MONITOR_AGENT_ACTIVE_EVALUATED"
                  : "MONITOR_AGENT_SHADOW_EVALUATED",
              resourceType: "main_brain_monitor",
              resourceId: learnerId,
              details: {
                learnerId,
                mode: agentResult.mode,
                monitoring:
                  agentResult.mode === "active" && attachedCount > 0 ? "model" : "deterministic",
                shadowEvaluated: agentResult.shadowEvaluated === true,
                proposalCount:
                  agentResult.mode === "shadow"
                    ? (agentResult.shadowProposalCount ?? 0)
                    : agentResult.proposals.length,
                annotationsAttached: attachedCount,
                killedMidSweep: agentResult.killedMidSweep === true,
                rejectionCount: agentResult.rejectionReasons?.length ?? 0,
                latencyMs: agentResult.latencyMs ?? null,
                modelVersion: MONITOR_AGENT_VERSION,
              },
              ipAddress: null,
              userAgent: null,
            });
          } catch {
            // Best-effort audit write; deterministic findings are never rolled back.
          }
        }
      } else if (allAlreadyAnnotated) {
        result.agentMode = "active";
        result.shadowEvaluated = false;
        result.agentAnnotationsAttached = 0;
      }
    } catch (err) {
      log.warn(
        { err, learnerId },
        "[main-brain-monitor] agent synthesis failed (deterministic result stands)",
      );
    }
  }

  // Derive recommendations from actionable monitor signals + rebaseline
  // policy, deduped against open rows exactly like the /candidates route.
  if (monitorSignals.length > 0) {
    const alignment =
      learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
        ? (learner.curriculumAlignment as Record<string, unknown>)
        : {};
    const input = {
      learnerId,
      signals: monitorSignals,
      currentProfile: {
        gradeBand: typeof alignment.grade_band === "string" ? alignment.grade_band : undefined,
        deliveryLevel:
          typeof alignment.delivery_level === "string" ? alignment.delivery_level : undefined,
      },
    };
    const rebaseline = buildRebaselineCandidate(input, now);
    const candidates = [
      ...generateRecommendations(input),
      ...(rebaseline ? [rebaseline] : []),
    ].map((rec) => ({
      ...rec,
      tenantId: learner.tenantId,
      baseObservedStateVersion: cpVersion,
      modelVersion: MONITOR_MODEL_VERSION,
      policyVersion: MONITOR_POLICY_VERSION,
      findingId:
        (monitorSignals.find(
          (s) => (s.metadata as { subjectKey?: string })?.subjectKey,
        )?.metadata as { findingId?: string })?.findingId ?? null,
    }));
    const existing = await store.listByLearner(learnerId);
    const fresh = dedupeAgainstPending(candidates, existing, now);
    for (const rec of fresh) {
      try {
        const created = await store.create(rec);
        result.recommendationsCreated += 1;
        await notifyCareTeamOfPending(db, log, {
          learnerId,
          recommendations: [created],
        });
      } catch (err) {
        log.warn(
          { err, learnerId },
          "[main-brain-monitor] recommendation persistence failed",
        );
      }
    }
  }

  // E2 — DOWNWARD delivery level from recorded lesson evidence. Evaluated
  // on every pass (event-driven after each lesson's signals, and on the
  // sweep), not only when a new finding opened: sustained low independent
  // success is a property of the last sessions, not of a finding. Same
  // store, dedup and care-team notification path as every other proposal;
  // the policy's own cooldown + open-row checks make re-evaluation inert.
  result.recommendationsCreated += await proposeDownwardDelivery(db, store, log, {
    learnerId,
    tenantId: learner.tenantId,
    curriculumAlignment: learner.curriculumAlignment,
    evidenceRows,
    cpVersion,
    now,
  });
  return result;
}

async function proposeDownwardDelivery(
  db: Database,
  store: RecommendationStore,
  log: LoggerLike,
  args: {
    learnerId: string;
    tenantId: string;
    curriculumAlignment: unknown;
    evidenceRows: LessonEvidenceRow[];
    cpVersion: number;
    now: Date;
  },
): Promise<number> {
  const sessionsBySubject = summarizeSubjectSessions(args.evidenceRows);
  if (sessionsBySubject.size === 0) return 0;
  const alignment =
    args.curriculumAlignment && typeof args.curriculumAlignment === "object"
      ? (args.curriculumAlignment as Record<string, unknown>)
      : {};
  const deliveryLevels =
    alignment.delivery_levels && typeof alignment.delivery_levels === "object"
      ? Object.fromEntries(
          Object.entries(alignment.delivery_levels as Record<string, unknown>).filter(
            (e): e is [string, string] => typeof e[1] === "string",
          ),
        )
      : undefined;
  const openBarriers = await db
    .select({ subjectKey: mainBrainFindings.subjectKey })
    .from(mainBrainFindings)
    .where(
      and(
        eq(mainBrainFindings.learnerId, args.learnerId),
        eq(mainBrainFindings.status, "open"),
        eq(mainBrainFindings.findingType, "access_barrier"),
      ),
    );
  const existing = await store.listByLearner(args.learnerId);
  const candidates = buildDownwardDeliveryCandidates(
    {
      learnerId: args.learnerId,
      sessionsBySubject,
      currentProfile: {
        gradeBand: typeof alignment.grade_band === "string" ? alignment.grade_band : undefined,
        deliveryLevel:
          typeof alignment.delivery_level === "string" ? alignment.delivery_level : undefined,
        deliveryLevels,
      },
      openAccessBarrierSubjects: new Set(openBarriers.map((r) => r.subjectKey)),
      existing,
    },
    args.now,
  ).map((rec) => ({
    ...rec,
    tenantId: args.tenantId,
    baseObservedStateVersion: args.cpVersion,
    modelVersion: LESSON_EVIDENCE_WINDOW_VERSION,
  }));
  let created = 0;
  for (const rec of dedupeAgainstPending(candidates, existing, args.now)) {
    try {
      const row = await store.create(rec);
      created += 1;
      await notifyCareTeamOfPending(db, log, {
        learnerId: args.learnerId,
        recommendations: [row],
      });
    } catch (err) {
      log.warn(
        { err, learnerId: args.learnerId },
        "[main-brain-monitor] downward delivery proposal persistence failed",
      );
    }
  }
  return created;
}

/**
 * Learners due for reconciliation: most recent activity first. Activity is
 * a learner_skill_mastery write OR lesson evidence inside the monitor
 * window (D1: with the mastery model off, mastery rows are only baseline
 * seeds, so lesson evidence is the activity that matters).
 */
export async function learnersDueForSweep(
  db: Database,
  limit: number,
  now: Date = new Date(),
): Promise<string[]> {
  const since = new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000);
  const lastAt = sql<Date>`MAX(${learnerSkillMastery.updatedAt})`;
  const masteryRows = await db
    .select({ learnerId: learnerSkillMastery.learnerId, lastAt })
    .from(learnerSkillMastery)
    .groupBy(learnerSkillMastery.learnerId)
    .orderBy(desc(lastAt))
    .limit(limit);
  const evidenceLastAt = sql<Date>`MAX(${adaptiveMasteryEvidence.createdAt})`;
  const evidenceRows = await db
    .select({ learnerId: adaptiveMasteryEvidence.learnerId, lastAt: evidenceLastAt })
    .from(adaptiveMasteryEvidence)
    .where(gte(adaptiveMasteryEvidence.createdAt, since))
    .groupBy(adaptiveMasteryEvidence.learnerId)
    .orderBy(desc(evidenceLastAt))
    .limit(limit);
  const latest = new Map<string, number>();
  for (const row of [...masteryRows, ...evidenceRows]) {
    const at = new Date(row.lastAt as unknown as string | Date).getTime();
    const t = Number.isFinite(at) ? at : 0;
    if (t >= (latest.get(row.learnerId) ?? -Infinity)) latest.set(row.learnerId, t);
  }
  return [...latest.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([learnerId]) => learnerId);
}

export interface MonitorRegistration {
  (): void;
}

/**
 * Register the scheduled reconciliation sweep (fleet-safe: advisory lock +
 * run ledger). Returns a stop function.
 */
export function registerMainBrainMonitor(opts: {
  db: Database;
  store: RecommendationStore;
  logger: {
    info: (obj: object | string, msg?: string | object) => void;
    warn: (obj: object | string, msg?: string | object) => void;
    error: (obj: object | string | unknown, msg?: string | object) => void;
  };
  periodMs?: number;
  batchSize?: number;
  agentOptions?: AgentRunOptions;
}): MonitorRegistration {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = opts.db as any;
  const lock = createDrizzleAdvisoryLock(dbAny);
  const ledger = createDrizzleLedger(dbAny);
  const batchSize = opts.batchSize ?? 200;
  const log = {
    info: (o: object, m?: string) => opts.logger.info(o, m),
    warn: (o: object, m?: string) => opts.logger.warn(o, m),
  };
  const handles: SafeCronHandle[] = [];
  handles.push(
    startSafeCron({
      jobName: "main-brain-monitor-sweep",
      periodMs: opts.periodMs ?? 60 * 60 * 1000, // hourly reconciliation
      tickIntervalMs: 5 * 60 * 1000,
      lock,
      ledger,
      log: opts.logger as never,
      run: async () => {
        const learnerIds = await learnersDueForSweep(opts.db, batchSize);
        let ok = 0;
        let failed = 0;
        let killLogged = false;
        for (const learnerId of learnerIds) {
          if (!killLogged && isMonitorAgentKilled(opts.agentOptions?.env)) {
            killLogged = true;
            opts.logger.warn(
              { event: "monitor_agent.sweep_kill_active", remainingLearners: learnerIds.length - ok - failed },
              "[main-brain-monitor] kill switch active during sweep — deterministic evaluation continues without agent",
            );
          }
          try {
            await evaluateLearner(opts.db, opts.store, log, learnerId, new Date(), opts.agentOptions);
            ok += 1;
          } catch (err) {
            failed += 1;
            opts.logger.error(
              { err: err instanceof Error ? err.message : String(err), learnerId },
              "[main-brain-monitor] sweep evaluation failed",
            );
          }
        }
        return { status: failed === 0 ? "ok" : "partial", sent: ok, failed };
      },
    }),
  );
  return () => {
    for (const handle of handles) handle.stop();
  };
}
