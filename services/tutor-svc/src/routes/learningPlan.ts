/**
 * Learning-plan routes (14-Tutor Agentic Completeness, Prompt 0A §§A/C/6).
 *
 * The pre-session planner, the server-authoritative replan, and the
 * post-session outcome updater for agent sessions:
 *
 *   POST /api/tutor/agent/session/:sessionId/plan     — compose + persist v1
 *   GET  /api/tutor/agent/session/:sessionId/plan     — read latest version
 *   POST /api/tutor/agent/session/:sessionId/replan   — revise (new version)
 *   POST /api/tutor/agent/session/:sessionId/outcome  — outcome record
 *
 * Layering: these routes NEVER call a model. Plans come from the
 * deterministic planner over reviewed packs and signed graphs; revisions
 * come from the replan composer over the pedagogy taxonomy; outcome
 * records aggregate deterministic scorer results. The turn agent stays
 * bounded inside the plan through the existing orchestrator guard chain.
 *
 * Visibility: adults and service callers read the full document
 * (provenance included); learners read the learner-safe projection —
 * stages, goal, and the clinical-language-free "Why this?".
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import {
  tutorLearningPlans,
  tutorOutcomeReceiptClaims,
  tutorOutcomeRecords,
  tutorSessions,
} from "@aivo/db";
import { getSeededPack, getSupersededSeededPack, type ContentPack } from "@aivo/content-pack";
import { gradeBandGroupOf, normalizeExtendedGradeBand } from "@aivo/scoring";
import { normalizeGradeBand } from "../lib/learnerContext.js";
import { collectPlanPrekProbeObservations, enqueuePlanPrekProbeObservations, planPrekProbes } from "../lib/prek-probe-observations.js";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import {
  type TutorLearningPlanV2,
  type TutorOutcomeRecordV1,
  type TutorPlanContentPackRef,
  type TutorPlanRevision,
  type TutorReplanRequest,
  TUTOR_PLAN_REVISION_REASONS,
} from "@aivo/aivo-intelligence-contracts";
import { getTutorDefinition } from "../modes/registry.js";
import { getTutorAgentProfile } from "../agent/profiles.js";
import { getPedagogyPack } from "../agent/pedagogy/registry.js";
import { getStarterContentPack } from "../content-packs/index.js";
import { isPreKBand } from "../content-packs/band-preference.js";
import {
  draftTutorContentDecision,
  resolvePinnedDraftSupplement,
  withDraftSupplements,
  type DraftSupplementProvenance,
} from "../content-packs/draft-supplements.js";
import {
  AdaptiveStateError,
  buildAdaptiveStateV2,
} from "../agent/adaptive-state.js";
import { composeLearningPlan, graphsForDefinition, PlannerError } from "../agent/planner.js";
import { applyPlanRevision, composePlanRevision } from "../agent/replan.js";
import {
  composeOutcomeRecord,
  summarizeMastery,
  OutcomeError,
  type MisconceptionObservationInput,
  type SegmentObservationInput,
} from "../agent/outcome-updater.js";
import type { AgentSessionState } from "../agent/orchestrator.js";
import { isScaffoldAllowedByEnv } from "../lib/learnerContext.js";
import {
  loadPublishedCmsCandidates,
  loadPublishedCmsPackById,
  quarantinedPackDigests,
  resolvePinnedCmsPack,
} from "../lib/publishedPackCatalog.js";
import { loadAuthorizedLearner } from "../lib/scope.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";
import { emitTutorAudit } from "../lib/audit.js";
import { parseObservationRefs, resolveReceiptObservation } from "../lib/receipt-observation.js";
import { resolveLessonRunObjective } from "../lib/lesson-run-objective.js";

const REVISION_REASONS = new Set<string>(TUTOR_PLAN_REVISION_REASONS);

/** Client-supplied replan idempotency key (same charset rule as attempt keys). */
const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

/** Postgres unique-violation (23505), however the driver wraps it. */
function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Thrown inside the replan transaction when the base is no longer active. */
class PlanVersionConflict extends Error {
  constructor() {
    super("plan_version_conflict");
    this.name = "PlanVersionConflict";
  }
}

const SERVICE_COMPONENT_LABELS = new Set<TutorReplanRequest["requestedBy"]>([
  "turn_agent",
  "deterministic_engine",
  "outcome_updater",
]);

/**
 * PF06: the replan actor, derived from the VERIFIED caller. A learner is
 * `learner`, an adult role is `adult`; only an authenticated, NAMED service
 * may say which internal component it is — and the service name, not the
 * label, is the recorded identity.
 */
export function verifiedActor(
  request: FastifyRequest,
  body: Record<string, unknown>,
): { requestedBy: TutorReplanRequest["requestedBy"]; role: string; actorId: string } {
  const auth = (request as { auth?: { role?: string; sub?: string; userId?: string; serviceName?: string } }).auth ?? {};
  const role = typeof auth.role === "string" ? auth.role : "unknown";
  if (role === "LEARNER") {
    return { requestedBy: "learner", role, actorId: String(auth.sub ?? auth.userId ?? "learner") };
  }
  if (role === "service") {
    const header = request.headers["x-internal-service"];
    const serviceName =
      (typeof auth.serviceName === "string" && auth.serviceName) ||
      (typeof header === "string" && header.trim()) ||
      "unnamed-service";
    const label = body.requestedBy as TutorReplanRequest["requestedBy"];
    return {
      requestedBy: SERVICE_COMPONENT_LABELS.has(label) ? label : "turn_agent",
      role,
      actorId: `service:${serviceName}`,
    };
  }
  return { requestedBy: "adult", role, actorId: String(auth.sub ?? auth.userId ?? "adult") };
}

/** Learner-safe projection of a plan (no provenance, no hypotheses). */
export function learnerPlanView(plan: TutorLearningPlanV2): Record<string, unknown> {
  return {
    planId: plan.planId,
    planVersion: plan.planVersion,
    goal: plan.objective.statement,
    contextAnchor: plan.contextAnchor.label,
    whyThis: plan.whyThis.learnerExplanation,
    stages: plan.segments.map((s) => ({
      segmentId: s.segmentId,
      stage: s.stage,
      responseMethodOptions: s.responseMethodOptions,
    })),
  };
}

function isLearnerCaller(request: FastifyRequest): boolean {
  return (request as { auth?: { role?: string } }).auth?.role === "LEARNER";
}

type EnvSource = Record<string, string | undefined>;

/** One candidate pack for plan composition (draft supplement already layered). */
export interface PlanContentPackCandidate {
  pack: ContentPack;
  source: string;
  /** The draft (pending-review) supplement layered on `pack`, if any. */
  draft: DraftSupplementProvenance | null;
}

/**
 * The reviewed content packs a plan may compose from, honestly sourced and
 * in preference order (explicit → tutor defaults → starter). PF03: the
 * composer tries them in order and keeps the first that can teach the
 * objective through the whole loop — a pack that cannot is skipped, never
 * padded with another skill's activities.
 *
 * Draft supplements (pending human review) are layered on each candidate
 * ONLY when `AIVO_DRAFT_TUTOR_CONTENT` allows; the plan then records the
 * supplement digest if — and only if — it cites a draft activity.
 */
export function resolvePlanContentPacks(
  tutorKey: string,
  requestedPackId: string | undefined,
  gradeBand: string | undefined,
  env: EnvSource = process.env,
): PlanContentPackCandidate[] {
  const decision = draftTutorContentDecision(env);
  const layered = (pack: ContentPack, source: string): PlanContentPackCandidate => {
    const { pack: merged, draft } = withDraftSupplements(pack, decision);
    return { pack: merged, source, draft };
  };
  if (requestedPackId) {
    const pack = getSeededPack(requestedPackId);
    return pack ? [layered(pack, `seeded:${requestedPackId}`)] : [];
  }
  const tiers = seededCandidateTiers(tutorKey, gradeBand, layered);
  return [...tiers.exact, ...tiers.inGroup, ...tiers.starter];
}

/**
 * The seed-registry candidate tiers (B23/C4: packs are authored per band
 * GROUP, not per grade string — a "K" (K-2) pack covers PreK, K, 1 and 2; a
 * "3" pack covers 3-5. Exact-band packs lead so a grade-1 learner gets
 * math-1 ahead of the K-2 pack). Split out so the CMS-aware resolver below
 * can merge published-catalog candidates tier by tier.
 */
function seededCandidateTiers(
  tutorKey: string,
  gradeBand: string | undefined,
  layered: (pack: ContentPack, source: string) => PlanContentPackCandidate,
): {
  exact: PlanContentPackCandidate[];
  inGroup: PlanContentPackCandidate[];
  starter: PlanContentPackCandidate[];
} {
  const def = getTutorDefinition(tutorKey);
  const exact: PlanContentPackCandidate[] = [];
  const inGroup: PlanContentPackCandidate[] = [];
  for (const ref of def?.defaultContentPackRefs ?? []) {
    const pack = getSeededPack(ref);
    if (!pack) continue;
    if (!gradeBand) {
      // No band pinned: the PRE_K-labelled packs that lead the refs for PreK
      // learners never become an unknown learner's default; K-2 keeps leading.
      (isPreKBand(pack.gradeBand) ? inGroup : exact).push(layered(pack, `default:${ref}`));
    } else if (pack.gradeBand === gradeBand) {
      exact.push(layered(pack, `default:${ref}`));
    } else if (packCoversBand(pack.gradeBand, gradeBand)) {
      inGroup.push(layered(pack, `default:${ref}`));
    }
  }
  // A grade-mismatched starter is acceptable ONLY when no band was pinned or
  // the starter's band group covers the learner's; a pinned band with no
  // group-covering pack is an honest refusal.
  const starter: PlanContentPackCandidate[] = [];
  const starterPack = getStarterContentPack(tutorKey);
  if (
    starterPack &&
    (!gradeBand || starterPack.gradeBand === gradeBand || packCoversBand(starterPack.gradeBand, gradeBand))
  ) {
    starter.push(layered(starterPack, "starter"));
  }
  return { exact, inGroup, starter };
}

/**
 * B02 (BR01): the production candidate resolver. Published CMS packs are a
 * first-class content source — a reviewed pack published through the CMS is
 * discovered here, exact version pinned, without a code registry edit —
 * merged tier by tier with the seed registry (CMS leads inside each tier;
 * exactness still beats band-group coverage, so a grade-7 objective can
 * never resolve to a K pack while any grade-7 candidate exists). Every
 * candidate (CMS and seeded alike) is then checked against the ACTIVE
 * serving quarantines by content digest: a quarantined, unreviewed or draft
 * pack never fills a production coverage gap. A failed catalog read
 * degrades to the seed registry; a failed quarantine read fails closed for
 * CMS candidates.
 */
export async function resolvePlanContentPacksWithCms(
  db: any,
  tenantId: string | null,
  tutorKey: string,
  requestedPackId: string | undefined,
  gradeBand: string | undefined,
  env: EnvSource = process.env,
): Promise<PlanContentPackCandidate[]> {
  const decision = draftTutorContentDecision(env);
  const layered = (pack: ContentPack, source: string): PlanContentPackCandidate => {
    const { pack: merged, draft } = withDraftSupplements(pack, decision);
    return { pack: merged, source, draft };
  };

  let merged: PlanContentPackCandidate[];
  if (requestedPackId) {
    const cms = await loadPublishedCmsPackById(db, { tenantId, packId: requestedPackId });
    merged = cms
      ? [layered(cms, `cms:${cms.id}@${cms.version}`)]
      : resolvePlanContentPacks(tutorKey, requestedPackId, gradeBand, env);
  } else {
    const def = getTutorDefinition(tutorKey);
    const cms = await loadPublishedCmsCandidates(db, {
      tenantId,
      subjects: def?.subjects ?? [],
      gradeBand,
      coversBand: packCoversBand,
    });
    const seeds = seededCandidateTiers(tutorKey, gradeBand, layered);
    merged = [
      ...cms.exact.map((p) => layered(p, `cms:${p.id}@${p.version}`)),
      ...seeds.exact,
      ...cms.inGroup.map((p) => layered(p, `cms:${p.id}@${p.version}`)),
      ...seeds.inGroup,
      ...seeds.starter,
    ];
  }

  const digests = merged
    .map((c) => c.pack.review?.contentDigest)
    .filter((d): d is string => typeof d === "string" && d.length > 0);
  const quarantined = await quarantinedPackDigests(db, digests);
  if (quarantined.size === 0) return merged;
  return merged.filter((c) => {
    const digest = c.pack.review?.contentDigest;
    return !digest || !quarantined.has(digest);
  });
}

/**
 * Whether a pack's authored grade band covers a learner's band through the
 * platform band-group vocabulary (@aivo/scoring): same K-2 / 3-5 / 6-8 /
 * 9-12 group, PreK grouping with K-2. Unparseable bands cover nothing
 * beyond the exact string match the caller already tried.
 */
export function packCoversBand(packBand: string | undefined, learnerBand: string): boolean {
  const pack = normalizeExtendedGradeBand(packBand ?? null);
  const learner = normalizeExtendedGradeBand(learnerBand);
  if (!pack || !learner) return false;
  return gradeBandGroupOf(pack) === gradeBandGroupOf(learner);
}

/**
 * PF03/Q12: resolve the EXACT content the plan pinned — id, version and
 * (when both sides carry one) review digest. A current or starter pack is
 * never substituted under an old plan's provenance; `null` means the
 * caller must recover explicitly (compose a new, validated plan version).
 *
 * Draft provenance: a pin WITHOUT `draftSupplement` resolves to the
 * reviewed base pack only (the plan cited no draft content, so a revision
 * must not start citing some). A pin WITH one re-applies exactly that
 * supplement — same digest, every pinned activity present, drafts still
 * allowed by policy — or returns `null` (never a silent drop or swap).
 *
 * K12-7: a seed that was re-versioned keeps its previous version in the
 * superseded registry, byte for byte, so a plan paused on that version
 * resumes on the content it was composed from. That registry is consulted
 * ONLY here, by exact (id, version): a superseded version is never a
 * candidate for a new plan, and the digest rule below applies to it too.
 */
/**
 * B02: pinned resolution across BOTH content sources. The seed registry is
 * tried first (pure, no I/O); a CMS-pinned plan resolves from the immutable
 * published snapshot of exactly (packId, version) — a later publish can
 * never silently change an in-flight plan. Draft-supplement pins re-apply
 * under the same rules as the seed path.
 */
export async function resolvePinnedContentPackWithCms(
  db: any,
  tutorKey: string,
  ref: TutorPlanContentPackRef | undefined,
  env: EnvSource = process.env,
): Promise<ContentPack | null> {
  const seeded = resolvePinnedContentPack(tutorKey, ref, env);
  if (seeded || !ref) return seeded;
  const cms = await resolvePinnedCmsPack(db, ref);
  if (!cms) return null;
  return resolvePinnedDraftSupplement(cms, ref.draftSupplement, draftTutorContentDecision(env));
}

export function resolvePinnedContentPack(
  tutorKey: string,
  ref: TutorPlanContentPackRef | undefined,
  env: EnvSource = process.env,
): ContentPack | null {
  if (!ref) return null;
  const candidates = [
    getSeededPack(ref.packId),
    getStarterContentPack(tutorKey),
    getSupersededSeededPack(ref.packId, ref.version),
  ].filter((p): p is ContentPack => !!p);
  for (const pack of candidates) {
    if (pack.id !== ref.packId || pack.version !== ref.version) continue;
    const digest = pack.review?.contentDigest;
    if (ref.contentDigest && digest && ref.contentDigest !== digest) continue;
    return resolvePinnedDraftSupplement(pack, ref.draftSupplement, draftTutorContentDecision(env));
  }
  return null;
}

/** Activity ids the learner already met in EARLIER sessions (exposure). */
async function loadPriorExposures(
  db: any,
  learnerId: string,
  tutorKey: string,
  excludeSessionId: string,
): Promise<string[]> {
  try {
    const rows = await db
      .select()
      .from(tutorOutcomeRecords)
      .where(
        and(
          eq(tutorOutcomeRecords.learnerId, learnerId),
          eq(tutorOutcomeRecords.tutorKey, tutorKey),
          ne(tutorOutcomeRecords.sessionId, excludeSessionId),
        ),
      )
      .orderBy(desc(tutorOutcomeRecords.createdAt))
      .limit(20);
    const out = new Set<string>();
    for (const row of rows as Array<{ document?: TutorOutcomeRecordV1 }>) {
      for (const e of [...(row.document?.masteryEvidence ?? []), ...(row.document?.transferEvidence ?? [])]) {
        if (e.linkage?.activityRef) out.add(e.linkage.activityRef);
      }
    }
    return [...out];
  } catch {
    // Unknown exposure history never fabricates novelty: callers treat an
    // empty list as "nothing known", and novelty also needs metadata.
    return [];
  }
}

async function loadAgentSession(db: any, sessionId: string) {
  const [session] = await db
    .select()
    .from(tutorSessions)
    .where(and(eq(tutorSessions.id, sessionId), eq(tutorSessions.sessionType, "agent_lesson")));
  return session ?? null;
}

/**
 * Latest plan version row for a session (any status) — of the session's
 * CANONICAL root plan (PF06): the earliest non-duplicate v1 names the
 * planId, and only that lineage's versions are considered.
 */
export async function loadLatestPlanRow(db: any, sessionId: string) {
  const [root] = await db
    .select()
    .from(tutorLearningPlans)
    .where(
      and(
        eq(tutorLearningPlans.sessionId, sessionId),
        eq(tutorLearningPlans.planVersion, 1),
        ne(tutorLearningPlans.status, "duplicate_root"),
      ),
    )
    .orderBy(asc(tutorLearningPlans.createdAt))
    .limit(1);
  if (!root) return null;
  const [row] = await db
    .select()
    .from(tutorLearningPlans)
    .where(and(eq(tutorLearningPlans.sessionId, sessionId), eq(tutorLearningPlans.planId, root.planId)))
    .orderBy(desc(tutorLearningPlans.planVersion), desc(tutorLearningPlans.createdAt))
    .limit(1);
  return row ?? root;
}

/** Recent misconception evidence for a learner+tutor (previous sessions). */
async function loadRecentMisconceptions(
  db: any,
  learnerId: string,
  tutorKey: string,
): Promise<Array<{ misconceptionId: string; skillId: string; lastObservedAt: string }>> {
  try {
    const rows = await db
      .select()
      .from(tutorOutcomeRecords)
      .where(
        and(
          eq(tutorOutcomeRecords.learnerId, learnerId),
          eq(tutorOutcomeRecords.tutorKey, tutorKey),
        ),
      )
      .orderBy(desc(tutorOutcomeRecords.createdAt))
      .limit(3);
    const out: Array<{ misconceptionId: string; skillId: string; lastObservedAt: string }> = [];
    for (const row of rows) {
      const doc = row.document as {
        misconceptionEvidence?: Array<{
          misconceptionId: string;
          skillId: string;
          status: string;
          observedAt: string;
        }>;
      };
      for (const m of doc.misconceptionEvidence ?? []) {
        if (m.status === "suspected" || m.status === "confirmed") {
          out.push({
            misconceptionId: m.misconceptionId,
            skillId: m.skillId,
            lastObservedAt: m.observedAt,
          });
        }
      }
    }
    return out.slice(0, 6);
  } catch {
    return [];
  }
}

/** Result of `composeAndPersistPlanForSession` — the route maps these onto
 *  its existing wire responses; the open handler treats non-created outcomes
 *  as best-effort no-ops. PlannerError / AdaptiveStateError still propagate. */
export type PlanComposition =
  | { outcome: "created"; plan: TutorLearningPlanV2 }
  | { outcome: "existing"; plan: TutorLearningPlanV2 }
  | { outcome: "not_plannable"; detail: string }
  | { outcome: "content_unavailable"; detail: string }
  /** The session is bound to a lesson run whose objective cannot be mapped
   *  onto this tutor's skill graphs — no plan rather than another goal. */
  | { outcome: "objective_unmapped"; detail: string; reason: string };

/**
 * F06c: the composition core of POST /plan, extracted so the agent open
 * handler can bind a plan server-side (the production web client never
 * calls POST /plan, so without this the turn pedagogy block and the
 * outcome loop never see one). Idempotent per session via the latest-plan
 * guard.
 */
export interface PlanCompositionOptions {
  /**
   * B05: the band the open route selected through the canonical context
   * (selectPlanningBand). When present it is THE band content is resolved
   * at; the body and the brain's general grade_band are not consulted.
   */
  planningBand?: string | null;
  planningBandSource?: string;
  /**
   * Whether `body.gradeBand` may be read at all. Only the open route's
   * gated body (service callers, validated) or a service caller on POST
   * /plan sets this; a learner/parent body never selects a band.
   */
  trustBodyGradeBand?: boolean;
  /**
   * K12-7: an objective the ROUTE holds from a trusted source — a service
   * caller's assignment it has already validated against the tutor's graphs.
   * Never a learner's or a parent's request body. Outranked only by a
   * lesson-run binding; the composer plans exactly this objective or refuses
   * (`no_usable_content`), it never substitutes another.
   */
  serverObjective?: { skillIds: readonly string[]; source: "service_assigned" | "teacher_assigned" } | null;
  /**
   * K12-7: when no objective is bound, assigned or requested, derive it
   * across the WHOLE exact-band candidate tier instead of from the first
   * pack that composes anything — skipping skills this learner has already
   * completed a lesson for (`completedAt`: skill id → latest completion,
   * epoch ms, from the caller's own tables). Order is deterministic: the
   * planner's own key (least mastered, then candidate order, then pack
   * order) over the skills not yet completed; once every closable skill is
   * completed, the least recently completed one comes round again. Mastery
   * is read, never written. Absent = the previous derivation, unchanged.
   */
  rotation?: { completedAt: ReadonlyMap<string, number> } | null;
}

/**
 * K12-7: the next objective for a rotating route (see
 * `PlanCompositionOptions.rotation`). `closes(candidate, skillId)` is the
 * real planner run for that one skill; it is consulted lazily, in order, so
 * the common case costs one trial composition.
 */
export function pickRotationObjective(args: {
  candidates: readonly PlanContentPackCandidate[];
  gradeBand: string | undefined;
  mastery: Readonly<Record<string, number>>;
  completedAt: ReadonlyMap<string, number>;
  closes: (candidate: PlanContentPackCandidate, skillId: string) => boolean;
}): string | null {
  const exactTier = args.candidates.filter((c) => args.gradeBand !== undefined && c.pack.gradeBand === args.gradeBand);
  // The order: candidate by candidate, each candidate's skills in pack order,
  // listing a skill at the first candidate that can CLOSE it. With nothing
  // completed this starts exactly where the previous derivation did — the
  // lead pack's first closable skill.
  const tierSkills = [...new Set(exactTier.flatMap((c) => c.pack.activities.map((a) => a.skillId)))];
  const masteryOf = (skillId: string) => args.mastery[skillId] ?? 0;
  const flatMastery = tierSkills.every((id) => masteryOf(id) === masteryOf(tierSkills[0]!));
  const listed: Array<{ skillId: string; index: number }> = [];
  const seen = new Set<string>();
  for (const candidate of exactTier) {
    for (const skillId of new Set(candidate.pack.activities.map((a) => a.skillId))) {
      if (seen.has(skillId) || !args.closes(candidate, skillId)) continue;
      seen.add(skillId);
      listed.push({ skillId, index: listed.length });
      // No mastery difference to order by: the first closable skill not yet
      // completed is the answer (one trial composition in the common case).
      if (flatMastery && !args.completedAt.has(skillId)) return skillId;
    }
  }
  const fresh = listed
    .filter((e) => !args.completedAt.has(e.skillId))
    .sort((a, b) => masteryOf(a.skillId) - masteryOf(b.skillId) || a.index - b.index);
  if (fresh.length > 0) return fresh[0]!.skillId;
  const done = [...listed].sort(
    (a, b) => args.completedAt.get(a.skillId)! - args.completedAt.get(b.skillId)! || a.index - b.index,
  );
  return done[0]?.skillId ?? null;
}

export async function composeAndPersistPlanForSession(
  db: any,
  request: FastifyRequest,
  session: {
    id: string;
    tenantId: string;
    learnerId: string;
    agentState?: unknown;
    brainContext?: unknown;
  },
  body: Record<string, unknown> = {},
  options: PlanCompositionOptions = {},
): Promise<PlanComposition> {
  const sessionId = session.id;
  const existing = await loadLatestPlanRow(db, sessionId);
  if (existing) {
    return { outcome: "existing", plan: existing.document as unknown as TutorLearningPlanV2 };
  }

  const agentState = (session.agentState ?? null) as AgentSessionState | null;
  const tutorKey = agentState?.tutorKey ?? "";
  const def = getTutorDefinition(tutorKey);
  const pedagogyPack = getPedagogyPack(tutorKey);
  const profile = getTutorAgentProfile(tutorKey);
  if (!def || !pedagogyPack || !profile || !agentState) {
    return {
      outcome: "not_plannable",
      detail: `session tutor "${tutorKey}" is not plannable (no definition/pedagogy pack)`,
    };
  }

  const brainContext = (session.brainContext ?? {}) as Record<string, unknown>;
  // B05 + PI-02: band precedence — the canonical planning band the open
  // route resolved → a TRUSTED body gradeBand (service callers only: either
  // the caller flagged it through options, or the request itself carries a
  // service principal, as main enforces for POST /plan) → the session's
  // persisted per-subject delivery level (resolved server-side at open) →
  // the brain's instructional_grade_band → the brain's general grade_band as
  // the last, labelled resort. A raw learner/parent body never selects a band.
  const isServiceCaller = (request as { auth?: { role?: string } }).auth?.role === "service";
  const trustBodyGradeBand = options.trustBodyGradeBand === true || isServiceCaller;
  const trustedBodyBand =
    trustBodyGradeBand && typeof body.gradeBand === "string" ? normalizeGradeBand(body.gradeBand) : undefined;
  const persistedDelivery = normalizeGradeBand(agentState.deliveryLevel ?? null);
  const brainInstructionalBand =
    typeof brainContext.instructional_grade_band === "string"
      ? normalizeGradeBand(brainContext.instructional_grade_band)
      : undefined;
  const brainGradeBand =
    typeof brainContext.grade_band === "string" ? normalizeGradeBand(brainContext.grade_band) : undefined;
  const canonicalPlanningBand = normalizeGradeBand(options.planningBand ?? null);
  const gradeBand =
    canonicalPlanningBand ?? trustedBodyBand ?? persistedDelivery ?? brainInstructionalBand ?? brainGradeBand ?? undefined;
  const gradeBandSource: string = canonicalPlanningBand
    ? (options.planningBandSource ?? "canonical_context")
    : trustedBodyBand
      ? "trusted_service_body"
      : persistedDelivery
        ? "session_delivery_level"
        : brainInstructionalBand
          ? "brain_instructional_grade_band"
          : gradeBand
            ? "brain_grade_band"
            : "unresolved";
  let candidates = await resolvePlanContentPacksWithCms(
    db,
    session.tenantId ?? null,
    tutorKey,
    typeof body.contentPackId === "string" ? body.contentPackId : undefined,
    gradeBand,
  );
  // If no content pack exists specifically at the per-subject delivery band,
  // fall back to the enrolled grade band before declaring content_unavailable.
  const enrolledFallback =
    typeof brainContext.grade_band === "string" ? (brainContext.grade_band as string) : undefined;
  if (candidates.length === 0 && enrolledFallback && enrolledFallback !== gradeBand) {
    candidates = await resolvePlanContentPacksWithCms(
      db,
      session.tenantId ?? null,
      tutorKey,
      typeof body.contentPackId === "string" ? body.contentPackId : undefined,
      enrolledFallback,
    );
  }
  if (candidates.length === 0) {
    return {
      outcome: "content_unavailable",
      detail: `no reviewed content pack available for ${tutorKey}${gradeBand ? ` at grade band ${gradeBand}` : ""}`,
    };
  }

  const adaptiveState = buildAdaptiveStateV2({
    brainContext,
    functioningLevel: agentState.negotiatedLevel as TutorFunctioningLevel,
    def,
    aiPersonalizationConsent: agentState.consent.aiPersonalization,
    recentMisconceptions: await loadRecentMisconceptions(db, session.learnerId, tutorKey),
  });
  const priorExposedActivityIds = await loadPriorExposures(db, session.learnerId, tutorKey, sessionId);
  // A session opened for a lesson run plans THAT run's objective, read from
  // learning-svc's persisted plan row — never the client's body and never an
  // objective the planner picks on its own (the tutor model is told it).
  let objectiveSkillIds: string[] | undefined;
  let objectiveSource: "lesson_run" | "service_assigned" | "teacher_assigned" | "request" | "k_rotation" | "derived" = "derived";
  const composeFor = (candidate: PlanContentPackCandidate, objective: string[] | undefined) =>
    composeLearningPlan({
      tutorKey: tutorKey as never,
      def,
      pedagogyPack,
      contentPack: candidate.pack,
      adaptiveState,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      tutorProfileVersion: profile.profileVersion,
      objectiveSkillIds: objective,
      allowScaffold: isScaffoldAllowedByEnv(),
      priorExposedActivityIds,
      draftSupplement: candidate.draft,
    });
  if (typeof agentState.lessonRunId === "string" && agentState.lessonRunId) {
    const lessonObjective = await resolveLessonRunObjective(
      db,
      { tenantId: session.tenantId, learnerId: session.learnerId, lessonRunId: agentState.lessonRunId },
      graphsForDefinition(def),
    );
    if (lessonObjective.status !== "bound") {
      return {
        outcome: "objective_unmapped",
        reason: lessonObjective.reason,
        detail: `lesson run ${agentState.lessonRunId} has no objective this tutor can plan (${lessonObjective.reason}${lessonObjective.skillIds ? `: ${lessonObjective.skillIds.join(", ")}` : ""})`,
      };
    }
    objectiveSkillIds = lessonObjective.skillIds;
    objectiveSource = "lesson_run";
  } else if (options.serverObjective && options.serverObjective.skillIds.length > 0) {
    // K12-7: the route's trusted objective (never a learner/parent body).
    objectiveSkillIds = [...new Set(options.serverObjective.skillIds)].slice(0, 4);
    objectiveSource = options.serverObjective.source;
  } else if (Array.isArray(body.objectiveSkillIds)) {
    objectiveSkillIds = (body.objectiveSkillIds as string[]).filter((s) => typeof s === "string").slice(0, 4);
    objectiveSource = "request";
  } else if (options.rotation) {
    // K12-7: derive across the exact-band tier, past what was already completed.
    const next = pickRotationObjective({
      candidates,
      gradeBand,
      mastery: adaptiveState.skillMastery,
      completedAt: options.rotation.completedAt,
      closes: (candidate, skillId) => {
        try {
          composeFor(candidate, [skillId]);
          return true;
        } catch (err) {
          if (err instanceof PlannerError) return false;
          throw err;
        }
      },
    });
    // Nothing closable in the exact-band tier: the previous derivation
    // (first candidate that composes anything) still applies below.
    if (next) {
      objectiveSkillIds = [next];
      objectiveSource = "k_rotation";
    }
  }
  let plan: TutorLearningPlanV2 | null = null;
  let resolved = candidates[0]!;
  const gaps: PlannerError[] = [];
  for (const candidate of candidates) {
    try {
      plan = composeFor(candidate, objectiveSkillIds);
      resolved = candidate;
      break;
    } catch (err) {
      if (err instanceof PlannerError && err.code === "no_usable_content") {
        gaps.push(err);
        continue;
      }
      // K12-5 B09: every tutor lists a PRE_K-labelled (scaffold) pack among
      // its defaults. A scaffold-band pack that is merely a band-group or
      // unknown-band CANDIDATE is skipped, never fatal: the learner's own
      // band may still plan from an authored pack further down the tier.
      // When the candidate IS the learner's exact band (a PRE_K learner and
      // the PRE_K pack) the refusal stands: a scaffold band never silently
      // plans, and the K pack is never served to a PreK learner as PreK.
      if (err instanceof PlannerError && err.code === "band_not_authored" && candidate.pack.gradeBand !== gradeBand) {
        gaps.push(err);
        continue;
      }
      throw err;
    }
  }
  if (!plan) {
    // Every reviewed candidate lacks a full loop for the objective: report
    // each pack's gap (the coverage task), never a filler plan.
    throw new PlannerError(
      "no_usable_content",
      gaps.map((g) => g.message).join(" | "),
      gaps.flatMap((g) => g.issues),
    );
  }
  // PF06: the root insert and its audit commit together, and the session
  // root unique index (migration 0321) arbitrates concurrent first
  // creation — the loser adopts the winner's plan, never a second root.
  const created = await db.transaction(async (tx: any) => {
    const inserted = await tx
      .insert(tutorLearningPlans)
      .values({
        planId: plan.planId,
        planVersion: plan.planVersion,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        tutorKey,
        status: "active",
        document: plan,
      })
      .onConflictDoNothing({
        target: tutorLearningPlans.sessionId,
        where: sql`"plan_version" = 1 AND "session_id" IS NOT NULL AND "status" <> 'duplicate_root'`,
      })
      .returning({ id: tutorLearningPlans.id });
    if (!inserted || inserted.length === 0) return false;
    await emitTutorAudit({
      db: tx,
      request,
      eventType: "TUTOR_LEARNING_PLAN_CREATED",
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId,
      details: {
        planId: plan.planId,
        contentPackSource: resolved.source,
        contentPack: `${resolved.pack.id}@${resolved.pack.version}`,
        // Draft (pending human review) content cited by this plan, if any.
        draftSupplement: plan.provenance.contentPackRefs[0]?.draftSupplement
          ? {
              digest: plan.provenance.contentPackRefs[0].draftSupplement.digest,
              status: plan.provenance.contentPackRefs[0].draftSupplement.status,
            }
          : null,
        objectiveSource,
        lessonRunId: agentState.lessonRunId ?? null,
        // B05: the band content was selected at, and where it came from.
        planningBand: gradeBand ?? null,
        planningBandSource: gradeBandSource,
        skippedPacksWithoutObjectiveLoop: gaps.length,
        pedagogyPackVersion: pedagogyPack.packVersion,
        segments: plan.segments.length,
        objectiveSkillIds: plan.objective.skillIds,
        adaptiveStateDigestScheme: plan.provenance.adaptiveStateDigestScheme ?? null,
      },
    });
    return true;
  });
  if (!created) {
    const winner = await loadLatestPlanRow(db, sessionId);
    if (!winner) throw new Error(`plan root conflict for session ${sessionId} without a visible winner`);
    return { outcome: "existing", plan: winner.document as unknown as TutorLearningPlanV2 };
  }
  return { outcome: "created", plan };
}

export function registerLearningPlanRoutes(app: FastifyInstance, db: any): void {
  // ── POST /plan — compose the pre-session learning plan ────────────────
  app.post("/api/tutor/agent/session/:sessionId/plan", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    if (session.completedAt) return reply.code(409).send({ error: "agent session is closed" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;
    // Discovery release (as agent open/turn/close): no plan composed before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, session.learnerId, authedLearner.tenantId)) return;

    try {
      // B05: POST /plan reads a body gradeBand only from a service caller;
      // every other caller plans at the session's server-resolved level.
      const callerRole = (request as { auth?: { role?: string } }).auth?.role;
      const result = await composeAndPersistPlanForSession(db, request, session, body, {
        trustBodyGradeBand: callerRole === "service",
      });
      if (result.outcome === "not_plannable") {
        return reply.code(409).send({ error: result.detail });
      }
      if (result.outcome === "content_unavailable") {
        return reply.code(409).send({ error: result.detail, code: "CONTENT_UNAVAILABLE" });
      }
      if (result.outcome === "objective_unmapped") {
        return reply.code(409).send({ error: result.detail, code: "objective_unmapped", reason: result.reason });
      }
      return {
        created: result.outcome === "created",
        plan: isLearnerCaller(request) ? learnerPlanView(result.plan) : result.plan,
      };
    } catch (err) {
      if (err instanceof PlannerError) {
        const status = err.code === "band_not_authored" || err.code === "band_not_declared" ? 409 : 422;
        return reply.code(status).send({ error: err.message, code: err.code });
      }
      if (err instanceof AdaptiveStateError) {
        return reply.code(422).send({ error: err.message, code: "adaptive_state_invalid" });
      }
      throw err;
    }
  });

  // ── GET /plan — read the latest version ───────────────────────────────
  app.get("/api/tutor/agent/session/:sessionId/plan", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;
    const row = await loadLatestPlanRow(db, sessionId);
    if (!row) return reply.code(404).send({ error: "no learning plan for this session" });
    const doc = row.document as unknown as TutorLearningPlanV2;
    return {
      status: row.status,
      plan: isLearnerCaller(request) ? learnerPlanView(doc) : doc,
    };
  });

  // ── POST /replan — server-authoritative revision ──────────────────────
  //
  // Child-Profile Adaptive Teaching pack (R4) + platform follow-up (PF03/
  // PF06): a replan is a versioned, idempotent write against the EXACT
  // content the plan pinned. The caller may name its own `requestId`; the
  // request content (target, reason, base version, misconception, verified
  // actor) is digested, so a retry with the same key and content replays
  // the stored revision while the same key with different content is a
  // 409. Attribution comes from the VERIFIED caller — a body label never
  // establishes identity. The new version row, the compare-and-swap
  // supersede of its base and the audit event commit in ONE transaction; a
  // concurrent revision of the same base is a 409 carrying the current
  // version — the caller re-reads, nothing is overwritten.
  app.post("/api/tutor/agent/session/:sessionId/replan", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    if (session.completedAt) return reply.code(409).send({ error: "agent session is closed" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;
    // Discovery release, before the replay of a stored revision and any new version.
    if (await holdUntilDiscoveryReleased(db, reply, session.learnerId, authedLearner.tenantId)) return;

    const targetSegmentId = typeof body.targetSegmentId === "string" ? body.targetSegmentId : "";
    const reason = typeof body.reason === "string" ? body.reason : "";
    const basePlanVersion = typeof body.basePlanVersion === "number" ? body.basePlanVersion : NaN;
    if (!targetSegmentId || !REVISION_REASONS.has(reason) || !Number.isInteger(basePlanVersion)) {
      return reply.code(400).send({
        error: "targetSegmentId, a known reason, and integer basePlanVersion are required",
      });
    }
    const clientRequestId = body.requestId;
    if (clientRequestId != null && (typeof clientRequestId !== "string" || !REQUEST_ID_RE.test(clientRequestId))) {
      return reply.code(400).send({ error: "requestId must be 1-128 characters of [A-Za-z0-9._-]", code: "invalid_request_id" });
    }
    const requestId = typeof clientRequestId === "string" ? clientRequestId : randomUUID();
    const actor = verifiedActor(request, body);
    const misconceptionId = typeof body.misconceptionId === "string" ? body.misconceptionId : undefined;
    const requestDigest = createHash("sha256")
      .update(
        JSON.stringify([targetSegmentId, reason, basePlanVersion, misconceptionId ?? null, actor.requestedBy, actor.actorId]),
      )
      .digest("hex");

    // Idempotent replay: this request already committed a revision.
    if (typeof clientRequestId === "string") {
      const [prior] = await db
        .select()
        .from(tutorLearningPlans)
        .where(
          and(
            eq(tutorLearningPlans.sessionId, sessionId),
            sql`${tutorLearningPlans.revision}->>'requestId' = ${clientRequestId}`,
          ),
        )
        .limit(1);
      if (prior?.revision) {
        const stored = prior.revision as TutorPlanRevision;
        if (stored.requestDigest && stored.requestDigest !== requestDigest) {
          return reply.code(409).send({
            error: "requestId was already used for a different replan request",
            code: "idempotency_key_conflict",
          });
        }
        return { revision: stored, replayed: true };
      }
    }

    const row = await loadLatestPlanRow(db, sessionId);
    if (!row) return reply.code(404).send({ error: "no learning plan for this session" });
    const plan = row.document as unknown as TutorLearningPlanV2;
    const agentState = (session.agentState ?? null) as AgentSessionState | null;
    const tutorKey = agentState?.tutorKey ?? plan.tutorKey;
    const pedagogyPack = getPedagogyPack(tutorKey);
    const def = getTutorDefinition(tutorKey);
    if (!pedagogyPack) {
      return reply.code(409).send({ error: `revision material unavailable for "${tutorKey}"` });
    }
    // Q12: the exact pinned version (id + version + digest) or an explicit
    // recovery — never a current/starter pack under the old provenance.
    const pinnedRef = plan.provenance.contentPackRefs[0] ?? plan.fallback.contentPackRef;
    const contentPack = await resolvePinnedContentPackWithCms(db, tutorKey, pinnedRef);
    if (!contentPack) {
      return reply.code(409).send({
        error: `the plan's pinned content ${pinnedRef?.packId ?? "?"}@${pinnedRef?.version ?? "?"} is no longer available`,
        code: "pinned_content_unavailable",
        // A pinned draft supplement (pending review) that changed or is no
        // longer allowed is never dropped or swapped under the old plan.
        ...(pinnedRef?.draftSupplement ? { pinnedDraftSupplement: pinnedRef.draftSupplement.digest } : {}),
        recovery: {
          action: "compose_new_plan",
          detail: "start a new session plan from currently reviewed content; this plan's evidence stays attributed to its pinned version",
        },
        currentPlanVersion: plan.planVersion,
      });
    }

    const extraPinnedPacks: ContentPack[] = [];
    for (const ref of plan.provenance.contentPackRefs.slice(1)) {
      const resolved = await resolvePinnedContentPackWithCms(db, tutorKey, ref);
      if (resolved) extraPinnedPacks.push(resolved);
    }
    const prerequisitePacks: ContentPack[] = [...extraPinnedPacks];
    if (reason === "prerequisite_gap") {
      const candidates = await resolvePlanContentPacksWithCms(
        db,
        session.tenantId ?? null,
        tutorKey,
        undefined,
        undefined,
      );
      for (const candidate of candidates) {
        if (
          candidate.pack.id !== contentPack.id &&
          !prerequisitePacks.some((p) => p.id === candidate.pack.id && p.version === candidate.pack.version)
        ) {
          prerequisitePacks.push(candidate.pack);
        }
      }
    }

    const replanRequest: TutorReplanRequest = {
      requestId,
      planId: plan.planId,
      basePlanVersion,
      targetSegmentId,
      reason: reason as TutorReplanRequest["reason"],
      misconceptionId,
      requestedBy: actor.requestedBy,
    };
    const composed: TutorPlanRevision = composePlanRevision({
      plan,
      request: replanRequest,
      contentPack,
      prerequisitePacks,
      pedagogyPack,
      graphs: def ? graphsForDefinition(def) : [],
    });
    if (composed.disposition === "refused") {
      // Honest refusal (stale base, unknown segment, no material): the
      // current version rides along so the caller can re-read and retry.
      return { revision: composed, currentPlanVersion: plan.planVersion };
    }
    const revision: TutorPlanRevision = { ...composed, requestDigest };
    const revised = applyPlanRevision(plan, revision, replanRequest);
    try {
      await db.transaction(async (tx: any) => {
        // CAS: only an ACTIVE base of exactly this version may be superseded.
        const superseded = await tx
          .update(tutorLearningPlans)
          .set({ status: "superseded" })
          .where(
            and(
              eq(tutorLearningPlans.planId, plan.planId),
              eq(tutorLearningPlans.planVersion, plan.planVersion),
              eq(tutorLearningPlans.status, "active"),
            ),
          )
          .returning({ id: tutorLearningPlans.id });
        if (!superseded || superseded.length === 0) throw new PlanVersionConflict();
        await tx.insert(tutorLearningPlans).values({
          planId: revised.planId,
          planVersion: revised.planVersion,
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId,
          tutorKey,
          status: "active",
          document: revised,
          revision,
        });
        await emitTutorAudit({
          db: tx,
          request,
          eventType: "TUTOR_LEARNING_PLAN_REVISED",
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId,
          details: {
            planId: plan.planId,
            requestId,
            basePlanVersion,
            newPlanVersion: revision.newPlanVersion,
            disposition: revision.disposition,
            reason: replanRequest.reason,
            requestedBy: actor.requestedBy,
            actor: { role: actor.role, id: actor.actorId },
            changes: revision.changes ?? [],
            contentPack: `${contentPack.id}@${contentPack.version}`,
            ...(revision.addedContentPackRefs?.length
              ? { addedContentPacks: revision.addedContentPackRefs.map((r) => `${r.packId}@${r.version}`) }
              : {}),
            misconceptionId: replanRequest.misconceptionId ?? null,
          },
        });
      });
    } catch (err) {
      if (err instanceof PlanVersionConflict || isUniqueViolation(err)) {
        // A concurrent revision took this version first: re-read, never overwrite.
        const latest = await loadLatestPlanRow(db, sessionId);
        return reply.code(409).send({
          error: "plan_version_conflict",
          code: "plan_version_conflict",
          retryable: true,
          currentPlanVersion: latest?.planVersion ?? null,
        });
      }
      throw err;
    }
    return { revision };
  });

  // ── POST /outcome — post-session outcome record ───────────────────────
  //
  // F13: this route derives ALL correctness evidence server-side. The body
  // carries receipt REFERENCES ({ segmentId, receipt }) that resolve to
  // tutor_scoring_receipts rows or lesson_shell_events answer rows for this
  // exact learner+session, plus optional adult observations from adult
  // callers. Inline client scores (isCorrect / score / hintsUsed) are
  // refused outright, and learners can never certify their own outcomes.
  //
  // PF04: each reference must be bound to its real origin (lesson run,
  // segment activity, pinned content version, step stage/role) or the
  // request is refused with a typed code; unverifiable links are kept as
  // unverified evidence. Each receipt is CLAIMED (migration 0321) by at
  // most one outcome record per tenant, so a replay never counts twice.
  //
  // PF06: session close writes a PROVISIONAL record; this route is the
  // finalization boundary. A provisional record is enriched in place by
  // compare-and-swap on its summary revision, with the replaced document
  // kept in `prior_documents` and the close-time review anchor preserved.
  // A final record replays idempotently for the same receipts; new
  // evidence after finalization is refused (correction review owns it).
  app.post("/api/tutor/agent/session/:sessionId/outcome", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (isLearnerCaller(request)) {
      return reply.code(403).send({
        error: "learners cannot self-certify session outcomes",
        code: "learner_caller_forbidden",
      });
    }
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;

    const row = await loadLatestPlanRow(db, sessionId);
    if (!row) return reply.code(404).send({ error: "no learning plan for this session" });
    const plan = row.document as unknown as TutorLearningPlanV2;

    const parsed = parseObservationRefs(body.observations);
    if (!parsed.ok) {
      return reply.code(422).send({ error: parsed.error, code: parsed.code });
    }
    const observations: SegmentObservationInput[] = [];
    for (const ref of parsed.refs) {
      const resolved = await resolveReceiptObservation(db, session, ref, plan);
      if (!resolved.ok) {
        return reply.code(422).send({
          error: resolved.detail,
          code: resolved.code === "receipt_not_found" ? "unverified_observation" : resolved.code,
          bindingCode: resolved.code,
          segmentId: ref.segmentId,
        });
      }
      observations.push(resolved.observation);
    }
    const receiptKeys = observations
      .map((o) => o.linkage?.receiptKey)
      .filter((k): k is string => typeof k === "string");

    const adultCaller = isAdultObserverCaller(request);
    const adultRaw = Array.isArray(body.adultObservations) ? body.adultObservations : [];
    if (adultRaw.length > 0 && !adultCaller) {
      return reply.code(403).send({
        error: "adult observations require an adult or service caller",
        code: "adult_observation_requires_adult",
      });
    }
    observations.push(...parseAdultObservations(adultRaw));

    const receiptSegments = new Set(parsed.refs.map((r) => r.segmentId));
    const misconceptions = parseMisconceptions(body.misconceptions, plan.tutorKey, {
      adultCaller,
      receiptSegments,
    });
    const supportsUsed = Array.isArray(body.supportsUsed)
      ? (body.supportsUsed as unknown[])
          .filter((s): s is string => typeof s === "string")
          .slice(0, 40)
      : [];
    const basePinnedPack =
      (await resolvePinnedContentPackWithCms(db, plan.tutorKey, plan.provenance.contentPackRefs[0])) ??
      undefined;
    let pinnedPack = basePinnedPack;
    if (basePinnedPack && plan.provenance.contentPackRefs.length > 1) {
      const extraActivities = [...basePinnedPack.activities];
      for (const ref of plan.provenance.contentPackRefs.slice(1)) {
        const extra = await resolvePinnedContentPackWithCms(db, plan.tutorKey, ref);
        if (extra) extraActivities.push(...extra.activities);
      }
      pinnedPack = { ...basePinnedPack, activities: extraActivities };
    }
    const recorded = await recordSessionOutcome(db, request, {
      session,
      plan,
      observations,
      misconceptions,
      supportsUsed,
      pinnedPack,
      audit: { receiptBackedObservations: parsed.refs.length, adultObservations: adultRaw.length },
    });
    if (!recorded.ok) return reply.code(recorded.status).send(recorded.body);
    return recorded.body;
  });
}

/** What `recordSessionOutcome` needs beyond the composed observations. */
export interface RecordSessionOutcomeInput {
  session: { id: string; tenantId: string; learnerId: string };
  plan: TutorLearningPlanV2;
  observations: SegmentObservationInput[];
  misconceptions: MisconceptionObservationInput[];
  supportsUsed: string[];
  /** The pinned pack (PF05 metadata; B07 PreK probes). */
  pinnedPack: ContentPack | undefined;
  /** Audit facts the caller already knows. */
  audit: { receiptBackedObservations: number; adultObservations: number };
}

export type RecordSessionOutcomeResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: 409 | 422; body: Record<string, unknown> };

/**
 * PF06 finalization boundary, shared by `POST …/outcome` (agent sessions)
 * and the K lesson completion (`POST /api/tutor/k-lessons/:id/complete`):
 * compose the FINAL record over the plan, enrich a provisional close record
 * in place (history kept, review anchor kept) or insert the first record,
 * claim every receipt exactly once, mark the plan completed, enqueue PreK
 * probe observations for a PRE_K pack, and audit — all in one transaction.
 * A final record replays idempotently for the same receipts; new evidence
 * after finalization is refused (correction review owns it).
 */
export async function recordSessionOutcome(
  db: any,
  request: FastifyRequest,
  input: RecordSessionOutcomeInput,
): Promise<RecordSessionOutcomeResult> {
  const { session, plan, observations, misconceptions, supportsUsed, pinnedPack } = input;
  const sessionId = session.id;
  const receiptKeys = observations
    .map((o) => o.linkage?.receiptKey)
    .filter((k): k is string => typeof k === "string");
  const priorExposedActivityIds = await loadPriorExposures(db, session.learnerId, plan.tutorKey, sessionId);

  let record: TutorOutcomeRecordV1;
  try {
    record = composeOutcomeRecord({
      plan,
      sessionId,
      observations,
      misconceptions,
      supportsUsed,
      contentPack: pinnedPack,
      priorExposedActivityIds,
      completeness: "final",
    });
  } catch (err) {
    if (err instanceof OutcomeError) {
      return { ok: false, status: 422, body: { error: err.message, code: "outcome_invalid" } };
    }
    throw err;
  }
  const segmentOf = new Map(observations.map((o) => [o.linkage?.receiptKey, o.segmentId]));
  const unverifiedObservations = observations
    .filter((o) => o.linkage && o.linkage.linkStatus !== "verified")
    .map((o) => ({ segmentId: o.segmentId, reasons: o.linkage!.unverifiedReasons }));

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const [existing] = await db
        .select()
        .from(tutorOutcomeRecords)
        .where(eq(tutorOutcomeRecords.sessionId, sessionId))
        .limit(1);

      if (existing && existing.completeness !== "provisional") {
        // Finalized: an identical evidence set replays; anything else is a
        // correction, not a silent second write.
        const claims = (await db
          .select()
          .from(tutorOutcomeReceiptClaims)
          .where(eq(tutorOutcomeReceiptClaims.outcomeRecordId, existing.id))) as Array<{ receiptKey: string }>;
        const claimed = new Set(claims.map((c) => c.receiptKey));
        // Pre-0321 final records carry no claims: compare by the receipt ids
        // their evidence cites instead (never assume equality).
        const legacyIds = new Set(
          claims.length > 0
            ? []
            : ((existing.document as TutorOutcomeRecordV1 | null)?.masteryEvidence ?? []).flatMap((e) =>
                e.signalSources.filter((src) => src.startsWith("receipt:")).map((src) => src.slice(8).toLowerCase()),
              ),
        );
        const same =
          claims.length > 0
            ? receiptKeys.length === claimed.size && receiptKeys.every((k) => claimed.has(k))
            : receiptKeys.every((k) => legacyIds.has(k.slice(k.indexOf(":") + 1)));
        if (same) {
          const doc = existing.document as TutorOutcomeRecordV1;
          return {
            ok: true,
            body: {
              created: false,
              replayed: true,
              outcomeRecordId: existing.id,
              completeness: "final",
              masterySummary: summarizeMastery(doc, plan),
              nextReviewAt: existing.nextReviewAt ? new Date(existing.nextReviewAt).toISOString() : null,
            },
          };
        }
        return {
          ok: false,
          status: 409,
          body: {
            error: "this session's outcome is already final; later evidence goes through correction review",
            code: "outcome_already_final",
            outcomeRecordId: existing.id,
          },
        };
      }

      const anchoredAt = new Date(record.retentionSchedule.anchoredAt ?? Date.now());
      const firstInterval = record.retentionSchedule.intervals[0];
      const computedNextReview = firstInterval
        ? new Date(anchoredAt.getTime() + firstInterval.afterDays * 24 * 60 * 60 * 1000)
        : null;

      try {
        const result = await db.transaction(async (tx: any) => {
          let outcomeRecordId: string;
          let nextReviewAt: Date | null;
          let enriched = false;
          let finalDoc = record;
          if (existing) {
            // Enrich the provisional close record: keep its retention anchor
            // (the review job already keys on it) and its history.
            const provisional = (existing.document ?? {}) as Partial<TutorOutcomeRecordV1>;
            finalDoc = {
              ...record,
              outcomeRecordId: provisional.outcomeRecordId ?? record.outcomeRecordId,
              retentionSchedule: provisional.retentionSchedule ?? record.retentionSchedule,
              supportsUsed: [...new Set([...(provisional.supportsUsed ?? []), ...record.supportsUsed])],
            };
            nextReviewAt = existing.nextReviewAt ? new Date(existing.nextReviewAt) : computedNextReview;
            const updated = await tx
              .update(tutorOutcomeRecords)
              .set({
                document: finalDoc,
                completeness: "final",
                summaryRevision: Number(existing.summaryRevision ?? 1) + 1,
                priorDocuments: sql`${tutorOutcomeRecords.priorDocuments} || ${JSON.stringify([provisional])}::jsonb`,
                nextReviewAt,
                planVersion: record.planVersion,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(tutorOutcomeRecords.id, existing.id),
                  eq(tutorOutcomeRecords.summaryRevision, Number(existing.summaryRevision ?? 1)),
                  eq(tutorOutcomeRecords.completeness, "provisional"),
                ),
              )
              .returning({ id: tutorOutcomeRecords.id });
            if (!updated || updated.length === 0) throw new OutcomeRace();
            outcomeRecordId = existing.id;
            enriched = true;
          } else {
            const [inserted] = await tx
              .insert(tutorOutcomeRecords)
              .values({
                tenantId: session.tenantId,
                learnerId: session.learnerId,
                sessionId,
                tutorKey: record.tutorKey,
                planId: record.planId,
                planVersion: record.planVersion,
                document: record,
                nextReviewAt: computedNextReview,
                completeness: "final",
              })
              .onConflictDoNothing({
                target: tutorOutcomeRecords.sessionId,
                // Arbiter = the PARTIAL unique index (migration 0280).
                where: sql`"session_id" IS NOT NULL`,
              })
              .returning();
            if (!inserted) throw new OutcomeRace();
            outcomeRecordId = inserted.id;
            nextReviewAt = computedNextReview;
          }
          // Canonical receipt consumption: one outcome per receipt, ever.
          for (const key of receiptKeys) {
            const claimed = await tx
              .insert(tutorOutcomeReceiptClaims)
              .values({
                tenantId: session.tenantId,
                learnerId: session.learnerId,
                receiptKey: key,
                outcomeRecordId,
                sessionId,
                segmentId: String(segmentOf.get(key) ?? "").slice(0, 96),
              })
              .onConflictDoNothing({
                target: [tutorOutcomeReceiptClaims.tenantId, tutorOutcomeReceiptClaims.receiptKey],
              })
              .returning({ id: tutorOutcomeReceiptClaims.id });
            if (!claimed || claimed.length === 0) {
              const [holder] = await tx
                .select()
                .from(tutorOutcomeReceiptClaims)
                .where(
                  and(
                    eq(tutorOutcomeReceiptClaims.tenantId, session.tenantId),
                    eq(tutorOutcomeReceiptClaims.receiptKey, key),
                  ),
                )
                .limit(1);
              if (!holder || holder.outcomeRecordId !== outcomeRecordId) throw new ReceiptAlreadyConsumed(key);
            }
          }
          await tx
            .update(tutorLearningPlans)
            .set({ status: "completed" })
            .where(
              and(
                eq(tutorLearningPlans.planId, plan.planId),
                eq(tutorLearningPlans.planVersion, plan.planVersion),
              ),
            );
          // B07: a plan composed from a PRE_K pack is a first-lesson probe —
          // every verified scorer observation on an observation-rubric
          // activity becomes ONE ladder observation for assessment-svc, in
          // this transaction (outbox), keyed per session+skill. Never mastery.
          let prekProbe: { enqueued: number; skillIds: string[]; observations: number } | null = null;
          if (pinnedPack) {
            const probes = planPrekProbes(plan, pinnedPack);
            if (probes.length > 0) {
              const prekObservations = collectPlanPrekProbeObservations(probes, observations, new Date());
              if (prekObservations.length > 0) {
                prekProbe = await enqueuePlanPrekProbeObservations(tx, {
                  tenantId: session.tenantId,
                  learnerId: session.learnerId,
                  sessionId,
                  pack: pinnedPack,
                  observations: prekObservations,
                });
              }
            }
          }
          await emitTutorAudit({
            db: tx,
            request,
            eventType: "TUTOR_OUTCOME_RECORD_WRITTEN",
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId,
            details: {
              outcomeRecordId,
              planId: record.planId,
              enrichedProvisional: enriched,
              masteryEvidence: record.masteryEvidence.length,
              transferEvidence: record.transferEvidence.length,
              misconceptionEvidence: record.misconceptionEvidence.length,
              receiptBackedObservations: input.audit.receiptBackedObservations,
              unverifiedObservations: unverifiedObservations.length,
              adultObservations: input.audit.adultObservations,
              ...(prekProbe ? { prekProbeObservations: prekProbe.observations, prekProbeSkills: prekProbe.skillIds, prekProbeRowsEnqueued: prekProbe.enqueued } : {}),
            },
          });
          return { outcomeRecordId, nextReviewAt, enriched, finalDoc, prekProbe };
        });
        return {
          ok: true,
          body: {
            created: !result.enriched,
            enriched: result.enriched,
            completeness: "final",
            outcomeRecordId: result.outcomeRecordId,
            masterySummary: summarizeMastery(result.finalDoc, plan),
            unverifiedObservations,
            nextReviewAt: result.nextReviewAt?.toISOString() ?? null,
            // B07: honest PreK evidence state — observations enqueued for
            // assessment-svc, never a mastery or placement claim.
            ...(result.prekProbe ? { prekProbeObservations: { skills: result.prekProbe.skillIds, observations: result.prekProbe.observations, enqueued: result.prekProbe.enqueued } } : {}),
          },
        };
      } catch (err) {
        if (err instanceof ReceiptAlreadyConsumed) {
          return {
            ok: false,
            status: 409,
            body: {
              error: "a referenced receipt already backs another outcome record",
              code: "receipt_already_consumed",
              receiptKey: err.receiptKey,
            },
          };
        }
        if (err instanceof OutcomeRace || isUniqueViolation(err)) continue; // re-read and reconcile
        throw err;
      }
    }
    return {
      ok: false,
      status: 409,
      body: {
        error: "the session outcome changed concurrently; retry",
        code: "outcome_conflict",
        retryable: true,
      },
    };
}

/** A concurrent close/outcome changed the record under us — re-read. */
class OutcomeRace extends Error {
  constructor() {
    super("outcome_race");
    this.name = "OutcomeRace";
  }
}

/** The receipt is already claimed by another outcome record. */
class ReceiptAlreadyConsumed extends Error {
  constructor(public readonly receiptKey: string) {
    super("receipt_already_consumed");
    this.name = "ReceiptAlreadyConsumed";
  }
}

/* --------------------------- body parsing ----------------------------- */

/** Roles whose unscored reports are accepted as adult observations and may
 *  escalate misconception status. LEARNER callers never reach this point. */
const ADULT_OBSERVER_ROLES = new Set([
  "PARENT",
  "TEACHER",
  "ADMIN",
  "DISTRICT_ADMIN",
  "PLATFORM_ADMIN",
  "service",
]);

function isAdultObserverCaller(request: FastifyRequest): boolean {
  const role = (request as { auth?: { role?: string } }).auth?.role;
  return typeof role === "string" && ADULT_OBSERVER_ROLES.has(role);
}

const ADULT_RESULTS = new Set(["demonstrated", "partial", "not_yet"]);

/** Adult observations: a note-free result per segment. Mapped so the
 *  composer derives the same result label; channel is forced supported and
 *  the origin keeps them out of independent mastery counts. */
function parseAdultObservations(raw: unknown[]): SegmentObservationInput[] {
  const out: SegmentObservationInput[] = [];
  for (const entry of raw.slice(0, 40)) {
    if (entry === null || typeof entry !== "object") continue;
    const o = entry as Record<string, unknown>;
    if (typeof o.segmentId !== "string" || !ADULT_RESULTS.has(String(o.result))) continue;
    const result = String(o.result);
    out.push({
      segmentId: o.segmentId,
      origin: "adult_observation",
      isCorrect: result === "demonstrated",
      score: result === "partial" ? 0.5 : undefined,
      responseMethod: typeof o.responseMethod === "string" ? o.responseMethod : undefined,
      observationDigest: "adult_observation",
      observedAt: typeof o.observedAt === "string" ? o.observedAt : new Date().toISOString(),
    });
  }
  return out;
}

function parseMisconceptions(
  raw: unknown,
  tutorKey: string,
  opts: { adultCaller: boolean; receiptSegments: Set<string> },
): MisconceptionObservationInput[] {
  if (!Array.isArray(raw)) return [];
  const out: MisconceptionObservationInput[] = [];
  for (const entry of raw.slice(0, 40)) {
    if (entry === null || typeof entry !== "object") continue;
    const m = entry as Record<string, unknown>;
    if (
      typeof m.misconceptionId !== "string" ||
      !m.misconceptionId.startsWith(`${tutorKey}.`) ||
      typeof m.skillId !== "string"
    ) {
      continue;
    }
    const segmentId = typeof m.segmentId === "string" ? m.segmentId : undefined;
    const receiptBacked = segmentId !== undefined && opts.receiptSegments.has(segmentId);
    // Model-hypothesis ceiling: without an adult caller or a resolved
    // receipt on the same segment, a client cannot escalate past
    // "suspected" — confirmed misconceptions drive remediation planning.
    const escalationAllowed = opts.adultCaller || receiptBacked;
    const requested =
      m.status === "confirmed" || m.status === "remediated" || m.status === "ruled_out"
        ? m.status
        : "suspected";
    const status = escalationAllowed ? requested : "suspected";
    out.push({
      misconceptionId: m.misconceptionId,
      skillId: m.skillId,
      segmentId,
      origin: opts.adultCaller
        ? "adult_observation"
        : receiptBacked
          ? "deterministic_scorer"
          : "model_hypothesis",
      observationDigest:
        typeof m.observationDigest === "string" ? m.observationDigest.slice(0, 64) : "unreported",
      confidence:
        typeof m.confidence === "number" && m.confidence >= 0 && m.confidence <= 1
          ? m.confidence
          : 0.5,
      status,
      observedAt: typeof m.observedAt === "string" ? m.observedAt : new Date().toISOString(),
    });
  }
  return out;
}
