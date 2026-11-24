/**
 * generation-learner-context/1: what a generated lesson is told about the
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
 *     constraint engine (stored opt-out, avoid signals, quiet), and the
 *     purpose-limited IEP projection `readEffectiveCanonicalIepSupports`.
 *     No store is read here that those paths do not already read;
 *   - MINIMAL. An IEP reaches generation as LINKS: that a plan is in force,
 *     the goal domains, and how many goals name this lesson's skill, its
 *     standards or its subject. Goal statements, present levels, baselines,
 *     target criteria and notes are not selected by the readers this module
 *     uses and are not on any type it builds. `projectGoalLinks` copies an
 *     allow-list of fields, so a reader that grew a text field would still
 *     not pass it on;
 *   - DE-IDENTIFIED. No learner id, tenant id, profile revision id, goal id
 *     or IEP version id. Two learners whose contexts are equal are, for the
 *     words of a lesson, the same request;
 *   - NEVER LOGGED. Nothing here is written to a log, a metric label or a
 *     serve receipt. The cache key and the stored generation inputs carry
 *     `fingerprint` only (a sha256 over the context).
 *
 * What it changes is supports and context: the response method, the reading
 * load, the support ladder, the accessible equivalent and a scenario theme.
 * It never changes the objective. The curriculum objective at the subject's
 * grade target stays what is taught and what is assessed; an IEP goal does
 * not replace it and does not lower the construct.
 */
import { and, eq } from "drizzle-orm";
import { districtSettings, iepGoals, readEffectiveCanonicalIepSupports, type GovernedIepSupports, type GoverningProfileLookup } from "@aivo/db";
import { sha256Hex, stableStringify } from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey } from "@aivo/scoring";
import type { AccessPlan } from "@aivo/pedagogy";
import { activityGradeNumber, type ActivityProfileInput, type LearnerWorkResponseMode } from "@aivo/lesson-shell";

export const GENERATION_LEARNER_CONTEXT_VERSION = "generation-learner-context/1" as const;

/** One IEP goal as generation may see it: where it sits, never what it says. */
export interface IepGoalLink {
  domain: string | null;
  standardRefs: string[];
  skillRefs: string[];
}

/** What the governed IEP read established for this learner. */
export type GovernedIepLinks =
  /** A plan is in force; its goal links. */
  | { state: "in_force"; goals: IepGoalLink[] }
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
      }
    | { state: "none" | "not_read" | "unavailable" };
  /** sha256:<hex> over every field above. The only part that is stored or keyed. */
  fingerprint: string;
}

/** Allow-list projection of governed goal links. Anything else on a row is dropped. */
export function projectGoalLinks(goals: readonly unknown[]): IepGoalLink[] {
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0).map((v) => v.trim().slice(0, 80)).slice(0, 12) : [];
  return goals.slice(0, 40).flatMap((goal) => {
    if (!goal || typeof goal !== "object") return [];
    const g = goal as Record<string, unknown>;
    return [{ domain: typeof g.domain === "string" && g.domain.trim() ? g.domain.trim().slice(0, 60) : null, standardRefs: strings(g.standardRefs), skillRefs: strings(g.skillRefs) }];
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

async function tenantIepPlane(db: any, tenantId: string): Promise<"canonical" | "legacy" | null> {
  try {
    const [row] = await db.select({ featureOverrides: districtSettings.featureOverrides }).from(districtSettings).where(eq(districtSettings.tenantId, tenantId)).limit(1);
    return ((row?.featureOverrides ?? {}) as Record<string, unknown>).iepCanonicalCutover === true ? "canonical" : "legacy";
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
  iepDeps?: LoadGovernedIepLinksDeps;
}

/**
 * One resolver per prepare: the IEP links and the interest decision are
 * read once, and a context is built for each lesson the prepare may
 * generate (the aligned goals depend on the lesson's skill).
 */
export function createLearnerContextResolver(db: unknown, input: LearnerContextResolverInput): (lesson: { skillCode: string; standardCodes: readonly string[] }) => Promise<GenerationLearnerContext> {
  let loaded: Promise<{ iep: GovernedIepLinks; interestTheme: string | null }> | null = null;
  const load = () =>
    (loaded ??= Promise.all([
      loadGovernedIepLinks(db, { tenantId: input.tenantId, learnerId: input.learnerId, lookup: input.lookup }, input.iepDeps),
      input.resolveInterestTheme().catch(() => null),
    ]).then(([iep, interestTheme]) => ({ iep, interestTheme })));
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
