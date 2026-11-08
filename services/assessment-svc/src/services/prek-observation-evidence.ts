/**
 * PreK observation evidence — catalogue, validation, recording and the
 * honest per-subject status derivation (audit item B07; K12-5 ladder).
 *
 * What this module makes true:
 *
 *   - Every recorded observation names a skill of a `k12w5-prek-<subject>`
 *     graph (validated against @aivo/skill-graphs — never a free-text skill),
 *     one level of the shared four-state ladder, its source (adult-reported
 *     vs the learner's own lesson performance) and its observer.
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
} from "@aivo/skill-graphs";
import {
  learners,
  prekObservationEvidence,
  PREK_OBSERVATION_CUE_MAX,
  PREK_OBSERVATION_NOTE_MAX,
  type PrekObservationEvidenceRow,
  type PrekObservationSource,
  type PrekObserverRole,
} from "@aivo/db";
import { parseGrade, PREK_GRADE } from "./baseline-bank-readiness.js";

export { PREK_OBSERVATION_LEVELS };
export type { PreKObservationLevel };

/** Every PreK graph the K12-5 repair authored is `k12w5-prek-<subject>`. */
export const PREK_GRAPH_ID_PREFIX = "k12w5-prek-";

/* ───────────────────────── protocol catalogue ───────────────────────── */

/** One PreK skill as an OBSERVATION PROTOCOL: what to watch for and the permitted cue. */
export interface PrekProtocol {
  skillId: string;
  graphId: string;
  /** PreK universe subject token — the graph id suffix (e.g. "math", "social-studies"). */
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

let catalogue: Map<string, PrekProtocol> | null = null;
let bySubject: Map<string, PrekProtocol[]> | null = null;

function buildCatalogue(): void {
  const map = new Map<string, PrekProtocol>();
  const subjectMap = new Map<string, PrekProtocol[]>();
  for (const graph of SEED_GRAPHS) {
    if (!graph.id.startsWith(PREK_GRAPH_ID_PREFIX)) continue;
    const subject = graph.id.slice(PREK_GRAPH_ID_PREFIX.length);
    for (const skill of graph.skills as readonly Skill[]) {
      const protocol: PrekProtocol = {
        skillId: skill.id,
        graphId: graph.id,
        subject,
        graphSubject: skill.subject,
        subDomain: skill.subDomain ?? null,
        title: skill.title,
        description: skill.description,
        evidenceStatements: [...(skill.evidenceStatements ?? [])],
        entryPoint: skill.entryPoint === true,
        prerequisites: [...skill.prerequisites],
      };
      map.set(skill.id, protocol);
      const list = subjectMap.get(subject) ?? [];
      list.push(protocol);
      subjectMap.set(subject, list);
    }
  }
  catalogue = map;
  bySubject = subjectMap;
}

/** Every PreK observation protocol, keyed by skill id (built once). */
export function prekProtocolCatalogue(): ReadonlyMap<string, PrekProtocol> {
  if (!catalogue) buildCatalogue();
  return catalogue!;
}

/** The protocol for a skill id, or null when it is not a `k12w5-prek-*` skill. */
export function resolvePrekProtocol(skillId: unknown): PrekProtocol | null {
  if (typeof skillId !== "string" || skillId.length === 0) return null;
  return prekProtocolCatalogue().get(skillId) ?? null;
}

/** PreK universe subject tokens that have a graph, sorted. */
export function prekSubjects(): string[] {
  if (!bySubject) buildCatalogue();
  return [...bySubject!.keys()].sort();
}

/** Protocols of one subject in graph (authoring) order. */
export function prekProtocolsForSubject(subject: string): readonly PrekProtocol[] {
  if (!bySubject) buildCatalogue();
  return bySubject!.get(subject) ?? [];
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
): PrekSubjectDerivation {
  const best = new Map<string, PreKObservationLevel>();
  const independentOccasions = new Set<string>();
  let observationCount = 0;
  for (const fact of facts) {
    if (fact.subject !== subject) continue;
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

  const protocols = prekProtocolsForSubject(subject);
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

/** Pure: every subject's derivation (defaults to every PreK graph subject). */
export function derivePrekStatuses(
  facts: readonly PrekObservationFact[],
  subjects: readonly string[] = prekSubjects(),
): Record<string, PrekSubjectDerivation> {
  const out: Record<string, PrekSubjectDerivation> = {};
  for (const subject of subjects) out[subject] = derivePrekSubjectStatus(subject, facts);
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
      .map((id) => resolvePrekProtocol(id))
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

/** Pure: the per-subject / per-skill summary of a learner's rows (only subjects with rows). */
export function summarizePrekObservations(rows: readonly PrekObservationEvidenceRow[]): {
  subjects: PrekSubjectSummary[];
  statuses: Record<string, PrekSubjectStatus>;
  evidenceCount: number;
} {
  const facts: PrekObservationFact[] = rows.map((r) => ({
    skillId: r.skillId,
    subject: r.subject,
    level: r.level as PreKObservationLevel,
    observedAt: r.observedAt,
    sessionRef: r.sessionRef,
    source: r.source,
  }));
  const derivations = derivePrekStatuses(facts);
  const subjectsWithRows = [...new Set(rows.map((r) => r.subject))].sort();
  const subjects: PrekSubjectSummary[] = subjectsWithRows.map((subject) => {
    const d = derivations[subject] ?? derivePrekSubjectStatus(subject, facts);
    const perSkill = new Map<string, PrekSkillSummary>();
    for (const r of rows) {
      if (r.subject !== subject) continue;
      const level = r.level as PreKObservationLevel;
      let s = perSkill.get(r.skillId);
      if (!s) {
        s = {
          skillId: r.skillId,
          title: resolvePrekProtocol(r.skillId)?.title ?? r.skillId,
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
  return { subjects, statuses: prekStatusMap(derivations), evidenceCount: rows.length };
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

/** Pure: resolve every input against the catalogue and the ladder, or name each fault. */
export function validatePrekObservations(
  inputs: readonly PrekObservationInput[],
  opts: { batchKey: string; now: Date; defaultSessionRef?: string | null },
): { ok: true; resolved: ResolvedPrekObservation[] } | { ok: false; errors: PrekObservationValidationError[] } {
  const errors: PrekObservationValidationError[] = [];
  const resolved: ResolvedPrekObservation[] = [];
  inputs.forEach((input, index) => {
    const protocol = resolvePrekProtocol(input.skillId);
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

export interface RecordPrekObservationsInput {
  tenantId: string;
  learnerId: string;
  observer: PrekObserver;
  source: PrekObservationSource;
  observations: readonly ResolvedPrekObservation[];
  now?: Date;
}

export interface RecordPrekObservationsResult {
  recorded: number;
  deduped: number;
  /** Every subject touched by this batch, with its derived status AFTER the write. */
  statuses: Record<string, PrekSubjectStatus>;
  /** True when the learner's curriculum alignment carried the derived PreK status. */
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

/** Is this learner's record a PreK record (enrolled PreK, or the PreK interim placement)? */
export function learnerIsPrek(learner: { gradeLevel?: string | null; curriculumAlignment?: unknown }): boolean {
  if (parseGrade(learner.gradeLevel ?? null) === PREK_GRADE) return true;
  const alignment = learner.curriculumAlignment as Record<string, unknown> | null | undefined;
  return alignment?.measured_band_extended === "PRE_K";
}

/** All of a learner's evidence rows, oldest first. */
export async function loadPrekObservations(db: any, learnerId: string): Promise<PrekObservationEvidenceRow[]> {
  const rows = (await db
    .select()
    .from(prekObservationEvidence)
    .where(eq(prekObservationEvidence.learnerId, learnerId))
    .orderBy(prekObservationEvidence.observedAt)) as PrekObservationEvidenceRow[];
  return rows;
}

/**
 * Record a validated batch in ONE transaction:
 *   1. replay check — a key already recorded for this tenant must name the
 *      same learner, skill and level (else `PrekIdempotencyConflictError`);
 *   2. insert the new rows (`ON CONFLICT DO NOTHING` on the unique key);
 *   3. re-derive the learner's PreK statuses from ALL their rows and, for a
 *      PreK learner, publish them on `learners.curriculum_alignment` under
 *      the additive `prek_observation_*` keys.
 */
export async function recordPrekObservations(
  db: any,
  input: RecordPrekObservationsInput,
): Promise<RecordPrekObservationsResult> {
  const now = input.now ?? new Date();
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
      if (prior.learnerId !== input.learnerId || prior.skillId !== o.protocol.skillId || prior.level !== o.level) {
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
            subDomain: o.protocol.subDomain,
            level: o.level,
            cue: o.cue,
            observerRole: input.observer.role,
            observerUserId: input.observer.role === "system_probe" ? null : input.observer.userId,
            source: input.source,
            sessionRef: o.sessionRef,
            activityRef: o.activityRef,
            note: o.note,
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

    const all = await loadPrekObservations(tx, input.learnerId);
    const summary = summarizePrekObservations(all);
    const touched = new Set(input.observations.map((o) => o.protocol.subject));
    const statuses: Record<string, PrekSubjectStatus> = {};
    for (const subject of [...touched].sort()) statuses[subject] = summary.statuses[subject] ?? "not_measured";

    let alignmentUpdated = false;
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

    return { recorded, deduped: input.observations.length - recorded, statuses, alignmentUpdated };
  });
}
