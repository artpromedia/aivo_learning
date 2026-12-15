/**
 * B01 (frontend audit F02): the ONE lesson-readiness decision.
 *
 * Both the `/api/learning/lesson-shell/tutors` readiness projection and the
 * `/prepare` empty-authored-cell ordering call `decideLessonReadiness`, so
 * the hub and the serve can no longer disagree about the same cell:
 *
 *   - the projection walks the learner's REAL mastery (the same canonical
 *     per-skill evidence state `/prepare` plans with), never a fresh
 *     `new Set()`;
 *   - "preparing" is only emitted when a durable preparation record exists
 *     (lesson_preparation_requests) — an env flag alone is not a job;
 *   - a cell with no in-band authored template but an eligible certified /
 *     generated path is `generated_eligible` inventory, which is exactly the
 *     condition under which `/prepare` must resolve certified → generated
 *     BEFORE returning `empty_curriculum`.
 *
 * GENERATED-ONLY SERVING (CR-E). Under `scriptMode: "llm_required"` an
 * authored template is never what `/prepare` serves: every lesson-mode start
 * is generated for the learner's next objective, or refused with a typed
 * state. The projection says the same thing:
 *
 *   - `inventory` is `certified` or `generated_eligible`, never `authored`;
 *     it is `none` when there is nothing to generate FOR (no resolvable
 *     grade target, or no objective and no lesson in the learner's range);
 *   - a cell `/prepare` would generate for is `ready` (generation runs at
 *     the start; a failure there is the typed 503). It is never
 *     `practice_only`: that state describes an authored lesson that does not
 *     teach the objective, which this mode does not serve;
 *   - `nextLessonTitle` is the objective's title, never an authored
 *     template's.
 *
 * Under `authored_only` (pending certification) and `llm_preferred`
 * (development and tests) the projection is unchanged.
 *
 * Pure: every input is resolved by the caller (DB reads, env, entitlement),
 * so the decision is unit-testable and the two routes share one truth.
 */
import { createHash } from "node:crypto";
import type { TutorKey } from "@aivo/billing-entitlements";
import {
  allowedGradeRange,
  getTemplatesForTutor,
  stableStringify,
  studioPracticeTemplatesForGrade,
  templateBindsSkill,
  type LessonTemplate,
} from "@aivo/lesson-shell";
import { walkPrerequisites } from "@aivo/pedagogy";
import { bandIndexForWalk, walkGraphFor } from "./adaptive-lesson-planner.js";
import { resolveGradeTargets } from "./grade-target.js";
import { probeDeliveryLevel, type PlacementProbeContext } from "./placement-probe.js";
import { authoredLessonPreference, decideNextSkill } from "./skill-sequencer.js";
import type { NextSkillChoice } from "./skill-sequencer.js";
import { gradeNumberOf } from "./content-variant-gate.js";
import type { LessonScriptMode } from "./lesson-script-mode.js";
import { canonicalSubjectKey } from "@aivo/scoring";

export const READINESS_V2_STATES = [
  "ready",
  "practice_only",
  "preparing",
  "unavailable",
  "locked",
] as const;
export type ReadinessV2State = (typeof READINESS_V2_STATES)[number];

export const READINESS_V2_REASONS = [
  "not_entitled",
  "no_inventory",
  "objective_unaligned",
  "model_unqualified",
  "support_not_ready",
  "baseline_required",
  "consent_required",
  /**
   * Onboarding decision 5: no baseline, and the bank cannot measure the
   * enrolled grade, so the lesson serves with placement deferred
   * (services/placement-deferral.ts). Informational: the state is whatever
   * the inventory verdict says, never `unavailable` for the missing baseline.
   */
  "placement_deferred",
] as const;
export type ReadinessV2Reason = (typeof READINESS_V2_REASONS)[number];

export const PREPARATION_STATUSES = [
  "requested",
  "running",
  "ready",
  "failed",
  "outdated",
] as const;
export type PreparationStatus = (typeof PREPARATION_STATUSES)[number];

export interface PreparationRecord {
  requestId: string;
  status: PreparationStatus;
  updatedAt: string;
}

export interface ReadinessV2 {
  state: ReadinessV2State;
  reasons: ReadinessV2Reason[];
  entitlement: "entitled" | "not_entitled";
  inventory: "authored" | "certified" | "generated_eligible" | "none";
  /** The learner's REAL projected next target (never from an empty walk). */
  objective: { id: string; version: string | null; title: string } | null;
  nextBasis: "learner_evidence" | "fresh_start";
  preparation: PreparationRecord | null;
  asOf: string;
  etag: string;
}

/** Legacy projection states the hub already renders (IX01 frozen set). */
export type LegacyReadinessState = "ready" | "practice_only" | "preparing" | "none";

export interface LessonReadinessInput {
  tutorSlug: TutorKey;
  /** The tutor shell's subject (registry value, e.g. "Math"). */
  subject: string;
  learner: {
    gradeLevel: string | null;
    curriculumAlignment: Record<string, unknown>;
  };
  /** CURRENT durable mastery (masteredSkillIdsFrom the canonical evidence). */
  masteredSkillIds: ReadonlySet<string>;
  /**
   * The skills this tutor's last RECENT_ROTATION_SESSIONS completed sessions
   * taught (recentSkillIdsOf). /prepare's planner rotates away from them, so
   * the projection must too, or the hub names one objective while /prepare
   * teaches the next. Absent → no rotation.
   */
  recentSkillIds?: ReadonlySet<string>;
  /** True when the learner has ANY completed-session evidence for this tutor. */
  hasEvidence: boolean;
  /** Fingerprint of the evidence read (latest completedAt + count) — folded
   * into the etag so a lesson completion invalidates cached readiness. */
  evidenceFingerprint: string | null;
  scriptMode: LessonScriptMode;
  /**
   * True when `/prepare` serves this tenant generated lessons only (CR-E).
   * Omitted, it reads `scriptMode === "llm_required"`. The prepare route and
   * the projections pass it so a test-bridge tenant without the authored
   * fallback (Phase A, AIVO_TEST_BRIDGE_AUTHORED_FALLBACK off) is projected
   * the way it is served.
   */
  generatedOnly?: boolean;
  /** The serving-coverage verdict for this cell, when the caller resolved it. */
  servingDecision: { cellState: "supported" | "evaluated-limited" | "unsupported" } | null;
  entitlement: "entitled" | "not_entitled";
  baselineCompleted: boolean;
  /**
   * Onboarding decision 5: the baseline gate's verdict is `placement_deferred`
   * (no baseline, and the bank cannot measure the enrolled grade —
   * `decideBaselineGate`). Absent/false keeps `baseline_required`.
   */
  placementDeferred?: boolean;
  /** Brain/consent gate: an approved (or amended) teach gate. */
  consentReady: boolean;
  /** Whether a certified script is known to exist for the cell (null = not checked). */
  certifiedAvailable?: boolean | null;
  /** The durable preparation record for (learner, tutor, objective), if any. */
  preparation: PreparationRecord | null;
  /**
   * BX02 item 5: the subject's placement-probe context when the alignment's
   * status map says this subject's band is an enrolled-grade backfill
   * (insufficient_items / not_measured) — resolved by the caller via
   * placementProbeFor. When set, /prepare serves the first lesson AS the
   * placement probe, so the projection must mirror that serve.
   */
  placementProbe?: PlacementProbeContext | null;
  /**
   * studio-practice/v1: the tenant's AIVO_FEATURE_STUDIO_PRACTICE_LESSONS
   * verdict. With it on, and only under authored_only serving, a grade where
   * the tutor has no authored lesson but has practice lessons is practice
   * only instead of unavailable: /prepare serves one of them there
   * (selectStudioPracticeForEmptyGrade reads the same grade rule).
   */
  studioPracticeLessons?: boolean;
  /**
   * K12-7 D-11: true when support readiness evaluated to blocked_recoverable
   * (for example, TTS required by the learner's accessibility profile while
   * clientCapabilities declares tts: false).
   */
  supportNotReady?: boolean;
  now: Date;
}

export interface LessonReadinessDecision {
  /** Legacy fields the current hub clients render (kept verbatim). */
  readiness: LegacyReadinessState;
  nextLessonTitle: string | null;
  deliveryBand: string | null;
  readinessV2: ReadinessV2;
  /** Internals shared with /prepare so the two paths cannot diverge. */
  target: NextSkillChoice | null;
  boundTemplate: LessonTemplate | null;
  inBandCount: number;
  gradeTarget: string | null;
}

function templatesInBand(
  tutorSlug: TutorKey,
  gradeTarget: string | null,
  deliveryBand: string | null,
): LessonTemplate[] {
  const range = allowedGradeRange({ targetGrade: gradeTarget, deliveryLevel: deliveryBand }, "on_grade");
  return getTemplatesForTutor(tutorSlug).filter((t) => {
    if (!range) return true;
    const [loRaw, hiRaw] = String(t.gradeBand).split("-");
    const lo = gradeNumberOf(loRaw === "K" ? "K" : loRaw);
    const hi = gradeNumberOf((hiRaw ?? loRaw) === "K" ? "K" : (hiRaw ?? loRaw));
    if (lo == null || hi == null) return false;
    return hi >= range.lo && lo <= range.hi;
  });
}

export function decideLessonReadiness(input: LessonReadinessInput): LessonReadinessDecision {
  const alignment = input.learner.curriculumAlignment ?? {};
  const levels =
    alignment.delivery_levels && typeof alignment.delivery_levels === "object"
      ? (alignment.delivery_levels as Record<string, unknown>)
      : {};
  const subjectKey = canonicalSubjectKey(input.subject) ?? input.subject;
  const gradeTarget =
    (typeof alignment.grade_band === "string" ? (alignment.grade_band as string) : null) ??
    input.learner.gradeLevel ??
    null;
  const resolvedBand = resolveGradeTargets({
    alignment,
    learnerGradeLevel: input.learner.gradeLevel ?? null,
    subject: input.subject,
  });
  const deliveryBand = resolvedBand.ok
    ? resolvedBand.deliveryLevel
    : (typeof levels[subjectKey] === "string" ? (levels[subjectKey] as string) : null) ??
      (typeof alignment.delivery_level === "string" ? (alignment.delivery_level as string) : null) ??
      gradeTarget;

  const inBand = templatesInBand(input.tutorSlug, gradeTarget, deliveryBand);

  // The learner's REAL next target: the same deterministic walk /prepare's
  // planner runs, fed with the same durable mastery (F02 defect 1).
  const decision =
    gradeTarget && deliveryBand
      ? decideNextSkill({
          subject: input.subject,
          deliveryLevel: deliveryBand,
          gradeTarget,
          masteredSkillIds: input.masteredSkillIds,
          recentSkillIds: input.recentSkillIds,
          // Same authored-lesson preference as the lesson planner: only when
          // no lesson can be generated for an unauthored skill.
          ...(input.scriptMode === "authored_only"
            ? { preferSkill: authoredLessonPreference(input.tutorSlug) }
            : {}),
        })
      : null;
  const target = decision?.selected ?? null;
  const boundTemplate = target
    ? inBand.find((t) =>
        templateBindsSkill(t, {
          id: target.skillId,
          title: target.title,
          gradeBand: target.gradeBand,
          standardCode: target.frameworkRefs?.[0]?.code ?? null,
        } as never),
      ) ?? null
    : null;

  // D-12: when the target itself has no authored in-band template, /prepare
  // checks whether an inLessonBridge prerequisite binds an authored template
  // for this tutor. Mirror that check here so the hub and /prepare agree.
  const boundBridgeTemplate =
    !boundTemplate && target && gradeTarget && deliveryBand
      ? (() => {
          const walk = walkPrerequisites({
            targetSkillId: target.skillId,
            graph: walkGraphFor(input.subject),
            evidence: new Map([...input.masteredSkillIds].map((id) => [id, "met" as const])),
            reportedFloorIndex: bandIndexForWalk(deliveryBand),
            bandIndexOf: bandIndexForWalk,
            targetNeedsDiagnosis: !input.masteredSkillIds.has(target.skillId),
          });
          const tutorTemplates = getTemplatesForTutor(input.tutorSlug).filter((t) => !t.studioPractice);
          for (const item of walk.inLessonBridge) {
            const match = tutorTemplates.find((t) =>
              templateBindsSkill(t, {
                id: item.skillId,
                title: item.title,
                gradeBand: item.gradeBand || "",
                standardCode: item.standardCode,
              } as never),
            );
            if (match) return match;
          }
          return null;
        })()
      : null;

  const generationOn = input.scriptMode !== "authored_only";
  // CR-E: under llm_required authored templates are not inventory. What
  // /prepare can do is generate, and only when there is something to
  // generate FOR: a resolvable grade target, and either the walk's next
  // objective or (the walk has nothing new) a lesson in the learner's range
  // whose skill the generated lesson reinforces.
  const generatedOnly = input.generatedOnly ?? input.scriptMode === "llm_required";
  const generatable = generatedOnly && resolvedBand.ok && (target !== null || inBand.length > 0);
  const inventory: ReadinessV2["inventory"] = generatedOnly
    ? input.certifiedAvailable
      ? "certified"
      : generatable
        ? "generated_eligible"
        : "none"
    : boundTemplate || boundBridgeTemplate
      ? "authored"
      : input.certifiedAvailable
        ? "certified"
        : generationOn
          ? "generated_eligible"
          : "none";

  // "preparing" means a REAL durable job, never an env flag (F02 defect 2).
  const activePreparation =
    input.preparation &&
    (input.preparation.status === "requested" || input.preparation.status === "running")
      ? input.preparation
      : null;

  // BX02 item 5: a probe-eligible subject (band is an enrolled-grade
  // backfill) is served its first lesson AS a placement probe at the tutor's
  // nearest entry band — the same probeDeliveryLevel widening /prepare's
  // grade guard applies. A null probe level (the tutor ships no templates at
  // all) falls through to the honest inventory verdicts.
  const probeLevel = input.placementProbe
    ? probeDeliveryLevel(
        getTemplatesForTutor(input.tutorSlug).map((t) => t.gradeBand),
        gradeTarget,
      )
    : null;

  // studio-practice/v1: the practice lessons /prepare would fall back to in
  // a grade with no authored lesson. Read through the one function the serve
  // uses, with the same grade targets.
  const practiceInGrade =
    input.studioPracticeLessons === true && input.scriptMode === "authored_only"
      ? studioPracticeTemplatesForGrade(input.tutorSlug, { targetGrade: gradeTarget, deliveryLevel: deliveryBand })
      : [];
  const practiceForTarget = target
    ? practiceInGrade.find((t) =>
        templateBindsSkill(t, {
          id: target.skillId,
          title: target.title,
          gradeBand: target.gradeBand,
          standardCode: target.frameworkRefs?.[0]?.code ?? null,
        } as never),
      ) ?? null
    : null;

  const reasons: ReadinessV2Reason[] = [];
  let state: ReadinessV2State;
  if (input.entitlement === "not_entitled") {
    state = "locked";
    reasons.push("not_entitled");
  } else if (!input.consentReady) {
    state = "locked";
    reasons.push("consent_required");
  } else if (!input.baselineCompleted && !input.placementDeferred) {
    state = "unavailable";
    reasons.push("baseline_required");
  } else if (input.supportNotReady) {
    state = "unavailable";
    reasons.push("support_not_ready");
  } else if (probeLevel) {
    // The serve authority would serve a placement probe for this cell right
    // now, so the hub may not claim anything less than ready (F02: the hub
    // and the serve can never disagree about the same cell).
    state = "ready";
  } else if (generatedOnly) {
    // CR-E: the serve authority generates this cell at the start, or has
    // nothing to generate for. No authored state (bound template,
    // practice_only) applies.
    if (generatable || inventory === "certified") {
      state = "ready";
    } else {
      state = "unavailable";
      reasons.push("no_inventory");
      if (input.servingDecision?.cellState === "unsupported") reasons.push("model_unqualified");
    }
  } else if (boundTemplate || boundBridgeTemplate) {
    state = "ready";
  } else if (inventory === "certified") {
    // A certified script promoted for this exact cell serves without a
    // preparation job — it is as ready as an authored template.
    state = "ready";
  } else if (activePreparation) {
    state = "preparing";
  } else if (inBand.length > 0) {
    state = "practice_only";
    reasons.push("objective_unaligned");
  } else if (practiceInGrade.length > 0) {
    // No authored lesson in this grade range, but the tutor has studio
    // practice lessons for it and /prepare serves one. Practice only: it is
    // unscored. It is aligned when one of them teaches the target.
    state = "practice_only";
    if (!practiceForTarget) reasons.push("objective_unaligned");
  } else {
    state = "unavailable";
    reasons.push("no_inventory");
    if (generationOn && input.servingDecision?.cellState === "unsupported") {
      reasons.push("model_unqualified");
    }
  }

  // The serve authority defers placement for this learner: say so beside
  // whatever the inventory verdict is (entitlement and consent locks win).
  const placementDeferred = !input.baselineCompleted && input.placementDeferred === true && state !== "locked";
  if (placementDeferred) reasons.push("placement_deferred");

  const preparation = input.preparation ?? null;
  const objective = target
    ? { id: target.skillId, version: null, title: target.title }
    : null;

  const etag = createHash("sha256")
    .update(
      stableStringify({
        tutorSlug: input.tutorSlug,
        gradeTarget,
        deliveryBand,
        mastered: [...input.masteredSkillIds].sort(),
        evidenceFingerprint: input.evidenceFingerprint,
        scriptMode: input.scriptMode,
        entitlement: input.entitlement,
        baselineCompleted: input.baselineCompleted,
        // Only when true, so every existing cell keeps its etag.
        ...(placementDeferred ? { placementDeferred } : {}),
        ...(input.supportNotReady ? { supportNotReady: true } : {}),
        ...(boundBridgeTemplate ? { bridgeTemplateId: boundBridgeTemplate.id } : {}),
        consentReady: input.consentReady,
        certifiedAvailable: input.certifiedAvailable ?? null,
        servingCellState: input.servingDecision?.cellState ?? null,
        preparation: preparation
          ? { id: preparation.requestId, status: preparation.status, updatedAt: preparation.updatedAt }
          : null,
        placementProbe: input.placementProbe
          ? { subjectKey: input.placementProbe.subjectKey, reason: input.placementProbe.reason, probeLevel }
          : null,
        objectiveId: objective?.id ?? null,
        state,
        inventory,
      }),
    )
    .digest("hex")
    .slice(0, 16);

  const readinessV2: ReadinessV2 = {
    state,
    reasons,
    entitlement: input.entitlement,
    inventory,
    objective,
    nextBasis: input.hasEvidence ? "learner_evidence" : "fresh_start",
    preparation,
    asOf: input.now.toISOString(),
    etag,
  };

  // Legacy projection derives FROM the honest decision, so the old string
  // can never say "preparing" without a job behind it.
  const readiness: LegacyReadinessState =
    state === "ready"
      ? "ready"
      : state === "practice_only"
        ? "practice_only"
        : state === "preparing"
          ? "preparing"
          : "none";
  const nextLessonTitle =
    state === "ready"
      ? generatedOnly
        ? // CR-E: the lesson will be generated for the objective; an authored
          // template's title is not the title of what is served.
          (target?.title ?? null)
        : ((boundTemplate ?? boundBridgeTemplate)?.lesson.title ?? target?.title ?? null)
      : state === "practice_only"
        ? inBand[0]?.lesson.title ?? (practiceForTarget ?? practiceInGrade[0])?.lesson.title ?? null
        : state === "preparing"
          ? target?.title ?? null
          : null;

  return {
    readiness,
    nextLessonTitle,
    deliveryBand: deliveryBand ?? null,
    readinessV2,
    target,
    boundTemplate,
    inBandCount: inBand.length,
    gradeTarget,
  };
}

/* ------------------------- impure input loaders ------------------------- */

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { lessonPreparationRequests, lessonSessions } from "@aivo/db";
import {
  deriveSkillEvidenceState,
  masteredSkillIdsFrom,
} from "./skill-evidence-state.js";

export interface TutorEvidence {
  masteredSkillIds: Set<string>;
  /** recentSkillIdsOf this tutor's newest completed sessions. */
  recentSkillIds: Set<string>;
  hasEvidence: boolean;
  fingerprint: string | null;
}

/** How many of a tutor's newest completed sessions the skill walk rotates away from. */
export const RECENT_ROTATION_SESSIONS = 3;

/**
 * The skills the newest completed sessions taught, newest first: each
 * session's display skill code and its skill-graph ids (BX01: the sequencer
 * walks graph ids). /prepare's planner and the readiness projection both read
 * this, so they rotate away from the same skills.
 */
export function recentSkillIdsOf(
  sessions: ReadonlyArray<{ skillCode?: unknown; graphSkillIds?: unknown } | null | undefined>,
): Set<string> {
  return new Set(
    sessions
      .slice(0, RECENT_ROTATION_SESSIONS)
      .flatMap((s) => [s?.skillCode, ...(Array.isArray(s?.graphSkillIds) ? s.graphSkillIds : [])])
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
}

/**
 * The SAME durable-evidence read `/prepare` plans with (last 50 completed
 * sessions per tutor), done once for the whole hub: one query, grouped by
 * tutorSku in memory.
 */
export async function loadEvidenceByTutorSku(
  db: any,
  learnerId: string,
  now: Date,
): Promise<Map<string, TutorEvidence>> {
  const rows = await db
    .select({
      tutorSku: lessonSessions.tutorSku,
      masteryAfter: lessonSessions.masteryAfter,
      completedAt: lessonSessions.completedAt,
      // Only the two fields the rotation reads, never the whole session.
      skillCode: sql<string | null>`${lessonSessions.sessionData} -> 'lessonShell' -> 'lesson' ->> 'skillCode'`,
      graphSkillIds: sql<unknown>`${lessonSessions.sessionData} -> 'lessonShell' -> 'graphSkillIds'`,
    })
    .from(lessonSessions)
    .where(and(eq(lessonSessions.learnerId, learnerId), eq(lessonSessions.status, "COMPLETED")))
    .orderBy(desc(lessonSessions.completedAt))
    .limit(800);
  type EvidenceRow = {
    tutorSku: string;
    masteryAfter: unknown;
    completedAt: Date | string | null;
    skillCode: string | null;
    graphSkillIds: unknown;
  };
  const bySku = new Map<string, EvidenceRow[]>();
  for (const row of rows as EvidenceRow[]) {
    const list = bySku.get(row.tutorSku) ?? [];
    if (list.length < 50) list.push(row);
    bySku.set(row.tutorSku, list);
  }
  const out = new Map<string, TutorEvidence>();
  for (const [sku, sessions] of bySku) {
    const state = deriveSkillEvidenceState(sessions, { now });
    const latest = sessions[0]?.completedAt ?? null;
    out.set(sku, {
      masteredSkillIds: masteredSkillIdsFrom(state),
      recentSkillIds: recentSkillIdsOf(sessions),
      hasEvidence: sessions.length > 0,
      fingerprint: `${sessions.length}:${latest instanceof Date ? latest.toISOString() : String(latest ?? "")}`,
    });
  }
  return out;
}

export interface PreparationRow {
  id: string;
  tutorSlug: string;
  objectiveId: string;
  objectiveVersion: string;
  status: string;
  updatedAt: Date;
}

/** All of a learner's preparation records, newest first. */
export async function loadPreparationRequests(
  db: any,
  learnerId: string,
): Promise<PreparationRow[]> {
  const rows = await db
    .select({
      id: lessonPreparationRequests.id,
      tutorSlug: lessonPreparationRequests.tutorSlug,
      objectiveId: lessonPreparationRequests.objectiveId,
      objectiveVersion: lessonPreparationRequests.objectiveVersion,
      status: lessonPreparationRequests.status,
      updatedAt: lessonPreparationRequests.updatedAt,
    })
    .from(lessonPreparationRequests)
    .where(eq(lessonPreparationRequests.learnerId, learnerId))
    .orderBy(desc(lessonPreparationRequests.updatedAt));
  return rows as PreparationRow[];
}

/** The record for (tutor, objective): exact objective match first, then the
 * tutor's unbound ('') row. */
export function preparationFor(
  rows: readonly PreparationRow[],
  tutorSlug: string,
  objectiveId: string | null,
): PreparationRecord | null {
  const match =
    rows.find((r) => r.tutorSlug === tutorSlug && objectiveId !== null && r.objectiveId === objectiveId) ??
    rows.find((r) => r.tutorSlug === tutorSlug && r.objectiveId === "") ??
    null;
  if (!match) return null;
  return {
    requestId: match.id,
    status: (PREPARATION_STATUSES as readonly string[]).includes(match.status)
      ? (match.status as PreparationStatus)
      : "outdated",
    updatedAt: match.updatedAt instanceof Date ? match.updatedAt.toISOString() : String(match.updatedAt),
  };
}

/**
 * B01/B04: a serve for (learner, tutor) fulfils the open preparation
 * records for that cell. Returns the rows that moved to `ready` (the B04
 * producer emits one readiness event per fulfilled cell).
 */
export async function markPreparationsReady(
  db: any,
  args: { learnerId: string; tutorSlug: string },
): Promise<PreparationRow[]> {
  const rows = await db
    .update(lessonPreparationRequests)
    .set({ status: "ready", updatedAt: new Date() })
    .where(
      and(
        eq(lessonPreparationRequests.learnerId, args.learnerId),
        eq(lessonPreparationRequests.tutorSlug, args.tutorSlug),
        inArray(lessonPreparationRequests.status, ["requested", "running"]),
      ),
    )
    .returning({
      id: lessonPreparationRequests.id,
      tutorSlug: lessonPreparationRequests.tutorSlug,
      objectiveId: lessonPreparationRequests.objectiveId,
      objectiveVersion: lessonPreparationRequests.objectiveVersion,
      status: lessonPreparationRequests.status,
      updatedAt: lessonPreparationRequests.updatedAt,
    });
  return rows as PreparationRow[];
}
