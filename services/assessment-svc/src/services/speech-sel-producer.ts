/**
 * Speech / SEL producer (four-area Discovery, implementation contract §2.3, §6,
 * §8 row 0300, §9 Q5/Q6/P03-F5) — the ONE place the governed MEASURED Speech
 * (`CommunicationProfile`) and SEL (`SelProfile`) sections a revision carries
 * are composed from governed evidence.
 *
 * Two rules the compile guards + `.strict()` zod schemas already enforce, and
 * this module never tries to work around:
 *   - No Speech/SEL grade, emotional age, IQ, diagnosis, score or percentile is
 *     ever produced. Dimension `level`s are DESCRIPTIVE catalog keys, never a
 *     grade; SEL skills carry sources and (only governed) descriptions, never a
 *     number.
 *   - Nothing is fabricated where governed evidence is absent. No completed
 *     speech assessment ⇒ `buildCommunicationProfile` returns null; no adult
 *     evidence and no task evidence ⇒ `buildSelProfile` returns null. The
 *     caller then writes NULL and the reader shows the typed pending /
 *     unsupported / deferred state (contract §1.6).
 *
 * The builders are PURE (no DB, no clock, no IO); the DB loaders at the bottom
 * gather the governed evidence tenant-scoped by the caller's learner lookup and
 * feed the builders. The 1.0 adult-reported synthesis is NEVER read here — it
 * is not a Speech/SEL measurement (contract §9 Q16).
 *
 * WIRED governed sources (contract §9 P0300):
 *   - Speech: the learner's latest COMPLETED `therapist_assessments` row with
 *     `therapy_discipline='speech'` (the SLP source). `instrumentVersion` is
 *     the measure ref/version; dimensions come from `areasOfFocus` /
 *     `challenges` / `communicationNotes` (needs) and `strengths`; supports
 *     from `recommendedAccommodations`.
 *   - SEL adult observations: COMPLETED `therapist_assessments` rows with
 *     `therapy_discipline='behavioral'` carrying STRUCTURED strengths /
 *     challenges (jsonb arrays). Behavioral discipline evidences the
 *     `regulation` skill (as SOURCES only — a per-skill DESCRIPTION is never
 *     invented from the structured lists; the family SEL synthesis treats
 *     adult regulation supports the same way, P03-F5). Free-text
 *     `caregiver_observations.notes` are a deliberate Q5 follow-up and are
 *     NOT parsed into skills here.
 *   - SEL learner task evidence: the UNSCORED per-skill response counts the
 *     Discovery SEL section recorded (`selBySkill`), mapped from the CASEL
 *     skill ids to the three contract SEL skill keys — counts only, never a
 *     score (contract §9 Q5).
 */
import { and, desc, eq } from "drizzle-orm";
import { therapistAssessments } from "@aivo/db";
import {
  COMMUNICATION_DIMENSION_KEYS,
  SEL_SKILL_KEYS,
  type CommunicationDimension,
  type CommunicationDimensionKey,
  type CommunicationProfile,
  type MeasureRef,
  type SelProfile,
  type SelSetting,
  type SelSkill,
  type SelSkillKey,
  type SelSource,
  type SelSourceRole,
} from "@aivo/aivo-intelligence-contracts";
import type { AdultSelObservation, ExternalSpeechEvidence } from "./discovery-coverage-evaluator.js";

/* ============================ Shared helpers ============================= */

/** jsonb → a clean list of non-empty trimmed strings (order-preserving, deduped). */
function asStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/** Order-preserving dedupe of already-trimmed non-empty strings. */
function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const trimmed = v.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/** A Date / string instant to an RFC3339 string, or null when not a valid instant. */
function toInstant(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

/** The latest of a set of RFC3339 instants (already validated), or null when empty. */
function latestInstant(instants: readonly (string | null)[]): string | null {
  let best: string | null = null;
  let bestMs = -Infinity;
  for (const iso of instants) {
    if (iso === null) continue;
    const ms = new Date(iso).getTime();
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms;
      best = iso;
    }
  }
  return best;
}

/* =========================== Speech (CommunicationProfile) =============== */

/** The governed speech assessment fields `buildCommunicationProfile` reads. */
export interface SpeechAssessmentEvidence {
  /** The measure ref/version (`instrument_version`). No ref ⇒ no measure ⇒ null. */
  instrumentVersion: string | null;
  areasOfFocus: readonly string[];
  strengths: readonly string[];
  challenges: readonly string[];
  communicationNotes: string | null;
  recommendedAccommodations: readonly string[];
  /** The run's completion (`completed_at`). NULL ⇒ not yet evidence ⇒ null. */
  completedAt: string | null;
}

export interface BuildCommunicationProfileInput {
  /** The learner's latest governed speech therapist assessment, or null (none). */
  speech: SpeechAssessmentEvidence | null;
}

/**
 * Dimension keyword catalog: which communication dimension a governed SLP
 * label / note addresses. Conservative and additive — a label that matches no
 * dimension keyword is NOT forced into one (it produces no dimension), never a
 * fabricated dimension. A label may address more than one dimension.
 */
const DIMENSION_KEYWORDS: Readonly<Record<CommunicationDimensionKey, readonly RegExp[]>> = {
  receptive: [/receptive/i, /comprehension/i, /understand/i, /listening/i, /following\s+directions/i],
  expressive: [
    /expressive/i,
    /expression/i,
    /vocabulary/i,
    /word[-\s]?finding/i,
    /syntax/i,
    /grammar/i,
    /sentence/i,
    /narrative/i,
    /language\s+production/i,
  ],
  classroom_demands: [/classroom/i, /pragmatic/i, /social\s+communication/i, /conversation/i, /participation/i, /group/i],
  speech_sounds: [/articulation/i, /phonolog/i, /speech\s+sound/i, /intelligibility/i, /fluency/i, /stutter/i, /apraxia/i],
};

/** Every communication dimension a governed label / note addresses (may be several, or none). */
function dimensionsFor(text: string): CommunicationDimensionKey[] {
  return COMMUNICATION_DIMENSION_KEYS.filter((key) => DIMENSION_KEYWORDS[key].some((re) => re.test(text)));
}

/**
 * Derive the descriptive communication dimensions from the governed SLP record.
 * A dimension named in `areasOfFocus` / `challenges` / `communicationNotes` is
 * an `area_of_focus` (not yet independent); one named only in `strengths` is a
 * `strength` (independent). A focus signal takes precedence over a strength
 * signal for the same dimension (a flagged need is never hidden by a strength).
 * The `level` is a DESCRIPTIVE catalog value — never a grade or a score.
 */
function deriveDimensions(s: SpeechAssessmentEvidence): CommunicationDimension[] {
  const focus = new Set<CommunicationDimensionKey>();
  const strength = new Set<CommunicationDimensionKey>();
  for (const label of [...s.areasOfFocus, ...s.challenges]) {
    for (const key of dimensionsFor(label)) focus.add(key);
  }
  if (s.communicationNotes) {
    for (const key of dimensionsFor(s.communicationNotes)) focus.add(key);
  }
  for (const label of s.strengths) {
    for (const key of dimensionsFor(label)) strength.add(key);
  }
  const dims: CommunicationDimension[] = [];
  for (const key of COMMUNICATION_DIMENSION_KEYS) {
    if (focus.has(key)) dims.push({ key, level: "area_of_focus", independent: false });
    else if (strength.has(key)) dims.push({ key, level: "strength", independent: true });
  }
  return dims;
}

/** AAC signals in the governed record → the "aac" access mode. */
const AAC_RE = /\baac\b|augmentative|communication\s+device|speech[-\s]?generating|picture\s+exchange|\bpecs\b/i;

/**
 * The learner's communication access MODE (how they communicate — never an
 * ability). "aac" when the governed record indicates an AAC system; otherwise
 * "verbal", the spoken medium a speech-language assessment is conducted in
 * absent an AAC flag (the same convention `accessProfile.requiresAAC=false`
 * carries elsewhere — access method never implies ability, contract §2.3).
 */
function deriveAccessMode(s: SpeechAssessmentEvidence): string {
  const haystack = [...s.recommendedAccommodations, s.communicationNotes ?? ""].join(" ");
  return AAC_RE.test(haystack) ? "aac" : "verbal";
}

/**
 * Parse the SLP measure ref/version from `instrument_version` (the measure the
 * assessment used). "CELF-5@2.0" / "pls-5/2019" split into id + version; a
 * value with no separator is both the id and the version (the record names no
 * distinct version). Empty / absent ⇒ null (no measure can be named honestly).
 */
function parseSpeechMeasure(instrumentVersion: string | null): MeasureRef | null {
  const raw = (instrumentVersion ?? "").trim();
  if (raw.length === 0) return null;
  const m = raw.match(/^(.*[^@/])[@/](.+)$/);
  const id = m ? m[1]!.trim() : raw;
  const version = m ? m[2]!.trim() : raw;
  if (id.length === 0 || version.length === 0) return null;
  return { id, version, kind: "external_assessment" };
}

/**
 * Build the governed MEASURED Speech section from the learner's latest governed
 * speech assessment, or null. Null when there is no speech assessment, it is
 * not completed, it names no measure, or no dimension can be derived from its
 * governed content — the coverage evaluator then reports the honest state
 * (provisional for a present-but-not-renderable governed assessment,
 * unsupported / deferred when none). Pure.
 */
export function buildCommunicationProfile(input: BuildCommunicationProfileInput): CommunicationProfile | null {
  const s = input.speech;
  if (!s) return null;
  const assessedAt = toInstant(s.completedAt);
  if (assessedAt === null) return null; // an in-progress assessment is not evidence yet
  const measure = parseSpeechMeasure(s.instrumentVersion);
  if (measure === null) return null; // no instrument ref ⇒ the measure cannot be named
  const dimensions = deriveDimensions(s);
  if (dimensions.length === 0) return null; // nothing renderable ⇒ coverage stays provisional
  return {
    measure,
    dimensions,
    accessMode: deriveAccessMode(s),
    supports: dedupeStrings(s.recommendedAccommodations),
    evidence: {
      // No learner speech tasks exist in discovery-coverage/1: the evidence is
      // the external SLP assessment, so the learner-task count is 0 (§6, §9 Q6).
      taskCount: 0,
      sources: ["slp"],
      assessedAt,
    },
  };
}

/* ================================ SEL (SelProfile) ====================== */

/**
 * CASEL construct (the middle token of a `sel.<construct>.<grade>` skill id) →
 * the three contract SEL skill keys (contract §9 Q5). Every construct the
 * reviewed SEL bank uses is mapped; `emotion` is the CASEL self-awareness
 * emotion-identification construct, the same domain as `emotion_recognition`.
 */
export const SEL_CONSTRUCT_TO_SKILL: Readonly<Record<string, SelSkillKey>> = {
  emotion: "emotional_awareness",
  emotion_recognition: "emotional_awareness",
  empathy: "emotional_awareness",
  self_management: "regulation",
  goal_setting: "regulation",
  responsible_decisions: "regulation",
  perspective_taking: "social_interaction",
  conflict_resolution: "social_interaction",
  social_problem_solving: "social_interaction",
  kindness_sharing: "social_interaction",
};

/** A raw SEL skill id (`sel.self_management.k`) → its contract SEL skill key, or null. */
export function selSkillKeyForRawSkillId(rawSkillId: string): SelSkillKey | null {
  const parts = rawSkillId.split(".");
  if (parts.length < 2 || parts[0] !== "sel") return null;
  return SEL_CONSTRUCT_TO_SKILL[parts[1]!] ?? null;
}

/**
 * Aggregate the SEL section's raw per-skill UNSCORED counts (keyed by CASEL
 * skill id) into the three contract SEL skill keys. Counts only, never a score;
 * an unmappable id (or a non-positive count) is dropped from the breakdown (it
 * is still part of the section's `tasksResponded` total, which the caller keeps
 * authoritative).
 */
export function aggregateSelBySkill(raw: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [rawSkillId, n] of Object.entries(raw)) {
    const key = selSkillKeyForRawSkillId(rawSkillId);
    if (!key || !Number.isFinite(n) || n <= 0) continue;
    out[key] = (out[key] ?? 0) + n;
  }
  return out;
}

/** One governed adult SEL observation feeding `buildSelProfile`. */
export interface SelAdultObservation {
  role: SelSourceRole;
  setting: SelSetting;
  /** RFC3339 — when the observation was recorded (the assessment's completion). */
  observedAt: string;
  /** Structured strengths (the top-level SEL strengths this source contributes). */
  strengths: readonly string[];
  /** Supports this source contributes (regulation strategies + accommodations). */
  supports: readonly string[];
  /**
   * The SEL skills this source observed, each with its governed description or
   * null (a description is NEVER invented from structured lists / free text).
   */
  skills: ReadonlyArray<{ key: SelSkillKey; description: string | null }>;
}

export interface BuildSelProfileInput {
  adultObservations: readonly SelAdultObservation[];
  /** The SEL section's UNSCORED per-skill counts (contract-keyed), or null. */
  learnerTaskEvidence: { tasksResponded: number; bySkill: Record<string, number> } | null;
  /** When the learner responded to the SEL tasks (the run's completion), or null. */
  taskObservedAt: string | null;
}

/**
 * Build the governed SEL section from structured adult observations and the
 * unscored learner task counts, or null when neither exists. Strengths and
 * supports are the union of the adult sources'; each SEL skill carries the
 * sources that observed it and, only when a governed description exists, that
 * description (a single one is shown; two or more that DISAGREE are kept side
 * by side as `conflict.entries`, never averaged or resolved). A skill with no
 * governed description stays `description: null` ("not yet described"). The
 * learner task counts ride along as evidence — never interpreted into a
 * strength, a skill or a score (contract §9 Q5, P03-F5). Pure.
 */
export function buildSelProfile(input: BuildSelProfileInput): SelProfile | null {
  const adults = input.adultObservations;
  const task = input.learnerTaskEvidence;
  const hasTask = task !== null && task.tasksResponded > 0;
  if (adults.length === 0 && !hasTask) return null;

  const strengths = dedupeStrings(adults.flatMap((o) => [...o.strengths]));
  const supports = dedupeStrings(adults.flatMap((o) => [...o.supports]));

  const skills: SelSkill[] = SEL_SKILL_KEYS.map((key) => {
    const sources: SelSource[] = [];
    const descriptions: Array<{ role: SelSourceRole; setting: SelSetting; description: string }> = [];
    for (const o of adults) {
      const observed = o.skills.find((s) => s.key === key);
      if (!observed) continue;
      sources.push({ role: o.role, setting: o.setting, observedAt: o.observedAt });
      const description = observed.description?.trim();
      if (description) descriptions.push({ role: o.role, setting: o.setting, description });
    }
    // Distinct descriptions (by text): one → shown; ≥2 → a conflict kept side
    // by side (contract SelSkill.conflict, min 2 entries), description null.
    const distinct: typeof descriptions = [];
    const seen = new Set<string>();
    for (const d of descriptions) {
      if (seen.has(d.description)) continue;
      seen.add(d.description);
      distinct.push(d);
    }
    const skill: SelSkill = { key, description: null, sources };
    if (distinct.length === 1) skill.description = distinct[0]!.description;
    else if (distinct.length >= 2) skill.conflict = { entries: distinct };
    return skill;
  });

  // The section's date: the freshest adult observation, else the task date.
  const observedAt = latestInstant([...adults.map((o) => o.observedAt), input.taskObservedAt]);
  if (observedAt === null) return null; // no datable evidence ⇒ nothing to show

  const profile: SelProfile = { strengths, skills, supports, observedAt };
  if (hasTask) {
    profile.learnerTaskEvidence = { tasksResponded: task!.tasksResponded, bySkill: { ...task!.bySkill } };
  }
  return profile;
}

/* ============================== DB loaders ============================== */

/**
 * The learner's latest governed speech assessment as the speech builder input,
 * or null when the learner has no `therapy_discipline='speech'` therapist
 * assessment. A COMPLETED assessment is preferred (the freshest by
 * `completed_at`); an existing-but-uncompleted one is returned with a null
 * `completedAt` so the caller reports the present-but-provisional state.
 * Tenant-scoped by the caller's learner lookup; reads no learner content, no θ.
 */
export async function loadGovernedSpeechAssessment(
  db: any,
  learnerId: string,
): Promise<SpeechAssessmentEvidence | null> {
  const rows = await db
    .select({
      instrumentVersion: therapistAssessments.instrumentVersion,
      areasOfFocus: therapistAssessments.areasOfFocus,
      strengths: therapistAssessments.strengths,
      challenges: therapistAssessments.challenges,
      communicationNotes: therapistAssessments.communicationNotes,
      recommendedAccommodations: therapistAssessments.recommendedAccommodations,
      completedAt: therapistAssessments.completedAt,
      createdAt: therapistAssessments.createdAt,
    })
    .from(therapistAssessments)
    .where(and(eq(therapistAssessments.learnerId, learnerId), eq(therapistAssessments.therapyDiscipline, "speech")))
    .orderBy(desc(therapistAssessments.createdAt));
  if (rows.length === 0) return null;

  const toEvidence = (row: any): SpeechAssessmentEvidence => ({
    instrumentVersion: typeof row.instrumentVersion === "string" ? row.instrumentVersion : null,
    areasOfFocus: asStrings(row.areasOfFocus),
    strengths: asStrings(row.strengths),
    challenges: asStrings(row.challenges),
    communicationNotes: typeof row.communicationNotes === "string" ? row.communicationNotes : null,
    recommendedAccommodations: asStrings(row.recommendedAccommodations),
    completedAt: toInstant(row.completedAt),
  });

  // The freshest COMPLETED assessment renders the profile; if none is completed,
  // the latest row (completedAt null) reports the present-but-provisional state.
  const completed = rows
    .map(toEvidence)
    .filter((e: SpeechAssessmentEvidence) => e.completedAt !== null)
    .sort((a: SpeechAssessmentEvidence, b: SpeechAssessmentEvidence) => new Date(b.completedAt!).getTime() - new Date(a.completedAt!).getTime());
  return completed[0] ?? toEvidence(rows[0]);
}

/**
 * The learner's governed adult SEL observations (COMPLETED
 * `therapy_discipline='behavioral'` therapist assessments carrying STRUCTURED
 * content) as `buildSelProfile` inputs. Behavioral discipline evidences the
 * `regulation` skill (as a SOURCE only — no description is invented from the
 * structured strengths / challenges). Free-text caregiver notes are a Q5
 * follow-up and are not read here. Tenant-scoped by the caller's learner lookup.
 */
export async function loadSelAdultObservations(db: any, learnerId: string): Promise<SelAdultObservation[]> {
  const rows = await db
    .select({
      strengths: therapistAssessments.strengths,
      challenges: therapistAssessments.challenges,
      regulationStrategies: therapistAssessments.regulationStrategies,
      recommendedAccommodations: therapistAssessments.recommendedAccommodations,
      completedAt: therapistAssessments.completedAt,
    })
    .from(therapistAssessments)
    .where(and(eq(therapistAssessments.learnerId, learnerId), eq(therapistAssessments.therapyDiscipline, "behavioral")))
    .orderBy(desc(therapistAssessments.completedAt));

  const out: SelAdultObservation[] = [];
  for (const row of rows) {
    const observedAt = toInstant(row.completedAt);
    if (observedAt === null) continue; // an uncompleted assessment is not a completed observation
    const strengths = asStrings(row.strengths);
    const challenges = asStrings(row.challenges);
    const supports = dedupeStrings([...asStrings(row.regulationStrategies), ...asStrings(row.recommendedAccommodations)]);
    // A row with no structured content is not an observation.
    if (strengths.length === 0 && challenges.length === 0 && supports.length === 0) continue;
    out.push({
      role: "therapist",
      setting: "clinic",
      observedAt,
      strengths,
      supports,
      // Behavioral discipline evidences `regulation`; the description is never
      // invented from the structured lists (P03-F5) — a governed per-skill
      // description would arrive from a future skill-tagged source.
      skills: [{ key: "regulation", description: null }],
    });
  }
  return out;
}

/* ========================= Coverage adapters ========================= */

/**
 * Adult SEL observations → the coverage evaluator's `AdultSelObservation`
 * inputs (governed adult observations only). Pure.
 */
export function selCoverageObservations(observations: readonly SelAdultObservation[]): AdultSelObservation[] {
  const out: AdultSelObservation[] = [];
  for (const o of observations) {
    if (o.role === "learner") continue; // adult observations only
    out.push({ area: "sel", role: o.role, governed: true, observedAt: o.observedAt });
  }
  return out;
}

/**
 * The governed Speech assessment → the coverage evaluator's
 * `ExternalSpeechEvidence`: `sufficient` when a full `CommunicationProfile` is
 * buildable from it (a completed, measure-named, renderable assessment), else
 * `provisional` (a governed assessment exists but is not yet renderable). `[]`
 * when there is no speech assessment — the caller's requirement-set path then
 * decides `deferred` (a pending requirement) or `unsupported`. Pure.
 */
export function speechCoverageEvidence(speech: SpeechAssessmentEvidence | null): ExternalSpeechEvidence[] {
  if (!speech) return [];
  const profile = buildCommunicationProfile({ speech });
  return [{ area: "speech", status: "governed", sufficiency: profile ? "sufficient" : "provisional" }];
}
