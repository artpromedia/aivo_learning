/**
 * The tutor-svc resolver for a session's `teaching-contract/1`.
 *
 * Agent open, every NEW agent turn, resume on another device and a
 * mid-session plan change all go through here, so the grade, subject,
 * objective and required supports a turn is composed from are resolved one
 * way — through the shared governed lookup (@aivo/db lookupGoverningProfile),
 * the governed instructional context and the @aivo/pedagogy builder.
 *
 * What this module guarantees:
 *
 *   - Authority first. A withdrawn or expired authority, or a profile that
 *     cannot be read, is a typed refusal BEFORE any instructional processing
 *     — the same two outcomes agent open, chat and homework already answer.
 *     None on file stays a legitimate, plannable outcome.
 *   - The required floor. Approved required supports are carried with their
 *     authority and are re-applied to any brain snapshot a turn refreshes,
 *     so a fresh brain read can never drop them.
 *   - Honest refusal. A required input support that no allowed response mode
 *     can deliver refuses the contract (`required_support_unavailable`): a
 *     recoverable access barrier, never a weakened requirement and never a
 *     wrong answer.
 *   - Stable history. `refreshSessionTeaching` compares the authority the
 *     held contract was built under with the current one. An identical
 *     authority inside the freshness window changes nothing; a corrected
 *     revision or a changed support produces a new contract for the next
 *     new turn. A settled turn is replayed by the orchestrator before this
 *     is ever consulted, so its receipt never changes.
 */
import { and, eq } from "drizzle-orm";
import { iepGoals, learners, lookupGoverningProfile, readEffectiveCanonicalIepSupports, type GoverningProfileLookup, type GovernedIepSupports } from "@aivo/db";
import { readTenantIepPlane } from "./iep-plane.js";
import {
  TUTOR_SUBJECTS,
  canonicalizeSubject,
  computeTeachingContractDigest,
  isTeachingContract,
  isTeachingContractFresh,
  sha256Hex,
  stableStringify,
  teachingContractChanges,
  type AccessPlanResponseMode,
  type PriorResponseClass,
  type SubjectId,
  type TeachingContract,
  type TeachingContractChange,
} from "@aivo/aivo-intelligence-contracts";
import { buildTeachingContract, type TeachingContractObjectiveInput } from "@aivo/pedagogy";
import type { BrainContextFetch } from "./brain.js";
import { resolveGovernedInstructionalContext } from "./instructional-context.js";

/** Verified approved IEP goal binding attached to an individualized session. */
export interface SessionIepGoalBinding {
  goalId: string;
  iepProfileId: string | null;
  domain: string | null;
  baseline: string | null;
  targetCriteria: string | null;
  planRevisionId: string;
  profileVersion: number;
  permittedSupports: string[];
  /**
   * Canonical plane only: the school version the goal belongs to, so a
   * lesson can prove which version it taught under. An amendment creates a
   * new goal row; `continuesGoalId` links it to the goal it continues.
   */
  iepSourceVersionId?: string | null;
  iepSourceContentHash?: string | null;
  continuesGoalId?: string | null;
}

/** What an agent session holds about its teaching scope (in `agent_state`). */
export interface SessionTeaching {
  contract: TeachingContract;
  /**
   * Digest of the AUTHORITY the contract was built under (profile status,
   * revision, version and required accommodations with their sources). A
   * cheap per-turn comparison: equal key + fresh contract = nothing changed.
   */
  authorityKey: string;
  /**
   * The approved required accommodation tokens, verbatim. They never fade
   * and are re-applied to every brain snapshot a turn refreshes.
   */
  requiredAccommodations: string[];
  /** The subject the session asked for (any spelling), for re-resolution. */
  subjectRequested: string;
  /** Surface capabilities recorded when this contract was built, when declared. */
  offeredResponseModes?: AccessPlanResponseMode[] | null;
  /** Verified IEP goal binding when the contract targets `approved_individualized`. */
  iepGoalBinding?: SessionIepGoalBinding | null;
}

export type SessionTeachingRefusalCode =
  | "profile_authority_withdrawn"
  | "profile_temporarily_unavailable"
  | "required_support_unavailable"
  | "individualized_authority_required"
  | "iep_goal_not_found_or_inactive";

export interface SessionTeachingRefusal {
  status: "refused";
  code: SessionTeachingRefusalCode;
  httpStatus: 404 | 409 | 503;
  retryable: boolean;
  /** Closed reason (`consent_withdrawn`, `consent_expired`, …) when known. */
  reason?: string;
  /** Required supports that could not be delivered, when that is the cause. */
  undeliverable?: string[];
}

export type SessionTeachingResolution =
  | { status: "resolved"; teaching: SessionTeaching; changes: TeachingContractChange[] }
  /** The held contract still stands: same authority, still fresh. */
  | { status: "unchanged"; teaching: SessionTeaching }
  | SessionTeachingRefusal
  /**
   * No contract could be built (no canonical subject, or the builder's own
   * validation refused it). The turn runs on its legacy fields, labelled as
   * such on the receipt — and the required floor still applies.
   */
  | { status: "unavailable"; reason: string; requiredAccommodations: string[] };

/** Canonical + client-alias normalizer for `offeredResponseModes` / clientCapabilities. */
const OFFERED_MODE_ALIASES: Readonly<Record<string, AccessPlanResponseMode>> = {
  touch: "touch",
  tap: "touch",
  selection: "touch",
  pointing: "touch",
  typing: "typing",
  keyboard: "typing",
  text: "typing",
  type: "typing",
  speech: "speech",
  verbal: "speech",
  voice: "speech",
  aac: "aac",
  aac_symbol: "aac",
  switch: "switch",
  switch_scan: "switch",
  switch_access: "switch",
  eye_gaze: "eye_gaze",
  partner_assisted: "partner_assisted",
};

export function normalizeOfferedResponseModes(raw: unknown): AccessPlanResponseMode[] | null {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  const out = new Set<AccessPlanResponseMode>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const key = item.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const mapped = OFFERED_MODE_ALIASES[key];
    if (mapped) out.add(mapped);
  }
  return [...out].sort();
}

function sameModes(
  a: readonly AccessPlanResponseMode[] | null | undefined,
  b: readonly AccessPlanResponseMode[] | null | undefined,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const sa = [...new Set(a)].sort();
  const sb = [...new Set(b)].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}

/** The learner-facing refusal body, matching `governedRefusal`. */
export function sessionTeachingRefusalBody(refusal: SessionTeachingRefusal): {
  error: string;
  code: SessionTeachingRefusalCode;
  retryable: boolean;
  workPreserved: true;
  reason?: string;
  undeliverableSupports?: string[];
  recovery?: { action: string; message: string };
} {
  return {
    error: refusal.code,
    code: refusal.code,
    retryable: refusal.retryable,
    // The learner's answer is already recorded by the lesson shell; refusing
    // the tutor's next move discards nothing.
    workPreserved: true,
    ...(refusal.reason ? { reason: refusal.reason } : {}),
    ...(refusal.undeliverable?.length ? { undeliverableSupports: [...refusal.undeliverable] } : {}),
    ...(refusal.code === "required_support_unavailable"
      ? {
          recovery: {
            action: "use_approved_equivalent",
            message:
              "A required way of responding is not available here. Continue in a lesson that supports it, or with an adult providing the approved equivalent. No answer was marked wrong.",
          },
        }
      : {}),
  };
}

/**
 * The subject a session is FOR. A tutor that owns more than one subject
 * (Sage: reading and writing; Compass: executive function and life skills)
 * no longer always means its first: a requested subject the tutor owns is
 * honoured. Choosing among a tutor's own subjects is a selection, not a
 * privilege — unlike a grade, it cannot raise or lower anything — so it is
 * accepted from any caller. Anything else falls to the tutor's first
 * subject, and the contract records `tutor_default`.
 */
export function resolveSessionSubject(tutorKey: string, requested: unknown): { requested: string; canonical: SubjectId | null } {
  const owned = (TUTOR_SUBJECTS as Record<string, readonly SubjectId[]>)[tutorKey] ?? [];
  const asked = typeof requested === "string" ? requested.trim() : "";
  const canonical = asked ? canonicalizeSubject(asked) : null;
  if (canonical && owned.includes(canonical)) return { requested: asked, canonical };
  const fallback = owned[0] ?? null;
  return { requested: fallback ?? (asked || "math"), canonical: fallback };
}

/** Digest of the authority a contract is built under. No learner identity. */
export function teachingAuthorityKey(lookup: Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>): string {
  const required = [...(lookup.requiredAccommodationSources ?? [])]
    .map((s) => ({ token: String(s.accommodation), authority: String(s.authority) }))
    .sort((a, b) => (a.token + a.authority).localeCompare(b.token + b.authority));
  const body =
    lookup.status === "approved"
      ? {
          status: "approved",
          revisionId: String(lookup.revision.id),
          profileVersion: Number(lookup.revision.profileVersion),
          required,
        }
      : required.length > 0
        ? { status: "none_on_file", required }
        : { status: "none_on_file" };
  return `sha256:${sha256Hex(stableStringify(body))}`;
}

function refusalFor(lookup: Extract<GoverningProfileLookup, { status: "authority_withdrawn" | "temporarily_unavailable" }>): SessionTeachingRefusal {
  if (lookup.status === "authority_withdrawn") {
    return { status: "refused", code: "profile_authority_withdrawn", httpStatus: 409, retryable: false, reason: lookup.reason };
  }
  return { status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true };
}

export interface ApprovedIepGoalRecord {
  id: string;
  learnerId: string;
  iepProfileId: string | null;
  goalText: string;
  domain: string | null;
  baseline: string | null;
  targetCriteria: string | null;
  status: string | null;
}

export interface ResolveSessionTeachingArgs {
  tenantId: string;
  learnerId: string;
  tutorKey: string;
  /** The subject the session asked for (any spelling). */
  subjectRequested: string;
  /** The bound objective, once a plan exists. Its subject wins. */
  objective?: (TeachingContractObjectiveInput & { subjectId?: string | null }) | null;
  /**
   * Optional active IEP goal ID to bind as `kind: "approved_individualized"`.
   * Refused fail-closed unless `lookup.status === "approved"` and the goal
   * exists, belongs to `learnerId`, and has `status === "active"`.
   */
  iepGoalId?: string | null;
  /** Optional injectable IEP goal loader for unit tests. */
  loadIepGoal?: (args: { learnerId: string; iepGoalId: string }) => Promise<ApprovedIepGoalRecord | null>;
  /** Optional injectable plane resolver for unit tests (default reads district_settings). */
  readIepPlane?: (db: any, tenantId: string) => Promise<"canonical" | "legacy" | null>;
  /** Optional injectable canonical reader for unit tests (default `@aivo/db` readEffectiveCanonicalIepSupports). */
  loadCanonicalIepSupports?: (db: any, input: { tenantId: string; learnerId: string }) => Promise<GovernedIepSupports>;
  /**
   * Response modes offered by the learner's current client surface.
   * Intersected with the learner's verified modes; if an approved required
   * support (e.g. AAC or switch) has no deliverable mode left, the contract
   * refuses with 409 `required_support_unavailable`.
   */
  offeredResponseModes?: readonly AccessPlanResponseMode[] | null;
  /** Lesson language named on the session or turn, when not the default. */
  responseLanguage?: string | null;
  /** The shared lookup, when the route already performed it. */
  lookup?: GoverningProfileLookup;
  brainFetch?: (learnerId: string) => Promise<BrainContextFetch>;
  /** The learner row's stored grade, when the route already loaded it. */
  learnerGradeLevel?: string | null;
  /** The contract the session currently holds, to report what changed. */
  held?: SessionTeaching | null;
  now?: Date;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolve an explicitly requested IEP goal into an `approved_individualized`
 * objective input + binding record. Refuses fail-closed if the learner does
 * not hold an approved governing profile or if the goal is missing/inactive.
 */
export async function resolveApprovedIepGoalObjective(
  db: any,
  args: {
    tenantId?: string;
    learnerId: string;
    iepGoalId: string;
    lookup: Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;
    loadIepGoal?: ResolveSessionTeachingArgs["loadIepGoal"];
    readIepPlane?: ResolveSessionTeachingArgs["readIepPlane"];
    loadCanonicalIepSupports?: ResolveSessionTeachingArgs["loadCanonicalIepSupports"];
  },
): Promise<
  | {
      status: "ok";
      objective: TeachingContractObjectiveInput & { subjectId?: string | null };
      binding: SessionIepGoalBinding;
    }
  | SessionTeachingRefusal
> {
  if (args.lookup.status !== "approved") {
    return {
      status: "refused",
      code: "individualized_authority_required",
      httpStatus: 409,
      retryable: false,
      reason: "approved_governing_profile_required_for_iep_goal",
    };
  }
  const goalId = args.iepGoalId.trim();
  if (!goalId) {
    return {
      status: "refused",
      code: "iep_goal_not_found_or_inactive",
      httpStatus: 404,
      retryable: false,
      reason: "empty_iep_goal_id",
    };
  }
  // Which store owns this tenant's plan. An injected legacy loader with no
  // injected plane resolver pins the legacy plane (unit-test convention).
  const plane =
    args.tenantId && (args.readIepPlane || !args.loadIepGoal)
      ? await (args.readIepPlane ?? readTenantIepPlane)(db, args.tenantId)
      : "legacy";
  if (plane === null) {
    return { status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true, reason: "iep_plane_unreadable" };
  }
  if (plane === "canonical") {
    // Cut-over tenant: only a goal of the version IN FORCE today may govern
    // (same selector as the family overview, staff readiness and Discovery).
    // A goal of a superseded or not-yet-effective version is refused, and a
    // retired legacy `iep_goals` row never binds.
    const supports = await (args.loadCanonicalIepSupports ?? readEffectiveCanonicalIepSupports)(db, { tenantId: args.tenantId!, learnerId: args.learnerId });
    const link = supports.source ? supports.goals.find((g) => g.goalId === goalId) : undefined;
    if (!link || !supports.source) {
      return {
        status: "refused",
        code: "iep_goal_not_found_or_inactive",
        httpStatus: 404,
        retryable: false,
        reason: supports.source ? "iep_goal_not_in_version_in_force" : "no_iep_version_in_force",
      };
    }
    return {
      status: "ok",
      objective: {
        kind: "approved_individualized",
        targetObjectiveId: `iep-goal:${link.goalId}`,
        standardCode: null,
        framework: "IDEA_IEP",
        jurisdiction: null,
        individualizedAuthority: "iep",
        subjectId: link.domain ? canonicalizeSubject(link.domain) : null,
      },
      binding: {
        goalId: link.goalId,
        iepProfileId: null,
        domain: link.domain,
        // Goal statements stay in the school record: the binding carries the
        // link and provenance, not raw IEP text.
        baseline: null,
        targetCriteria: null,
        planRevisionId: String(args.lookup.revision.id),
        profileVersion: Number(args.lookup.revision.profileVersion),
        permittedSupports: [...args.lookup.requiredAccommodations],
        iepSourceVersionId: supports.source.versionId,
        iepSourceContentHash: supports.source.contentHash,
        continuesGoalId: link.continuesGoalId,
      },
    };
  }

  let goal: ApprovedIepGoalRecord | null = null;
  if (args.loadIepGoal) {
    goal = await args.loadIepGoal({ learnerId: args.learnerId, iepGoalId: goalId });
  } else if (UUID_RE.test(goalId)) {
    const rows = (await db
      .select({
        id: iepGoals.id,
        learnerId: iepGoals.learnerId,
        iepProfileId: iepGoals.iepProfileId,
        goalText: iepGoals.goalText,
        domain: iepGoals.domain,
        baseline: iepGoals.baseline,
        targetCriteria: iepGoals.targetCriteria,
        status: iepGoals.status,
      })
      .from(iepGoals)
      .where(and(eq(iepGoals.id, goalId), eq(iepGoals.learnerId, args.learnerId)))
      .limit(1)) as ApprovedIepGoalRecord[];
    goal = rows?.[0] ?? null;
  }
  if (!goal || goal.learnerId !== args.learnerId || String(goal.status ?? "").toLowerCase() !== "active") {
    return {
      status: "refused",
      code: "iep_goal_not_found_or_inactive",
      httpStatus: 404,
      retryable: false,
      reason: "iep_goal_missing_or_not_active",
    };
  }
  const domainSubject = goal.domain ? canonicalizeSubject(goal.domain) : null;
  return {
    status: "ok",
    objective: {
      kind: "approved_individualized",
      targetObjectiveId: `iep-goal:${goal.id}`,
      standardCode: null,
      framework: "IDEA_IEP",
      jurisdiction: null,
      individualizedAuthority: "iep",
      subjectId: domainSubject,
    },
    binding: {
      goalId: String(goal.id),
      iepProfileId: goal.iepProfileId ? String(goal.iepProfileId) : null,
      domain: goal.domain ?? null,
      baseline: goal.baseline ?? null,
      targetCriteria: goal.targetCriteria ?? null,
      planRevisionId: String(args.lookup.revision.id),
      profileVersion: Number(args.lookup.revision.profileVersion),
      permittedSupports: [...args.lookup.requiredAccommodations],
    },
  };
}

/**
 * Resolve the teaching contract for a session scope. Performs the governed
 * lookup (unless one is supplied), resolves the instructional context for
 * the subject, and builds the contract.
 */
export async function resolveSessionTeaching(db: any, args: ResolveSessionTeachingArgs): Promise<SessionTeachingResolution> {
  const now = args.now ?? new Date();
  const lookup = args.lookup ?? (await lookupGoverningProfile(db, { tenantId: args.tenantId, learnerId: args.learnerId }));
  if (lookup.status === "authority_withdrawn" || lookup.status === "temporarily_unavailable") return refusalFor(lookup);

  const required = [...(lookup.requiredAccommodations ?? [])];
  // From here the AUTHORITY is known: the profile outcome and its required
  // supports were read. A failure below (the brain, the learner row, the
  // builder) is not an unreadable authority and does not refuse the turn —
  // it yields `unavailable`, which keeps the required floor and labels the
  // turn as running on legacy fields.
  try {
    return await buildFromAuthority(db, args, lookup, required, now);
  } catch {
    return { status: "unavailable", reason: "resolution_error", requiredAccommodations: required };
  }
}

async function buildFromAuthority(
  db: any,
  args: ResolveSessionTeachingArgs,
  lookup: Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>,
  required: string[],
  now: Date,
): Promise<SessionTeachingResolution> {
  let effectiveObjective = args.objective ?? null;
  let iepGoalBinding: SessionIepGoalBinding | null = args.held?.iepGoalBinding ?? null;

  if (args.iepGoalId) {
    const resolvedIep = await resolveApprovedIepGoalObjective(db, {
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      iepGoalId: args.iepGoalId,
      lookup,
      loadIepGoal: args.loadIepGoal,
      readIepPlane: args.readIepPlane,
      loadCanonicalIepSupports: args.loadCanonicalIepSupports,
    });
    if (resolvedIep.status === "refused") return resolvedIep;
    effectiveObjective = resolvedIep.objective;
    iepGoalBinding = resolvedIep.binding;
  } else if (effectiveObjective?.kind === "approved_individualized" && lookup.status !== "approved") {
    return {
      status: "refused",
      code: "individualized_authority_required",
      httpStatus: 409,
      retryable: false,
      reason: "approved_governing_profile_required_for_individualized_objective",
    };
  }

  // The objective's subject decides which per-subject context is resolved:
  // a Sage session bound to a writing objective is taught from the writing
  // placement, not the reading one.
  const session = resolveSessionSubject(args.tutorKey, effectiveObjective?.subjectId ?? args.subjectRequested);
  const governed = await resolveGovernedInstructionalContext(db, {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    subject: session.requested,
    brainFetch: args.brainFetch,
    lookup,
  });
  if (governed.status === "authority_withdrawn") {
    return { status: "refused", code: "profile_authority_withdrawn", httpStatus: 409, retryable: false, reason: governed.reason };
  }
  if (governed.status === "temporarily_unavailable") {
    return { status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true };
  }

  let learnerGrade = args.learnerGradeLevel ?? null;
  if (learnerGrade === null) {
    try {
      const rows = (await db
        .select({ gradeLevel: learners.gradeLevel })
        .from(learners)
        .where(eq(learners.id, args.learnerId))
        .limit(1)) as Array<{ gradeLevel: string | null }>;
      learnerGrade = rows?.[0]?.gradeLevel ?? null;
    } catch {
      // An unreadable learner row leaves the grade unknown — never guessed.
      learnerGrade = null;
    }
  }

  const objectiveSubject = effectiveObjective?.subjectId ?? null;
  let objective: TeachingContractObjectiveInput | null = null;
  if (effectiveObjective) {
    const { subjectId: _subject, ...rest } = effectiveObjective;
    objective = rest;
  }
  const offeredResponseModes =
    args.offeredResponseModes !== undefined
      ? (args.offeredResponseModes ? [...args.offeredResponseModes] : null)
      : (args.held?.offeredResponseModes ?? null);

  const built = buildTeachingContract({
    resolvedAt: now.toISOString(),
    context: governed.context,
    subject: {
      requested: args.subjectRequested || session.requested,
      objectiveSubject,
      tutorKey: args.tutorKey,
    },
    // Raw stored spellings: the governed context has already floored Pre-K
    // to K, so the exact grade is read from the sources themselves.
    enrolledGradeCandidates: [
      { value: lookup.status === "approved" ? lookup.revision.enrolledGrade : null, source: "governed_revision" },
      { value: learnerGrade, source: "learner_record" },
    ],
    plan:
      lookup.status === "approved"
        ? {
            status: "approved",
            revisionId: String(lookup.revision.id),
            profileVersion: Number(lookup.revision.profileVersion),
            required: lookup.requiredAccommodationSources.map((s) => ({ token: String(s.accommodation), authority: String(s.authority) })),
          }
        : {
            status: "none_on_file",
            required: (lookup.requiredAccommodationSources ?? []).map((s) => ({
              token: String(s.accommodation),
              authority: String(s.authority),
            })),
          },
    objective,
    offeredResponseModes,
    language: args.responseLanguage ? { requestedResponse: args.responseLanguage, actualResponse: args.responseLanguage } : null,
  });

  if (!built.ok) {
    if (built.code === "required_mode_unsupported") {
      return { status: "refused", code: "required_support_unavailable", httpStatus: 409, retryable: false, undeliverable: built.undeliverable ?? [] };
    }
    return { status: "unavailable", reason: built.code, requiredAccommodations: required };
  }
  const teaching: SessionTeaching = {
    contract: built.contract,
    authorityKey: teachingAuthorityKey(lookup),
    requiredAccommodations: required,
    subjectRequested: args.subjectRequested || session.requested,
    ...(offeredResponseModes !== null ? { offeredResponseModes } : {}),
    ...(iepGoalBinding && built.contract.objective.kind === "approved_individualized"
      ? { iepGoalBinding }
      : {}),
  };
  return {
    status: "resolved",
    teaching,
    changes: args.held ? teachingContractChanges(args.held.contract, built.contract) : ["none"],
  };
}

export type HeldIepGoalReconciliation =
  | { action: "keep" }
  | { action: "rebind"; goalId: string }
  | { action: "refuse"; reason: "no_iep_version_in_force" | "iep_goal_removed_by_amendment" };

/**
 * Pure: is a held canonical goal binding still the school's current goal?
 * Amendments copy goals forward as NEW rows that record `continuesGoalId`.
 * A held goal that the version in force continues is rebound to its
 * successor (with the new version's provenance); a goal the amendment did
 * not carry forward stops governing the lesson. Legacy-plane bindings carry
 * no `iepSourceVersionId` and are left alone.
 */
export function reconcileHeldIepGoalBinding(binding: SessionIepGoalBinding, supports: GovernedIepSupports): HeldIepGoalReconciliation {
  if (!binding.iepSourceVersionId) return { action: "keep" };
  if (!supports.source) return { action: "refuse", reason: "no_iep_version_in_force" };
  if (supports.source.versionId === binding.iepSourceVersionId) return { action: "keep" };
  const successor =
    supports.goals.find((g) => g.goalId === binding.goalId) ??
    supports.goals.find((g) => g.continuesGoalId === binding.goalId);
  return successor ? { action: "rebind", goalId: successor.goalId } : { action: "refuse", reason: "iep_goal_removed_by_amendment" };
}

/**
 * Re-resolve authority and the required-support version before a NEW turn,
 * on resume, on another device, or after a mid-session change.
 *
 * The governed lookup runs every time (two indexed reads). The full
 * re-resolution — which fetches the brain — runs only when the authority
 * changed, the client's offered response modes changed, or the held contract
 * is past its freshness window.
 */
export async function refreshSessionTeaching(
  db: any,
  args: Omit<ResolveSessionTeachingArgs, "lookup" | "subjectRequested" | "objective"> & { held: SessionTeaching | null; subjectRequested?: string },
): Promise<SessionTeachingResolution> {
  const now = args.now ?? new Date();
  const lookup = await lookupGoverningProfile(db, { tenantId: args.tenantId, learnerId: args.learnerId });
  if (lookup.status === "authority_withdrawn" || lookup.status === "temporarily_unavailable") return refusalFor(lookup);
  const held = args.held;

  // A held canonical goal binding is re-checked against the school version
  // in force on every turn. The governing-profile authority key does not
  // move when the school amends the IEP, so without this a session kept
  // teaching to V1's goal after V2 took effect.
  let reboundGoalId: string | null = null;
  if (held?.iepGoalBinding?.iepSourceVersionId) {
    const supports = await (args.loadCanonicalIepSupports ?? readEffectiveCanonicalIepSupports)(db, { tenantId: args.tenantId, learnerId: args.learnerId });
    const verdict = reconcileHeldIepGoalBinding(held.iepGoalBinding, supports);
    if (verdict.action === "refuse") {
      return { status: "refused", code: "iep_goal_not_found_or_inactive", httpStatus: 409, retryable: false, reason: verdict.reason };
    }
    if (verdict.action === "rebind") reboundGoalId = verdict.goalId;
  }

  const surfaceChanged =
    args.offeredResponseModes !== undefined &&
    !sameModes(args.offeredResponseModes, held?.offeredResponseModes ?? null);
  if (
    held &&
    !reboundGoalId &&
    !surfaceChanged &&
    held.authorityKey === teachingAuthorityKey(lookup) &&
    isTeachingContractFresh(held.contract, now)
  ) {
    return { status: "unchanged", teaching: held };
  }
  const heldObjective = held?.contract.objective;
  return resolveSessionTeaching(db, {
    ...args,
    now,
    lookup,
    // The successor goal is re-validated through the same canonical check
    // as a fresh binding, so the new provenance is recorded.
    ...(reboundGoalId ? { iepGoalId: reboundGoalId } : {}),
    offeredResponseModes:
      args.offeredResponseModes !== undefined
        ? args.offeredResponseModes
        : (held?.offeredResponseModes ?? null),
    subjectRequested: held?.subjectRequested ?? args.subjectRequested ?? resolveSessionSubject(args.tutorKey, null).requested,
    // The session's bound objective and language survive a re-resolution.
    objective:
      heldObjective && heldObjective.kind !== "none"
        ? {
            kind: heldObjective.kind,
            targetObjectiveId: heldObjective.targetObjectiveId,
            standardCode: heldObjective.standardCode,
            framework: heldObjective.framework,
            jurisdiction: heldObjective.jurisdiction,
            packId: heldObjective.packId,
            packVersion: heldObjective.packVersion,
            sourceDigest: heldObjective.sourceDigest,
            prerequisiteId: heldObjective.prerequisiteId,
            individualizedAuthority: heldObjective.individualizedAuthority,
            subjectId: held.contract.subject.id,
          }
        : null,
    responseLanguage: args.responseLanguage ?? (held && held.contract.language.actualResponse !== "en" ? held.contract.language.actualResponse : null),
  });
}

/**
 * R17: Output alignment & credit verification guard.
 * Checks that any turn output claiming progress/credit matches the bound
 * contract objective, used a response mode permitted by the contract, and
 * respects the contract's scoring mode before credit is entered.
 */
export function verifyTurnOutputAlignment(
  contract: TeachingContract,
  output: {
    objectiveId?: string | null;
    responseModeUsed?: AccessPlanResponseMode | null;
    creditClaimed?: boolean;
  },
): { aligned: boolean; creditAllowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (output.objectiveId && contract.objective.kind !== "none") {
    const allowedIds = new Set(
      [contract.objective.targetObjectiveId, contract.objective.prerequisiteId].filter(
        (v): v is string => typeof v === "string" && v.length > 0,
      ),
    );
    if (allowedIds.size > 0 && !allowedIds.has(output.objectiveId)) {
      reasons.push(`objective_mismatch:expected=${[...allowedIds].join("|")}:got=${output.objectiveId}`);
    }
  }
  if (
    output.responseModeUsed &&
    !contract.communication.allowedResponseModes.includes(output.responseModeUsed)
  ) {
    reasons.push(`unsupported_response_mode:${output.responseModeUsed}`);
  }
  if (output.creditClaimed === true && contract.scoring.mode !== "scored") {
    reasons.push(`scoring_unavailable:${contract.scoring.reason ?? contract.scoring.mode}`);
  }
  return {
    aligned: reasons.length === 0,
    creditAllowed: reasons.length === 0 && contract.scoring.mode === "scored",
    reasons,
  };
}

/** Parse a persisted `SessionTeaching`; anything not exactly valid is null. */
export function parseSessionTeaching(raw: unknown): SessionTeaching | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Partial<SessionTeaching>;
  if (typeof t.authorityKey !== "string" || typeof t.subjectRequested !== "string") return null;
  if (!Array.isArray(t.requiredAccommodations) || !t.requiredAccommodations.every((a) => typeof a === "string")) return null;
  // A stored contract is re-validated: a tampered or truncated one is never used.
  if (!isTeachingContract(t.contract)) return null;
  const offered = normalizeOfferedResponseModes(t.offeredResponseModes);
  const iepBinding =
    t.iepGoalBinding &&
    typeof t.iepGoalBinding === "object" &&
    typeof t.iepGoalBinding.goalId === "string" &&
    typeof t.iepGoalBinding.planRevisionId === "string"
      ? t.iepGoalBinding
      : null;
  return {
    contract: t.contract,
    authorityKey: t.authorityKey,
    requiredAccommodations: [...t.requiredAccommodations],
    subjectRequested: t.subjectRequested,
    ...(offered !== null ? { offeredResponseModes: offered } : {}),
    ...(iepBinding ? { iepGoalBinding: iepBinding } : {}),
  };
}

/**
 * Re-apply the required floor to a brain snapshot. Every place a turn reads
 * or refreshes the brain passes through here, so a raw brain-svc read that
 * lacks the approved supports can never displace them.
 */
export function applyRequiredFloorToBrain<T extends Record<string, unknown>>(brain: T, requiredAccommodations: readonly string[] | null | undefined): T {
  if (!requiredAccommodations || requiredAccommodations.length === 0) return brain;
  const active = Array.isArray(brain.active_accommodations) ? (brain.active_accommodations as unknown[]).filter((a): a is string => typeof a === "string") : [];
  return {
    ...brain,
    active_accommodations: [...new Set([...active, ...requiredAccommodations])],
    required_accommodations: [...new Set(requiredAccommodations)],
  };
}

/**
 * The contract for ONE turn: the session's contract with the class of the
 * learner's verified previous response. The response class comes from the
 * lesson shell's server verdict, never from the request body or from model
 * text. Re-sealed, so the turn's digest is exact; the cache scope ignores
 * the prior response and is unchanged.
 */
export function contractForTurn(
  contract: TeachingContract,
  verdict: { isCorrect: boolean; hintsUsed?: number; scaffoldsUsed?: number; misconceptionId?: string | null; inaccessible?: boolean } | null,
): TeachingContract {
  if (!verdict) return contract;
  const supported = (verdict.hintsUsed ?? 0) > 0 || (verdict.scaffoldsUsed ?? 0) > 0;
  const responseClass: PriorResponseClass = verdict.inaccessible
    ? "inaccessible"
    : verdict.isCorrect
      ? supported
        ? "correct_supported"
        : "correct_independent"
      : verdict.misconceptionId
        ? "misconception"
        : "incorrect";
  const next: TeachingContract = {
    ...contract,
    priorResponse: { class: responseClass, misconceptionId: responseClass === "misconception" ? (verdict.misconceptionId ?? null) : null },
  };
  return { ...next, digest: computeTeachingContractDigest(next) };
}

/* ------------------------- Session delivery level ------------------------ */

export type SessionDeliveryLevelSource =
  | "trusted_service_override"
  | "governed_subject_context"
  | "brain_subject_level"
  | "brain_alignment_subject_level"
  | "brain_aggregate_level"
  | "grade_band"
  | "default";

function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function inner(obj: unknown, camel: string, snake: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  const record = obj as Record<string, unknown>;
  return record[camel] !== undefined ? record[camel] : record[snake];
}

/**
 * The delivery level an agent session runs at.
 *
 * It replaces the second resolver's precedence for agent open, which tried
 * the learner's AGGREGATE level before the subject's own alignment entry,
 * forwarded whatever spelling was stored, and ended in a literal "3".
 *
 *   1. a validated trusted-service override;
 *   2. the governed per-subject context (the same band the plan is selected
 *      at, so planning and delivery cannot disagree);
 *   3. the brain's per-subject level, then the alignment's per-subject level
 *      — a subject's own level always precedes an aggregate;
 *   4. the brain's aggregate level;
 *   5. the stored grade band;
 *   6. unresolved.
 *
 * Every value is normalized: an unparseable stored spelling is skipped,
 * never forwarded. `normalize` is the service's grade normalizer, which
 * keeps Pre-K as its own level.
 *
 * When nothing resolves the result is `resolved: false`. The readability
 * guardrail still needs a level, so `level` carries the legacy "3" labelled
 * `default` — but the session's teaching contract records the grade as
 * unresolved and its scoring as unavailable, so that default is never
 * instructional proof.
 */
export function resolveSessionDeliveryLevel(input: {
  trustedOverride?: string | null;
  governedBand?: string | null;
  governed: boolean;
  brainContext: Record<string, unknown>;
  /** Subject keys to look up, most specific first (canonical id, tutor's own spelling). */
  subjectKeys: readonly string[];
  normalize: (raw: string | null | undefined) => string | undefined;
}): { level: string; source: SessionDeliveryLevelSource; resolved: boolean } {
  const norm = (raw: unknown): string | null => input.normalize(nonEmpty(raw)) ?? null;
  const override = norm(input.trustedOverride);
  if (override) return { level: override, source: "trusted_service_override", resolved: true };
  if (input.governed) {
    const governed = norm(input.governedBand);
    if (governed) return { level: governed, source: "governed_subject_context", resolved: true };
  }
  const flp = input.brainContext.functioning_level_profile;
  const alignment = input.brainContext.curriculum_alignment;
  for (const key of input.subjectKeys) {
    const level = norm(inner(inner(flp, "deliveryLevels", "delivery_levels"), key, key));
    if (level) return { level, source: "brain_subject_level", resolved: true };
  }
  for (const key of input.subjectKeys) {
    const level =
      norm(inner(inner(alignment, "deliveryLevels", "delivery_levels"), key, key)) ??
      norm(inner(inner(alignment, key, key), "deliveryLevel", "delivery_level"));
    if (level) return { level, source: "brain_alignment_subject_level", resolved: true };
  }
  const aggregate = norm(inner(flp, "deliveryLevel", "delivery_level"));
  if (aggregate) return { level: aggregate, source: "brain_aggregate_level", resolved: true };
  const gradeBand = norm(input.brainContext.grade_band);
  if (gradeBand) return { level: gradeBand, source: "grade_band", resolved: true };
  return { level: "3", source: "default", resolved: false };
}
