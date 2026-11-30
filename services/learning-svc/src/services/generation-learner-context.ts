/**
 * generation-learner-context/2: what a generated lesson is told about the
 * learner it is written for.
 *
 * Before this, the lesson-script request carried the learner's access plan
 * and functioning level and nothing else from the profile: no IEP link, no
 * interest, no active accommodation beyond the required ones. The context
 * built here is the one object generation reads the learner from. It is:
 *
 *   - GOVERNED. Every field comes from a source the prepare route already
 *     holds under the existing rules: the typed governing-profile lookup
 *     (consent withdrawn or expired stops prepare before this is built), the
 *     access plan resolved from that profile, tutor-svc's interest
 *     constraint engine (stored opt-out, avoid signals, quiet), and the IEP
 *     read described next. The IEP is read only for a learner whose
 *     governing profile is `approved`;
 *   - MINIMAL. An IEP reaches generation as LINKS (that a plan is in force,
 *     the goal domains, how many goals name this lesson's skill, its
 *     standards or its subject) and, since /2, as a GOAL SUMMARY: the
 *     statement text of at most three goals relevant to this lesson
 *     (iep-goal-summary/1, see iep-goal-summary.ts for the selection, the
 *     caps and the de-identification). The product owner approved goal
 *     statements for the lesson generator and nothing else: present levels,
 *     baselines, target criteria, progress data, services, notes,
 *     eligibility, dates and identifiers are not selected by the readers
 *     this module uses and are not on any type it builds. `projectGoalLinks`
 *     copies an allow-list of fields, so a reader that grew another text
 *     field would still not pass it on;
 *   - DE-IDENTIFIED. No learner id, tenant id, profile revision id, goal id
 *     or IEP version id. In a goal statement the learner's own name becomes
 *     "the learner" and a statement that still shows a contact detail, an
 *     identifier, a URL or a date of birth is dropped, before the text
 *     leaves this service. That is a pattern check over free text: it does
 *     not catch a nickname, a sibling's name or a rare identifying detail
 *     (iep-goal-summary.ts states the limits in full). Two learners with
 *     no IEP in force whose contexts are equal are, for the words of a
 *     lesson, the same request and share a cached script; a learner with an
 *     IEP in force has a cache cell of their own (`privateCellScope` in
 *     lesson-script-generator.ts);
 *   - NEVER LOGGED. Nothing here is written to a log, a metric label or a
 *     serve receipt. The cache key and the stored generation inputs carry
 *     `fingerprint` only (a sha256 over the context, goal summary included,
 *     so a changed goal statement is a different cell).
 *
 * What it changes is supports and context: the response method, the reading
 * load, the support ladder, the accessible equivalent and a scenario theme.
 * It never changes the objective. The curriculum objective at the subject's
 * grade target stays what is taught and what is assessed; an IEP goal does
 * not replace it and does not lower the construct. The generated lesson may
 * not quote or reveal a goal, or say that the learner has a plan: the prompt
 * says so and the `learner-context-disclosure` serving gate rejects a lesson
 * that does.
 *
 * The homework path does not use this module. tutor-svc's homework context
 * still forbids IEP content.
 */
import { and, eq, sql } from "drizzle-orm";
import {
  districtSettings,
  iepGoals,
  iepProfiles,
  readEffectiveCanonicalIepGoalStatementsForLessonGeneration,
  readEffectiveCanonicalIepSupports,
  type GovernedIepSupports,
  type GoverningProfileLookup,
  type LessonGenerationIepGoals,
} from "@aivo/db";
import { sha256Hex, stableStringify } from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey } from "@aivo/scoring";
import { readBooleanFromSource } from "@aivo/feature-flags";
import type { AccessPlan } from "@aivo/pedagogy";
import { activityGradeNumber, type ActivityProfileInput, type LearnerWorkResponseMode } from "@aivo/lesson-shell";
import {
  buildLearnerPiiDenylistTerms,
  deidentifyGoalStatement,
  deidentifyGoalStatementAsync,
  learnerNameParts,
  redactTextWithLearnerDenylist,
  selectIepGoalSummary,
  type IepGoalSummary,
  type LearnerPiiDenylist,
  type PromptInjectionClassifier,
} from "./iep-goal-summary.js";

export { buildLearnerPiiDenylistTerms, redactTextWithLearnerDenylist, type LearnerPiiDenylist };

// /2 (order CR-E) adds `iep.goalSummary`. ai-svc reads /2 and still reads /1.
export const GENERATION_LEARNER_CONTEXT_VERSION = "generation-learner-context/2" as const;

/** One IEP goal's links: where it sits. */
export interface IepGoalLink {
  domain: string | null;
  standardRefs: string[];
  skillRefs: string[];
}

/**
 * One IEP goal as lesson generation may see it: its links and, when the
 * generation read produced one, its statement ALREADY de-identified and
 * bounded (`deidentifyGoalStatement`). Raw statement text is never held on
 * this type.
 */
export interface IepGoalForGeneration extends IepGoalLink {
  statement?: string | null;
}

/** What the governed IEP read established for this learner. */
export type GovernedIepLinks =
  /** A plan is in force; its goals. */
  | { state: "in_force"; goals: IepGoalForGeneration[] }
  /** The read succeeded and nothing is in force. */
  | { state: "none" }
  /** No approved governing profile, so the IEP was not read at all. */
  | { state: "not_read" }
  /** The read failed. Never treated as "no IEP". */
  | { state: "unavailable" };

export interface GenerationLearnerContext {
  version: typeof GENERATION_LEARNER_CONTEXT_VERSION;
  profileStatus: "approved" | "none_on_file";
  functioningLevel: string;
  response: { mode: AccessPlan["responseMode"] };
  reading: { readingDemand: string; languageComplexity: string };
  supports: {
    hintPolicy: AccessPlan["hintPolicy"];
    stepSize: AccessPlan["stepSize"];
    examplesRequired: number;
    scaffoldLevel: AccessPlan["scaffoldLevel"];
    audioSupport: boolean;
    visualSupport: AccessPlan["visualSupport"];
    choiceCount: number;
  };
  accommodations: {
    /** Never-fade accommodation tokens of the approved revision. */
    required: string[];
    /** Of those, the ones an IEP set. */
    requiredByIep: string[];
    /** Every active accommodation token (required included). */
    active: string[];
  };
  /** A theme the learner enjoys, from the constraint engine's closed vocabulary; null when none may be used. */
  interestTheme: string | null;
  iep:
    | {
        state: "in_force";
        /** Distinct goal domains, as short labels. */
        goalDomains: string[];
        /** Goals that name this lesson's skill, one of its standards, or its subject. */
        alignedGoals: number;
        alignedBy: Array<"skill" | "standard" | "domain">;
        /**
         * iep-goal-summary/1: the de-identified statement text of the goals
         * relevant to THIS lesson (at most three). Empty when no goal is
         * relevant, or every relevant statement was refused.
         */
        goalSummary: IepGoalSummary;
      }
    | { state: "none" | "not_read" | "unavailable" };
  /** sha256:<hex> over every field above. The only part that is stored or keyed. */
  fingerprint: string;
}

/**
 * Allow-list projection of governed goal links. Anything else on a row is
 * dropped. A reference is a plain code, or the canonical plane's object form
 * (`{ framework, code }` for a standard, `{ skillGraphId, skillId }` for a
 * skill), of which only the code or skill id is kept.
 */
export function projectGoalLinks(goals: readonly unknown[]): IepGoalLink[] {
  const refs = (value: unknown, key: "code" | "skillId"): string[] =>
    Array.isArray(value)
      ? value
          .map((v) => (typeof v === "string" ? v : v && typeof v === "object" && typeof (v as Record<string, unknown>)[key] === "string" ? ((v as Record<string, unknown>)[key] as string) : ""))
          .filter((v) => v.trim().length > 0)
          .map((v) => v.trim().slice(0, 80))
          .slice(0, 12)
      : [];
  return goals.slice(0, 40).flatMap((goal) => {
    if (!goal || typeof goal !== "object") return [];
    const g = goal as Record<string, unknown>;
    return [{ domain: typeof g.domain === "string" && g.domain.trim() ? g.domain.trim().slice(0, 60) : null, standardRefs: refs(g.standardRefs, "code"), skillRefs: refs(g.skillRefs, "skillId") }];
  });
}

type PlannableLookup = Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;

export interface LoadGovernedIepLinksDeps {
  /** Which store owns the tenant's plans; null when unreadable. */
  readPlane?: (db: unknown, tenantId: string) => Promise<"canonical" | "legacy" | null>;
  readCanonical?: (db: unknown, input: { tenantId: string; learnerId: string }) => Promise<GovernedIepSupports>;
  /** Legacy plane: the learner's ACTIVE goals, domain column only. */
  readLegacyDomains?: (db: unknown, learnerId: string) => Promise<Array<{ domain: string | null }>>;
}

/** One legacy goal as the generation read returns it: the statement is null unless it may be read. */
export interface LegacyGoalForGeneration {
  domain: string | null;
  statement: string | null;
}

export interface LoadGovernedIepGoalsDeps {
  readPlane?: (db: unknown, tenantId: string) => Promise<"canonical" | "legacy" | null>;
  /** Canonical plane: the goals of the version in force, with statements. */
  readCanonicalGoals?: (db: unknown, input: { tenantId: string; learnerId: string }) => Promise<LessonGenerationIepGoals>;
  /** Legacy plane: the learner's ACTIVE goals; a statement only for a goal of the newest finalised IEP. */
  readLegacyGoals?: (db: unknown, learnerId: string) => Promise<LegacyGoalForGeneration[]>;
}

async function tenantIepPlane(
  db: any,
  tenantId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<"canonical" | "legacy" | null> {
  // D-15: the same boolean spellings iep-svc accepts (true/1/yes/on).
  if (readBooleanFromSource(env, "AIVO_KILL_IEP_CANONICAL_CUTOVER", false)) {
    return "legacy";
  }
  try {
    const [row] = await db
      .select({ featureOverrides: districtSettings.featureOverrides })
      .from(districtSettings)
      .where(eq(districtSettings.tenantId, tenantId))
      .limit(1);
    const overrides = (row?.featureOverrides ?? {}) as Record<string, unknown>;
    if (typeof overrides.iepCanonicalCutover === "boolean") {
      return overrides.iepCanonicalCutover ? "canonical" : "legacy";
    }
    return readBooleanFromSource(env, "AIVO_FEATURE_IEP_CANONICAL_CUTOVER", false) ? "canonical" : "legacy";
  } catch {
    return null;
  }
}

async function legacyGoalDomains(db: any, learnerId: string): Promise<Array<{ domain: string | null }>> {
  // The domain column only. `goal_text`, `baseline` and `target_criteria`
  // are not selected.
  return db.select({ domain: iepGoals.domain }).from(iepGoals).where(and(eq(iepGoals.learnerId, learnerId), eq(iepGoals.status, "active")));
}

/**
 * The learner's IEP goal links, under the rule tutor-svc's teaching contract
 * already applies: only a learner with an APPROVED governing profile has an
 * IEP read for instruction, the tenant's plane decides the store, and on the
 * canonical plane only the version in force today counts. A failed read is
 * `unavailable`: the lesson is still generated from the profile, and the
 * context says the IEP was not seen.
 */
export async function loadGovernedIepLinks(
  db: unknown,
  args: { tenantId: string; learnerId: string; lookup: PlannableLookup },
  deps: LoadGovernedIepLinksDeps = {},
): Promise<GovernedIepLinks> {
  if (args.lookup.status !== "approved") return { state: "not_read" };
  try {
    const plane = await (deps.readPlane ?? tenantIepPlane)(db, args.tenantId);
    if (plane === null) return { state: "unavailable" };
    if (plane === "canonical") {
      const supports = await (deps.readCanonical ?? readEffectiveCanonicalIepSupports)(db, { tenantId: args.tenantId, learnerId: args.learnerId });
      return supports.source ? { state: "in_force", goals: projectGoalLinks(supports.goals) } : { state: "none" };
    }
    const rows = await (deps.readLegacyDomains ?? legacyGoalDomains)(db, args.learnerId);
    return rows.length > 0 ? { state: "in_force", goals: projectGoalLinks(rows) } : { state: "none" };
  } catch {
    return { state: "unavailable" };
  }
}

/**
 * Legacy plane (`iep_goals`), for generation. Every ACTIVE goal contributes
 * its domain, as before. A goal's TEXT is selected only when the goal
 * belongs to a FINALISED `iep_profiles` row, and of those only the newest
 * one: `iep_goals.status` defaults to `active` on a goal added to a draft
 * that nobody has finalised, and a goal linked to no profile cannot be shown
 * to belong to an agreed plan. `baseline`, `target_criteria` and
 * `current_progress` are not selected. The SQL returns NULL for the text of
 * every other goal, so it never reaches this process.
 */
async function legacyGoalsForGeneration(db: any, learnerId: string): Promise<LegacyGoalForGeneration[]> {
  const rows: Array<{ domain: string | null; statement: string | null; profileId: string | null; profileAt: Date | string | null }> = await db
    .select({
      domain: iepGoals.domain,
      statement: sql<string | null>`case when ${iepProfiles.lifecycleState} = 'finalised' then ${iepGoals.goalText} else null end`,
      profileId: sql<string | null>`case when ${iepProfiles.lifecycleState} = 'finalised' then ${iepProfiles.id}::text else null end`,
      profileAt: sql<Date | null>`case when ${iepProfiles.lifecycleState} = 'finalised' then ${iepProfiles.createdAt} else null end`,
    })
    .from(iepGoals)
    .leftJoin(iepProfiles, and(eq(iepProfiles.id, iepGoals.iepProfileId), eq(iepProfiles.learnerId, iepGoals.learnerId)))
    .where(and(eq(iepGoals.learnerId, learnerId), eq(iepGoals.status, "active")));
  let newest: { id: string; at: number } | null = null;
  for (const row of rows) {
    if (!row.profileId) continue;
    const at = row.profileAt ? new Date(row.profileAt).getTime() : 0;
    if (!newest || at > newest.at || (at === newest.at && row.profileId > newest.id)) newest = { id: row.profileId, at };
  }
  // The profile id decided which statements count and stops here.
  return rows.map((row) => ({ domain: row.domain, statement: newest && row.profileId === newest.id ? row.statement : null }));
}

/**
 * The learner's IEP goals FOR LESSON GENERATION: the links
 * `loadGovernedIepLinks` reads, plus each goal's statement, de-identified
 * here before it is returned. Same approval rule: only a learner with an
 * APPROVED governing profile has an IEP read at all, the tenant's plane
 * decides the store, on the canonical plane only the version in force today
 * counts, and on the legacy plane only the newest finalised IEP's active
 * goals carry text. A failed read is `unavailable`, never "no IEP".
 *
 * `learnerNames` is the learner's name as the learner record holds it, and
 * `learnerPiiDenylist` carries preferred names, nicknames, guardians, siblings,
 * school name, and id-linked identifiers. When `learnerNames` is empty,
 * id-linked identifiers and standard PII redaction still apply instead of
 * dropping every goal (WS4.3 / WS4.6).
 *
 * This is the one caller of
 * `readEffectiveCanonicalIepGoalStatementsForLessonGeneration`.
 */
export async function loadGovernedIepGoalsForGeneration(
  db: unknown,
  args: {
    tenantId: string;
    learnerId: string;
    lookup: PlannableLookup;
    learnerNames: readonly (string | null | undefined)[];
    learnerPiiDenylist?: LearnerPiiDenylist | null;
    injectionClassifier?: PromptInjectionClassifier;
  },
  deps: LoadGovernedIepGoalsDeps = {},
): Promise<GovernedIepLinks> {
  if (args.lookup.status !== "approved") return { state: "not_read" };
  const nameParts = learnerNameParts(args.learnerNames);
  const denylist: LearnerPiiDenylist = {
    ...(args.learnerPiiDenylist ?? {}),
    identifiers: [...(args.learnerPiiDenylist?.identifiers ?? []), args.learnerId],
  };
  const withStatement = async (links: IepGoalLink[], statements: readonly unknown[]): Promise<IepGoalForGeneration[]> => {
    if (args.injectionClassifier) {
      return Promise.all(
        links.map(async (link, index) => {
          const result = await deidentifyGoalStatementAsync(statements[index], nameParts, {
            denylist,
            classifier: args.injectionClassifier,
          });
          return { ...link, statement: result.ok ? result.statement : null };
        }),
      );
    }
    return links.map((link, index) => {
      const result = deidentifyGoalStatement(statements[index], nameParts, { denylist });
      return { ...link, statement: result.ok ? result.statement : null };
    });
  };
  try {
    const plane = await (deps.readPlane ?? tenantIepPlane)(db, args.tenantId);
    if (plane === null) return { state: "unavailable" };
    if (plane === "canonical") {
      const read = await (deps.readCanonicalGoals ?? readEffectiveCanonicalIepGoalStatementsForLessonGeneration)(db, { tenantId: args.tenantId, learnerId: args.learnerId });
      if (!read.inForce) return { state: "none" };
      const rows = read.goals.filter((g) => g && typeof g === "object").slice(0, 40);
      return { state: "in_force", goals: await withStatement(projectGoalLinks(rows), rows.map((g) => g.statement)) };
    }
    const rows = (await (deps.readLegacyGoals ?? legacyGoalsForGeneration)(db, args.learnerId)).filter((g) => g && typeof g === "object").slice(0, 40);
    return rows.length > 0 ? { state: "in_force", goals: await withStatement(projectGoalLinks(rows), rows.map((g) => g.statement)) } : { state: "none" };
  } catch {
    return { state: "unavailable" };
  }
}

function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values.map((v) => String(v).trim()).filter(Boolean))].sort();
}

function domainLabel(domain: string): string {
  return domain.toLowerCase().replace(/[^a-z0-9 &/-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

export interface BuildGenerationLearnerContextInput {
  lookup: PlannableLookup;
  accessPlan: AccessPlan;
  functioningLevel: string;
  /** Brain ∪ required accommodation tokens (`governedPlanningInputs().plannerInputs.activeAccommodations`). */
  activeAccommodations: readonly string[];
  interestTheme: string | null;
  iep: GovernedIepLinks;
  /** The lesson the context is for: decides which goals are aligned. */
  lesson: { subject: string; skillCode: string; standardCodes: readonly string[] };
}

export function buildGenerationLearnerContext(input: BuildGenerationLearnerContextInput): GenerationLearnerContext {
  const { accessPlan: plan, lookup } = input;
  const required = lookup.status === "approved" ? sortedUnique(lookup.requiredAccommodations) : [];
  const requiredByIep = lookup.status === "approved" ? sortedUnique(lookup.requiredAccommodationSources.filter((s) => s.authority === "iep").map((s) => s.accommodation)) : [];

  let iep: GenerationLearnerContext["iep"];
  if (input.iep.state === "in_force") {
    const subjectKey = canonicalSubjectKey(input.lesson.subject);
    const standards = new Set(input.lesson.standardCodes.map((c) => c.trim().toLowerCase()).filter(Boolean));
    const skill = input.lesson.skillCode.trim().toLowerCase();
    const alignedBy = new Set<"skill" | "standard" | "domain">();
    let alignedGoals = 0;
    for (const goal of input.iep.goals) {
      const bySkill = goal.skillRefs.some((ref) => ref.toLowerCase() === skill);
      const byStandard = goal.standardRefs.some((ref) => standards.has(ref.toLowerCase()) || ref.toLowerCase() === skill);
      const byDomain = goal.domain !== null && subjectKey !== null && canonicalSubjectKey(goal.domain) === subjectKey;
      if (bySkill) alignedBy.add("skill");
      if (byStandard) alignedBy.add("standard");
      if (byDomain) alignedBy.add("domain");
      if (bySkill || byStandard || byDomain) alignedGoals += 1;
    }
    iep = {
      state: "in_force",
      goalDomains: sortedUnique(input.iep.goals.flatMap((g) => (g.domain ? [domainLabel(g.domain)] : []))).slice(0, 8),
      alignedGoals,
      alignedBy: [...alignedBy].sort(),
      goalSummary: selectIepGoalSummary(input.iep.goals, input.lesson),
    };
  } else {
    iep = { state: input.iep.state };
  }

  const body: Omit<GenerationLearnerContext, "fingerprint"> = {
    version: GENERATION_LEARNER_CONTEXT_VERSION,
    profileStatus: lookup.status,
    functioningLevel: input.functioningLevel,
    response: { mode: plan.responseMode },
    reading: { readingDemand: plan.readingDemand, languageComplexity: plan.languageComplexity },
    supports: {
      hintPolicy: plan.hintPolicy,
      stepSize: plan.stepSize,
      examplesRequired: plan.examplesRequired,
      scaffoldLevel: plan.scaffoldLevel,
      audioSupport: plan.audioSupport,
      visualSupport: plan.visualSupport,
      choiceCount: plan.choiceCount,
    },
    accommodations: { required, requiredByIep, active: sortedUnique([...input.activeAccommodations, ...required]) },
    interestTheme: input.interestTheme?.trim().toLowerCase().slice(0, 40) || null,
    iep,
  };
  return { ...body, fingerprint: `sha256:${sha256Hex(stableStringify(body))}` };
}

const RESPONSE_MODE: Readonly<Record<AccessPlan["responseMode"], LearnerWorkResponseMode>> = {
  typing: "type",
  speech: "voice",
  touch: "tap",
  switch: "switch",
  eye_gaze: "look",
  aac: "aac",
  partner_assisted: "partner",
};

/** The access facts the plan reads: from the instruction contract when the cell has one, else from the context. */
export interface PlanAccessFacts {
  responseMode: AccessPlan["responseMode"] | null;
  readingDemand: string | null;
  hintPolicy: AccessPlan["hintPolicy"] | null;
}

/**
 * What the learner's profile selects in the activity plan: the response
 * method the work contract leads with, whether a second text to read is
 * avoided, how full the support ladder is, and the scenario theme.
 *
 * Response method, reading load and hint policy are read from `access` (the
 * instruction contract's access slice when the cell has one, so a cell
 * plans the same with or without a learner context for the facts the
 * contract already binds). The context adds what the contract does not
 * carry: the scenario theme, and an IEP goal that names this lesson's
 * skill, standard or subject, which asks for the fuller ladder. That is
 * more support on the same task, never an easier task.
 */
export function activityProfileFor(input: { access: PlanAccessFacts | null; context: GenerationLearnerContext | null; gradeTarget: string }): ActivityProfileInput | null {
  const { context } = input;
  const access: PlanAccessFacts | null =
    input.access ?? (context ? { responseMode: context.response.mode, readingDemand: context.reading.readingDemand, hintPolicy: context.supports.hintPolicy } : null);
  if (!access && !context) return null;
  const target = activityGradeNumber(input.gradeTarget);
  const reading = activityGradeNumber(access?.readingDemand ?? null);
  const alignedIepGoal = context?.iep.state === "in_force" && context.iep.alignedGoals > 0;
  return {
    responseMode: access?.responseMode ? (RESPONSE_MODE[access.responseMode] ?? null) : null,
    reducedReadingLoad: target != null && reading != null && reading <= target - 2,
    fullSupportLadder: access?.hintPolicy === "immediate" || alignedIepGoal,
    interestTheme: context?.interestTheme ?? null,
  };
}

/**
 * The context's share of the cache key: a digest, or null.
 *
 * A cell with an instruction contract is already keyed by the contract's
 * access fingerprint (response mode, reading demand, choice count, step
 * size, hint policy, required accommodations). For such a cell the context
 * contributes only what the contract does not bind: an IEP in force (or an
 * IEP that could not be read), a scenario theme, and active accommodations
 * beyond the required ones. A learner with none of those adds nothing, and
 * shares the cell of every learner with the same contract-bound access.
 * A cell without a contract is keyed by the whole context.
 */
export function learnerContextKeyPart(context: GenerationLearnerContext | null | undefined, contractBound: boolean): string | null {
  if (!context) return null;
  if (!contractBound) return context.fingerprint;
  const required = new Set(context.accommodations.required);
  const beyondRequired = context.accommodations.active.filter((token) => !required.has(token));
  const iep = context.iep.state === "in_force" || context.iep.state === "unavailable" ? context.iep : null;
  if (beyondRequired.length === 0 && !context.interestTheme && !iep) return null;
  return `sha256:${sha256Hex(stableStringify({ version: context.version, beyondRequired, interestTheme: context.interestTheme, iep }))}`;
}

export type IepContextServability =
  | { ok: true; state: "in_force" | "none" | "not_read"; iepDigest: string | null }
  | {
      ok: false;
      code: "lesson_generation_unavailable";
      reason: "iep_temporarily_unavailable" | "learner_context_missing";
      /**
       * Callers may only fall back to a pre-generated reserve row that carries
       * a known-good IEP digest; otherwise they MUST refuse generation.
       */
      allowReserveWithKnownGoodDigest: boolean;
    };

/**
 * WS4.2 fail-closed gate for both Studio and lesson-shell callers:
 * refuses generation when learnerContext is missing or `iep.state === "unavailable"`.
 * Callers may only fall back to a reserve row whose digest matches a known-good
 * IEP snapshot, else they must return `lesson_generation_unavailable`.
 */
export function assertIepContextServable(
  learnerContext: GenerationLearnerContext | null | undefined,
): IepContextServability {
  if (!learnerContext) {
    return {
      ok: false,
      code: "lesson_generation_unavailable",
      reason: "learner_context_missing",
      allowReserveWithKnownGoodDigest: true,
    };
  }
  if (learnerContext.iep.state === "unavailable") {
    return {
      ok: false,
      code: "lesson_generation_unavailable",
      reason: "iep_temporarily_unavailable",
      allowReserveWithKnownGoodDigest: true,
    };
  }
  return {
    ok: true,
    state: learnerContext.iep.state,
    iepDigest: learnerContext.iep.state === "in_force" ? learnerContext.fingerprint : null,
  };
}

/**
 * Checks whether a reserve row may be served during a transient IEP read outage:
 * only rows built with a non-empty digest matching the learner's known-good IEP
 * context digest (and never a row built while IEP was unavailable) are eligible.
 */
export function isReserveRowEligibleForUnavailableIep(
  row: { learnerContextFingerprint?: string | null; iepState?: string | null } | null | undefined,
  knownGoodIepDigest: string | null | undefined,
): boolean {
  if (!row || !knownGoodIepDigest || !knownGoodIepDigest.startsWith("sha256:")) return false;
  if (row.iepState === "unavailable") return false;
  return row.learnerContextFingerprint === knownGoodIepDigest;
}

export interface LearnerContextResolverInput {
  tenantId: string;
  learnerId: string;
  subject: string;
  lookup: PlannableLookup;
  accessPlan: AccessPlan;
  functioningLevel: string;
  activeAccommodations: readonly string[];
  /** The governed interest decision (tutor-svc's constraint engine); null when no theme may be used. */
  resolveInterestTheme: () => Promise<string | null>;
  /**
   * The learner's name from the learner record (`learners.name`), used ONLY
   * to remove it from goal statements.
   */
  learnerNames: readonly (string | null | undefined)[];
  /** WS4.6 expanded per-learner PII denylist (preferred name, nicknames, guardians, siblings, school). */
  learnerPiiDenylist?: LearnerPiiDenylist | null;
  /** WS4.5 optional pluggable prompt-injection classifier hook. */
  injectionClassifier?: PromptInjectionClassifier;
  iepDeps?: LoadGovernedIepGoalsDeps;
}

function denylistStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
}

/**
 * BE-12: Build a merged per-learner PII denylist from a learner record
 * (`learners` row) so normal lesson preparation and Studio apply the exact
 * same governed identity filter before goal text or themes leave learning-svc.
 */
export function buildLearnerPiiDenylistFromRecord(input: {
  learnerId: string;
  learnerRow?: Record<string, unknown> | null;
  override?: LearnerPiiDenylist | null;
}): LearnerPiiDenylist {
  const supportPrefs = (input.learnerRow?.supportPreferences ?? {}) as Record<string, unknown>;
  const externalSchool = (input.learnerRow?.externalSchool ?? null) as Record<string, unknown> | null;
  const legalName =
    input.override?.legalName ??
    (typeof input.learnerRow?.name === "string" ? input.learnerRow.name : null);
  const preferredName =
    input.override?.preferredName ??
    (typeof supportPrefs.preferredName === "string" ? supportPrefs.preferredName : null);
  const nicknames = [
    ...denylistStringList(supportPrefs.nicknames),
    ...(input.override?.nicknames ?? []),
  ];
  const guardianNames = [
    ...denylistStringList(supportPrefs.guardianNames),
    ...(input.override?.guardianNames ?? []),
  ];
  const siblingNames = [
    ...denylistStringList(supportPrefs.siblingNames),
    ...(input.override?.siblingNames ?? []),
  ];
  const schoolName =
    input.override?.schoolName ??
    (typeof externalSchool?.name === "string" ? externalSchool.name : null) ??
    (typeof supportPrefs.schoolName === "string" ? supportPrefs.schoolName : null) ??
    (typeof input.learnerRow?.districtName === "string" ? input.learnerRow.districtName : null);
  const districtIdentifiers =
    typeof input.learnerRow?.districtName === "string" && input.learnerRow.districtName.trim()
      ? [input.learnerRow.districtName.trim()]
      : [];
  const identifiers = [
    input.learnerId,
    ...districtIdentifiers,
    ...denylistStringList(supportPrefs.identifiers),
    ...(input.override?.identifiers ?? []),
  ];
  return { legalName, preferredName, nicknames, guardianNames, siblingNames, schoolName, identifiers };
}

/**
 * One resolver per prepare: the IEP goals and the interest decision are
 * read once, and a context is built for each lesson the prepare may
 * generate (the aligned goals, and so the goal summary, depend on the
 * lesson's skill).
 */
export function createLearnerContextResolver(db: unknown, input: LearnerContextResolverInput): (lesson: { skillCode: string; standardCodes: readonly string[] }) => Promise<GenerationLearnerContext> {
  const firstLegalName = input.learnerNames.find((n): n is string => typeof n === "string" && n.trim().length > 0) ?? null;
  const effectiveDenylist: LearnerPiiDenylist = {
    ...(input.learnerPiiDenylist ?? {}),
    legalName: input.learnerPiiDenylist?.legalName ?? firstLegalName,
    identifiers: [...(input.learnerPiiDenylist?.identifiers ?? []), input.learnerId],
  };
  let loaded: Promise<{ iep: GovernedIepLinks; interestTheme: string | null }> | null = null;
  const load = () =>
    (loaded ??= Promise.all([
      loadGovernedIepGoalsForGeneration(
        db,
        {
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          lookup: input.lookup,
          learnerNames: input.learnerNames,
          learnerPiiDenylist: effectiveDenylist,
          ...(input.injectionClassifier ? { injectionClassifier: input.injectionClassifier } : {}),
        },
        input.iepDeps,
      ),
      input.resolveInterestTheme().catch(() => null),
    ]).then(([iep, rawTheme]) => {
      const redactedTheme = rawTheme
        ? redactTextWithLearnerDenylist(rawTheme, effectiveDenylist)
        : rawTheme;
      const interestTheme =
        redactedTheme && !/\[(redacted)\]|\b(the learner|a family member|the school)\b/i.test(redactedTheme)
          ? redactedTheme
          : null;
      return { iep, interestTheme };
    }));
  return async (lesson) => {
    const { iep, interestTheme } = await load();
    return buildGenerationLearnerContext({
      lookup: input.lookup,
      accessPlan: input.accessPlan,
      functioningLevel: input.functioningLevel,
      activeAccommodations: input.activeAccommodations,
      interestTheme,
      iep,
      lesson: { subject: input.subject, skillCode: lesson.skillCode, standardCodes: lesson.standardCodes },
    });
  };
}

/**
 * S13: the learner's functioning level as a studio support line (the vendored
 * model kit's context has no field for it). STANDARD or unknown adds nothing.
 */
export function functioningLevelSupports(level: string | undefined): string[] {
  if (!level || level === "STANDARD") return [];
  return [`Learner functioning level: ${level}. Design every step for how this learner responds.`];
}
