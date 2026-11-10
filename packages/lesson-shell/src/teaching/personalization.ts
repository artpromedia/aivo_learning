/**
 * teaching-program/v1 — profile-interest personalization as a first-class
 * teaching contract.
 *
 * Inputs are kept on separate axes and none of them changes the objective,
 * the semantic states, the items or the keys:
 *
 *   - interest: the governed theme decision the tutor-svc constraint engine
 *     made from the learner's CURRENT permitted profile (stop/pause, avoid
 *     signals, fatigue) — or the learner's own choice, or none;
 *   - register: age presentation (an older learner on foundational content
 *     gets age-respectful copy, not a lower concept);
 *   - quiet: a sound-sensitivity caution selects a quiet REPRESENTATION — it
 *     never removes the interest.
 *
 * The decision names what was asked for, what was served and why; the
 * public `LessonTeaching.realization` carries only the safe context id. No
 * learner id, profile revision or signal provenance enters a cache key or a
 * cached value: the compile cache is keyed by program/realization/register/
 * compiler identities only, so two learners with different interests can
 * never share a cell, and the same realization is byte-identical for both.
 */
import type { LessonTemplate } from "../types.js";
import { compileTeachingLesson, contentDigest, type CompiledTeachingLesson, type CompileOptions } from "./compile.js";
import { TEACHING_COMPILER_VERSION, WORKED_MODEL_SCHEMA, type AgeRegister, type TeachingProgram, type TeachingRealization } from "./program.js";

/** Why the served realization is the one it is. Closed vocabulary; never "we think you'll like it". */
export const REALIZATION_REASONS = [
  "interest_match",
  "learner_choice",
  "no_interest",
  "opted_out",
  "interest_unqualified",
  "register_unavailable",
  "quiet_unavailable",
  "realization_quarantined",
] as const;
export type RealizationReason = (typeof REALIZATION_REASONS)[number];

/**
 * The governed interest decision for this prepare, as the constraint engine
 * returned it. `profileRevision` is recorded server-side for provenance and
 * invalidation; it is never part of a shared cache identity.
 */
export interface InterestDecision {
  /** The interest slug the engine chose (or the learner picked), null = none. */
  slug: string | null;
  source: "profile" | "learner_choice" | "none";
  /** The learner or an adult turned interest theming off. */
  optedOut?: boolean;
  /** A sensory caution in force (e.g. loud_audio) → a quiet realization is required. */
  needsQuiet?: boolean;
  /** Server-side provenance only (never cached, never on the wire). */
  profileRevision?: string | null;
}

export interface RealizationChoice {
  realization: TeachingRealization;
  reason: RealizationReason;
  /** The slug that was asked for (null when none). Server-side/adult provenance. */
  requestedSlug: string | null;
}

/** Map an enrolled grade (or age band) to the presentation register. */
export function registerForGrade(grade: string | null | undefined): AgeRegister {
  const g = (grade ?? "").toUpperCase().replace(/^GRADE[_ ]?/, "");
  if (g === "PRE_K" || g === "PK" || g === "PREK" || g === "K") return "early";
  const n = Number(g);
  if (Number.isFinite(n) && n >= 6) return "teen";
  return "child";
}

/** The qualified neutral realization for a register (every program must ship one). */
export function neutralRealization(realizations: readonly TeachingRealization[], register: AgeRegister): TeachingRealization | null {
  return (
    realizations.find((r) => r.interestSlugs.length === 0 && r.status === "qualified" && r.registers.includes(register)) ?? null
  );
}

/**
 * Choose the realization to serve. Deterministic: the same decision and
 * register always pick the same realization (no novelty randomization —
 * resume reproduces the persisted lesson anyway).
 */
export function chooseRealization(
  realizations: readonly TeachingRealization[],
  decision: InterestDecision,
  register: AgeRegister,
): RealizationChoice | null {
  const neutral = neutralRealization(realizations, register);
  const requestedSlug = decision.slug ?? null;
  const fallback = (reason: RealizationReason): RealizationChoice | null =>
    neutral ? { realization: neutral, reason, requestedSlug } : null;

  if (decision.optedOut) return fallback("opted_out");
  if (!requestedSlug || decision.source === "none") return fallback("no_interest");

  const forSlug = realizations.filter((r) => r.interestSlugs.includes(requestedSlug));
  if (forSlug.length === 0) return fallback("interest_unqualified");
  const inRegister = forSlug.filter((r) => r.registers.includes(register));
  if (inRegister.length === 0) return fallback("register_unavailable");
  const qualified = inRegister.filter((r) => r.status === "qualified");
  if (qualified.length === 0) return fallback("realization_quarantined");
  const suitable = decision.needsQuiet ? qualified.filter((r) => r.quiet) : qualified;
  if (suitable.length === 0) return fallback("quiet_unavailable");
  return {
    realization: suitable[0]!,
    reason: decision.source === "learner_choice" ? "learner_choice" : "interest_match",
    requestedSlug,
  };
}

/** Every content-affecting identity of a compiled realization — and nothing about the learner. */
export function realizationCacheKey(
  program: TeachingProgram,
  realization: TeachingRealization,
  opts: Pick<CompileOptions, "register" | "evidencedPrerequisites">,
): string {
  return contentDigest({
    program: [program.id, program.version, contentDigest(program)],
    realization: [realization.contextId, realization.version, contentDigest(realization)],
    register: opts.register,
    language: program.instructionLanguage,
    tutor: program.tutorSlug,
    // Which prerequisites have evidence changes the "You already know" copy;
    // the ids are curriculum ids, not learner data.
    evidenced: [...(opts.evidencedPrerequisites ?? [])].sort(),
    compiler: TEACHING_COMPILER_VERSION,
    renderer: WORKED_MODEL_SCHEMA,
  });
}

const CACHE_LIMIT = 64;
const compiled = new Map<string, CompiledTeachingLesson>();

/** Compile through the bounded, identity-keyed cache. Values are deep-frozen clones. */
export function compileTeachingLessonCached(
  program: TeachingProgram,
  realization: TeachingRealization,
  opts: CompileOptions,
): CompiledTeachingLesson {
  const key = realizationCacheKey(program, realization, opts);
  const hit = compiled.get(key);
  if (hit) return structuredClone(hit);
  const fresh = compileTeachingLesson(program, realization, opts);
  if (compiled.size >= CACHE_LIMIT) compiled.delete(compiled.keys().next().value as string);
  compiled.set(key, structuredClone(fresh));
  return fresh;
}

/** Test/ops hook: drop every cached compile (e.g. after a quarantine). */
export function clearTeachingCompileCache(): void {
  compiled.clear();
}

export interface RegisteredTeachingProgram {
  program: TeachingProgram;
  realizations: readonly TeachingRealization[];
  prerequisiteLabels?: Record<string, string>;
}

const PROGRAMS = new Map<string, RegisteredTeachingProgram>();

export function registerTeachingProgram(entry: RegisteredTeachingProgram): void {
  PROGRAMS.set(`${entry.program.id}@${entry.program.version}`, entry);
}

export function getTeachingProgram(programId: string, version: number): RegisteredTeachingProgram | null {
  return PROGRAMS.get(`${programId}@${version}`) ?? null;
}

export interface TeachingRealizationResult {
  template: LessonTemplate;
  choice: RealizationChoice;
  cacheKey: string;
}

/**
 * Realize a selected template for one learner. Returns null when the
 * template is not a teaching-program template (legacy templates serve
 * unchanged). Throws only when the program has no qualified neutral
 * realization for the register — a content defect, never a learner state.
 */
export function realizeTeachingTemplate(
  template: LessonTemplate,
  input: { decision: InterestDecision; register: AgeRegister; evidencedPrerequisites?: readonly string[] },
): TeachingRealizationResult | null {
  if (!template.teaching) return null;
  const entry = getTeachingProgram(template.teaching.programId, template.teaching.programVersion);
  if (!entry) return null;
  const choice = chooseRealization(entry.realizations, input.decision, input.register);
  if (!choice) {
    throw new Error(`teaching program ${entry.program.id} has no qualified neutral realization for register ${input.register}`);
  }
  const opts: CompileOptions = {
    register: input.register,
    evidencedPrerequisites: input.evidencedPrerequisites ?? [],
    prerequisiteLabels: entry.prerequisiteLabels,
  };
  const { template: realized } = compileTeachingLessonCached(entry.program, choice.realization, opts);
  return { template: realized, choice, cacheKey: realizationCacheKey(entry.program, choice.realization, opts) };
}

/** The interest slugs a registered program can realize — the qualified vocabulary. */
export function qualifiedInterestSlugs(programId: string, version: number): string[] {
  const entry = getTeachingProgram(programId, version);
  if (!entry) return [];
  return [...new Set(entry.realizations.filter((r) => r.status === "qualified").flatMap((r) => r.interestSlugs))].sort();
}
