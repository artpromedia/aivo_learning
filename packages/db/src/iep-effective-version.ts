/**
 * The ONE answer to "which IEP version governs this learner today?"
 *
 * Before this module every reader picked its own plan: the family overview
 * took the newest plan that had an active pointer, the parent-package export
 * took the newest plan created (so a second draft plan head produced a
 * download with no goals or supports), staff readiness took the newest plan
 * created, and Discovery read finalised legacy `iep_profiles` rows without
 * consulting the canonical plane at all. They could disagree about the same
 * learner at the same moment.
 *
 * `selectEffectiveIepVersion` is pure (exported for tests) and decides from
 * plan heads and version rows only:
 *
 *   · Tenant + learner scoped by the loader; nothing here widens scope.
 *   · A plan head is the version its plan's `active_version_id` points at,
 *     unless that version is voided, superseded or historical; or, on a plan
 *     whose pointer is empty, a version in state `active` (the
 *     `pointer_mismatch` class `iep-svc` plan-head audit repairs). The plan
 *     must not be `archived` or `superseded`. This is the same rule
 *     `readActiveCanonicalIepVoiceAuthority` applies, so records written by
 *     older activation paths keep resolving.
 *   · A head whose `effective_start` is after `asOf` is SCHEDULED, not in
 *     force. Activation supersedes the prior version immediately, so during
 *     that window the version in force is the most recent previously-active
 *     version whose effective window covers `asOf`. When there is none (an
 *     initial IEP with a future start), nothing is in force yet.
 *   · A head whose `effective_end` is before `asOf` is reported as LAPSED:
 *     still the most recent plan the family and school agreed, surfaced with
 *     that status rather than hidden or presented as current.
 *   · Several heads at once (two plan heads both activated) resolve to the
 *     most recently activated; `concurrentHeads` reports the count so staff
 *     tooling can reconcile instead of the reader silently unioning them.
 *   · Draft plan heads never govern. `newestPlan` is returned separately for
 *     callers that need plan-level context (meetings, consents) when nothing
 *     is in force.
 *
 * Canonical writes remain exclusively inside `services/iep-svc`; this module
 * only reads.
 */
import { and, eq, inArray } from "drizzle-orm";
import { spedAccommodations, spedGoals, spedIepPlans, spedIepVersions } from "./schema/index.js";

export interface EffectivePlanInput {
  id: string;
  lifecycleState: string;
  activeVersionId: string | null;
  createdAt: Date;
}

export interface EffectiveVersionInput {
  id: string;
  planId: string;
  versionNumber: number;
  state: string;
  contentHash: string;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  activatedAt: Date | null;
  supersededAt: Date | null;
}

export type EffectiveIepStatus =
  /** A version is in force on `asOf`. */
  | "in_force"
  /** The newest agreed version's effective end has passed and nothing replaced it. */
  | "lapsed"
  /** A version is activated but not yet effective, and no earlier version covers `asOf`. */
  | "scheduled_only"
  /** Plans exist, none has ever been activated (drafts, evaluation, archived). */
  | "none_in_force"
  /** The learner has no plan in this tenant. */
  | "no_plan";

export interface EffectiveIepSelection<P extends EffectivePlanInput = EffectivePlanInput, V extends EffectiveVersionInput = EffectiveVersionInput> {
  status: EffectiveIepStatus;
  /** The plan that owns `version` (null when nothing is in force or lapsed). */
  plan: P | null;
  /** The version in force on `asOf` (or the lapsed one, when status is "lapsed"). */
  version: V | null;
  /** An activated version that becomes effective after `asOf`, if any. */
  scheduled: { plan: P; version: V } | null;
  /** Newest plan of any state, for plan-level context when nothing is in force. */
  newestPlan: P | null;
  /** How many plan heads exist at once; >1 needs staff reconciliation. */
  concurrentHeads: number;
  /** The calendar date (UTC, YYYY-MM-DD) the selection was made for. */
  asOf: string;
}

const NON_GOVERNING_PLAN_STATES = new Set(["archived", "superseded"]);
const NON_GOVERNING_VERSION_STATES = new Set(["voided", "superseded", "historical"]);

function isPlanHead(v: EffectiveVersionInput, p: EffectivePlanInput | undefined): boolean {
  if (!p || NON_GOVERNING_PLAN_STATES.has(p.lifecycleState)) return false;
  if (p.activeVersionId === v.id) return !NON_GOVERNING_VERSION_STATES.has(v.state);
  return p.activeVersionId == null && v.state === "active";
}

export function isoDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function covers(v: EffectiveVersionInput, day: string): boolean {
  return (v.effectiveStart == null || v.effectiveStart <= day) && (v.effectiveEnd == null || v.effectiveEnd >= day);
}

function activatedMs(v: EffectiveVersionInput): number {
  return v.activatedAt ? v.activatedAt.getTime() : 0;
}

function newestActivatedFirst(a: EffectiveVersionInput, b: EffectiveVersionInput): number {
  return activatedMs(b) - activatedMs(a) || b.versionNumber - a.versionNumber;
}

export function selectEffectiveIepVersion<P extends EffectivePlanInput, V extends EffectiveVersionInput>(
  plans: readonly P[],
  versions: readonly V[],
  asOf: Date,
): EffectiveIepSelection<P, V> {
  const day = isoDateKey(asOf);
  const newestPlan = [...plans].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
  const base = { scheduled: null, newestPlan, asOf: day };
  if (plans.length === 0) return { ...base, status: "no_plan", plan: null, version: null, concurrentHeads: 0 };

  const planById = new Map(plans.map((p) => [p.id, p]));
  const heads = versions
    .filter((v) => isPlanHead(v, planById.get(v.planId)))
    .sort(newestActivatedFirst);

  const pick = (v: V | undefined) => (v ? { plan: planById.get(v.planId)!, version: v } : null);

  // A head already effective (and not ended) governs.
  const currentHead = heads.find((v) => covers(v, day));
  // The newest head that has not started yet is the scheduled replacement.
  const scheduledHead = heads.find((v) => v.effectiveStart != null && v.effectiveStart > day);
  const scheduled = scheduledHead && (!currentHead || activatedMs(scheduledHead) > activatedMs(currentHead)) ? pick(scheduledHead) : null;

  if (currentHead) {
    return { ...base, status: "in_force", ...pick(currentHead)!, scheduled, concurrentHeads: heads.length };
  }

  if (scheduledHead) {
    // Activation superseded the prior version at once; it stays in force
    // until the replacement's start date. Archived plans never govern.
    const prior = versions
      .filter((v) => {
        const p = planById.get(v.planId);
        return (
          !!p &&
          p.lifecycleState !== "archived" &&
          v.id !== scheduledHead.id &&
          v.state === "superseded" &&
          v.activatedAt != null &&
          activatedMs(v) < activatedMs(scheduledHead) &&
          covers(v, day)
        );
      })
      .sort(newestActivatedFirst)[0];
    if (prior) {
      return { ...base, status: "in_force", ...pick(prior)!, scheduled: pick(scheduledHead), concurrentHeads: heads.length };
    }
    return { ...base, status: "scheduled_only", plan: null, version: null, scheduled: pick(scheduledHead), concurrentHeads: heads.length };
  }

  const lapsed = heads[0];
  if (lapsed) return { ...base, status: "lapsed", ...pick(lapsed)!, concurrentHeads: heads.length };
  return { ...base, status: "none_in_force", plan: null, version: null, concurrentHeads: 0 };
}

/**
 * Load and select for one learner, tenant-scoped. Voided and historical
 * versions are never read; drafts are read only so a legacy pointer that
 * names one still resolves.
 */
export async function loadEffectiveIepVersion(
  db: unknown,
  input: { tenantId: string; learnerId: string; asOf?: Date },
): Promise<EffectiveIepSelection<typeof spedIepPlans.$inferSelect, typeof spedIepVersions.$inferSelect>> {
  const d = db as any;
  const [plans, versions] = await Promise.all([
    d
      .select()
      .from(spedIepPlans)
      .where(and(eq(spedIepPlans.tenantId, input.tenantId), eq(spedIepPlans.learnerId, input.learnerId))),
    d
      .select()
      .from(spedIepVersions)
      .where(
        and(
          eq(spedIepVersions.tenantId, input.tenantId),
          eq(spedIepVersions.learnerId, input.learnerId),
          inArray(spedIepVersions.state, ["active", "superseded", "draft"]),
        ),
      ),
  ]);
  return selectEffectiveIepVersion(plans, versions, input.asOf ?? new Date());
}

/** A goal link carried into Discovery / instruction: no statement text, no notes. */
export interface GovernedIepGoalLink {
  goalId: string;
  domain: string | null;
  standardRefs: unknown;
  skillRefs: unknown;
  /** The goal this one continues across an amendment (version-copy lineage), if any. */
  continuesGoalId: string | null;
}

export interface GovernedIepAccommodation {
  id: string;
  name: string;
  description: string;
  settings: unknown;
}

/** Provenance every downstream consumer records so it can prove which school version it used. */
export interface GovernedIepSourceVersion {
  planId: string;
  versionId: string;
  versionNumber: number;
  contentHash: string;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  activatedAt: string | null;
  status: EffectiveIepStatus;
  asOf: string;
}

export interface GovernedIepSupports {
  /** Null when nothing is in force; consumers then apply no canonical support. */
  source: GovernedIepSourceVersion | null;
  /** A replacement already activated for a later date, so callers can schedule a refresh. */
  scheduledVersionId: string | null;
  scheduledEffectiveStart: string | null;
  accommodations: GovernedIepAccommodation[];
  goals: GovernedIepGoalLink[];
}

const VERSION_COPY_SOURCE = "iep_version_copy";

/**
 * Purpose-limited projection of the version in force for access and
 * instruction: accommodations (needed to derive presentation supports) and
 * goal LINKS (ids, domain, standard/skill refs, lineage). Goal statements,
 * present levels, notes and eligibility never leave this function.
 *
 * This is the projection every consumer uses (Discovery, the tutor's
 * teaching contract, the assessment evidence bundle, the family and staff
 * readers). It does not select `statement`, and that must stay so: the one
 * caller allowed to read goal statements is lesson generation, through
 * `readEffectiveCanonicalIepGoalStatementsForLessonGeneration` below, which
 * is a separate function with its own, narrower return type.
 */
export async function readEffectiveCanonicalIepSupports(
  db: unknown,
  input: { tenantId: string; learnerId: string; asOf?: Date },
): Promise<GovernedIepSupports> {
  const d = db as any;
  const selection = await loadEffectiveIepVersion(db, input);
  const scheduledVersionId = selection.scheduled?.version.id ?? null;
  const scheduledEffectiveStart = selection.scheduled?.version.effectiveStart ?? null;
  // A lapsed plan is shown to people with its status; it does not silently
  // keep driving automated presentation.
  if (selection.status !== "in_force" || !selection.version || !selection.plan) {
    return { source: null, scheduledVersionId, scheduledEffectiveStart, accommodations: [], goals: [] };
  }
  const v = selection.version;
  const [accomRows, goalRows] = await Promise.all([
    d
      .select({
        id: spedAccommodations.id,
        name: spedAccommodations.name,
        description: spedAccommodations.description,
        settings: spedAccommodations.settings,
      })
      .from(spedAccommodations)
      .where(and(eq(spedAccommodations.tenantId, input.tenantId), eq(spedAccommodations.versionId, v.id))),
    d
      .select({
        id: spedGoals.id,
        domain: spedGoals.domain,
        standardRefs: spedGoals.standardRefs,
        skillRefs: spedGoals.skillRefs,
        sourceSystem: spedGoals.sourceSystem,
        sourceId: spedGoals.sourceId,
      })
      .from(spedGoals)
      .where(and(eq(spedGoals.tenantId, input.tenantId), eq(spedGoals.versionId, v.id))),
  ]);
  return {
    source: {
      planId: selection.plan.id,
      versionId: v.id,
      versionNumber: v.versionNumber,
      contentHash: v.contentHash,
      effectiveStart: v.effectiveStart ?? null,
      effectiveEnd: v.effectiveEnd ?? null,
      activatedAt: v.activatedAt ? new Date(v.activatedAt).toISOString() : null,
      status: selection.status,
      asOf: selection.asOf,
    },
    scheduledVersionId,
    scheduledEffectiveStart,
    accommodations: accomRows.map((r: any) => ({
      id: String(r.id),
      name: String(r.name ?? ""),
      description: String(r.description ?? ""),
      settings: r.settings ?? null,
    })),
    goals: goalRows.map((g: any) => ({
      goalId: String(g.id),
      domain: g.domain ? String(g.domain) : null,
      standardRefs: g.standardRefs ?? [],
      skillRefs: g.skillRefs ?? [],
      continuesGoalId: g.sourceSystem === VERSION_COPY_SOURCE && g.sourceId ? String(g.sourceId) : null,
    })),
  };
}

/** One goal of the version in force as LESSON GENERATION may read it. No id of any kind. */
export interface LessonGenerationIepGoal {
  domain: string | null;
  standardRefs: unknown;
  skillRefs: unknown;
  /** The goal statement, verbatim. The caller de-identifies it before it leaves its service. */
  statement: string;
}

export interface LessonGenerationIepGoals {
  /** True when a version is in force on `asOf`. False means no goal was read. */
  inForce: boolean;
  goals: LessonGenerationIepGoal[];
}

/**
 * The ONLY reader of canonical IEP goal STATEMENTS outside `services/iep-svc`
 * and the family/staff record views, and it has exactly one permitted
 * caller: learning-svc's lesson-generation context
 * (`services/learning-svc/src/services/generation-learner-context.ts`).
 *
 * Why it exists (product-owner decision, order CR-E): a generated lesson is
 * written "according to the learner's learning profile and IEP goals", and
 * the goal statement may be sent to the lesson generator as a minimal
 * instructional summary. Nothing else was approved, so this function reads
 * nothing else:
 *
 *   - only the version IN FORCE on `asOf` (`loadEffectiveIepVersion`, the
 *     same selection `readEffectiveCanonicalIepSupports` uses). A lapsed,
 *     scheduled-only, draft, voided or archived version yields no goal;
 *   - of each goal, the statement, its domain and its standard/skill links.
 *     `baseline_statement`, `target_statement`, `evidence`, the measurement
 *     plan, objectives, services, accommodations, present levels, notes,
 *     eligibility, effective dates and EVERY identifier (goal, version, plan,
 *     learner, tenant) are not selected and are not on the return type.
 *
 * The caller owns the rest of the rule: it calls this only for a learner
 * whose governing profile is approved, selects the goals relevant to one
 * lesson, de-identifies and bounds each statement before it leaves the
 * service, and stores only a digest. Do not add a second caller: the
 * homework path, the tutor's teaching contract and every other consumer keep
 * `readEffectiveCanonicalIepSupports`, which carries no statement.
 */
export async function readEffectiveCanonicalIepGoalStatementsForLessonGeneration(
  db: unknown,
  input: { tenantId: string; learnerId: string; asOf?: Date },
): Promise<LessonGenerationIepGoals> {
  const d = db as any;
  const selection = await loadEffectiveIepVersion(db, input);
  if (selection.status !== "in_force" || !selection.version || !selection.plan) {
    return { inForce: false, goals: [] };
  }
  const goalRows = await d
    .select({
      statement: spedGoals.statement,
      domain: spedGoals.domain,
      standardRefs: spedGoals.standardRefs,
      skillRefs: spedGoals.skillRefs,
    })
    .from(spedGoals)
    .where(and(eq(spedGoals.tenantId, input.tenantId), eq(spedGoals.versionId, selection.version.id)));
  return {
    inForce: true,
    goals: goalRows.map((g: any) => ({
      domain: g.domain ? String(g.domain) : null,
      standardRefs: g.standardRefs ?? [],
      skillRefs: g.skillRefs ?? [],
      statement: typeof g.statement === "string" ? g.statement : "",
    })),
  };
}
