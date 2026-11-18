/**
 * WhyLessonDescriptor assembly (syllabus-sync WS3 / design slice S1).
 *
 * Server-assembled "Same goal, different path" payload: clients render it
 * verbatim, with NO client-side inference. Built strictly from PERSISTED
 * provenance (lesson_sessions curriculum columns + the adaptive plan's
 * access plan) — never from live guesses at read time.
 *
 * Contract rules enforced here (component-contracts.md §3):
 *  - goalUnchanged is literally true — when the goal was not preserved
 *    (supplemental runs claim no published provenance) the goal card is
 *    empty rather than false;
 *  - degraded states carry `degraded` and never claim a goal;
 *  - the copy rule: a class-plan source names its goal ("Your class is
 *    working on …") only when the persisted objective binding binds or
 *    bridges the class objective with classClaimAllowed — no binding names
 *    no class goal (`learnerMayNameClassGoal`). On a break day (BX08; IX03:
 *    whatever the binding, a teacher-syllabus preview included), and for a
 *    parent-approved holiday-plan item on any day unless it binds one of the
 *    class's own objectives, no source names a class goal
 *    (`classGoalWithheld`). One rule for every reader: no card at all, or
 *    for a holiday item its holiday card alone ("From your break plan");
 *  - `goal.gradeBand` is always null: no grade reaches the child (IX03);
 *  - every text field passes the learner-safe gate (no diagnostic labels,
 *    IEP text, model names, raw ids, filenames, addresses).
 */
import {
  isLearnerSafeText,
  learnerSafeUnitTitle,
  type WhyLessonAdaptation,
  type WhyLessonContextKind,
  type WhyLessonDescriptor,
} from "@aivo/aivo-intelligence-contracts";
import { killSwitchEnvVar, readBooleanFromSource, resolveEnterpriseFlags } from "@aivo/feature-flags";
import { classGoalWithheld, learnerMayNameClassGoal, teacherVerdictWithholdsClassGoal } from "./holiday-target.js";
import { AUTHORITATIVE_CURRICULUM_SOURCES } from "./instructional-target.js";

/** Sources whose goal card may claim "your class is working on". */
const CLASS_GOAL_SOURCES = AUTHORITATIVE_CURRICULUM_SOURCES;

/**
 * The parent-approved home framework carries a REAL goal (§H: a homeschool /
 * independent / hybrid-home lesson must reach its context heading + the
 * universal goal-unchanged line, not a degraded card telling a schoolless
 * learner to "ask my teacher"). jurisdictional_curriculum is goal-capable
 * ONLY in a home-authority context — for an in-school (or unknown) learner
 * a standards-derived goal would masquerade as the class's plan, which the
 * standards-source pin forbids. grade_level_fallback stays non-goal.
 */
const HOME_GOAL_SOURCES = new Set(["homeschool_framework"]);

/** Degradation reasons that offer the ask-my-teacher path. */
const TEACHER_ASK_REASONS = new Set([
  "no_authoritative_curriculum_source",
  "no_school_pacing_plan",
  "no_school_calendar",
]);

/** Context kinds whose ask-path adult is the parent, not a teacher. */
const PARENT_ASK_CONTEXTS = new Set<WhyLessonContextKind>([
  "homeschool",
  "hybrid_home_subject",
  "independent",
]);

interface AccessPlanLike {
  languageComplexity?: string;
  readingDemand?: string;
  visualSupport?: string;
  audioSupport?: boolean;
  responseMode?: string;
  choiceCount?: number;
  stepSize?: string;
  examplesRequired?: number;
}

/**
 * Derived support descriptions ONLY — plain first-person-adjacent learner
 * language, never diagnosis/IEP vocabulary. Rows mirror the S1 design's
 * path card (order matters: language → chunking → visual → scaffold →
 * response → audio).
 */
export function deriveAdaptationRows(
  accessPlan: AccessPlanLike | null | undefined,
  opts: { gradeTarget?: string | null } = {},
): WhyLessonAdaptation[] {
  if (!accessPlan) return [];
  const rows: WhyLessonAdaptation[] = [];
  const grade = opts.gradeTarget ?? null;
  if (
    accessPlan.languageComplexity &&
    grade &&
    accessPlan.languageComplexity !== grade
  ) {
    rows.push({ kind: "language", learnerSafeLabel: "Shorter sentences and everyday words" });
  }
  if (accessPlan.stepSize === "micro" || accessPlan.stepSize === "small") {
    rows.push({ kind: "chunking", learnerSafeLabel: "Problems broken into small steps" });
  }
  if (accessPlan.visualSupport && accessPlan.visualSupport !== "none") {
    rows.push({ kind: "modality", learnerSafeLabel: "Pictures and visuals you can see" });
  }
  if ((accessPlan.examplesRequired ?? 0) > 0) {
    rows.push({ kind: "scaffold", learnerSafeLabel: "A worked example before you try" });
  }
  if (accessPlan.responseMode && accessPlan.responseMode !== "any") {
    rows.push({ kind: "response", learnerSafeLabel: "Answer in the way that works for you" });
  } else if ((accessPlan.choiceCount ?? 0) > 0) {
    rows.push({ kind: "response", learnerSafeLabel: "Answer by choosing or typing" });
  }
  if (accessPlan.audioSupport) {
    rows.push({ kind: "support", learnerSafeLabel: "Read it to me is always there" });
  }
  return rows.filter((r) => isLearnerSafeText(r.learnerSafeLabel));
}

export interface WhyLessonRowLike {
  curriculumSource?: string | null;
  curriculumProvenance?: Record<string, unknown> | null;
  schoolingMode?: string | null;
  deliveryMode?: string | null;
  curriculumVersionId?: string | null;
  curriculumUnitId?: string | null;
  curriculumObjectiveIds?: unknown;
  effectiveDate?: string | null;
  startedAt?: Date | string | null;
}

export interface AssembleWhyLessonArgs {
  row: WhyLessonRowLike;
  accessPlan?: AccessPlanLike | null;
  /** Learner-safe class label (e.g. "Grade 6 Math") — optional. */
  classLabel?: string | null;
  /** Objective text when known at assembly time (prepare path; a holiday
   * launch passes its item's own, which reads persist on `holiday`). */
  objectiveText?: string | null;
  holidayContext?: WhyLessonDescriptor["holidayContext"] | null;
  /** Tenant-resolved `whyLessonPanel` flag (defaults to process env resolution). */
  whyLessonPanelEnabled?: boolean;
}

function asStr(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

/** The break-plan label the Lesson Shell prepare puts on its holiday card. */
const HOLIDAY_CARD_BREAK_NAME = "School break";

/**
 * The holiday card's leg rebuilt from the PERSISTED `holiday` provenance
 * (`planDay` / `planLength`, written at prepare), so a later read of the
 * session shows the same parent-approved break-plan card the prepare did.
 * Null when the launch had no plan day (the prepare showed no card either).
 */
export function persistedHolidayContext(
  prov: Record<string, unknown> | null | undefined,
): WhyLessonDescriptor["holidayContext"] | null {
  const holiday = prov?.holiday as { planDay?: unknown; planLength?: unknown } | null | undefined;
  if (!holiday || typeof holiday !== "object") return null;
  const { planDay, planLength } = holiday;
  if (typeof planDay !== "number" || !Number.isInteger(planDay) || planDay < 1) return null;
  if (typeof planLength !== "number" || !Number.isInteger(planLength) || planLength < 1) return null;
  return { planDay, planLength, breakName: HOLIDAY_CARD_BREAK_NAME, approvedByParent: true };
}

/**
 * §H wording context — from the PERSISTED schooling mode + winning source.
 * Server-chosen, closed vocabulary; hybrid splits per subject by whether
 * the source is school-authoritative. Never inferred from the absence of a
 * school (mode null → undefined → clients use the generic heading).
 */
export function contextKindFor(
  schoolingMode: string | null | undefined,
  source: string,
): WhyLessonContextKind | undefined {
  switch (schoolingMode) {
    case "in_school":
      return "in_school";
    case "homeschool":
      return "homeschool";
    case "hybrid":
      return AUTHORITATIVE_CURRICULUM_SOURCES.has(source)
        ? "hybrid_school_subject"
        : "hybrid_home_subject";
    case "not_in_school":
      return "independent";
    default:
      return undefined;
  }
}

/**
 * Assemble the descriptor, or null when nothing truthful can be said
 * (no provenance at all → the chip renders its legacy sentence).
 *
 * The whyLessonPanel surface flag gates assembly HERE — one server truth
 * for web and mobile alike: flag off → `whyLesson: null` on every read,
 * and both clients render the legacy chip verbatim. Kill switch
 * AIVO_KILL_WHY_LESSON_PANEL therefore works everywhere at once.
 */
export function assembleWhyLessonDescriptor(args: AssembleWhyLessonArgs): WhyLessonDescriptor | null {
  const env = process.env as Record<string, string | undefined>;
  if (readBooleanFromSource(env, killSwitchEnvVar("whyLessonPanel"), false)) {
    return null;
  }
  const panelEnabled = args.whyLessonPanelEnabled ?? resolveEnterpriseFlags(env).whyLessonPanel;
  if (!panelEnabled) {
    return null;
  }
  const { row } = args;
  const source = asStr(row.curriculumSource);
  if (!source) return null;
  const prov = row.curriculumProvenance ?? {};
  // The holiday leg: the prepare passes it; a later read rebuilds it from
  // the persisted `holiday` provenance, so a resumed card matches.
  const holidayContext = args.holidayContext ?? persistedHolidayContext(prov);
  const holiday = prov.holiday && typeof prov.holiday === "object" ? (prov.holiday as Record<string, unknown>) : null;
  const holidayLaunch = !!args.holidayContext || holiday !== null;
  // BX08: on a break day the persisted `unit` / objective describe the
  // NEXT term's preview under the current tier's source, so no source names
  // a class goal (IX03: not even a bound teacher-syllabus preview — the
  // class is on break), and a parent-approved holiday item (any day)
  // teaches its OWN objective under the class's unit and source, so it
  // names one only when the binding binds or bridges a class objective
  // (with classClaimAllowed).
  const breakOrHolidayWithheld = classGoalWithheld(prov, { holidayLaunch });
  // The copy rule for a class-plan source, on every day: "Your class is
  // working on" needs that binding — no binding (a legacy canonical, a
  // code-only target the walk never matched, a session written without a
  // verdict) names no class goal — and BX06's verdict must not refuse it
  // (a teacher target that did not steer, or `unbound`: the lesson is
  // practice). Decided HERE so every reader of the card agrees.
  const classSource = CLASS_GOAL_SOURCES.has(source);
  const goalWithheld = breakOrHolidayWithheld || (classSource && !learnerMayNameClassGoal(prov, { holidayLaunch }));
  const degradationReason = asStr(prov.degradationReason);
  // Withheld is not "no curriculum": no goal card and no degraded ask-path
  // card either (the class plan exists — this lesson just isn't it). A
  // holiday item keeps its holiday card with NO goal: every goal heading
  // reads as the class's plan. Only a class source with no verdict at all
  // whose resolver reported a degradation keeps its honest degraded card.
  const degradedOnly =
    goalWithheld &&
    !breakOrHolidayWithheld &&
    !holidayContext &&
    degradationReason !== null &&
    !teacherVerdictWithholdsClassGoal(prov);
  if (goalWithheld && !holidayContext && !degradedOnly) return null;
  const holidayCardOnly = goalWithheld && !degradedOnly;
  const authoritative = classSource;
  // §H: home-authority sources carry a real goal too — the learner-facing
  // card renders it under the context-adapted heading; only the generic
  // fallback (and explicit degradation) reaches the degraded card.
  // A withheld class goal names nothing: no unit, no objective, no
  // degraded ask-path and no context heading — only the holiday card.
  const contextKind = holidayCardOnly ? undefined : contextKindFor(row.schoolingMode, source);
  const goalCapable =
    !goalWithheld &&
    (authoritative ||
      HOME_GOAL_SOURCES.has(source) ||
      (source === "jurisdictional_curriculum" &&
        contextKind !== undefined &&
        PARENT_ASK_CONTEXTS.has(contextKind)));

  const unitTitle = goalCapable ? learnerSafeUnitTitle(prov.unit) : null;
  // A holiday launch's objective is the ITEM's own (passed at prepare,
  // persisted on the `holiday` leg for every later read), never the class's.
  const objectiveCandidate = goalCapable
    ? holidayLaunch
      ? (args.objectiveText ?? asStr(holiday?.objectiveText))
      : (args.objectiveText ?? asStr((prov as Record<string, unknown>).objectiveText))
    : null;
  const objectiveText =
    objectiveCandidate && isLearnerSafeText(objectiveCandidate) && objectiveCandidate.length <= 200
      ? objectiveCandidate
      : null;
  // A class label names the class too — never beside a withheld goal.
  const classLabel =
    !goalWithheld && args.classLabel && isLearnerSafeText(args.classLabel) ? args.classLabel : null;

  const hasGoal = unitTitle !== null || objectiveText !== null;
  const degraded =
    !holidayCardOnly && !hasGoal && (degradationReason || !goalCapable)
      ? {
          reason: degradationReason ?? "no_authoritative_curriculum_source",
          // The ask-path adult follows the CONTEXT: a homeschool /
          // independent / hybrid-home learner has no teacher to ask —
          // their adult is the parent.
          askPath: (contextKind && PARENT_ASK_CONTEXTS.has(contextKind)
            ? "parent"
            : TEACHER_ASK_REASONS.has(degradationReason ?? "no_authoritative_curriculum_source")
              ? "teacher"
              : "none") as "teacher" | "parent" | "none",
        }
      : undefined;
  if (!hasGoal && !degraded && !holidayCardOnly) return null;

  // Support rows compare the access plan with the enrolled grade (no grade is shown).
  const adaptations = deriveAdaptationRows(args.accessPlan, { gradeTarget: asStr(prov.gradeLevel) });

  // Provider assignment context — from the persisted externalFocus provenance
  // (never live): title + due + deep link, provider-attributed.
  let assignmentContext: WhyLessonDescriptor["assignmentContext"];
  const focus = prov.externalFocus as Record<string, unknown> | undefined;
  if (focus && typeof focus === "object") {
    const title = asStr(focus.itemTitle) ?? asStr(focus.title);
    const provider = asStr(focus.provider);
    if (title && provider && isLearnerSafeText(title)) {
      assignmentContext = {
        title,
        dueAt: asStr(focus.dueAt),
        provider: provider as NonNullable<WhyLessonDescriptor["assignmentContext"]>["provider"],
        alternateUrl: asStr(focus.alternateUrl),
      };
    }
  }

  const checkedAt = (() => {
    const started = row.startedAt;
    if (started instanceof Date) return started.toISOString();
    if (typeof started === "string" && started) return new Date(started).toISOString();
    return undefined;
  })();

  const descriptor: WhyLessonDescriptor = {
    // The card is a learner payload and never carries a grade (IX03): the
    // enrolled grade beside a lesson served at the child's own level is a
    // readable grade gap, so the source line renders its plain wording.
    goal: degraded
      ? { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: null }
      : { unitTitle, objectiveText, classLabel, gradeBand: null },
    adaptations,
    goalUnchanged: true,
    ...(assignmentContext ? { assignmentContext } : {}),
    ...(holidayContext ? { holidayContext } : {}),
    // The holiday card alone is the parent's break plan, so its source line
    // reads "From your break plan" — never the class's "From your school's
    // plan" under a card that names no class goal.
    source: holidayCardOnly ? "holiday_plan" : source,
    ...(contextKind ? { contextKind } : {}),
    ...(checkedAt ? { checkedAt } : {}),
    ...(degraded ? { degraded } : {}),
  };
  return descriptor;
}
