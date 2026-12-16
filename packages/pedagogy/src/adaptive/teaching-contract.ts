/**
 * Builder for the `teaching-contract/1` wire object
 * (@aivo/aivo-intelligence-contracts `teaching-contract.ts`).
 *
 * Pure and deterministic: the clock is an input, there is no I/O. Services
 * load the governed profile outcome, the resolved `instructional-context/1`
 * and the objective, and hand them here. One builder means the lesson shell,
 * the tutor agent, chat/homework and generation cannot each derive a
 * slightly different grade, subject or support list.
 *
 * It refuses instead of guessing. The result is either a contract that
 * passes `teachingContractIssues`, or a named refusal the route answers with
 * (`required_mode_unsupported`, `subject_unresolved`, `contract_invalid`).
 * It never substitutes a grade: an unresolved enrolled or delivery grade
 * produces a contract whose scoring mode is `unavailable`.
 */
import {
  TEACHING_CONTRACT_VERSION,
  canonicalizeSubject,
  computeTeachingContractDigest,
  computeTeachingSupportsFingerprint,
  normalizeExactGrade,
  sha256Hex,
  teachingContractIssues,
  TUTOR_SUBJECTS,
  type AccessPlanResponseMode,
  type EnrolledGradeSource,
  type ExactGrade,
  type PriorResponseClass,
  type SubjectId,
  type SubjectInstructionalContext,
  type TeachingContract,
  type TeachingContractIssue,
  type TeachingCourse,
  type TeachingObjective,
  type TeachingRequiredSupport,
  type TeachingScoring,
  type TeachingScoringReason,
  type TeachingSubjectSource,
  type TeachingSupportAuthority,
  type TeachingSupportEnforcement,
  type TeachingSupports,
  type TutorKey,
} from "@aivo/aivo-intelligence-contracts";
import { normalizeSupportToken, supportKeyForToken, type SupportKey } from "./support-requirements.js";

/**
 * Seconds a resolved contract may be reused before the authority is read
 * again. An engineering staleness bound, not a pedagogical threshold: a new
 * learner turn re-reads the authority regardless (see tutor-svc), so this
 * only bounds reuse inside one turn's tool roundtrips and retries.
 */
export const TEACHING_CONTRACT_DEFAULT_MAX_AGE_SECONDS = 300;

/**
 * Required supports the OUTPUT BOUNDARY can check in served text. Everything
 * else needs an acknowledged frontend or service delivery: text that
 * mentions read-aloud does not mean the learner heard anything.
 */
export const TEXT_CHECKABLE_SUPPORTS: ReadonlySet<SupportKey> = new Set<SupportKey>(["simplified_language", "reduced_choices", "chunking"]);

/** Required input supports and the response modes that can deliver them. */
const INPUT_SUPPORT_MODES: Readonly<Partial<Record<SupportKey, readonly AccessPlanResponseMode[]>>> = {
  aac: ["aac", "switch", "eye_gaze", "partner_assisted"],
  switch_access: ["switch"],
};

const AUTHORITIES: ReadonlySet<string> = new Set(["iep", "therapist", "parent", "teacher", "baseline", "system"]);

export interface TeachingContractObjectiveInput {
  kind: TeachingObjective["kind"];
  targetObjectiveId?: string | null;
  standardCode?: string | null;
  framework?: string | null;
  jurisdiction?: string | null;
  packId?: string | null;
  packVersion?: string | null;
  sourceDigest?: string | null;
  /** Only for `prerequisite_bridge`. The return target is `targetObjectiveId`. */
  prerequisiteId?: string | null;
  /** Only for `approved_individualized`. */
  individualizedAuthority?: TeachingSupportAuthority | null;
}

export interface BuildTeachingContractInput {
  /** ISO instant the governing authority was resolved at. */
  resolvedAt: string;
  maxAgeSeconds?: number;
  /** The `instructional-context/1` resolved for this subject. */
  context: SubjectInstructionalContext;
  subject: {
    /** The subject as the channel asked for it (any spelling). */
    requested: string;
    /**
     * The subject the objective belongs to, when an objective is bound. It
     * wins over the request and over the tutor's default.
     */
    objectiveSubject?: string | null;
    tutorKey?: string | null;
  };
  /**
   * Raw enrolled-grade spellings in precedence order. The first that
   * normalizes wins, with its source. v1's `classObjective.enrolledGrade`
   * cannot be used: it is K–12 and has already floored Pre-K to K.
   */
  enrolledGradeCandidates: ReadonlyArray<{ value: string | null | undefined; source: Exclude<EnrolledGradeSource, "none"> }>;
  plan: {
    status: "approved" | "none_on_file";
    revisionId?: string | null;
    profileVersion?: number | null;
    /** Required accommodations on the approved revision, with authority. */
    required?: ReadonlyArray<{ token: string; authority: string }>;
  };
  objective?: TeachingContractObjectiveInput | null;
  course?: TeachingCourse | null;
  language?: {
    requestedInstruction?: string | null;
    actualInstruction?: string | null;
    requestedResponse?: string | null;
    actualResponse?: string | null;
    fallbackReason?: string | null;
    englishProficiency?: string | null;
  } | null;
  priorResponse?: { class: PriorResponseClass; misconceptionId?: string | null } | null;
  /**
   * Response modes the serving surface can actually accept. Omitted = no
   * restriction is known. When present, the learner's modes are intersected
   * with it, and a required input support left with no deliverable mode
   * refuses the contract.
   */
  offeredResponseModes?: readonly AccessPlanResponseMode[] | null;
  /** A policy-approved starting probe: served, never scored. */
  startingProbe?: boolean;
  lessonInstructionContractDigest?: string | null;
}

export type BuildTeachingContractResult =
  | { ok: true; contract: TeachingContract }
  | {
      ok: false;
      code: "subject_unresolved" | "required_mode_unsupported" | "contract_invalid";
      detail: string;
      /** The required supports that could not be delivered, when that is why. */
      undeliverable?: string[];
      issues?: TeachingContractIssue[];
    };

function resolveSubject(input: BuildTeachingContractInput["subject"]): { id: SubjectId; source: TeachingSubjectSource; tutorKey: TutorKey | null } | null {
  const tutorKey = input.tutorKey && input.tutorKey in TUTOR_SUBJECTS ? (input.tutorKey as TutorKey) : null;
  const owned = tutorKey ? (TUTOR_SUBJECTS[tutorKey] as readonly SubjectId[]) : null;
  const pick = (raw: string | null | undefined): SubjectId | null => {
    const id = canonicalizeSubject(raw ?? null);
    return id && (!owned || owned.includes(id)) ? id : null;
  };
  const fromObjective = pick(input.objectiveSubject);
  if (fromObjective) return { id: fromObjective, source: "objective", tutorKey };
  const fromRequest = pick(input.requested);
  if (fromRequest) return { id: fromRequest, source: "request", tutorKey };
  // A request the tutor does not own (or an umbrella/legacy spelling that
  // names no single subject) falls to the tutor's first subject, and says so.
  if (owned && owned.length > 0) return { id: owned[0]!, source: "tutor_default", tutorKey };
  return null;
}

function resolveEnrolledGrade(candidates: BuildTeachingContractInput["enrolledGradeCandidates"]): { grade: ExactGrade | null; source: EnrolledGradeSource } {
  for (const candidate of candidates) {
    const grade = normalizeExactGrade(candidate.value ?? null);
    if (grade) return { grade, source: candidate.source };
  }
  return { grade: null, source: "none" };
}

/** An opaque reference for a required token with no catalogue meaning. */
export function unmappedSupportRef(token: string): string {
  return `unmapped:${sha256Hex(normalizeSupportToken(token)).slice(0, 16)}`;
}

function buildSupports(
  input: BuildTeachingContractInput,
): Omit<TeachingSupports, "fingerprint"> {
  const byKey = new Map<string, Set<TeachingSupportAuthority>>();
  const unmapped = new Set<string>();
  if (input.plan.status === "approved" || input.plan.status === "none_on_file") {
    for (const source of input.plan.required ?? []) {
      const authority = (AUTHORITIES.has(source.authority) ? source.authority : "system") as TeachingSupportAuthority;
      const key = supportKeyForToken(source.token);
      if (!key) {
        // Unknown is carried as an opaque reference: it is required, it is
        // never assumed met, and no free-text label leaves the service.
        // Without an approved plan, only adult-confirmed (IEP/parent) unmapped tokens carry through.
        if (input.plan.status === "none_on_file" && authority !== "iep" && authority !== "parent") continue;
        if (normalizeSupportToken(source.token).length > 0) unmapped.add(unmappedSupportRef(source.token));
        continue;
      }
      const set = byKey.get(key) ?? new Set<TeachingSupportAuthority>();
      set.add(authority);
      byKey.set(key, set);
    }
  }
  const required: TeachingRequiredSupport[] = [...byKey.keys()].sort().map((key) => ({
    key,
    authorities: [...byKey.get(key)!].sort(),
    enforcement: (TEXT_CHECKABLE_SUPPORTS.has(key as SupportKey) ? "text_checkable" : "client_acknowledged") as TeachingSupportEnforcement,
  }));
  const plan = input.context.access.accessPlan;
  return {
    required,
    unmappedRequired: [...unmapped].sort(),
    floor: {
      maxChoices: plan && Number.isInteger(plan.choiceCount) && plan.choiceCount >= 1 ? plan.choiceCount : null,
      languageComplexity: plan?.languageComplexity ?? input.context.operational.languageComplexity ?? null,
      examplesRequired: plan && Number.isInteger(plan.examplesRequired) && plan.examplesRequired >= 0 ? plan.examplesRequired : null,
      scaffold: plan?.scaffoldLevel ?? null,
    },
  };
}

function resolveObjective(input: TeachingContractObjectiveInput | null | undefined): TeachingObjective {
  const kind = input?.kind ?? "none";
  const bound = kind !== "none" && kind !== "unbound_practice";
  const target = bound ? (input?.targetObjectiveId ?? null) : null;
  const bridge = kind === "prerequisite_bridge";
  return {
    kind,
    targetObjectiveId: target,
    standardCode: input?.standardCode ?? null,
    framework: input?.framework ?? null,
    jurisdiction: input?.jurisdiction ?? null,
    packId: input?.packId ?? null,
    packVersion: input?.packId ? (input?.packVersion ?? null) : null,
    sourceDigest: input?.sourceDigest ?? null,
    prerequisiteId: bridge ? (input?.prerequisiteId ?? null) : null,
    // The goal a bridge returns to is the target itself: it never changes.
    returnToTargetId: bridge ? target : null,
    individualizedAuthority: kind === "approved_individualized" ? (input?.individualizedAuthority ?? null) : null,
  };
}

function resolveScoring(args: { enrolled: ExactGrade | null; delivery: string | null; objective: TeachingObjective; startingProbe: boolean }): TeachingScoring {
  const unresolved: TeachingScoringReason | null =
    args.enrolled === null
      ? "enrolled_grade_unresolved"
      : args.delivery === null
        ? "delivery_grade_unresolved"
        : args.objective.kind === "none"
          ? "objective_unbound"
          : args.objective.kind === "unbound_practice"
            ? "objective_practice_only"
            : null;
  if (args.startingProbe) return { mode: "non_scored_probe", reason: "starting_probe" };
  return unresolved ? { mode: "unavailable", reason: unresolved } : { mode: "scored", reason: null };
}

/**
 * Build the teaching contract for one subject and one turn scope.
 *
 * The delivery band, reading demand, placement and access facts come from
 * the resolved v1 context unchanged (its fingerprint is linked), so this
 * builder cannot disagree with the lesson path about them.
 */
export function buildTeachingContract(input: BuildTeachingContractInput): BuildTeachingContractResult {
  const subject = resolveSubject(input.subject);
  if (!subject) {
    return { ok: false, code: "subject_unresolved", detail: `no canonical subject for request "${input.subject.requested}"` };
  }
  const ctx = input.context;
  const enrolled = resolveEnrolledGrade(input.enrolledGradeCandidates);
  const supports = buildSupports(input);

  // Response modes: the learner's verified modes, narrowed to what the
  // surface offers. When no approved profile is on file (ctx.access.responseModes
  // is empty), adult-confirmed (IEP/parent) input supports authorize their
  // compatible modes, narrowed strictly to what the surface declares it offers.
  let learnerModes = [...new Set(ctx.access.responseModes)];
  const offered = input.offeredResponseModes ? new Set(input.offeredResponseModes) : null;
  if (input.plan.status === "none_on_file" && learnerModes.length === 0 && offered !== null) {
    const confirmedModes = new Set<AccessPlanResponseMode>();
    for (const s of supports.required) {
      if (!s.authorities.some((a) => a === "iep" || a === "parent")) continue;
      const compatible = INPUT_SUPPORT_MODES[s.key as SupportKey];
      if (compatible) {
        for (const m of compatible) confirmedModes.add(m);
      }
    }
    learnerModes = [...confirmedModes];
  }
  const allowedResponseModes = offered ? learnerModes.filter((m) => offered.has(m)) : learnerModes;
  const undeliverable = supports.required
    .map((s) => s.key)
    .filter((key) => {
      const compatible = INPUT_SUPPORT_MODES[key as SupportKey];
      return compatible !== undefined && !allowedResponseModes.some((m) => compatible.includes(m));
    });
  if (undeliverable.length > 0) {
    return {
      ok: false,
      code: "required_mode_unsupported",
      detail: `required ${undeliverable.join(", ")} cannot be delivered through the allowed response modes (${allowedResponseModes.join(", ") || "none"})`,
      undeliverable,
    };
  }

  const objective = resolveObjective(input.objective);
  const actualInstruction = input.language?.actualInstruction ?? "en";
  const actualResponse = input.language?.actualResponse ?? actualInstruction;
  const requestedInstruction = input.language?.requestedInstruction ?? null;
  const requestedResponse = input.language?.requestedResponse ?? null;
  const fellBack =
    (requestedInstruction !== null && requestedInstruction.toLowerCase() !== actualInstruction.toLowerCase()) ||
    (requestedResponse !== null && requestedResponse.toLowerCase() !== actualResponse.toLowerCase());
  const approved = input.plan.status === "approved";

  const body: Omit<TeachingContract, "digest"> = {
    contractVersion: TEACHING_CONTRACT_VERSION,
    links: {
      instructionalContextFingerprint: ctx.fingerprint,
      lessonInstructionContractDigest: input.lessonInstructionContractDigest ?? null,
    },
    subject: { id: subject.id, requested: input.subject.requested, source: subject.source, tutorKey: subject.tutorKey },
    grade: {
      enrolled: enrolled.grade,
      enrolledSource: enrolled.source,
      delivery: ctx.operational.deliveryBand,
      deliverySource: ctx.operational.deliveryBandSource,
      readingDemand: ctx.operational.readingDemandBand,
      presentation: enrolled.grade,
    },
    course: input.course ?? null,
    objective,
    placement: {
      state: ctx.academic.state,
      independentBand: ctx.academic.independentBand,
      supportedBand: ctx.academic.supportedBand,
      sufficiency: ctx.academic.sufficiency,
      assessedAt: ctx.academic.assessedAt,
    },
    priorResponse: input.priorResponse ? { class: input.priorResponse.class, misconceptionId: input.priorResponse.misconceptionId ?? null } : null,
    language: {
      requestedInstruction,
      actualInstruction,
      requestedResponse,
      actualResponse,
      fallbackReason: fellBack ? (input.language?.fallbackReason ?? "requested_language_unavailable") : null,
      englishProficiency: input.language?.englishProficiency ?? null,
    },
    communication: { method: ctx.communication.accessMode ?? null, allowedResponseModes },
    plan: {
      status: input.plan.status,
      revisionId: approved ? (input.plan.revisionId ?? null) : null,
      profileVersion: approved ? (input.plan.profileVersion ?? null) : null,
      resolvedAt: input.resolvedAt,
      maxAgeSeconds: input.maxAgeSeconds ?? TEACHING_CONTRACT_DEFAULT_MAX_AGE_SECONDS,
    },
    supports: { ...supports, fingerprint: computeTeachingSupportsFingerprint(supports) },
    scoring: resolveScoring({ enrolled: enrolled.grade, delivery: ctx.operational.deliveryBand, objective, startingProbe: input.startingProbe === true }),
  };
  const contract: TeachingContract = { ...body, digest: computeTeachingContractDigest(body) };
  const issues = teachingContractIssues(contract);
  if (issues.length > 0) {
    return { ok: false, code: "contract_invalid", detail: issues.map((i) => `${i.code}@${i.path}`).join(", "), issues };
  }
  return { ok: true, contract };
}
