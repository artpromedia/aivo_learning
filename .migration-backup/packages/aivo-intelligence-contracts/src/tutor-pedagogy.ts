/**
 * Tutor Pedagogy Pack contract (14-Tutor Agentic Completeness, Prompt 0A).
 *
 * A `TutorPedagogyPack` replaces the persona-only agent context ("name +
 * tagline + generic rules") with the tutor's actual domain pedagogy: its
 * teaching cycle, representation ladder, misconception taxonomy, tool
 * policy, transfer rules, full K–12 grade-band register ladder, safety
 * boundaries, and fallback behavior. Packs are versioned, validated, and
 * bound into every `TutorLearningPlanV2` and every turn context.
 *
 * Invariants enforced by shape and validator:
 * - Misconception ids are namespaced `<tutorKey>.<code>` and unique — a
 *   hypothesis or evidence row outside the taxonomy fails validation.
 * - The grade-band ladder must cover EVERY band the tutor advertises,
 *   K–12 included. A tutor cannot claim a band its register ladder does
 *   not teach — "complete K–12" is checkable, not aspirational.
 * - Age respect is structural: every band at 6 and above must carry an
 *   age-respect note, so an adolescent at an earlier instructional level
 *   still gets adolescent register, imagery, and autonomy.
 * - Safety boundaries are non-empty for every tutor, and hard-gated
 *   domains (crisis path, physical safety, clinical boundary…) declare an
 *   escalation contact path.
 * - Fallback behavior is total: model-unavailable, tool-unavailable, and
 *   content-unavailable all land in a named deterministic behavior.
 */

import type { TutorKey } from "./vocabulary.js";
import { TUTOR_SUBJECTS } from "./vocabulary.js";
import type { TutorAgentContractIssue, TutorAgentToolId } from "./tutor-agent.js";
import { TUTOR_AGENT_TOOL_IDS } from "./tutor-agent.js";
import type {
  TutorMisconceptionClass,
  TutorPlanPhase,
  TutorRepresentationKind,
} from "./tutor-plan.js";
import {
  TUTOR_MISCONCEPTION_CLASSES,
  TUTOR_PLAN_PHASES,
  TUTOR_PLAN_REQUIRED_PHASES,
  TUTOR_REPRESENTATION_KINDS,
} from "./tutor-plan.js";

/* -------------------------- Contract identity ------------------------- */

export const TUTOR_PEDAGOGY_CONTRACT_VERSION = "1.0.0" as const;

/* ----------------------------- Grade bands ---------------------------- */

/** Per-grade vocabulary for the register ladder (SDK GradeBand lockstep). */
export const TUTOR_PEDAGOGY_GRADE_BANDS = [
  "PRE_K",
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "ADULT",
] as const;
export type TutorPedagogyGradeBand = (typeof TUTOR_PEDAGOGY_GRADE_BANDS)[number];

/** Bands whose register must carry an explicit age-respect note. */
export const TUTOR_AGE_RESPECT_BANDS: readonly TutorPedagogyGradeBand[] = [
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "ADULT",
];

/* ------------------------- Misconception model ------------------------ */

/** How a confirmed misconception is remediated — structurally, never
 *  reduced to "a hint". */
export interface TutorMisconceptionRemediation {
  /** Representation to shift to, when a shift is the remedy. */
  representation?: TutorRepresentationKind;
  /** The concrete scaffold/move ("rebuild with base-ten blocks…"). */
  scaffold: string;
  /** Which phase the replacement segment re-enters the loop at. */
  replacementPhase: TutorPlanPhase;
}

/** One entry in the tutor's misconception taxonomy. */
export interface TutorMisconceptionDefinition {
  /** Namespaced id: `<tutorKey>.<snake_case_code>`. */
  id: string;
  label: string;
  class: TutorMisconceptionClass;
  /** What the misconception IS — teacher-facing, precise. */
  description: string;
  /** Observable signals that suggest it ("aligns digits left…"). */
  signals: string[];
  remediation: TutorMisconceptionRemediation;
  /** Skill areas (graph-node prefixes) where it typically appears. */
  skillAreas: string[];
}

/* --------------------------- Register ladder -------------------------- */

/** How the tutor speaks and frames work at one grade band. */
export interface TutorGradeBandRegister {
  /** Language register ("short concrete sentences", "technical register"). */
  register: string;
  /** Example/context domains age-appropriate for the band. */
  exampleDomains: string[];
  /** Autonomy the learner is offered at this band. */
  autonomy: string;
  /**
   * How to stay age-respectful when the INSTRUCTIONAL level sits below
   * this band. Required at grade 6+ — adaptation must not infantilize.
   */
  ageRespectNote?: string;
  /** Representations emphasized at this band, in preference order. */
  representationEmphasis: TutorRepresentationKind[];
}

/* ----------------------------- Tool policy ---------------------------- */

/** Domain rule for one tool ("never scores uncertain handwriting…"). */
export interface TutorToolRule {
  toolId: TutorAgentToolId;
  rule: string;
}

/* ---------------------------- Transfer rules -------------------------- */

/**
 * How this domain proves transfer: the context families items may draw
 * from, and how many materially different families mastery requires.
 */
export interface TutorTransferRules {
  /** Named context families ("measurement at home", "sports data"…). */
  contextFamilies: string[];
  /** Distinct families required beyond the taught one (≥1). */
  minNovelFamilies: number;
  /** Domain definition of "materially new" for reviewers. */
  novelty: string;
}

/* -------------------------- Safety boundaries ------------------------- */

/** One safety boundary the agent and planner must observe. */
export interface TutorSafetyBoundary {
  id: string;
  rule: string;
  /** Escalation path for hard-gated domains (crisis, physical safety…). */
  escalation?: string;
  /** True when this boundary blocks ALL bands until certified green. */
  hardGate: boolean;
}

/* ------------------------------ Fallbacks ----------------------------- */

/** Named deterministic behaviors for every failure class. */
export interface TutorFallbackBehavior {
  onModelUnavailable: string;
  onToolUnavailable: string;
  onContentUnavailable: string;
}

/* ------------------------------ The pack ------------------------------ */

/**
 * TutorPedagogyPack — the versioned domain-pedagogy identity of one tutor.
 * Rendered (compactly) into planning and turn contexts in place of the
 * generic persona blurb; bound by version into plans and decision traces.
 */
export interface TutorPedagogyPack {
  tutorKey: TutorKey;
  /** Semver of this pack document. Any field change bumps it. */
  packVersion: string;
  contractVersion: string;
  /** Human-stable domain label ("mathematics"). */
  domainScope: string;
  /**
   * The domain's teaching cycle as an ordered subset of the closed phase
   * vocabulary. Must contain every required loop phase, in loop order.
   */
  teachingCycle: TutorPlanPhase[];
  /** Ordered representation ladder (e.g. concrete → pictorial → abstract). */
  representationLadder: Array<{
    kind: TutorRepresentationKind;
    description: string;
    whenToUse: string;
  }>;
  misconceptionTaxonomy: TutorMisconceptionDefinition[];
  toolPolicy: {
    /** Tools the pedagogy prefers, in order (subset of the profile's). */
    preferredTools: TutorAgentToolId[];
    rules: TutorToolRule[];
  };
  transferRules: TutorTransferRules;
  /** Full register ladder over every band the tutor advertises. */
  gradeBandLadder: Partial<Record<TutorPedagogyGradeBand, TutorGradeBandRegister>>;
  safetyBoundaries: TutorSafetyBoundary[];
  fallbackBehavior: TutorFallbackBehavior;
}

/* ------------------------------ Validators ---------------------------- */

const PHASE_SET: ReadonlySet<string> = new Set(TUTOR_PLAN_PHASES);
const CLASS_SET: ReadonlySet<string> = new Set(TUTOR_MISCONCEPTION_CLASSES);
const REPRESENTATION_SET: ReadonlySet<string> = new Set(TUTOR_REPRESENTATION_KINDS);
const TOOL_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_TOOL_IDS);
const BAND_SET: ReadonlySet<string> = new Set(TUTOR_PEDAGOGY_GRADE_BANDS);

const MISCONCEPTION_ID_RE = /^[a-z]+\.[a-z0-9_]+$/;

/**
 * Issue-list validation for a TutorPedagogyPack against the bands the
 * tutor advertises. Empty list = acceptable. `declaredBands` comes from
 * the tutor's `TutorDefinition.gradeBands` so a pack cannot silently
 * cover less than the catalog claims.
 */
export function validateTutorPedagogyPack(
  pack: TutorPedagogyPack,
  declaredBands: readonly string[],
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  if (!TUTOR_SUBJECTS[pack.tutorKey]) {
    issues.push({
      code: "unknown_tutor_key",
      detail: `"${pack.tutorKey}" is not a canonical tutor`,
      path: "tutorKey",
    });
    return issues;
  }
  if (!/^\d+\.\d+\.\d+$/.test(pack.packVersion)) {
    issues.push({
      code: "invalid_pack_version",
      detail: `packVersion "${pack.packVersion}" is not semver`,
      path: "packVersion",
    });
  }
  if (pack.contractVersion !== TUTOR_PEDAGOGY_CONTRACT_VERSION) {
    issues.push({
      code: "contract_version_mismatch",
      detail: `contractVersion "${pack.contractVersion}" ≠ "${TUTOR_PEDAGOGY_CONTRACT_VERSION}"`,
      path: "contractVersion",
    });
  }
  // Teaching cycle: known phases, required loop covered, loop order kept.
  const cycleIndex = new Map<TutorPlanPhase, number>();
  for (const [i, phase] of pack.teachingCycle.entries()) {
    if (!PHASE_SET.has(phase)) {
      issues.push({
        code: "unknown_phase",
        detail: `teachingCycle[${i}] "${phase}" is outside the phase vocabulary`,
        path: `teachingCycle.${i}`,
      });
      continue;
    }
    if (cycleIndex.has(phase)) {
      issues.push({
        code: "duplicate_cycle_phase",
        detail: `teachingCycle repeats "${phase}"`,
        path: `teachingCycle.${i}`,
      });
    }
    cycleIndex.set(phase, i);
  }
  for (const phase of TUTOR_PLAN_REQUIRED_PHASES) {
    if (!cycleIndex.has(phase)) {
      issues.push({
        code: "incomplete_teaching_cycle",
        detail: `teachingCycle omits required phase "${phase}"`,
        path: "teachingCycle",
      });
    }
  }
  const canonicalOrder = TUTOR_PLAN_PHASES.filter((p) => cycleIndex.has(p));
  const declaredOrder = [...cycleIndex.entries()].sort((a, b) => a[1] - b[1]).map((e) => e[0]);
  if (canonicalOrder.join(",") !== declaredOrder.join(",")) {
    issues.push({
      code: "teaching_cycle_out_of_order",
      detail: "teachingCycle must follow the canonical instructional-loop order",
      path: "teachingCycle",
    });
  }
  // Representation ladder.
  if (pack.representationLadder.length === 0) {
    issues.push({
      code: "missing_representation_ladder",
      detail: "a pedagogy pack must declare at least one representation",
      path: "representationLadder",
    });
  }
  for (const rung of pack.representationLadder) {
    if (!REPRESENTATION_SET.has(rung.kind)) {
      issues.push({
        code: "unknown_representation",
        detail: `"${rung.kind}" is outside the representation vocabulary`,
        path: "representationLadder",
      });
    }
  }
  // Misconception taxonomy: namespaced, unique, classed, remediable.
  const misconceptionIds = new Set<string>();
  if (pack.misconceptionTaxonomy.length === 0) {
    issues.push({
      code: "missing_misconception_taxonomy",
      detail: "a pedagogy pack must declare its misconception taxonomy",
      path: "misconceptionTaxonomy",
    });
  }
  for (const entry of pack.misconceptionTaxonomy) {
    const at = `misconceptionTaxonomy.${entry.id}`;
    if (!MISCONCEPTION_ID_RE.test(entry.id) || !entry.id.startsWith(`${pack.tutorKey}.`)) {
      issues.push({
        code: "misconception_outside_taxonomy",
        detail: `id "${entry.id}" must be "${pack.tutorKey}.<snake_case_code>"`,
        path: at,
      });
    }
    if (misconceptionIds.has(entry.id)) {
      issues.push({
        code: "duplicate_misconception_id",
        detail: `taxonomy repeats "${entry.id}"`,
        path: at,
      });
    }
    misconceptionIds.add(entry.id);
    if (!CLASS_SET.has(entry.class)) {
      issues.push({
        code: "unknown_misconception_class",
        detail: `"${entry.class}" is outside the misconception-class vocabulary`,
        path: at,
      });
    }
    if (entry.signals.length === 0) {
      issues.push({
        code: "misconception_without_signals",
        detail: `"${entry.id}" declares no observable signals`,
        path: at,
      });
    }
    if (!entry.remediation.scaffold || entry.remediation.scaffold.length === 0) {
      issues.push({
        code: "misconception_without_remediation",
        detail: `"${entry.id}" declares no remediation scaffold`,
        path: at,
      });
    }
    if (!PHASE_SET.has(entry.remediation.replacementPhase)) {
      issues.push({
        code: "unknown_phase",
        detail: `"${entry.id}" remediation replacementPhase is invalid`,
        path: at,
      });
    }
    if (
      entry.remediation.representation !== undefined &&
      !REPRESENTATION_SET.has(entry.remediation.representation)
    ) {
      issues.push({
        code: "unknown_representation",
        detail: `"${entry.id}" remediation representation is invalid`,
        path: at,
      });
    }
  }
  // Tool policy: closed vocabulary only.
  for (const toolId of pack.toolPolicy.preferredTools) {
    if (!TOOL_SET.has(toolId)) {
      issues.push({
        code: "unknown_tool",
        detail: `"${toolId}" is outside the closed tool vocabulary`,
        path: "toolPolicy.preferredTools",
      });
    }
  }
  for (const rule of pack.toolPolicy.rules) {
    if (!TOOL_SET.has(rule.toolId)) {
      issues.push({
        code: "unknown_tool",
        detail: `tool rule targets unknown tool "${rule.toolId}"`,
        path: "toolPolicy.rules",
      });
    }
  }
  // Transfer rules.
  if (pack.transferRules.contextFamilies.length < 2) {
    issues.push({
      code: "insufficient_context_families",
      detail: "transfer needs at least two context families (taught + novel)",
      path: "transferRules.contextFamilies",
    });
  }
  if (
    !Number.isInteger(pack.transferRules.minNovelFamilies) ||
    pack.transferRules.minNovelFamilies < 1
  ) {
    issues.push({
      code: "transfer_without_items",
      detail: "transferRules.minNovelFamilies must be ≥ 1",
      path: "transferRules.minNovelFamilies",
    });
  }
  // Grade-band ladder: cover every declared band; age respect at 6+.
  for (const band of declaredBands) {
    if (!BAND_SET.has(band)) {
      issues.push({
        code: "unknown_grade_band",
        detail: `declared band "${band}" is outside the grade-band vocabulary`,
        path: "gradeBandLadder",
      });
      continue;
    }
    const register = pack.gradeBandLadder[band as TutorPedagogyGradeBand];
    if (!register) {
      issues.push({
        code: "grade_band_not_covered",
        detail: `the tutor advertises band "${band}" but the register ladder does not teach it`,
        path: `gradeBandLadder.${band}`,
      });
      continue;
    }
    if (!register.register || register.exampleDomains.length === 0 || !register.autonomy) {
      issues.push({
        code: "incomplete_band_register",
        detail: `band "${band}" register must carry register, exampleDomains, and autonomy`,
        path: `gradeBandLadder.${band}`,
      });
    }
    if (
      TUTOR_AGE_RESPECT_BANDS.includes(band as TutorPedagogyGradeBand) &&
      (!register.ageRespectNote || register.ageRespectNote.length === 0)
    ) {
      issues.push({
        code: "missing_age_respect_note",
        detail: `band "${band}" must state how instruction stays age-respectful at earlier instructional levels`,
        path: `gradeBandLadder.${band}`,
      });
    }
    for (const kind of register.representationEmphasis) {
      if (!REPRESENTATION_SET.has(kind)) {
        issues.push({
          code: "unknown_representation",
          detail: `band "${band}" emphasizes unknown representation "${kind}"`,
          path: `gradeBandLadder.${band}`,
        });
      }
    }
  }
  for (const band of Object.keys(pack.gradeBandLadder)) {
    if (!declaredBands.includes(band)) {
      issues.push({
        code: "ladder_band_not_declared",
        detail: `register ladder covers "${band}" which the tutor does not advertise`,
        path: `gradeBandLadder.${band}`,
      });
    }
  }
  // Safety: non-empty; hard gates need an escalation path.
  if (pack.safetyBoundaries.length === 0) {
    issues.push({
      code: "missing_safety_boundaries",
      detail: "every tutor declares at least one safety boundary",
      path: "safetyBoundaries",
    });
  }
  for (const boundary of pack.safetyBoundaries) {
    if (boundary.hardGate && (!boundary.escalation || boundary.escalation.length === 0)) {
      issues.push({
        code: "hard_gate_without_escalation",
        detail: `hard-gated boundary "${boundary.id}" must declare its escalation path`,
        path: `safetyBoundaries.${boundary.id}`,
      });
    }
  }
  // Fallbacks are total.
  for (const [field, value] of [
    ["onModelUnavailable", pack.fallbackBehavior.onModelUnavailable],
    ["onToolUnavailable", pack.fallbackBehavior.onToolUnavailable],
    ["onContentUnavailable", pack.fallbackBehavior.onContentUnavailable],
  ] as const) {
    if (typeof value !== "string" || value.length === 0) {
      issues.push({
        code: "missing_fallback",
        detail: `fallbackBehavior.${field} is required`,
        path: `fallbackBehavior.${field}`,
      });
    }
  }
  return issues;
}
