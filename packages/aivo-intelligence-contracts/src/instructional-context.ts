/**
 * Subject instructional context (V1.6 additive — implementation contract
 * §2.5, P04).
 *
 * ONE resolved per-subject context shared by the lesson shell, tutor chat,
 * homework adaptation and homework chat, so every channel teaches the same
 * learner the same way. The resolver lives in @aivo/pedagogy
 * (`src/adaptive/instructional-context.ts`); Python consumers get a pydantic
 * twin validated against the generated JSON Schema and the shared golden
 * corpus `schemas/golden/instructional-context.cases.json`. No grade is
 * computed in Python.
 *
 * Invariants enforced by shape (see `./schema`):
 * - The class objective (enrolled grade, curriculum target) is carried as-is
 *   and never lowered; measured bands, the operational delivery band and the
 *   access plan are separate fields, each with its provenance.
 * - Academic bands exist only for Math/ELA contexts with evidence; Speech,
 *   SEL, science and social-studies contexts are `not_applicable` and carry
 *   no academic band — Speech/SEL never get a grade.
 * - `social-studies` is never SEL; an ELA umbrella request has no single
 *   canonical subject and no subdomain. Both hold twice: the resolved
 *   subject/area/subdomain agree with each other, AND a recognized
 *   `subjectRequested` resolves to exactly them (`resolveDiscoverySubject`),
 *   so a `social_studies` request can never be carried as SEL nor a
 *   `science` request as math.
 * - Operational bands are whole grades (OPERATIONAL_GRADE_BANDS); "5.5" is
 *   never an operational band.
 * - Missing evidence is named per Discovery section, never defaulted.
 * - `fingerprint` commits to every other field (canonical JSON, sorted keys),
 *   so receipts and caches can prove which context a turn used.
 */

import {
  DISCOVERY_AREA_SUBJECTS,
  DISCOVERY_SECTION_KEYS,
  resolveDiscoverySubject,
  type DiscoveryAreaKey,
  type DiscoverySectionKey,
  type ElaSubdomainKey,
} from "./discovery.js";
import { sha256Hex, stableStringify } from "./mastery-observation.js";
import type {
  EvidenceSufficiencyLevel,
  MeasurementClaimKind,
  OperationalGradeBand,
} from "./subject-measurement.js";
import type { SubjectId } from "./vocabulary.js";

/* ------------------------------ Versioning ----------------------------- */

export const INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION = "instructional-context/1" as const;
export type InstructionalContextContractVersion = typeof INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION;

/* ------------------------------ Vocabulary ----------------------------- */

/**
 * - `measured`: sufficient academic evidence for this subject.
 * - `provisional`: academic evidence exists but is provisional (wide SE,
 *   floor/ceiling bound, not converged, too few skills).
 * - `legacy_uncalibrated`: a stored pre-1.6 level, labelled as such.
 * - `not_assessed`: a Math/ELA subject with no usable evidence yet.
 * - `not_applicable`: not an academic Discovery subject (Speech, SEL,
 *   science, social studies, …).
 */
export const INSTRUCTIONAL_ACADEMIC_STATES = [
  "measured",
  "provisional",
  "legacy_uncalibrated",
  "not_assessed",
  "not_applicable",
] as const;
export type InstructionalAcademicState = (typeof INSTRUCTIONAL_ACADEMIC_STATES)[number];

/**
 * Provenance of the operational delivery band:
 * - `subject_placement`: this subject's own placement.
 * - `ela_evidenced_minimum`: ELA umbrella request — the minimum of the
 *   evidenced subdomains (labelled, contract §9 Q10).
 * - `aggregate_policy`: a subject without its own band — the learner's
 *   aggregate delivery-policy/1 band (`curriculum_alignment.delivery_level`),
 *   labelled; today's lesson path keeps this fallback (contract §5.3).
 * - `enrolled_grade_policy`: no placement at all — the class objective.
 * - `none`: no band could be resolved.
 */
export const DELIVERY_BAND_SOURCES = [
  "subject_placement",
  "ela_evidenced_minimum",
  "aggregate_policy",
  "enrolled_grade_policy",
  "none",
] as const;
export type DeliveryBandSource = (typeof DELIVERY_BAND_SOURCES)[number];

/**
 * State of the Speech / SEL sections as instruction sees them:
 * - `evidenced`: a governed typed section (measured Speech / observed SEL).
 * - `reported`: only the 1.0 adult-reported synthesis exists.
 * - `not_assessed`: nothing — no access mode, supports or strengths.
 */
export const NON_ACADEMIC_CONTEXT_STATES = ["evidenced", "reported", "not_assessed"] as const;
export type NonAcademicContextState = (typeof NON_ACADEMIC_CONTEXT_STATES)[number];

/** Mirrors pedagogy `AccessProfile.responseMode` / `AccessPlan.responseMode`. */
export const ACCESS_PLAN_RESPONSE_MODES = [
  "typing",
  "speech",
  "touch",
  "switch",
  "eye_gaze",
  "aac",
  "partner_assisted",
] as const;
export type AccessPlanResponseMode = (typeof ACCESS_PLAN_RESPONSE_MODES)[number];

export const ACCESS_SUPPORT_LEVELS = ["none", "light", "moderate", "high"] as const;
export type AccessSupportLevel = (typeof ACCESS_SUPPORT_LEVELS)[number];

export const ACCESS_STEP_SIZES = ["micro", "small", "standard"] as const;
export type AccessStepSize = (typeof ACCESS_STEP_SIZES)[number];

export const ACCESS_HINT_POLICIES = ["immediate", "after_first_error", "on_request"] as const;
export type AccessHintPolicy = (typeof ACCESS_HINT_POLICIES)[number];

export const ACCESS_BREAK_POLICIES = ["frequent", "standard", "minimal"] as const;
export type AccessBreakPolicy = (typeof ACCESS_BREAK_POLICIES)[number];

export const ACCESS_SCAFFOLD_TIERS = ["high", "moderate", "light", "independent"] as const;
export type AccessScaffoldTier = (typeof ACCESS_SCAFFOLD_TIERS)[number];

/* ------------------------------- Shapes -------------------------------- */

/** Mirrors pedagogy `AccessPlan` field for field (bands typed as whole grades). */
export interface InstructionalAccessPlan {
  /** Band the learner-facing LANGUAGE is written at (≠ the target grade). */
  languageComplexity: OperationalGradeBand;
  /** Band the reading LOAD must not exceed. */
  readingDemand: OperationalGradeBand;
  visualSupport: AccessSupportLevel;
  audioSupport: boolean;
  responseMode: AccessPlanResponseMode;
  choiceCount: number;
  stepSize: AccessStepSize;
  examplesRequired: number;
  hintPolicy: AccessHintPolicy;
  promptHierarchy: string[];
  breakPolicy: AccessBreakPolicy;
  estimatedSessionLengthMinutes: number;
  scaffoldLevel: AccessScaffoldTier;
}

/** The class objective anchor — carried as-is, never lowered. */
export interface InstructionalClassObjective {
  enrolledGrade: OperationalGradeBand | null;
  targetCurriculumGrade: OperationalGradeBand | null;
  curriculumFramework: string | null;
}

export interface InstructionalAcademicContext {
  state: InstructionalAcademicState;
  independentBand: OperationalGradeBand | null;
  supportedBand: OperationalGradeBand | null;
  instructionalBand: OperationalGradeBand | null;
  claimKind: MeasurementClaimKind | null;
  assessedAt: string | null;
  sufficiency: EvidenceSufficiencyLevel | null;
}

export interface InstructionalOperationalContext {
  deliveryBand: OperationalGradeBand | null;
  deliveryBandSource: DeliveryBandSource;
  readingDemandBand: OperationalGradeBand | null;
  languageComplexity: OperationalGradeBand | null;
  /** e.g. "delivery-policy/1" */
  policyVersion: string;
}

export interface InstructionalAccessContext {
  /** Support catalog keys ("directions_read_aloud", …). */
  supports: string[];
  responseModes: AccessPlanResponseMode[];
  audioSupport: boolean;
  accessPlan: InstructionalAccessPlan | null;
}

export interface SubjectInstructionalContext {
  contractVersion: InstructionalContextContractVersion;
  /** `sha256:<hex64>` — see `computeInstructionalContextFingerprint`. */
  fingerprint: string;
  governedProfileRevisionId: string | null;
  profileVersion: number | null;
  /**
   * The subject exactly as the channel asked for it. When
   * `resolveDiscoverySubject` recognizes it, `subjectCanonical`, `area` and
   * `subdomain` are exactly its resolution; free text is the resolver's call.
   */
  subjectRequested: string;
  /** Null for an ELA umbrella request (two subjects) and for unknown subjects. */
  subjectCanonical: SubjectId | null;
  area: DiscoveryAreaKey | null;
  subdomain: ElaSubdomainKey | null;
  classObjective: InstructionalClassObjective;
  academic: InstructionalAcademicContext;
  operational: InstructionalOperationalContext;
  access: InstructionalAccessContext;
  communication: { state: NonAcademicContextState; accessMode: string | null; supports: string[] };
  sel: { state: NonAcademicContextState; supports: string[]; strengths: string[] };
  /** Discovery sections without usable evidence, unique, in DISCOVERY_SECTION_KEYS order. */
  missingEvidence: DiscoverySectionKey[];
}

/* ----------------------------- Fingerprint ----------------------------- */

/**
 * `sha256:<hex64>` over the canonical JSON (recursively sorted keys, no
 * whitespace, UTF-8, non-ASCII unescaped — Python:
 * `json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)`
 * with integral numbers kept as ints) of the context WITHOUT its
 * `fingerprint` field. Pure TypeScript, so web, React Native, Node and the
 * Python twin compute identical digests.
 */
export function computeInstructionalContextFingerprint(
  context: Omit<SubjectInstructionalContext, "fingerprint"> & { fingerprint?: string },
): string {
  const { fingerprint: _ignored, ...body } = context;
  return `sha256:${sha256Hex(stableStringify(body))}`;
}

/* --------------------------- Cross-field rules -------------------------- */

/**
 * Closed issue codes for the cross-field rules below. The Zod schema reports
 * each as `<code>: <detail>`; the golden corpus names the code a reject case
 * must raise, so the Python twin proves it enforces the same rule.
 */
export const INSTRUCTIONAL_CONTEXT_ISSUE_CODES = [
  "revision_pin_mismatch",
  "subject_area_mismatch",
  "subject_request_mismatch",
  "academic_on_non_academic_area",
  "academic_missing_on_academic_area",
  "academic_state_inconsistent",
  "delivery_band_source_mismatch",
  "access_plan_mismatch",
  "non_academic_section_fabricated",
  "missing_evidence_not_canonical",
  "missing_evidence_inconsistent",
  "fingerprint_mismatch",
] as const;
export type InstructionalContextIssueCode = (typeof INSTRUCTIONAL_CONTEXT_ISSUE_CODES)[number];

export interface InstructionalContextIssue {
  code: InstructionalContextIssueCode;
  /** Dotted path from the context root, e.g. "academic.state". */
  path: string;
  detail: string;
}

/** Canonical subject of each single-subject area (ELA spans two). */
const AREA_SUBJECT: Readonly<Record<Exclude<DiscoveryAreaKey, "ela">, SubjectId>> = {
  math: "math",
  speech: "speech",
  sel: "social",
};
const DISCOVERY_SUBJECTS: readonly SubjectId[] = Object.values(DISCOVERY_AREA_SUBJECTS).flat();
const EVIDENCED_ACADEMIC_STATES: readonly InstructionalAcademicState[] = [
  "measured",
  "provisional",
  "legacy_uncalibrated",
];

function academicSectionOf(ctx: SubjectInstructionalContext): DiscoverySectionKey | null {
  if (ctx.area === "math") return "math";
  if (ctx.area === "ela" && ctx.subdomain !== null) return `ela.${ctx.subdomain}`;
  return null;
}

/**
 * Every cross-field rule of `SubjectInstructionalContext` that a structural
 * schema cannot state. Empty for a valid context. Pure and zero-dependency;
 * the Zod schema in `./schema` runs it, and so can any consumer.
 */
export function instructionalContextIssues(ctx: SubjectInstructionalContext): InstructionalContextIssue[] {
  const issues: InstructionalContextIssue[] = [];
  const add = (code: InstructionalContextIssueCode, path: string, detail: string) =>
    issues.push({ code, path, detail });

  if ((ctx.governedProfileRevisionId === null) !== (ctx.profileVersion === null)) {
    add("revision_pin_mismatch", "profileVersion", "revision id and profile version are both set or both null");
  }

  // Subject ↔ area: social-studies is never SEL; an ELA umbrella has no single subject.
  if (ctx.subdomain !== null) {
    if (ctx.area !== "ela" || ctx.subjectCanonical !== ctx.subdomain) {
      add("subject_area_mismatch", "subdomain", "a subdomain belongs to the ela area and IS the canonical subject");
    }
  } else if (ctx.area === "ela") {
    if (ctx.subjectCanonical !== null) {
      add("subject_area_mismatch", "subjectCanonical", "an ELA umbrella context has no single canonical subject");
    }
  } else if (ctx.area !== null) {
    if (ctx.subjectCanonical !== AREA_SUBJECT[ctx.area]) {
      add("subject_area_mismatch", "subjectCanonical", `area ${ctx.area} is subject ${AREA_SUBJECT[ctx.area]}`);
    }
  } else if (ctx.subjectCanonical !== null && DISCOVERY_SUBJECTS.includes(ctx.subjectCanonical)) {
    add("subject_area_mismatch", "area", `subject ${ctx.subjectCanonical} belongs to a Discovery area`);
  }

  // Request ↔ resolution: a recognized spelling pins the subject, area and subdomain (a
  // social_studies request is never SEL, science never math, an umbrella never one subdomain).
  // Unrecognized free text is the resolver's decision.
  const requested = resolveDiscoverySubject(ctx.subjectRequested);
  if (requested.recognized) {
    const area = requested.assignment?.area ?? null;
    const subdomain = requested.assignment?.subdomain ?? null;
    if (ctx.subjectCanonical !== requested.canonical || ctx.area !== area || ctx.subdomain !== subdomain) {
      add(
        "subject_request_mismatch",
        "subjectRequested",
        `the request resolves to subject ${requested.canonical ?? "none (ELA umbrella)"}, area ${area ?? "none"}, subdomain ${subdomain ?? "none"}`,
      );
    }
  }

  // Academic block: Math/ELA only; Speech/SEL/science/social studies never get a band.
  const a = ctx.academic;
  const bands = [a.independentBand, a.supportedBand, a.instructionalBand];
  const academicArea = ctx.area === "math" || ctx.area === "ela";
  if (!academicArea) {
    if (
      a.state !== "not_applicable" ||
      bands.some((b) => b !== null) ||
      a.claimKind !== null ||
      a.sufficiency !== null ||
      a.assessedAt !== null
    ) {
      add("academic_on_non_academic_area", "academic", "only Math/ELA contexts carry an academic block");
    }
  } else if (a.state === "not_applicable") {
    add("academic_missing_on_academic_area", "academic.state", "a Math/ELA context is never not_applicable");
  } else {
    const allBands = bands.every((b) => b !== null);
    const noBands = bands.every((b) => b === null);
    const ok = (() => {
      switch (a.state) {
        case "measured":
          return allBands && a.sufficiency === "sufficient" && ["point", "range", "policy_band"].includes(a.claimKind ?? "");
        case "provisional":
          return allBands && a.sufficiency === "provisional" && ["range", "policy_band"].includes(a.claimKind ?? "");
        case "legacy_uncalibrated":
          return allBands && a.sufficiency === null && a.claimKind === "legacy_uncalibrated";
        case "not_assessed":
          return (
            noBands && a.claimKind === "unmeasured" && (a.sufficiency === "not_assessed" || a.sufficiency === "insufficient")
          );
        default:
          return false;
      }
    })();
    if (!ok) add("academic_state_inconsistent", "academic", `fields do not match academic state ${a.state}`);
  }

  // Operational delivery band provenance.
  const o = ctx.operational;
  const evidenced = EVIDENCED_ACADEMIC_STATES.includes(a.state);
  if ((o.deliveryBand === null) !== (o.deliveryBandSource === "none")) {
    add("delivery_band_source_mismatch", "operational.deliveryBandSource", "a delivery band has a source; none has no band");
  } else if (o.deliveryBandSource === "subject_placement" && (!evidenced || academicSectionOf(ctx) === null)) {
    add("delivery_band_source_mismatch", "operational.deliveryBandSource", "subject_placement needs this subject's own evidenced placement");
  } else if (o.deliveryBandSource === "ela_evidenced_minimum" && !(ctx.area === "ela" && ctx.subdomain === null && evidenced)) {
    add("delivery_band_source_mismatch", "operational.deliveryBandSource", "ela_evidenced_minimum is only for an evidenced ELA umbrella");
  }

  // Access plan agrees with the operational and access facts it restates.
  const plan = ctx.access.accessPlan;
  if (new Set(ctx.access.responseModes).size !== ctx.access.responseModes.length) {
    add("access_plan_mismatch", "access.responseModes", "response modes are unique");
  }
  if (
    plan !== null &&
    (plan.readingDemand !== o.readingDemandBand ||
      plan.languageComplexity !== o.languageComplexity ||
      plan.audioSupport !== ctx.access.audioSupport ||
      !ctx.access.responseModes.includes(plan.responseMode))
  ) {
    add("access_plan_mismatch", "access.accessPlan", "the access plan restates operational/access facts exactly");
  }

  // Not assessed means nothing — no access mode, supports or strengths are invented.
  if (ctx.communication.state === "not_assessed" && (ctx.communication.accessMode !== null || ctx.communication.supports.length > 0)) {
    add("non_academic_section_fabricated", "communication", "a not_assessed communication section is empty");
  }
  if (ctx.sel.state === "not_assessed" && (ctx.sel.supports.length > 0 || ctx.sel.strengths.length > 0)) {
    add("non_academic_section_fabricated", "sel", "a not_assessed SEL section is empty");
  }

  // Missing evidence: canonical order, unique, and consistent with this context's own sections.
  const missing = ctx.missingEvidence;
  const canonical = DISCOVERY_SECTION_KEYS.filter((s) => missing.includes(s));
  if (missing.length !== canonical.length || missing.some((s, i) => s !== canonical[i])) {
    add("missing_evidence_not_canonical", "missingEvidence", "unique Discovery section keys in DISCOVERY_SECTION_KEYS order");
  }
  const section = academicSectionOf(ctx);
  if (section !== null) {
    if (a.state === "not_assessed" && !missing.includes(section)) {
      add("missing_evidence_inconsistent", "missingEvidence", `${section} is not assessed but not listed as missing`);
    }
    if ((a.state === "measured" || a.state === "provisional") && missing.includes(section)) {
      add("missing_evidence_inconsistent", "missingEvidence", `${section} has evidence but is listed as missing`);
    }
  }
  for (const [key, state] of [
    ["speech", ctx.communication.state],
    ["sel", ctx.sel.state],
  ] as const) {
    if (state === "not_assessed" && !missing.includes(key)) {
      add("missing_evidence_inconsistent", "missingEvidence", `${key} is not assessed but not listed as missing`);
    }
    if (state === "evidenced" && missing.includes(key)) {
      add("missing_evidence_inconsistent", "missingEvidence", `${key} is evidenced but listed as missing`);
    }
  }

  if (ctx.fingerprint !== computeInstructionalContextFingerprint(ctx)) {
    add("fingerprint_mismatch", "fingerprint", "fingerprint must be the canonical digest of the context");
  }
  return issues;
}
