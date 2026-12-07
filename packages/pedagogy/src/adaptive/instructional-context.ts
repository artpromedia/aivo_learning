/**
 * The ONE per-subject instructional-context resolver (four-area Discovery,
 * P04, contract §2.5). Lessons, tutor chat, homework adaptation and homework
 * chat all call this so every channel teaches the same learner the same way,
 * from the same governing profile revision.
 *
 * Pure and deterministic (no clock, no I/O): the loaders in the services read
 * the brain state and the governing revision, hand them here, and fingerprint
 * the result. Producing the wire `SubjectInstructionalContext` here (never in
 * a service) means the fingerprint, the Zod schema and the Python twin all
 * agree byte-for-byte.
 *
 * Invariants (enforced by `instructionalContextIssues`, asserted in tests):
 * - The class objective (enrolled/target grade) is carried as-is, never
 *   lowered. Measured academic bands, the operational delivery band and the
 *   access plan are separate fields, each with its own provenance.
 * - Academic bands exist ONLY for Math/ELA with evidence. Speech, SEL,
 *   science and social studies are `not_applicable` and get no grade. An
 *   aggregate delivery band is never copied into an academic level.
 * - Operational band parity with the lesson path: an evidenced subject is
 *   delivered at its own placement, otherwise at the aggregate delivery-policy
 *   band, otherwise at the enrolled grade — the same precedence lessons use.
 * - Missing evidence is named per Discovery section, never defaulted.
 */
import {
  DISCOVERY_SECTION_KEYS,
  INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION,
  computeInstructionalContextFingerprint,
  resolveDiscoverySubject,
  stableStringify,
  type DiscoverySectionKey,
  type EvidenceSufficiencyLevel,
  type InstructionalAcademicContext,
  type InstructionalAcademicState,
  type MeasurementClaimKind,
  type OperationalGradeBand,
  type SubjectInstructionalContext,
} from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey, gradeBandIndex, normalizeGradeBand } from "@aivo/scoring";
import { resolveAccessLevel } from "./access-plan.js";
import type { LearnerSupportProfile } from "./support-presentation.js";
import { resolveGradeTargets } from "./grade-target.js";
import type {
  AccessPlan,
  AccessProfile,
  CognitiveLearningProfile,
  DomainPlacement,
  EvidenceSufficiency,
  ResponseMode,
  SynthesizedProfileExtras,
} from "./types.js";

/* -------------------------------- Inputs ------------------------------- */

/** The governing (newest approved) learner_adaptive_profiles revision. */
export interface GoverningProfileRevisionInput {
  id: string;
  profileVersion: number;
  enrolledGrade?: string | null;
  targetCurriculumGrade?: string | null;
  curriculumFramework?: string | null;
  /** Keyed by @aivo/scoring canonicalSubjectKey (math, reading, writing…). */
  academicPlacements?: Record<string, DomainPlacement> | null;
  accessProfile?: Partial<AccessProfile> | null;
  cognitiveProfile?: Partial<CognitiveLearningProfile> | null;
  synthesisProfile?: Partial<SynthesizedProfileExtras> | null;
}

export interface ResolveInstructionalContextInput {
  /** The subject exactly as the channel asked for it (any producer spelling). */
  requestedSubject: string;
  /** learners.grade_level — the enrolled-grade fallback. */
  learnerGradeLevel?: string | null;
  /** brain_states.curriculum_alignment (snake_case jsonb) — operational placement. */
  curriculumAlignment?: unknown;
  /** The governing revision, or null when none is approved yet. */
  governingRevision?: GoverningProfileRevisionInput | null;
  /** Active accommodation tokens from the brain state. */
  activeAccommodations?: readonly string[];
  /** Neurodiverse functioning tier from the brain state. Legacy: it never
   *  caps choices or reading load (CC5, D1). */
  functioningLevel?: string | null;
  /** The validated learner support profile (CC5). Only its early-stage
   *  communication evidence, on a subject with no academic placement,
   *  shortens the presentation; access methods never change the plan. */
  supportProfile?: LearnerSupportProfile | null;
  /** Baseline learning-profile evidence (modality, reading difficulty…). */
  baseline?: {
    readingDifficulty?: boolean;
    modalityOrder?: readonly string[];
    frustrationTolerance?: "low" | "moderate" | "high";
    processingSpeedMs?: number;
    attentionRunLength?: number;
  } | null;
  /** Persisted scaffold rung 0..3 for the lesson's skill. */
  scaffoldRung?: number;
}

/* ----------------------------- Small helpers --------------------------- */

const NOT_APPLICABLE_ACADEMIC: InstructionalAcademicContext = {
  state: "not_applicable",
  independentBand: null,
  supportedBand: null,
  instructionalBand: null,
  claimKind: null,
  assessedAt: null,
  sufficiency: null,
};

const NOT_ASSESSED_ACADEMIC: InstructionalAcademicContext = {
  state: "not_assessed",
  independentBand: null,
  supportedBand: null,
  instructionalBand: null,
  claimKind: "unmeasured",
  assessedAt: null,
  sufficiency: "not_assessed",
};

function asBand(value: string | null | undefined): OperationalGradeBand | null {
  return (normalizeGradeBand(value) as OperationalGradeBand | null) ?? null;
}

/** Lowest (most-supported) band of a non-empty list, by K→12 ladder index. */
function minBand(bands: OperationalGradeBand[]): OperationalGradeBand | null {
  if (bands.length === 0) return null;
  return bands.reduce((lo, b) => (gradeBandIndex(b) < gradeBandIndex(lo) ? b : lo));
}

/** The evidence sufficiency level recorded for one Discovery domain, if any. */
function sufficiencyFor(
  synthesis: Partial<SynthesizedProfileExtras> | null | undefined,
  domains: readonly string[],
): EvidenceSufficiency | null {
  const entries = synthesis?.evidenceSufficiency;
  if (!Array.isArray(entries)) return null;
  const wanted = new Set(domains.map((d) => d.toLowerCase()));
  return entries.find((e) => e && wanted.has(String(e.domain).toLowerCase())) ?? null;
}

/**
 * A pre-1.6 revision carries academic placements but never synthesized
 * per-domain evidence sufficiency, so its stored levels are labelled
 * `legacy_uncalibrated` rather than presented as calibrated measurements.
 */
function revisionIsLegacy(rev: GoverningProfileRevisionInput): boolean {
  const hasPlacements = !!rev.academicPlacements && Object.keys(rev.academicPlacements).length > 0;
  const hasSufficiency = Array.isArray(rev.synthesisProfile?.evidenceSufficiency)
    ? rev.synthesisProfile!.evidenceSufficiency!.length > 0
    : false;
  return hasPlacements && !hasSufficiency;
}

interface AcademicSectionResult {
  academic: InstructionalAcademicContext;
  /** True when the section carries evidenced bands (measured/provisional/legacy). */
  evidenced: boolean;
}

/**
 * The academic evidence for ONE academic section (`math`, `ela.reading`,
 * `ela.writing`). An aggregate delivery band is never borrowed into a level.
 */
function academicForSection(
  rev: GoverningProfileRevisionInput | null,
  placementKey: string,
  domains: readonly string[],
  legacy: boolean,
): AcademicSectionResult {
  const placement = rev?.academicPlacements?.[placementKey];
  if (!placement) return { academic: NOT_ASSESSED_ACADEMIC, evidenced: false };

  const independentBand = asBand(placement.currentIndependentLevel);
  const supportedBand = asBand(placement.currentSupportedLevel);
  const instructionalBand = asBand(placement.currentInstructionalLevel);
  if (independentBand === null || supportedBand === null || instructionalBand === null) {
    // A placement with an unparseable band is not presented as a measurement.
    return { academic: NOT_ASSESSED_ACADEMIC, evidenced: false };
  }

  if (legacy) {
    return {
      academic: {
        state: "legacy_uncalibrated",
        independentBand,
        supportedBand,
        instructionalBand,
        claimKind: "legacy_uncalibrated",
        assessedAt: null,
        sufficiency: null,
      },
      evidenced: true,
    };
  }

  const suff = sufficiencyFor(rev?.synthesisProfile, domains)?.level ?? "not_assessed";
  if (suff === "sufficient" || suff === "provisional") {
    const state: InstructionalAcademicState = suff === "sufficient" ? "measured" : "provisional";
    return {
      academic: {
        state,
        independentBand,
        supportedBand,
        instructionalBand,
        claimKind: "policy_band",
        assessedAt: placement.lastUpdatedAt ?? null,
        sufficiency: suff,
      },
      evidenced: true,
    };
  }
  // A placement with insufficient / not-assessed evidence is not surfaced as a band.
  return { academic: NOT_ASSESSED_ACADEMIC, evidenced: false };
}

/** Aggregate the evidenced ELA subdomains for an ELA-umbrella request. */
function academicForElaUmbrella(
  reading: AcademicSectionResult,
  writing: AcademicSectionResult,
): AcademicSectionResult {
  const evidenced = [reading, writing].filter((r) => r.evidenced);
  if (evidenced.length === 0) return { academic: NOT_ASSESSED_ACADEMIC, evidenced: false };

  const independentBand = minBand(evidenced.map((r) => r.academic.independentBand!));
  const supportedBand = minBand(evidenced.map((r) => r.academic.supportedBand!));
  const instructionalBand = minBand(evidenced.map((r) => r.academic.instructionalBand!));

  const anyLegacy = evidenced.some((r) => r.academic.state === "legacy_uncalibrated");
  const anyProvisional = evidenced.some((r) => r.academic.state === "provisional");
  let state: InstructionalAcademicState;
  let claimKind: MeasurementClaimKind;
  let sufficiency: EvidenceSufficiencyLevel | null;
  if (anyLegacy && evidenced.every((r) => r.academic.state === "legacy_uncalibrated")) {
    state = "legacy_uncalibrated";
    claimKind = "legacy_uncalibrated";
    sufficiency = null;
  } else if (anyProvisional || anyLegacy) {
    state = "provisional";
    claimKind = "policy_band";
    sufficiency = "provisional";
  } else {
    state = "measured";
    claimKind = "policy_band";
    sufficiency = "sufficient";
  }
  const assessedAt =
    state === "legacy_uncalibrated"
      ? null
      : evidenced
          .map((r) => r.academic.assessedAt)
          .filter((x): x is string => !!x)
          .sort()
          .at(-1) ?? null;

  return {
    academic: { state, independentBand, supportedBand, instructionalBand, claimKind, assessedAt, sufficiency },
    evidenced: true,
  };
}

/** Support-catalog keys the plan implies (deterministic, content-free). */
function deriveSupports(plan: AccessPlan): string[] {
  const supports: string[] = [];
  if (plan.audioSupport) supports.push("directions_read_aloud");
  if (plan.visualSupport === "moderate" || plan.visualSupport === "high") supports.push("visual_models");
  return supports;
}

/* ------------------------------- Resolver ------------------------------ */

/**
 * Resolve the per-subject instructional context. Pure: same inputs → same
 * output → same fingerprint.
 */
export function resolveSubjectInstructionalContext(
  input: ResolveInstructionalContextInput,
): SubjectInstructionalContext {
  const rev = input.governingRevision ?? null;
  const legacy = rev ? revisionIsLegacy(rev) : false;

  // --- Subject resolution (contract's authoritative resolver) -----------
  const resolution = resolveDiscoverySubject(input.requestedSubject);
  const subjectCanonical = resolution.recognized ? resolution.canonical : null;
  const area = resolution.recognized ? resolution.assignment?.area ?? null : null;
  const subdomain = resolution.recognized ? resolution.assignment?.subdomain ?? null : null;
  const academicArea = area === "math" || area === "ela";
  const elaUmbrella = area === "ela" && subdomain === null;

  // --- Class objective (never lowered) ----------------------------------
  const gt = resolveGradeTargets({
    alignment: input.curriculumAlignment,
    learnerGradeLevel: input.learnerGradeLevel,
    subject: input.requestedSubject,
  });
  const alignment =
    input.curriculumAlignment && typeof input.curriculumAlignment === "object"
      ? (input.curriculumAlignment as Record<string, unknown>)
      : {};
  const enrolledGrade = asBand(
    rev?.enrolledGrade ??
      (typeof alignment.grade_band === "string" ? alignment.grade_band : null) ??
      input.learnerGradeLevel ??
      null,
  );
  const targetGrade = asBand(
    rev?.targetCurriculumGrade ?? rev?.enrolledGrade ?? (gt.ok ? gt.gradeTarget : null) ?? input.learnerGradeLevel ?? null,
  );
  const curriculumFramework =
    rev?.curriculumFramework ?? (typeof alignment.framework === "string" ? alignment.framework : null) ?? null;

  // --- Per-section academic evidence (whole profile, for missingEvidence) --
  const mathSection = academicForSection(rev, "math", ["math"], legacy);
  const readingSection = academicForSection(rev, "reading", ["reading", "ela.reading", "ela"], legacy);
  const writingSection = academicForSection(rev, "writing", ["writing", "ela.writing", "ela"], legacy);

  // Academic block for the REQUESTED subject.
  let academic: InstructionalAcademicContext;
  let academicEvidenced = false;
  if (!academicArea) {
    academic = NOT_APPLICABLE_ACADEMIC;
  } else if (area === "math") {
    academic = mathSection.academic;
    academicEvidenced = mathSection.evidenced;
  } else if (elaUmbrella) {
    const umbrella = academicForElaUmbrella(readingSection, writingSection);
    academic = umbrella.academic;
    academicEvidenced = umbrella.evidenced;
  } else if (subdomain === "reading") {
    academic = readingSection.academic;
    academicEvidenced = readingSection.evidenced;
  } else {
    academic = writingSection.academic;
    academicEvidenced = writingSection.evidenced;
  }

  // --- Access plan (lesson parity: resolveGradeTargets → resolveAccessLevel) --
  let accessPlan: SubjectInstructionalContext["access"]["accessPlan"] = null;
  let readingDemandBand: OperationalGradeBand | null = null;
  let languageComplexity: OperationalGradeBand | null = null;
  let responseModes: ResponseMode[] = [];
  let supports: string[] = [];
  let audioSupport = false;

  const operationalBandForAccess = academicEvidenced
    ? academic.instructionalBand
    : gt.ok
      ? asBand(gt.deliveryLevel)
      : enrolledGrade;

  if (rev?.accessProfile && operationalBandForAccess !== null) {
    const resolved = resolveAccessLevel({
      subjectKey: canonicalSubjectKey(input.requestedSubject) ?? input.requestedSubject,
      targetGrade: (targetGrade ?? operationalBandForAccess) as string,
      deliveryLevel: operationalBandForAccess,
      accessProfile: rev.accessProfile,
      cognitiveProfile: rev.cognitiveProfile,
      functioningLevel: input.functioningLevel ?? undefined,
      supportProfile: input.supportProfile ?? null,
      activeAccommodations: input.activeAccommodations,
      baseline: input.baseline,
      scaffoldRung: input.scaffoldRung,
    });
    const rd = asBand(resolved.plan.readingDemand);
    const lc = asBand(resolved.plan.languageComplexity);
    if (rd !== null && lc !== null) {
      readingDemandBand = rd;
      languageComplexity = lc;
      audioSupport = resolved.plan.audioSupport;
      const extraModes = Array.isArray(rev.accessProfile.supportedResponseModes)
        ? rev.accessProfile.supportedResponseModes.filter(
            (m): m is ResponseMode => typeof m === "string" && m.length > 0 && m !== resolved.plan.responseMode,
          )
        : [];
      responseModes = [resolved.plan.responseMode, ...extraModes];
      supports = deriveSupports(resolved.plan);
      accessPlan = {
        languageComplexity: lc,
        readingDemand: rd,
        visualSupport: resolved.plan.visualSupport,
        audioSupport: resolved.plan.audioSupport,
        responseMode: resolved.plan.responseMode,
        choiceCount: resolved.plan.choiceCount,
        stepSize: resolved.plan.stepSize,
        examplesRequired: resolved.plan.examplesRequired,
        hintPolicy: resolved.plan.hintPolicy,
        promptHierarchy: resolved.plan.promptHierarchy,
        breakPolicy: resolved.plan.breakPolicy,
        estimatedSessionLengthMinutes: resolved.plan.estimatedSessionLengthMinutes,
        scaffoldLevel: resolved.plan.scaffoldLevel,
      };
    }
  }

  // --- Operational delivery band + provenance ---------------------------
  let deliveryBand: OperationalGradeBand | null;
  let deliveryBandSource: SubjectInstructionalContext["operational"]["deliveryBandSource"];
  if (academicEvidenced && elaUmbrella) {
    deliveryBand = academic.instructionalBand;
    deliveryBandSource = "ela_evidenced_minimum";
  } else if (academicEvidenced) {
    deliveryBand = academic.instructionalBand;
    deliveryBandSource = "subject_placement";
  } else {
    const aggregate = asBand(typeof alignment.delivery_level === "string" ? alignment.delivery_level : null);
    if (aggregate !== null) {
      deliveryBand = aggregate;
      deliveryBandSource = "aggregate_policy";
    } else if (enrolledGrade !== null) {
      deliveryBand = enrolledGrade;
      deliveryBandSource = "enrolled_grade_policy";
    } else {
      deliveryBand = null;
      deliveryBandSource = "none";
    }
  }

  // --- Speech (communication) + SEL, honestly ---------------------------
  const synth = rev?.synthesisProfile ?? null;
  const comm = synth?.communicationProfile ?? null;
  const speechSuff = sufficiencyFor(synth, ["speech", "communication", "slp"])?.level ?? null;
  const speechEvidenced = !legacy && (speechSuff === "sufficient" || speechSuff === "provisional");
  const communication: SubjectInstructionalContext["communication"] = comm
    ? {
        state: speechEvidenced ? "evidenced" : "reported",
        accessMode: comm.expressiveForms?.[0] ?? null,
        supports: comm.aacAvailable ? ["aac"] : [],
      }
    : { state: "not_assessed", accessMode: null, supports: [] };

  const regulationSupports = synth?.regulationSupports ?? [];
  const strengths = synth?.strengths ?? [];
  const hasSel = regulationSupports.length > 0 || strengths.length > 0;
  const sel: SubjectInstructionalContext["sel"] = hasSel
    ? { state: legacy ? "reported" : "evidenced", supports: [...regulationSupports], strengths: [...strengths] }
    : { state: "not_assessed", supports: [], strengths: [] };

  // --- Missing evidence (canonical order, whole-profile) ----------------
  const sectionEvidenced: Record<DiscoverySectionKey, boolean> = {
    math: mathSection.evidenced,
    "ela.reading": readingSection.evidenced,
    "ela.writing": writingSection.evidenced,
    speech: communication.state === "evidenced",
    sel: sel.state === "evidenced",
  };
  const missingEvidence = DISCOVERY_SECTION_KEYS.filter((s) => !sectionEvidenced[s]);

  const withoutFingerprint: Omit<SubjectInstructionalContext, "fingerprint"> = {
    contractVersion: INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION,
    governedProfileRevisionId: rev?.id ?? null,
    profileVersion: rev?.profileVersion ?? null,
    subjectRequested: input.requestedSubject,
    subjectCanonical,
    area,
    subdomain,
    classObjective: { enrolledGrade, targetCurriculumGrade: targetGrade, curriculumFramework },
    academic,
    operational: {
      deliveryBand,
      deliveryBandSource,
      readingDemandBand,
      languageComplexity,
      policyVersion: "delivery-policy/1",
    },
    access: { supports, responseModes, audioSupport, accessPlan },
    communication,
    sel,
    missingEvidence,
  };

  return { ...withoutFingerprint, fingerprint: computeInstructionalContextFingerprint(withoutFingerprint) };
}

/**
 * Canonical JSON of a context (recursively sorted keys, no whitespace) — the
 * exact bytes the fingerprint commits to, WITHOUT the `fingerprint` field. The
 * service loaders persist/compare this and compute a node:crypto digest over
 * it; it equals the resolver's own `fingerprint` by construction.
 */
export function canonicalContextJson(context: SubjectInstructionalContext): string {
  const { fingerprint: _ignored, ...body } = context;
  return stableStringify(body);
}
