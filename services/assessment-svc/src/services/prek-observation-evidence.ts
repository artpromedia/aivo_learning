/**
 * PreK observation evidence — catalogue, validation, recording and the
 * honest per-subject status derivation (audit item B07; K12-5 ladder) —
 * and, since K6, the KINDERGARTEN facilitator observations recorded on the
 * same ladder and kept apart by grade band.
 *
 * What this module makes true:
 *
 *   - Every recorded observation names a skill of a `k12w5-prek-<subject>`
 *     graph (PRE_K rows) or a gradeBand-"K" skill of one of the kindergarten
 *     graphs in `K_OBSERVATION_GRAPH_IDS` (K rows) — validated against
 *     @aivo/skill-graphs, never a free-text skill — one level of the shared
 *     four-state ladder, its source (adult-reported vs the learner's own
 *     lesson performance), its observer and its `grade_band`.
 *   - Statuses are derived PER GRADE BAND: K rows never mix with PreK rows,
 *     and K rows never write the learner's curriculum alignment (they are
 *     adult-reported, informational evidence for the K progress surface).
 *   - A PreK subject's status is DERIVED from that evidence by the pure
 *     `derivePrekSubjectStatus`: `not_measured` (no performance evidence at
 *     all), `emerging` (some evidence but not yet independent on enough
 *     distinct skills across enough occasions) or `observed_independent`.
 *     Never a theta, a percentile, a grade equivalent or a clinical
 *     finding. `not_observed` rows are a state, not a score: they never
 *     move the status in either direction.
 *   - `nextSteps` names the observation protocols (skills) still unobserved
 *     for the learner, so an adult knows what to watch for next.
 *
 * Thresholds are named constants with their rationale beside them.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  SEED_GRAPHS,
  PREK_OBSERVATION_LEVELS,
  type PreKObservationLevel,
  type Skill,
  type Subject as GraphSubject,
} from "@aivo/skill-graphs";
import {
  learners,
  prekObservationEvidence,
  PREK_OBSERVATION_CUE_MAX,
  PREK_OBSERVATION_NOTE_MAX,
  type ObservationGradeBand,
  type PrekObservationEvidenceRow,
  type PrekObservationSource,
  type PrekObserverRole,
} from "@aivo/db";
import { parseGrade, PREK_GRADE } from "./baseline-bank-readiness.js";

export { PREK_OBSERVATION_LEVELS };
export type { PreKObservationLevel, ObservationGradeBand };

/** Every PreK graph the K12-5 repair authored is `k12w5-prek-<subject>`. */
export const PREK_GRAPH_ID_PREFIX = "k12w5-prek-";

/** The band every pre-K6 row, fact and caller belongs to. */
export const DEFAULT_OBSERVATION_GRADE_BAND: ObservationGradeBand = "PRE_K";

/**
 * K6: the kindergarten graphs whose gradeBand-"K" skills are facilitator
 * observation protocols. Pinned here AND in the DB CHECK
 * `chk_prek_observation_graph` (migration 0400) — change both together.
 */
export const K_OBSERVATION_GRAPH_IDS = [
  "ccss-math-k",
  "ccss-ela-k",
  "ccss-writing-k-8",
  "ngss-k2-physical-science",
  "casel-sel-k2",
  "c3-social-studies-k2",
  "csta-coding-k2",
  "k12w1-math-k-8",
  "k12w1-reading-k-8",
  "k12w1-writing-k-8",
  "k12w1-science-k-8",
  "k12w1-social-studies-k-8",
  "k12w1-sel-k-8",
  "k12w2-coding-k-8",
  "k12w2-speech-k-8",
  "k12w2-geography-k-8",
  "k12w2-music-k-8",
  "k12w2-physical-education-k-8",
  "k12w2-world-languages-k-8",
  "k12w2-engineering-k-8",
  "k12w2-executive-function-k-8",
  "k12w2-life-k-8",
  "k12w2-art-k-8",
] as const;

/**
 * K6: graph `subject` → universe subject key (the token a K row's `subject`
 * carries; the same vocabulary as the PreK graph id suffixes).
 */
export const K_GRAPH_SUBJECT_KEYS: Readonly<Record<GraphSubject, string>> = {
  math: "math",
  ela: "reading",
  writing: "writing",
  science: "science",
  social_studies: "social-studies",
  sel: "social",
  coding: "coding",
  speech: "speech",
  geography: "geography",
  music: "music",
  pe_health: "physical-education",
  world_languages: "world-languages",
  stem_engineering: "engineering",
  executive_function: "executive-function",
  life_skills: "life",
  creative_arts: "art",
};

/* ───────────────────────── protocol catalogue ───────────────────────── */

/** One skill as an OBSERVATION PROTOCOL: what to watch for and the permitted cue. */
export interface PrekProtocol {
  skillId: string;
  graphId: string;
  /** PRE_K for a `k12w5-prek-*` skill; K for a kindergarten graph's K skill (K6). */
  gradeBand: ObservationGradeBand;
  /** Universe subject token (e.g. "math", "social-studies"): the PreK graph id suffix, or the K graph subject mapped. */
  subject: string;
  /** The graph's Subject enum value (e.g. "ela" for "reading"). */
  graphSubject: string;
  subDomain: string | null;
  title: string;
  description: string;
  evidenceStatements: string[];
  entryPoint: boolean;
  prerequisites: string[];
}

interface BandCatalogue {
  bySkill: Map<string, PrekProtocol>;
  bySubject: Map<string, PrekProtocol[]>;
}

let catalogues: Map<ObservationGradeBand, BandCatalogue> | null = null;

function toProtocol(skill: Skill, graphId: string, gradeBand: ObservationGradeBand, subject: string): PrekProtocol {
  return {
    skillId: skill.id,
    graphId,
    gradeBand,
    subject,
    graphSubject: skill.subject,
    subDomain: skill.subDomain ?? null,
    title: skill.title,
    description: skill.description,
    evidenceStatements: [...(skill.evidenceStatements ?? [])],
    entryPoint: skill.entryPoint === true,
    prerequisites: [...skill.prerequisites],
  };
}

function buildCatalogue(): void {
  const built = new Map<ObservationGradeBand, BandCatalogue>([
    ["PRE_K", { bySkill: new Map(), bySubject: new Map() }],
    ["K", { bySkill: new Map(), bySubject: new Map() }],
  ]);
  const add = (band: ObservationGradeBand, protocol: PrekProtocol) => {
    const target = built.get(band)!;
    // First graph in registration order wins a duplicate id (none exist today).
    if (target.bySkill.has(protocol.skillId)) return;
    target.bySkill.set(protocol.skillId, protocol);
    const list = target.bySubject.get(protocol.subject) ?? [];
    list.push(protocol);
    target.bySubject.set(protocol.subject, list);
  };
  const kGraphIds = new Set<string>(K_OBSERVATION_GRAPH_IDS);
  for (const graph of SEED_GRAPHS) {
    if (graph.id.startsWith(PREK_GRAPH_ID_PREFIX)) {
      // PreK: every skill of the graph; the subject is the graph id suffix.
      const subject = graph.id.slice(PREK_GRAPH_ID_PREFIX.length);
      for (const skill of graph.skills as readonly Skill[]) add("PRE_K", toProtocol(skill, graph.id, "PRE_K", subject));
      continue;
    }
    if (kGraphIds.has(graph.id)) {
      // K6: only the gradeBand-"K" skills; the subject is the universe key of the graph subject.
      const subject = K_GRAPH_SUBJECT_KEYS[graph.subject] ?? graph.subject;
      for (const skill of graph.skills as readonly Skill[]) {
        if (skill.gradeBand !== "K") continue;
        add("K", toProtocol(skill, graph.id, "K", subject));
      }
    }
  }
  catalogues = built;
}

function bandCatalogue(gradeBand: ObservationGradeBand): BandCatalogue {
  if (!catalogues) buildCatalogue();
  return catalogues!.get(gradeBand)!;
}

/** Every observation protocol of one grade band, keyed by skill id (built once). */
export function observationProtocolCatalogue(
  gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND,
): ReadonlyMap<string, PrekProtocol> {
  return bandCatalogue(gradeBand).bySkill;
}

/** Every PreK observation protocol, keyed by skill id (built once). */
export function prekProtocolCatalogue(): ReadonlyMap<string, PrekProtocol> {
  return observationProtocolCatalogue("PRE_K");
}

/** The protocol for a skill id IN ONE GRADE BAND, or null (a K skill is never a PreK protocol and vice versa). */
export function resolveObservationProtocol(
  skillId: unknown,
  gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND,
): PrekProtocol | null {
  if (typeof skillId !== "string" || skillId.length === 0) return null;
  return bandCatalogue(gradeBand).bySkill.get(skillId) ?? null;
}

/** The protocol for a skill id, or null when it is not a `k12w5-prek-*` skill. */
export function resolvePrekProtocol(skillId: unknown): PrekProtocol | null {
  return resolveObservationProtocol(skillId, "PRE_K");
}

/** Universe subject tokens that have protocols in one grade band, sorted. */
export function observationSubjects(gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND): string[] {
  return [...bandCatalogue(gradeBand).bySubject.keys()].sort();
}

/** PreK universe subject tokens that have a graph, sorted. */
export function prekSubjects(): string[] {
  return observationSubjects("PRE_K");
}

/** Protocols of one subject in one grade band, in graph (authoring) order. */
export function observationProtocolsForSubject(
  subject: string,
  gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND,
): readonly PrekProtocol[] {
  return bandCatalogue(gradeBand).bySubject.get(subject) ?? [];
}

/** PreK protocols of one subject in graph (authoring) order. */
export function prekProtocolsForSubject(subject: string): readonly PrekProtocol[] {
  return observationProtocolsForSubject(subject, "PRE_K");
}

/** The grade band a row or fact belongs to; anything recorded before 0400 is PreK. */
export function observationGradeBandOf(value: { gradeBand?: string | null } | null | undefined): ObservationGradeBand {
  return value?.gradeBand === "K" ? "K" : "PRE_K";
}

/* ───────────────────────── derivation ───────────────────────── */

/**
 * `observed_independent` needs the learner to have shown INDEPENDENT
 * performance on at least this many DISTINCT skills of the subject.
 * Rationale: one independent observation is one moment; three distinct
 * skills is the smallest set that cannot be explained by a single lucky
 * routine, and it mirrors the delivery-level rule's "≥ 3 distinct skills"
 * floor used for K-12 upward movement (skill-sequencer / graph-evidence).
 */
export const PREK_OBSERVED_INDEPENDENT_MIN_SKILLS = 3;

/**
 * …and those independent observations must fall on at least this many
 * distinct OCCASIONS (a lesson session, or a calendar day for adult
 * recording). Rationale: early-childhood observation practice records a
 * behaviour as established only when it recurs; a single session can be a
 * good day. Two occasions is the minimum that shows recurrence without
 * demanding a long wait before the status can move.
 */
export const PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS = 2;

export const PREK_SUBJECT_STATUSES = ["not_measured", "emerging", "observed_independent"] as const;
export type PrekSubjectStatus = (typeof PREK_SUBJECT_STATUSES)[number];

/** The slice of an evidence row the derivation reads (so tests need no DB). */
export interface PrekObservationFact {
  skillId: string;
  subject: string;
  level: PreKObservationLevel;
  observedAt: Date | string;
  sessionRef?: string | null;
  source?: PrekObservationSource | string;
  /** PRE_K when absent (every fact before K6). A fact of another band is never counted. */
  gradeBand?: ObservationGradeBand | string | null;
}

/**
 * The occasion an observation belongs to: the lesson session when there is
 * one, else the UTC calendar day it was observed on.
 */
export function occasionKeyOf(fact: Pick<PrekObservationFact, "sessionRef" | "observedAt">): string {
  if (fact.sessionRef) return `session:${fact.sessionRef}`;
  const d = fact.observedAt instanceof Date ? fact.observedAt : new Date(fact.observedAt);
  const iso = Number.isNaN(d.getTime()) ? "unknown" : d.toISOString().slice(0, 10);
  return `day:${iso}`;
}

export interface PrekSubjectDerivation {
  subject: string;
  /** The band the facts and the protocol count belong to (K6). */
  gradeBand: ObservationGradeBand;
  status: PrekSubjectStatus;
  /** Distinct skills with at least one `independent` observation. */
  independentSkillIds: string[];
  /** Distinct occasions carrying an `independent` observation. */
  independentOccasions: number;
  /** Distinct skills whose best level is `prompted`. */
  promptedSkillIds: string[];
  /** Distinct skills whose best level is `partner_assisted`. */
  partnerAssistedSkillIds: string[];
  /** Distinct skills with only `not_observed` records (a state, never a score). */
  notObservedOnlySkillIds: string[];
  /** Catalogue skills of the subject with no performance evidence yet (any level but not_observed). */
  unobservedSkillIds: string[];
  /** Protocols in the subject's graph. */
  protocolCount: number;
  observationCount: number;
  thresholds: { minSkills: number; minOccasions: number };
}

const LEVEL_RANK: Record<PreKObservationLevel, number> = {
  independent: 3,
  prompted: 2,
  partner_assisted: 1,
  not_observed: 0,
};

/**
 * Pure: the honest status of ONE subject from its observation facts.
 *
 *   not_measured          no performance evidence (no row, or only not_observed)
 *   emerging              some prompted / partner-assisted / independent
 *                         evidence, but fewer than MIN_SKILLS distinct skills
 *                         independent, or on fewer than MIN_OCCASIONS occasions
 *   observed_independent  ≥ MIN_SKILLS distinct skills independent across
 *                         ≥ MIN_OCCASIONS occasions
 */
export function derivePrekSubjectStatus(
  subject: string,
  facts: readonly PrekObservationFact[],
  gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND,
): PrekSubjectDerivation {
  const best = new Map<string, PreKObservationLevel>();
  const independentOccasions = new Set<string>();
  let observationCount = 0;
  for (const fact of facts) {
    if (fact.subject !== subject) continue;
    // K6: a K fact never moves a PreK status and vice versa.
    if (observationGradeBandOf(fact) !== gradeBand) continue;
    if (!(PREK_OBSERVATION_LEVELS as readonly string[]).includes(fact.level)) continue;
    observationCount += 1;
    const prev = best.get(fact.skillId);
    if (!prev || LEVEL_RANK[fact.level] > LEVEL_RANK[prev]) best.set(fact.skillId, fact.level);
    if (fact.level === "independent") independentOccasions.add(occasionKeyOf(fact));
  }
  const independentSkillIds: string[] = [];
  const promptedSkillIds: string[] = [];
  const partnerAssistedSkillIds: string[] = [];
  const notObservedOnlySkillIds: string[] = [];
  for (const [skillId, level] of best) {
    if (level === "independent") independentSkillIds.push(skillId);
    else if (level === "prompted") promptedSkillIds.push(skillId);
    else if (level === "partner_assisted") partnerAssistedSkillIds.push(skillId);
    else notObservedOnlySkillIds.push(skillId);
  }
  independentSkillIds.sort();
  promptedSkillIds.sort();
  partnerAssistedSkillIds.sort();
  notObservedOnlySkillIds.sort();

  const protocols = observationProtocolsForSubject(subject, gradeBand);
  const performed = new Set([...independentSkillIds, ...promptedSkillIds, ...partnerAssistedSkillIds]);
  const unobservedSkillIds = protocols.map((p) => p.skillId).filter((id) => !performed.has(id));

  let status: PrekSubjectStatus;
  if (performed.size === 0) status = "not_measured";
  else if (
    independentSkillIds.length >= PREK_OBSERVED_INDEPENDENT_MIN_SKILLS &&
    independentOccasions.size >= PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS
  ) {
    status = "observed_independent";
  } else status = "emerging";

  return {
    subject,
    gradeBand,
    status,
    independentSkillIds,
    independentOccasions: independentOccasions.size,
    promptedSkillIds,
    partnerAssistedSkillIds,
    notObservedOnlySkillIds,
    unobservedSkillIds,
    protocolCount: protocols.length,
    observationCount,
    thresholds: {
      minSkills: PREK_OBSERVED_INDEPENDENT_MIN_SKILLS,
      minOccasions: PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS,
    },
  };
}

/**
 * Pure: every subject's derivation of ONE grade band (defaults to every
 * subject that has protocols in that band — every PreK graph subject for
 * PRE_K). K6: pass `"K"` for the kindergarten picture; PreK facts are ignored.
 */
export function derivePrekStatuses(
  facts: readonly PrekObservationFact[],
  subjects?: readonly string[] | null,
  gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND,
): Record<string, PrekSubjectDerivation> {
  const out: Record<string, PrekSubjectDerivation> = {};
  for (const subject of subjects ?? observationSubjects(gradeBand)) {
    out[subject] = derivePrekSubjectStatus(subject, facts, gradeBand);
  }
  return out;
}

/** The compact `{ subject: status }` map the alignment and API payloads carry. */
export function prekStatusMap(derivations: Record<string, PrekSubjectDerivation>): Record<string, PrekSubjectStatus> {
  const out: Record<string, PrekSubjectStatus> = {};
  for (const [subject, d] of Object.entries(derivations)) out[subject] = d.status;
  return out;
}

export interface PrekNextStep {
  subject: string;
  skillId: string;
  title: string;
  /** The first evidence statement — what an adult watches for and the permitted cue. */
  evidenceStatement: string | null;
  entryPoint: boolean;
}

/** Default cap per subject so a 16-subject payload stays readable. */
export const PREK_NEXT_STEPS_PER_SUBJECT = 3;

/**
 * Pure: the observation protocols still UNOBSERVED per subject — entry
 * points first (they need no prerequisite), then graph order — capped per
 * subject; `unobservedCount` per subject carries the full number.
 */
export function prekNextSteps(
  derivations: Record<string, PrekSubjectDerivation>,
  opts: { perSubjectLimit?: number } = {},
): { steps: PrekNextStep[]; unobservedCount: Record<string, number> } {
  const limit = opts.perSubjectLimit ?? PREK_NEXT_STEPS_PER_SUBJECT;
  const steps: PrekNextStep[] = [];
  const unobservedCount: Record<string, number> = {};
  for (const subject of Object.keys(derivations).sort()) {
    const d = derivations[subject]!;
    unobservedCount[subject] = d.unobservedSkillIds.length;
    const protocols = d.unobservedSkillIds
      .map((id) => resolveObservationProtocol(id, d.gradeBand))
      .filter((p): p is PrekProtocol => p !== null);
    const ordered = [...protocols.filter((p) => p.entryPoint), ...protocols.filter((p) => !p.entryPoint)];
    for (const p of ordered.slice(0, limit)) {
      steps.push({
        subject,
        skillId: p.skillId,
        title: p.title,
        evidenceStatement: p.evidenceStatements[0] ?? null,
        entryPoint: p.entryPoint,
      });
    }
  }
  return { steps, unobservedCount };
}

/* ───────────────────────── summary (GET) ───────────────────────── */

export interface PrekSkillSummary {
  skillId: string;
  title: string;
  counts: Record<PreKObservationLevel, number>;
  latest: {
    level: PreKObservationLevel;
    observedAt: string;
    source: string;
    observerRole: string;
    cue: string | null;
  } | null;
}

export interface PrekSubjectSummary {
  subject: string;
  status: PrekSubjectStatus;
  independentSkillCount: number;
  independentOccasions: number;
  observedSkillCount: number;
  unobservedSkillCount: number;
  protocolCount: number;
  skills: PrekSkillSummary[];
}

/** The derivation input of a stored row. */
export function factOfRow(r: PrekObservationEvidenceRow): PrekObservationFact {
  return {
    skillId: r.skillId,
    subject: r.subject,
    level: r.level as PreKObservationLevel,
    observedAt: r.observedAt,
    sessionRef: r.sessionRef,
    source: r.source,
    gradeBand: observationGradeBandOf(r),
  };
}

/**
 * Pure: the per-subject / per-skill summary of a learner's rows IN ONE GRADE
 * BAND (only subjects with rows). Rows of another band are ignored, so a K
 * learner's facilitator observations never surface in the PreK summary.
 */
export function summarizePrekObservations(
  allRows: readonly PrekObservationEvidenceRow[],
  gradeBand: ObservationGradeBand = DEFAULT_OBSERVATION_GRADE_BAND,
): {
  gradeBand: ObservationGradeBand;
  subjects: PrekSubjectSummary[];
  statuses: Record<string, PrekSubjectStatus>;
  evidenceCount: number;
} {
  const rows = allRows.filter((r) => observationGradeBandOf(r) === gradeBand);
  const facts: PrekObservationFact[] = rows.map(factOfRow);
  const derivations = derivePrekStatuses(facts, null, gradeBand);
  const subjectsWithRows = [...new Set(rows.map((r) => r.subject))].sort();
  const subjects: PrekSubjectSummary[] = subjectsWithRows.map((subject) => {
    const d = derivations[subject] ?? derivePrekSubjectStatus(subject, facts, gradeBand);
    const perSkill = new Map<string, PrekSkillSummary>();
    for (const r of rows) {
      if (r.subject !== subject) continue;
      const level = r.level as PreKObservationLevel;
      let s = perSkill.get(r.skillId);
      if (!s) {
        s = {
          skillId: r.skillId,
          title: resolveObservationProtocol(r.skillId, gradeBand)?.title ?? r.skillId,
          counts: { independent: 0, prompted: 0, partner_assisted: 0, not_observed: 0 },
          latest: null,
        };
        perSkill.set(r.skillId, s);
      }
      s.counts[level] += 1;
      const at = r.observedAt instanceof Date ? r.observedAt : new Date(r.observedAt);
      if (!s.latest || new Date(s.latest.observedAt).getTime() <= at.getTime()) {
        s.latest = {
          level,
          observedAt: at.toISOString(),
          source: r.source,
          observerRole: r.observerRole,
          cue: r.cue ?? null,
        };
      }
    }
    return {
      subject,
      status: d.status,
      independentSkillCount: d.independentSkillIds.length,
      independentOccasions: d.independentOccasions,
      observedSkillCount: d.protocolCount - d.unobservedSkillIds.length,
      unobservedSkillCount: d.unobservedSkillIds.length,
      protocolCount: d.protocolCount,
      skills: [...perSkill.values()].sort((a, b) => a.skillId.localeCompare(b.skillId)),
    };
  });
  return { gradeBand, subjects, statuses: prekStatusMap(derivations), evidenceCount: rows.length };
}

/* ───────────────────────── validation ───────────────────────── */

export interface PrekObservationInput {
  skillId: string;
  level: string;
  cue?: string | null;
  note?: string | null;
  activityRef?: string | null;
  sessionRef?: string | null;
  /** ISO timestamp; defaults to now. */
  observedAt?: string | null;
  /** Per-item idempotency key (internal intake); the batch key + index otherwise. */
  idempotencyKey?: string | null;
}

export type PrekObservationValidationCode =
  | "unknown_skill"
  | "invalid_level"
  | "cue_too_long"
  | "note_too_long"
  | "invalid_observed_at"
  | "invalid_ref"
  | "invalid_idempotency_key";

export interface PrekObservationValidationError {
  index: number;
  code: PrekObservationValidationCode;
  skillId?: string;
}

export interface ResolvedPrekObservation {
  protocol: PrekProtocol;
  level: PreKObservationLevel;
  cue: string | null;
  note: string | null;
  activityRef: string | null;
  sessionRef: string | null;
  observedAt: Date;
  idempotencyKey: string;
}

export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{1,200}$/;
const REF_RE = /^[A-Za-z0-9._:-]{1,128}$/;

/**
 * Pure: resolve every input against ONE grade band's catalogue and the
 * ladder, or name each fault. A K skill on the PreK band (and a PreK skill
 * on the K band) is `unknown_skill`.
 */
export function validatePrekObservations(
  inputs: readonly PrekObservationInput[],
  opts: { batchKey: string; now: Date; defaultSessionRef?: string | null; gradeBand?: ObservationGradeBand },
): { ok: true; resolved: ResolvedPrekObservation[] } | { ok: false; errors: PrekObservationValidationError[] } {
  const errors: PrekObservationValidationError[] = [];
  const resolved: ResolvedPrekObservation[] = [];
  const gradeBand = opts.gradeBand ?? DEFAULT_OBSERVATION_GRADE_BAND;
  inputs.forEach((input, index) => {
    const protocol = resolveObservationProtocol(input.skillId, gradeBand);
    if (!protocol) {
      errors.push({ index, code: "unknown_skill", skillId: String(input.skillId ?? "") });
      return;
    }
    if (!(PREK_OBSERVATION_LEVELS as readonly string[]).includes(input.level)) {
      errors.push({ index, code: "invalid_level", skillId: protocol.skillId });
      return;
    }
    const cue = typeof input.cue === "string" && input.cue.trim() ? input.cue.trim() : null;
    if (cue && cue.length > PREK_OBSERVATION_CUE_MAX) {
      errors.push({ index, code: "cue_too_long", skillId: protocol.skillId });
      return;
    }
    const note = typeof input.note === "string" && input.note.trim() ? input.note.trim() : null;
    if (note && note.length > PREK_OBSERVATION_NOTE_MAX) {
      errors.push({ index, code: "note_too_long", skillId: protocol.skillId });
      return;
    }
    const activityRef = input.activityRef ? String(input.activityRef) : null;
    const sessionRef = input.sessionRef ? String(input.sessionRef) : (opts.defaultSessionRef ?? null);
    if ((activityRef && !REF_RE.test(activityRef)) || (sessionRef && !REF_RE.test(sessionRef))) {
      errors.push({ index, code: "invalid_ref", skillId: protocol.skillId });
      return;
    }
    let observedAt = opts.now;
    if (input.observedAt != null) {
      const parsed = new Date(input.observedAt);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() > opts.now.getTime() + 5 * 60_000) {
        errors.push({ index, code: "invalid_observed_at", skillId: protocol.skillId });
        return;
      }
      observedAt = parsed;
    }
    const idempotencyKey = input.idempotencyKey ? String(input.idempotencyKey) : `${opts.batchKey}:${index}`;
    if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
      errors.push({ index, code: "invalid_idempotency_key", skillId: protocol.skillId });
      return;
    }
    resolved.push({
      protocol,
      level: input.level as PreKObservationLevel,
      cue,
      note,
      activityRef,
      sessionRef,
      observedAt,
      idempotencyKey,
    });
  });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, resolved };
}

/* ───────────────────────── recording ───────────────────────── */

export class PrekIdempotencyConflictError extends Error {
  readonly code = "idempotency_key_conflict" as const;
  constructor(readonly idempotencyKey: string) {
    super(`idempotency key reused with a different observation: ${idempotencyKey}`);
    this.name = "PrekIdempotencyConflictError";
  }
}

export interface PrekObserver {
  role: PrekObserverRole;
  /** Null for `system_probe` and for a service principal relaying without a user. */
  userId: string | null;
}

/** Protocol revisions recorded on new rows (migration 0415; historical rows may be NULL). */
export const PREK_OBSERVATION_PROTOCOL_REVISION = "prek-observation/1" as const;
export const K_OBSERVATION_PROTOCOL_REVISION = "k-observation/1" as const;

export function defaultProtocolRevisionForBand(gradeBand: ObservationGradeBand): string {
  return gradeBand === "K" ? K_OBSERVATION_PROTOCOL_REVISION : PREK_OBSERVATION_PROTOCOL_REVISION;
}

export function formatObservationConsentBasisRef(consent: {
  id: string;
  policyVersion?: string | null;
}): string {
  const base = `consent:${consent.id}`;
  const ref = consent.policyVersion ? `${base}:v${consent.policyVersion}` : base;
  return ref.slice(0, 160);
}

export interface RecordPrekObservationsInput {
  tenantId: string;
  learnerId: string;
  observer: PrekObserver;
  source: PrekObservationSource;
  observations: readonly ResolvedPrekObservation[];
  /** PRE_K (default) or K (K6). Every observation's protocol must be of this band. */
  gradeBand?: ObservationGradeBand;
  /** Protocol revision in force at recording time (migration 0415). */
  protocolRevision?: string | null;
  /** Consent basis reference in force at recording time (migration 0415). */
  consentBasisRef?: string | null;
  now?: Date;
}

export interface RecordPrekObservationsResult {
  gradeBand: ObservationGradeBand;
  protocolRevision: string | null;
  consentBasisRef: string | null;
  recorded: number;
  deduped: number;
  /** Every subject touched by this batch, with its derived status (this band only) AFTER the write. */
  statuses: Record<string, PrekSubjectStatus>;
  /** True when the learner's curriculum alignment carried the derived PreK status (never for K rows). */
  alignmentUpdated: boolean;
}

/** The alignment keys the PreK status is published under (read by consumers, never a band). */
export const PREK_ALIGNMENT_STATUS_SOURCE = "prek_observation_evidence_v1" as const;

/**
 * Pure: merge the derived PreK status map into a curriculum_alignment
 * object. Additive keys only — `delivery_levels*`, `grade_band` and every
 * θ-derived key are untouched, so nothing here ever reads as a measured
 * placement.
 */
export function applyPrekObservationStatusToAlignment(
  alignment: unknown,
  statuses: Record<string, PrekSubjectStatus>,
  evidenceCount: number,
  now: Date,
): Record<string, unknown> {
  const base: Record<string, unknown> =
    alignment && typeof alignment === "object" ? { ...(alignment as Record<string, unknown>) } : {};
  return {
    ...base,
    prek_observation_status: { ...statuses },
    prek_observation_evidence_count: evidenceCount,
    prek_observation_status_source: PREK_ALIGNMENT_STATUS_SOURCE,
    prek_observation_status_updated_at: now.toISOString(),
  };
}

/**
 * Is this learner's record a PreK record (enrolled PreK, or the PreK interim
 * placement)? K1: a school-grade finalize moves `measured_band_extended` off
 * `PRE_K` (and records `prek_transition`), so a learner who came up from PreK
 * reads false here afterwards and later PreK observations leave the
 * alignment alone.
 */
export function learnerIsPrek(learner: { gradeLevel?: string | null; curriculumAlignment?: unknown }): boolean {
  if (parseGrade(learner.gradeLevel ?? null) === PREK_GRADE) return true;
  const alignment = learner.curriculumAlignment as Record<string, unknown> | null | undefined;
  return alignment?.measured_band_extended === "PRE_K";
}

/**
 * A learner's evidence rows of ONE grade band (PRE_K by default; `null` for
 * every band), oldest first.
 */
export async function loadPrekObservations(
  db: any,
  learnerId: string,
  gradeBand: ObservationGradeBand | null = DEFAULT_OBSERVATION_GRADE_BAND,
): Promise<PrekObservationEvidenceRow[]> {
  const rows = (await db
    .select()
    .from(prekObservationEvidence)
    .where(
      gradeBand
        ? and(eq(prekObservationEvidence.learnerId, learnerId), eq(prekObservationEvidence.gradeBand, gradeBand))
        : eq(prekObservationEvidence.learnerId, learnerId),
    )
    .orderBy(prekObservationEvidence.observedAt)) as PrekObservationEvidenceRow[];
  return rows;
}

/**
 * Record a validated batch in ONE transaction:
 *   1. replay check — a key already recorded for this tenant must name the
 *      same learner, skill and level (else `PrekIdempotencyConflictError`);
 *   2. insert the new rows (`ON CONFLICT DO NOTHING` on the unique key);
 *   3. re-derive the learner's statuses of THIS grade band from all their
 *      rows of the band and, for a PreK batch on a PreK learner, publish
 *      them on `learners.curriculum_alignment` under the additive
 *      `prek_observation_*` keys. A K batch never touches the alignment.
 */
export async function recordPrekObservations(
  db: any,
  input: RecordPrekObservationsInput,
): Promise<RecordPrekObservationsResult> {
  const now = input.now ?? new Date();
  const gradeBand = input.gradeBand ?? DEFAULT_OBSERVATION_GRADE_BAND;
  const protocolRevision = input.protocolRevision ?? defaultProtocolRevisionForBand(gradeBand);
  const consentBasisRef = input.consentBasisRef ?? null;
  const offBand = input.observations.find((o) => o.protocol.gradeBand !== gradeBand);
  if (offBand) {
    throw new Error(`observation protocol ${offBand.protocol.skillId} is ${offBand.protocol.gradeBand}, not ${gradeBand}`);
  }
  return db.transaction(async (tx: any) => {
    const keys = input.observations.map((o) => o.idempotencyKey);
    const existing: PrekObservationEvidenceRow[] =
      keys.length === 0
        ? []
        : await tx
            .select()
            .from(prekObservationEvidence)
            .where(
              and(
                eq(prekObservationEvidence.tenantId, input.tenantId),
                inArray(prekObservationEvidence.idempotencyKey, keys),
              ),
            );
    const existingByKey = new Map(existing.map((r) => [r.idempotencyKey, r]));
    const fresh: ResolvedPrekObservation[] = [];
    for (const o of input.observations) {
      const prior = existingByKey.get(o.idempotencyKey);
      if (!prior) {
        fresh.push(o);
        continue;
      }
      if (
        prior.learnerId !== input.learnerId ||
        prior.skillId !== o.protocol.skillId ||
        prior.level !== o.level ||
        observationGradeBandOf(prior) !== gradeBand
      ) {
        throw new PrekIdempotencyConflictError(o.idempotencyKey);
      }
    }
    let recorded = 0;
    if (fresh.length > 0) {
      const inserted = await tx
        .insert(prekObservationEvidence)
        .values(
          fresh.map((o) => ({
            tenantId: input.tenantId,
            learnerId: input.learnerId,
            graphId: o.protocol.graphId,
            skillId: o.protocol.skillId,
            subject: o.protocol.subject,
            gradeBand,
            subDomain: o.protocol.subDomain,
            level: o.level,
            cue: o.cue,
            observerRole: input.observer.role,
            observerUserId: input.observer.role === "system_probe" ? null : input.observer.userId,
            source: input.source,
            sessionRef: o.sessionRef,
            activityRef: o.activityRef,
            note: o.note,
            protocolRevision,
            consentBasisRef,
            idempotencyKey: o.idempotencyKey,
            observedAt: o.observedAt,
            recordedAt: now,
          })),
        )
        .onConflictDoNothing({
          target: [prekObservationEvidence.tenantId, prekObservationEvidence.idempotencyKey],
        })
        .returning({ id: prekObservationEvidence.id });
      recorded = inserted.length;
    }

    const all = await loadPrekObservations(tx, input.learnerId, gradeBand);
    const summary = summarizePrekObservations(all, gradeBand);
    const touched = new Set(input.observations.map((o) => o.protocol.subject));
    const statuses: Record<string, PrekSubjectStatus> = {};
    for (const subject of [...touched].sort()) statuses[subject] = summary.statuses[subject] ?? "not_measured";

    // K6: the alignment is written for PreK evidence on a PreK learner only.
    // K rows are adult-reported, informational evidence — never a placement.
    let alignmentUpdated = false;
    if (gradeBand === "PRE_K") {
      const [learner] = await tx
        .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
        .from(learners)
        .where(eq(learners.id, input.learnerId))
        .limit(1);
      if (learner && learnerIsPrek(learner)) {
        await tx
          .update(learners)
          .set({
            curriculumAlignment: applyPrekObservationStatusToAlignment(
              learner.curriculumAlignment,
              summary.statuses,
              summary.evidenceCount,
              now,
            ),
          })
          .where(eq(learners.id, input.learnerId));
        alignmentUpdated = true;
      }
    }

    return {
      gradeBand,
      protocolRevision,
      consentBasisRef,
      recorded,
      deduped: input.observations.length - recorded,
      statuses,
      alignmentUpdated,
    };
  });
}
