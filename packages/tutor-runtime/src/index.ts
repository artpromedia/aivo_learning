/**
 * @aivo/tutor-runtime — pure-TS runtime that turns a `TutorDefinition`
 * into a deliverable session plan.
 *
 * Inputs:
 *   - `TutorDefinition` (from @aivo/tutor-sdk)
 *   - `LearnerContext` (functioning level, mastery records, recent answers)
 *   - `ContentPack` (from @aivo/content-pack)
 *
 * Output:
 *   - `SessionPlan` — an ordered list of activities adapted to the
 *     learner's functioning level, drawn from skills the pedagogy layer
 *     prioritized.
 *
 * The runtime is intentionally synchronous and side-effect-free: it does
 * NOT call out to LLMs, network, or storage. The host service is
 * responsible for wiring those in.
 */
import type { Activity, AdaptationProfile, ContentPack, LevelVariant, VariantScoring } from "@aivo/content-pack";
import { levelVariantFindings, variantAuthorship } from "@aivo/content-pack";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import { assertValidTutorDefinition, getCoverageStatus } from "@aivo/tutor-sdk";
import type { GradeBand } from "@aivo/skill-graphs";
import type { MasteryRecord, AnswerOutcome } from "@aivo/pedagogy";
import { retrieve, scaffold, schedule } from "@aivo/pedagogy";
import { isUnavailableAtLevel, transformActivity, type UnadaptableReason } from "@aivo/level-transforms";
import {
  applyTheme,
  pickTheme,
  type InterestTheme,
  type LearnerInterestProfile,
  type PickThemeOptions,
} from "@aivo/special-interest-engine";

export interface LearnerContext {
  learnerId: string;
  functioningLevel: TutorFunctioningLevel;
  masteryRecords: MasteryRecord[];
  recentOutcomes: AnswerOutcome[];
  /** Skills covered earlier today — excluded from retrieval candidates. */
  recentlyCovered?: readonly string[];
  /**
   * Optional learner special-interest profile. When supplied, the
   * runtime themes activities around the highest-scoring safe interest
   * (Minecraft, dinosaurs, trains, …) — special interests are the
   * engine, not a distraction.
   */
  interestProfile?: LearnerInterestProfile;
  /**
   * Optional learner grade band. When supplied, the runtime checks the
   * tutor's `coverageMatrix` and refuses to plan the session if the
   * band is not `"authored"` (unless `opts.allowScaffold` is set).
   * Hosts SHOULD pass this for production learners; previews / authoring
   * tools that need to render scaffold content should omit it or pair
   * it with `allowScaffold: true`.
   */
  gradeBand?: GradeBand;
}

export interface PlanSessionOptions {
  /** Maximum number of activities to plan. Default 8. */
  maxActivities?: number;
  /** Minimum mastery for an activity-skill to be eligible for retrieval. */
  retrievalMinMastery?: number;
  /** Random source — defaults to `Math.random`. */
  rng?: () => number;
  /**
   * Bypass the production-readiness check for the learner's grade band.
   * Use only for authoring / preview surfaces (catalog "try this tutor"
   * panes, content-author tooling). Default false. Production learner
   * sessions must NEVER set this to true.
   */
  allowScaffold?: boolean;
  /**
   * Options handed to the interest engine when the session theme is picked.
   *
   * The runtime holds no interest state of its own: the host loads the
   * learner's stopped/paused slugs, their sensory cautions, and any recent
   * theme usage, and passes them in here. Without this the engine would pick
   * from every scored interest, including ones the learner asked us to stop
   * using. Ignored entirely when the context carries no interest profile.
   */
  themeOptions?: PickThemeOptions;
}

export interface SessionPlan {
  tutorId: string;
  learnerId: string;
  functioningLevel: TutorFunctioningLevel;
  /** Ordered activities the runtime should drive next, in delivery order. */
  activities: Activity[];
  /** Per-skill rationale for inclusion (debug / replay). */
  rationale: Array<{ skillId: string; reason: string }>;
  /**
   * Skills the plan considered and could not serve at this level, with the
   * reason for each activity (CC1, D4). Empty when every chosen skill was
   * served. For the adult surface: show `message`, never a level label to
   * the learner.
   */
  unavailable: UnavailableSkill[];
}

/** Levels at which only an authored or reviewed variant is served (D4). */
export const AUTHORED_ONLY_LEVELS: readonly TutorFunctioningLevel[] = ["NON_VERBAL", "PRE_SYMBOLIC"];

/**
 * Levels an activity serves when it declares no `functioningLevels` (CC1).
 * Before CC1 an undeclared activity served every level and fell through to
 * the generic transforms (audit CT4).
 */
export const UNDECLARED_ACTIVITY_LEVELS: readonly TutorFunctioningLevel[] = ["STANDARD", "SUPPORTED"];

/**
 * Why one activity is not served at a level.
 *
 *   level_not_declared  the activity does not claim the level
 *   template_variant    its variant for a D4 level is a template (declared
 *                       or undeclared `authoredBy`)
 *   requires_speech, requires_dragging, requires_matching,
 *   needs_authored_variant
 *                       the generic transform returned `unavailable_at_level`
 */
export type ActivityUnavailableReason =
  | "level_not_declared"
  | "template_variant"
  | "agent_variant_fails_checks"
  | UnadaptableReason;

/** Whether, and how, an activity can be served at a level. */
export type ActivityDelivery =
  | { status: "served"; via: "authored_variant" | "transform" }
  | { status: "unavailable"; reason: ActivityUnavailableReason };

export interface UnavailableSkill {
  skillId: string;
  functioningLevel: TutorFunctioningLevel;
  /** Always `not_adapted_at_level`. */
  code: "not_adapted_at_level";
  /** Every activity for the skill that claims the level, and why it was not served. */
  activities: Array<{ activityId: string; reason: ActivityUnavailableReason }>;
  /** One plain sentence for the adult surface (teacher, parent, therapist). */
  message: string;
}

export interface TutorPolicyErrorDetails {
  /** Set with `not_adapted_at_level`: every skill that could not be served. */
  unavailable?: UnavailableSkill[];
}

export class TutorPolicyError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly details?: TutorPolicyErrorDetails,
  ) {
    super(message);
    this.name = "TutorPolicyError";
  }
}

/**
 * Decide whether an activity can be served at a level, without theming it
 * (CC1, D4). Hosts that choose activities themselves (the tutor-svc agent
 * planner) should call this rather than re-deriving the rule.
 *
 *   1. An activity serves the levels it declares; one that declares none
 *      serves STANDARD and SUPPORTED only.
 *   2. An authored variant for the level is served, except a template
 *      variant at NON_VERBAL or PRE_SYMBOLIC. An undeclared `authoredBy` at
 *      those levels reads as `template` (`variantAuthorship`).
 *   3. At NON_VERBAL and PRE_SYMBOLIC an `agent_checked` variant (written
 *      and reviewed by agents, no person) is served only when it passes the
 *      floor's level checks (`levelVariantFindings`), its review record
 *      included (D4 as amended 2026-12-06). Pass `packSubject` so the
 *      writing-pack rule applies.
 *   4. With no variant, the generic transform decides; its
 *      `unavailable_at_level` marker means the activity is not served.
 */
export function activityDeliveryAtLevel(
  activity: Activity,
  level: TutorFunctioningLevel,
  packSubject?: string,
): ActivityDelivery {
  const declared = activity.adaptations?.functioningLevels;
  const claims = declared === undefined ? UNDECLARED_ACTIVITY_LEVELS.includes(level) : declared.includes(level);
  if (!claims) return { status: "unavailable", reason: "level_not_declared" };
  const variant = activity.adaptations?.variants?.[level];
  if (variant) {
    if (AUTHORED_ONLY_LEVELS.includes(level)) {
      const authorship = variantAuthorship(level, variant);
      if (authorship === "template") return { status: "unavailable", reason: "template_variant" };
      if (
        authorship === "agent_checked" &&
        levelVariantFindings(activity, level as "NON_VERBAL" | "PRE_SYMBOLIC", packSubject).length > 0
      ) {
        return { status: "unavailable", reason: "agent_variant_fails_checks" };
      }
    }
    return { status: "served", via: "authored_variant" };
  }
  const transformed = transformActivity(activity, level);
  if (isUnavailableAtLevel(transformed)) return { status: "unavailable", reason: transformed.reason };
  return { status: "served", via: "transform" };
}

const UNAVAILABLE_REASON_TEXT: Record<ActivityUnavailableReason, readonly [one: string, many: string]> = {
  level_not_declared: ["is not written for this level", "are not written for this level"],
  template_variant: ["has only a templated version", "have only a templated version"],
  agent_variant_fails_checks: [
    "has an agent-written version that fails the level checks",
    "have agent-written versions that fail the level checks",
  ],
  requires_speech: ["needs a spoken answer", "need a spoken answer"],
  requires_dragging: ["needs dragging", "need dragging"],
  requires_matching: ["needs matching pairs", "need matching pairs"],
  needs_authored_variant: ["needs its own version for this level", "need their own version for this level"],
};

/** The adult-facing sentence for a skill nothing could be served for. */
export function unavailableSkillMessage(
  activities: ReadonlyArray<{ reason: ActivityUnavailableReason }>,
): string {
  const counts = new Map<ActivityUnavailableReason, number>();
  for (const a of activities) counts.set(a.reason, (counts.get(a.reason) ?? 0) + 1);
  const parts = [...counts].map(([reason, n]) => {
    const [one, many] = UNAVAILABLE_REASON_TEXT[reason];
    return n === 1 ? `1 activity ${one}` : `${n} activities ${many}`;
  });
  return `Nothing for this skill has been adapted to this learner's level yet: ${parts.join("; ")}.`;
}

/** Verify the tutor's policy gates against the host-provided session
 *  preconditions. The host must supply caregiver-consent / age info. */
export interface SessionPreconditions {
  consentRecordId?: string;
  learnerAgeYears?: number;
}

export function checkPolicy(def: TutorDefinition, pre: SessionPreconditions): void {
  if (def.policy.requiresConsent && !pre.consentRecordId) {
    throw new TutorPolicyError(
      "consent_missing",
      `Tutor ${def.id} requires a verified consent record id.`,
    );
  }
  if (
    def.policy.minAgeYears !== undefined &&
    pre.learnerAgeYears !== undefined &&
    pre.learnerAgeYears < def.policy.minAgeYears
  ) {
    throw new TutorPolicyError(
      "below_min_age",
      `Tutor ${def.id} requires age ≥ ${def.policy.minAgeYears}; got ${pre.learnerAgeYears}.`,
    );
  }
  if (!def.functioningLevels.includes("STANDARD")) {
    // Defensive — but harmless. Authors should always include STANDARD.
  }
}

/**
 * Subjects whose responses have no automatic answer checker beyond a keyed
 * choice (audit CT6): speech, SEL, executive function and life skills.
 */
export const OBSERVATIONAL_BY_DEFAULT_SUBJECTS: readonly string[] = Object.freeze([
  "speech",
  "sel",
  "executive_function",
  "life_skills",
]);

/** Activity types that ask for no response, so nothing is scored. */
const NO_RESPONSE_TYPES: ReadonlySet<Activity["type"]> = new Set(["narration", "video", "audio"]);
/** Constructed responses: a person, not a key, judges them. */
const CONSTRUCTED_RESPONSE_TYPES: ReadonlySet<Activity["type"]> = new Set(["voice", "draw"]);

/**
 * How a served activity is scored (CC6, CT6). Authored `scoring` wins. An
 * activity the PRE_SYMBOLIC transform served (`score:observational`) is
 * observational. In speech, SEL, executive function and life skills, a
 * response no key can check (a voice or drawing response, or a choice,
 * drag or match item with no correct choice) is observational: an adult
 * records what they saw, and no accuracy figure is produced. A keyed choice
 * item keeps accuracy. `prompt_level` is never inferred; it needs an adult
 * recording the prompt level, so only an author sets it. `undefined` means
 * nothing to add: accuracy when there is a response, nothing to score when
 * there is none.
 */
export function servedScoring(activity: Activity, subject: string): VariantScoring | undefined {
  if (activity.scoring) return activity.scoring;
  if (activity.tags?.includes("score:observational")) return "observational";
  if (NO_RESPONSE_TYPES.has(activity.type)) return undefined;
  if (!OBSERVATIONAL_BY_DEFAULT_SUBJECTS.includes(subject)) return undefined;
  const keyed = (activity.choices ?? []).some((c) => c.correct === true);
  if (keyed && !CONSTRUCTED_RESPONSE_TYPES.has(activity.type)) return undefined;
  return "observational";
}

/**
 * The activity as served from its authored variant for `level` (LevelVariant
 * v2, CC6; audit CT2). The variant's own fields replace the base activity's
 * instead of riding on it:
 *   - `type`, `choices`, `assetRefs`, `stimulus` and `evidenceClaim` come
 *     from the variant when it sets them, so a NON_VERBAL variant is no
 *     longer the grade-level choice list with a new sentence on top;
 *   - `scoring` comes from the variant, else the activity's own; absent
 *     means `accuracy`. Scorers must not produce an accuracy figure for an
 *     `observational` or `prompt_level` activity;
 *   - when the variant changes the type, the base `expectedAnswer` (a voice
 *     answer key) is dropped: it keyed a different task;
 *   - the stimulus is kept in front of the prompt unless the prompt already
 *     carries it (stimulus preservation).
 * A variant that sets none of the v2 fields is served as before: the base
 * activity with the variant's prompt.
 */
export function applyLevelVariant(
  activity: Activity,
  variant: LevelVariant,
  level: TutorFunctioningLevel,
  defaultAdaptations?: AdaptationProfile,
): Activity {
  const stimulus = variant.stimulus ?? activity.stimulus;
  const trimmed = stimulus?.trim() ?? "";
  const stimulusPrefix = trimmed.length > 0 && !variant.prompt.includes(trimmed) ? `${trimmed}\n\n` : "";
  const type = variant.type ?? activity.type;
  const { expectedAnswer: _baseAnswer, ...withoutAnswer } = activity;
  const base: Activity = type === activity.type ? activity : { ...withoutAnswer, type };
  const scoring = variant.scoring ?? activity.scoring;
  const evidenceClaim = variant.evidenceClaim ?? activity.evidenceClaim;
  return {
    ...base,
    ...(stimulus ? { stimulus } : {}),
    prompt: `${stimulusPrefix}${variant.prompt}`,
    ...(variant.choices ? { choices: variant.choices.map((c) => ({ ...c })) } : {}),
    ...(variant.assetRefs ? { assetRefs: [...variant.assetRefs] } : {}),
    ...(scoring ? { scoring } : {}),
    ...(evidenceClaim ? { evidenceClaim } : {}),
    adaptations: {
      ...(defaultAdaptations ?? {}),
      ...(activity.adaptations ?? {}),
    },
    tags: Array.from(
      new Set([
        ...(activity.tags ?? []).filter((t) => !t.startsWith("level:")),
        `level:${level.toLowerCase()}`,
        "authored_variant",
        ...authorshipTags(level, variant),
      ]),
    ),
  };
}

/**
 * The served activity says how its variant was written and checked, so an
 * adult surface can label it (`authorship:agent_checked` means no person
 * reviewed it). No tag when the authorship is not declared at that level.
 */
function authorshipTags(level: TutorFunctioningLevel, variant: LevelVariant): string[] {
  const authorship = variantAuthorship(level, variant);
  return authorship ? [`authorship:${authorship}`] : [];
}

/**
 * Plan a session. The plan walks two sources:
 *   1. Retrieval candidates from the pedagogy layer (mastered-but-decaying
 *      skills). Up to half the slots.
 *   2. New skills with no mastery record yet — drawn from the tutor's
 *      declared skill graphs, in `defaultContentPackRefs` order.
 *
 * Each chosen activity is then served at the learner's functioning level:
 * its authored variant, or the `@aivo/level-transforms` result. An activity
 * that cannot be served honestly (`activityDeliveryAtLevel`) is skipped for
 * another activity of the same skill; a skill with none is listed in
 * `unavailable` (CC1, D4). If nothing at all can be served the plan throws
 * `not_adapted_at_level` (the pack claims the level) or
 * `no_activities_for_level` (it does not).
 */
export function planSession(
  def: TutorDefinition,
  ctx: LearnerContext,
  pack: ContentPack,
  opts: PlanSessionOptions = {},
): SessionPlan {
  assertValidTutorDefinition(def);
  if (!def.functioningLevels.includes(ctx.functioningLevel)) {
    throw new TutorPolicyError(
      "unsupported_functioning_level",
      `Tutor ${def.id} does not support functioning level "${ctx.functioningLevel}".`,
    );
  }
  if (ctx.gradeBand !== undefined && !opts.allowScaffold) {
    if (!def.gradeBands.includes(ctx.gradeBand)) {
      throw new TutorPolicyError(
        "grade_band_not_in_scope",
        `Tutor ${def.id} does not declare grade band "${ctx.gradeBand}" in its catalog scope.`,
      );
    }
    const status = getCoverageStatus(def, ctx.gradeBand);
    if (status !== undefined && status !== "authored") {
      throw new TutorPolicyError(
        "grade_band_not_production",
        `Tutor ${def.id} grade band "${ctx.gradeBand}" is "${status}" (not "authored"). ` +
          `Production sessions require authored content; pass opts.allowScaffold for previews.`,
      );
    }
  }

  const max = opts.maxActivities ?? 8;
  const rng = opts.rng ?? Math.random;
  const retrievalSlots = Math.floor(max / 2);

  const masteryByLast = ctx.masteryRecords.reduce<Map<string, MasteryRecord>>((acc, m) => {
    acc.set(m.skillId, m);
    return acc;
  }, new Map());

  const retrieval = retrieve({
    catalog: ctx.masteryRecords,
    recentlyCovered: ctx.recentlyCovered ?? [],
    minMastery: opts.retrievalMinMastery,
    topK: retrievalSlots,
  });

  const level = ctx.functioningLevel;
  const deliveries = new Map<Activity, ActivityDelivery>();
  const deliveryOf = (a: Activity): ActivityDelivery => {
    let d = deliveries.get(a);
    if (!d) {
      d = activityDeliveryAtLevel(a, level, String(pack.subject));
      deliveries.set(a, d);
    }
    return d;
  };
  const levelServes = (a: Activity): boolean => {
    const d = deliveryOf(a);
    return d.status === "served" || d.reason !== "level_not_declared";
  };
  const servable = (a: Activity): boolean => deliveryOf(a).status === "served";

  // A skill that claims the level but has nothing servable at it is reported
  // to the adult surface, never served as a template or a recast (D4).
  const unavailable: UnavailableSkill[] = [];
  const reportUnavailable = (skillId: string): void => {
    if (unavailable.some((u) => u.skillId === skillId)) return;
    const activities = pack.activities
      .filter((a) => a.skillId === skillId)
      .flatMap((a) => {
        const d = deliveryOf(a);
        return d.status === "unavailable" && d.reason !== "level_not_declared"
          ? [{ activityId: a.id, reason: d.reason }]
          : [];
      });
    unavailable.push({
      skillId,
      functioningLevel: level,
      code: "not_adapted_at_level",
      activities,
      message: unavailableSkillMessage(activities),
    });
  };

  const retrievalSkills = new Set(retrieval.candidates.map((c) => c.skillId));
  const newSkills: string[] = [];
  const unservableSkills = new Set<string>();
  for (const a of pack.activities) {
    if (!levelServes(a)) continue;
    if (retrievalSkills.has(a.skillId)) continue;
    if (masteryByLast.has(a.skillId)) continue;
    if (newSkills.includes(a.skillId) || unservableSkills.has(a.skillId)) continue;
    if (!pack.activities.some((b) => b.skillId === a.skillId && servable(b))) {
      unservableSkills.add(a.skillId);
      reportUnavailable(a.skillId);
      continue;
    }
    newSkills.push(a.skillId);
    if (newSkills.length >= max - retrievalSlots) break;
  }

  const skillsToCover: Array<{ skillId: string; reason: string }> = [];
  for (const r of retrieval.candidates) {
    skillsToCover.push({
      skillId: r.skillId,
      reason: `retrieval-practice (strength=${r.strength.toFixed(3)})`,
    });
  }
  for (const s of newSkills) {
    skillsToCover.push({ skillId: s, reason: "new-skill (no mastery record yet)" });
  }

  // Pick one activity per skill, prefer difficulty matching the scaffold
  // suggestion. We pick deterministically when `rng` is supplied.
  const scaffoldDecision = scaffold({
    recent: ctx.recentOutcomes,
  });

  // Pick a special-interest theme once per session — keeps activity
  // theming consistent and predictable for the learner.
  const theme: InterestTheme | null = ctx.interestProfile
    ? pickTheme(ctx.interestProfile, opts.themeOptions ?? {})
    : null;

  const activities: Activity[] = [];
  const rationale: Array<{ skillId: string; reason: string }> = [];
  for (const sc of skillsToCover.slice(0, max)) {
    const candidates = pack.activities.filter((a) => a.skillId === sc.skillId && levelServes(a));
    if (candidates.length === 0) continue;
    const preferredDifficulty =
      scaffoldDecision.level === "simplify"
        ? "intro"
        : scaffoldDecision.level === "model"
          ? "intro"
          : "core";
    const matches = candidates.filter((a) => a.difficulty === preferredDifficulty);
    const pool = matches.length > 0 ? matches : candidates;
    // One rng draw per skill, as before CC1. Start at the drawn activity and
    // take the first one that can be served honestly, then fall back to the
    // skill's other activities (D4: an accessible alternative for the same
    // skill before "not adapted yet").
    const start = Math.floor(rng() * pool.length);
    const ordered = [
      ...pool.slice(start),
      ...pool.slice(0, start),
      ...candidates.filter((a) => !pool.includes(a)),
    ];
    const pick = ordered.find(servable);
    if (!pick) {
      reportUnavailable(sc.skillId);
      continue;
    }
    const delivery = deliveryOf(pick);
    const authoredVariant =
      delivery.status === "served" && delivery.via === "authored_variant"
        ? pick.adaptations?.variants?.[ctx.functioningLevel]
        : undefined;
    let adapted: Activity;
    if (authoredVariant) {
      const variantApplied = applyLevelVariant(pick, authoredVariant, ctx.functioningLevel, pack.defaultAdaptations);
      adapted = theme ? applyInterestTheme(variantApplied, theme, rng) : variantApplied;
    } else {
      const themed = theme ? applyInterestTheme(pick, theme, rng) : pick;
      const transformed = transformActivity(themed, ctx.functioningLevel, {
        defaultAdaptations: pack.defaultAdaptations,
      });
      // Theming rewrites display strings only, so this cannot differ from
      // the unthemed check above; it is kept so a future change fails closed.
      if (isUnavailableAtLevel(transformed)) {
        reportUnavailable(sc.skillId);
        continue;
      }
      adapted = transformed;
    }
    const scoring = servedScoring(adapted, String(pack.subject));
    activities.push(scoring && adapted.scoring !== scoring ? { ...adapted, scoring } : adapted);
    rationale.push(sc);
  }

  if (pack.activities.length > 0 && activities.length === 0) {
    if (pack.activities.some(levelServes)) {
      throw new TutorPolicyError(
        "not_adapted_at_level",
        `Content pack "${pack.id}@${pack.version}" has no activity adapted to functioning level "${ctx.functioningLevel}" yet: ` +
          `${unavailable.length} skill${unavailable.length === 1 ? "" : "s"} claim the level with only templated or unadaptable versions.`,
        { unavailable },
      );
    }
    throw new TutorPolicyError(
      "no_activities_for_level",
      `Content pack "${pack.id}@${pack.version}" declares no activities for functioning level "${ctx.functioningLevel}".`,
    );
  }

  return {
    tutorId: def.id,
    learnerId: ctx.learnerId,
    functioningLevel: ctx.functioningLevel,
    activities,
    rationale,
    unavailable,
  };
}

export type { Activity, ContentPack } from "@aivo/content-pack";
export type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
export { schedule, scaffold, retrieve } from "@aivo/pedagogy";

/**
 * Apply a learner-interest theme to an activity — re-themes title +
 * prompt + textual choices via the engine's `{{noun}}` / `{{verb}}`
 * placeholders. Activities without placeholders are returned unchanged
 * (no garbling of unauthored content). The themed activity preserves
 * the original id, skillId, difficulty, and choice ids; only display
 * strings are rewritten so analytics keep working.
 */
function applyInterestTheme(activity: Activity, theme: InterestTheme, rng: () => number): Activity {
  const themePlaceholderRe = /\{\{(?:noun|verb)\}\}/;
  const titleHas = themePlaceholderRe.test(activity.title);
  const promptHas = themePlaceholderRe.test(activity.prompt);
  const choicesHas = activity.choices?.some((c) => themePlaceholderRe.test(c.label));
  if (!titleHas && !promptHas && !choicesHas) return activity;
  return {
    ...activity,
    title: titleHas ? applyTheme(activity.title, theme, rng) : activity.title,
    prompt: promptHas ? applyTheme(activity.prompt, theme, rng) : activity.prompt,
    choices: activity.choices?.map((c) => ({
      ...c,
      label: themePlaceholderRe.test(c.label) ? applyTheme(c.label, theme, rng) : c.label,
    })),
    tags: [...(activity.tags ?? []), `themed:${theme.slug}`],
  };
}

/**
 * Convenience — apply an answer outcome to the learner's mastery record
 * for a skill, producing the new record. Wraps `pedagogy.schedule`.
 */
export function applyOutcome(
  current: MasteryRecord,
  outcome: AnswerOutcome,
  now?: string,
): MasteryRecord {
  return schedule({ current, outcome, now }).next;
}

// Wave E (S8): agent degradation ladder.
export {
  AgentLadder,
  DEFAULT_LADDER_CONFIG,
  nextRungDown,
  p95,
} from "./agent-ladder.js";
export type { AgentRung, LadderConfig, LadderSnapshot, RungDrop } from "./agent-ladder.js";
