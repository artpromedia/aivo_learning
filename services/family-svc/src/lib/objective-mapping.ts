/**
 * BX06 — objective → skill-graph mapping: the step that lets a teacher's
 * syllabus / weekly plan actually CHOOSE the skill a child's lesson teaches.
 *
 * Every teacher objective lands in exactly one of three states (contract A/B):
 *
 *   confirmed  — always steers the lesson.
 *   proposed   — steers only when the tenant policy key
 *                tenants.settings.teacherObjectiveProposedMappingsSteer === true.
 *   unmapped   — never steers; the objective is on the teacher's review list.
 *
 * The ladder, in order:
 *   (a) deterministic standard-code match against the tutors' skill graphs
 *       (@aivo/skill-graphs findByFrameworkCode, then @aivo/pedagogy
 *       skillCodeMatchesSkill for display-shaped codes). A match on a code the
 *       curriculum-svc catalogue VALIDATED is `confirmed`; a match on an
 *       unvalidated code (pending, or a code typed into a weekly plan) is
 *       only `proposed`. source = 'standard'.
 *   (b) otherwise ai-svc POST /api/ai/curriculum/map-objectives (self-hosted
 *       aivo-educore only, hosted_allowed=False on the ai-svc side) with a
 *       BOUNDED candidate list = that subject + grade's graph skills. Every
 *       returned skill id is re-validated here against the candidate list it
 *       was offered (anything else is dropped). source = 'model',
 *       status = 'proposed', confidence kept.
 *   (c) self_hosted_unavailable, any other failure, or no usable proposal →
 *       `unmapped` with a review reason. Nothing is ever invented.
 *
 * A teacher's own decision (mapped_by set, or source 'teacher') is never
 * overwritten by a later automatic pass.
 */
import { and, asc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import {
  classrooms,
  curriculumObjectiveStandards,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  learners,
  tenants,
} from "@aivo/db";
import { SEED_GRAPHS, findByFrameworkCode, type Skill, type SkillGraph } from "@aivo/skill-graphs";
import { skillCodeMatchesSkill } from "@aivo/pedagogy";
import { canonicalSubjectKey, normalizeGradeBand, umbrellaSubjectKeys } from "@aivo/scoring";

export type MappingSource = "standard" | "model" | "teacher";
export type MappingStatus = "proposed" | "confirmed" | "unmapped";
export const MAPPING_SOURCES: readonly MappingSource[] = ["standard", "model", "teacher"];
export const MAPPING_STATUSES: readonly MappingStatus[] = ["proposed", "confirmed", "unmapped"];

/** Stored shape of one mapped skill (curriculum_unit_objectives.skill_refs). */
export interface SkillRef {
  graph: string;
  skillId: string;
}

/** Why an objective is (still) on the teacher's review list. */
export type MappingReviewReason =
  | "standard_not_validated"
  | "model_proposal"
  | "self_hosted_unavailable"
  | "model_unavailable"
  | "no_proposal"
  | "low_confidence"
  | "no_candidates"
  | "teacher_no_match";

export interface ObjectiveForMapping {
  id: string;
  text: string;
  /** `validated` = the curriculum-svc catalogue confirmed the code. */
  standards: Array<{ code: string; framework?: string | null; validated: boolean }>;
}

export interface MappingContext {
  tenantId: string | null;
  subject: string;
  grade: string | null;
}

export interface ObjectiveMapping {
  objectiveId: string;
  skillRefs: SkillRef[];
  mappingSource: MappingSource | null;
  mappingStatus: MappingStatus;
  mappingConfidence: number | null;
  /** Standard codes the deterministic step matched (for provenance). */
  matchedStandardCodes: string[];
  reviewReason: MappingReviewReason | null;
}

export type ModelMappingState =
  | "not_needed"
  | "ok"
  | "self_hosted_unavailable"
  | "unavailable"
  | "no_candidates";

export interface MapObjectivesOutcome {
  mappings: ObjectiveMapping[];
  model: { state: ModelMappingState; error?: unknown };
}

/** At most this many skill refs are stored per objective. */
export const MAX_SKILL_REFS = 3;
/** Bounded candidate list offered to the model per objective (ai-svc caps at 50). */
export const MAX_MODEL_CANDIDATES = 50;
/** Objectives per map-objectives call. */
export const MAX_OBJECTIVES_PER_MODEL_CALL = 40;
/** A model proposal below this confidence is not a proposal. */
export const MIN_MODEL_PROPOSAL_CONFIDENCE = 0.3;
const MODEL_TIMEOUT_MS = 15_000;

// ---------------------------------------------------------------------------
// Graph lookups
// ---------------------------------------------------------------------------

let _skillIndex: Map<string, { graph: SkillGraph; skill: Skill }> | null = null;

function skillIndex(): Map<string, { graph: SkillGraph; skill: Skill }> {
  if (_skillIndex) return _skillIndex;
  const m = new Map<string, { graph: SkillGraph; skill: Skill }>();
  for (const graph of SEED_GRAPHS) {
    for (const skill of graph.skills) {
      // First registration wins (graphs are additive; ids are unique per id).
      if (!m.has(skill.id)) m.set(skill.id, { graph, skill });
    }
  }
  _skillIndex = m;
  return m;
}

/** The real graph skill for an id, or null (exact id only). */
export function findGraphSkill(skillId: string): { graph: SkillGraph; skill: Skill } | null {
  if (typeof skillId !== "string" || !skillId.trim()) return null;
  return skillIndex().get(skillId.trim()) ?? null;
}

/** Seed graphs a subject spans (same expansion learning-svc's sequencer uses). */
export function graphsForSubject(subject: string | null | undefined): SkillGraph[] {
  const keys = umbrellaSubjectKeys(subject ?? null);
  if (keys.length === 0) return [];
  return SEED_GRAPHS.filter((g) => {
    const key = canonicalSubjectKey(g.subject);
    return key !== null && keys.includes(key);
  });
}

/** Stored-or-wire grade label → graph GradeBand ("Grade 4" → "4", "K"). */
export function graphGradeBand(grade: string | null | undefined): string | null {
  if (grade == null) return null;
  const raw = String(grade).trim();
  if (!raw) return null;
  if (/^(pre[\s_-]?k|pk|preschool)$/i.test(raw)) return "PRE_K";
  return normalizeGradeBand(raw);
}

/**
 * Normalize a standard code for matching: drop framework prefixes
 * ("CCSS.MATH.CONTENT.4.NBT.B.4" / "CCSS-Math 4.NBT.B.4" → "4.NBT.B.4")
 * and trailing descriptions ("4.NBT.B.4 — Add …").
 */
export function normalizeStandardCode(code: string): string {
  let c = String(code ?? "").split(/\s[—–-]\s/)[0]!.trim();
  c = c.replace(/^CCSS[.\-\s]?(?:MATH|ELA[-‐]?LITERACY|ELA)[.\-\s]?(?:CONTENT[.\s])?/i, "");
  c = c.replace(/^CCSS[.\-\s]+/i, "");
  return c.replace(/\s+/g, "");
}

/** CCSS short form drops the cluster letter: "4.NBT.4" ≡ "4.NBT.B.4". */
function clusterless(code: string): string | null {
  const m = /^([A-Za-z0-9]+)\.([A-Za-z]+)\.[A-Za-z]\.(\d+[a-z]?)$/.exec(code);
  return m ? `${m[1]}.${m[2]}.${m[3]}`.toLowerCase() : null;
}

/** Standard-code-shaped tokens inside free text (weekly plan objectives). */
const TEXT_CODE_RE =
  /\b(?:CCSS[.\-\s]?(?:MATH|ELA[-‐]?LITERACY)[.\-\s]?(?:CONTENT[.])?)?((?:K|[1-9]|1[0-2])\.[A-Z]{1,4}\.(?:[A-Z]\.)?\d{1,2}[a-z]?|(?:RL|RI|RF|W|SL|L)\.(?:K|[1-9]|1[0-2])\.\d{1,2}[a-z]?|(?:K|[1-9]|HS|MS)-[A-Z]{2,4}\d?-\d{1,2})\b/g;

export function standardCodesInText(text: string): string[] {
  const out = new Set<string>();
  for (const m of String(text ?? "").matchAll(TEXT_CODE_RE)) {
    if (m[1]) out.add(m[1]);
  }
  return [...out].slice(0, 10);
}

/**
 * Deterministic: the graph skills a standard code names. Exact framework
 * code first (findByFrameworkCode), then skillCodeMatchesSkill (id / id
 * suffix / standard code), then the CCSS cluster-letter equivalence.
 */
export function skillsForStandardCode(
  code: string,
  graphs: readonly SkillGraph[],
  gradeBand: string | null,
): Array<{ graph: SkillGraph; skill: Skill }> {
  const normalized = normalizeStandardCode(code);
  if (!normalized) return [];
  const hits: Array<{ graph: SkillGraph; skill: Skill }> = [];
  const seen = new Set<string>();
  const push = (graph: SkillGraph, skill: Skill) => {
    if (seen.has(skill.id)) return;
    seen.add(skill.id);
    hits.push({ graph, skill });
  };
  for (const graph of graphs) {
    const frameworks = new Set(graph.skills.flatMap((s) => s.frameworkRefs.map((r) => r.framework)));
    for (const fw of frameworks) {
      for (const skill of findByFrameworkCode(graph, fw, normalized)) push(graph, skill);
    }
  }
  // Below: tolerant matches (id suffix, display codes, CCSS short form). A
  // code fragment can name the same cluster in several grades ("NBT.A.1"),
  // so a tolerant hit only counts at the objective's own grade when known.
  const atGrade = (skill: Skill) => !gradeBand || skill.gradeBand === gradeBand;
  if (hits.length === 0) {
    for (const graph of graphs) {
      for (const skill of graph.skills) {
        if (!atGrade(skill)) continue;
        const refs = skill.frameworkRefs.length > 0 ? skill.frameworkRefs : [{ code: "" }];
        const match = refs.some((r) =>
          skillCodeMatchesSkill(normalized, {
            id: skill.id,
            title: skill.title,
            gradeBand: skill.gradeBand,
            standardCode: r.code || null,
          }),
        );
        if (match) push(graph, skill);
      }
    }
  }
  if (hits.length === 0) {
    const short = clusterless(normalized) ?? normalized.toLowerCase();
    for (const graph of graphs) {
      for (const skill of graph.skills) {
        if (!atGrade(skill)) continue;
        if (skill.frameworkRefs.some((r) => (clusterless(r.code) ?? "") === short)) push(graph, skill);
      }
    }
  }
  // Same-grade skills first when a code spans bands.
  if (gradeBand) hits.sort((a, b) => Number(b.skill.gradeBand === gradeBand) - Number(a.skill.gradeBand === gradeBand));
  return hits;
}

/** Bounded candidate list for the model: the subject + grade's graph skills. */
export function candidateSkills(
  subject: string,
  grade: string | null,
  limit: number = MAX_MODEL_CANDIDATES,
): Array<{ skill_id: string; title: string; standard_code?: string; grade?: string }> {
  const graphs = graphsForSubject(subject);
  const band = graphGradeBand(grade);
  const all = graphs.flatMap((g) => g.skills);
  let pool = band ? all.filter((s) => s.gradeBand === band) : all;
  if (band && pool.length === 0) {
    // No graph node at exactly this band — the neighbouring bands, never
    // the whole catalogue.
    const order = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
    const i = order.indexOf(band);
    const near = new Set([order[i - 1], order[i + 1]].filter(Boolean));
    pool = all.filter((s) => near.has(s.gradeBand));
  }
  const seen = new Set<string>();
  const out: Array<{ skill_id: string; title: string; standard_code?: string; grade?: string }> = [];
  for (const s of pool) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const code = s.frameworkRefs[0]?.code;
    out.push({
      skill_id: s.id,
      title: s.title,
      ...(code ? { standard_code: code } : {}),
      grade: s.gradeBand,
    });
    if (out.length >= limit) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// ai-svc map-objectives (contract D)
// ---------------------------------------------------------------------------

type FetchLike = typeof fetch;

interface ModelProposalWire {
  objective_id: string;
  proposals: Array<{ skill_id: string; confidence: number }>;
}

async function callMapObjectives(
  input: {
    tenantId: string | null;
    subject: string;
    grade: string | null;
    objectives: ObjectiveForMapping[];
    candidates: Record<string, ReturnType<typeof candidateSkills>>;
  },
  fetchImpl: FetchLike,
): Promise<
  | { state: "ok"; mappings: Map<string, Array<{ skillId: string; confidence: number }>> }
  | { state: "self_hosted_unavailable"; error: unknown }
  | { state: "unavailable"; error: unknown }
> {
  // ai-svc charges the self-hosted call to a verified tenant and refuses a
  // request without one — no tenant, no model step (honestly unmapped).
  if (!input.tenantId) {
    return { state: "unavailable", error: { code: "tenant_required" } };
  }
  // Read at call time so deployments (and tests) can point it elsewhere.
  const base = process.env.AI_SVC_URL || "http://localhost:3004";
  const token = process.env.INTERNAL_AI_TOKEN || "dev-tutor-svc-internal";
  let res: Response;
  try {
    res = await fetchImpl(`${base}/api/ai/curriculum/map-objectives`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-auth": token },
      body: JSON.stringify({
        tenant_id: input.tenantId,
        objectives: input.objectives.map((o) => ({
          id: o.id,
          text: o.text.slice(0, 1000),
          standard_codes: o.standards.map((s) => s.code).slice(0, 10),
          subject: input.subject,
          grade: input.grade,
        })),
        candidates: input.candidates,
      }),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
  } catch (err) {
    return { state: "unavailable", error: { code: "network_error", message: (err as Error)?.message } };
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (res.status === 503 && body?.status === "self_hosted_unavailable") {
    return { state: "self_hosted_unavailable", error: body?.error ?? { code: "self_hosted_unavailable" } };
  }
  if (!res.ok || body?.status !== "ok" || !Array.isArray(body?.mappings)) {
    return { state: "unavailable", error: { code: "bad_response", httpStatus: res.status } };
  }
  const out = new Map<string, Array<{ skillId: string; confidence: number }>>();
  for (const m of body.mappings as ModelProposalWire[]) {
    if (!m || typeof m.objective_id !== "string") continue;
    const offered = new Set((input.candidates[m.objective_id] ?? []).map((c) => c.skill_id));
    if (offered.size === 0) continue; // an objective we never asked about
    const proposals: Array<{ skillId: string; confidence: number }> = [];
    for (const p of Array.isArray(m.proposals) ? m.proposals : []) {
      if (!p || typeof p.skill_id !== "string" || !offered.has(p.skill_id)) continue; // drop anything off-list
      const c = Number(p.confidence);
      if (!Number.isFinite(c)) continue;
      if (proposals.some((x) => x.skillId === p.skill_id)) continue;
      proposals.push({ skillId: p.skill_id, confidence: Math.min(1, Math.max(0, c)) });
      if (proposals.length >= MAX_SKILL_REFS) break;
    }
    proposals.sort((a, b) => b.confidence - a.confidence);
    out.set(m.objective_id, proposals);
  }
  return { state: "ok", mappings: out };
}

// ---------------------------------------------------------------------------
// The ladder
// ---------------------------------------------------------------------------

function refOf(hit: { graph: SkillGraph; skill: Skill }): SkillRef {
  return { graph: hit.graph.id, skillId: hit.skill.id };
}

/** (a) deterministic standard-code step for one objective; null = no match. */
export function deterministicMapping(
  objective: ObjectiveForMapping,
  ctx: MappingContext,
): ObjectiveMapping | null {
  let graphs = graphsForSubject(ctx.subject);
  const band = graphGradeBand(ctx.grade);
  const subjectKnown = graphs.length > 0;
  if (!subjectKnown) graphs = [...SEED_GRAPHS];
  const standards = [
    ...objective.standards,
    // Codes typed inside the objective text are never catalogue-validated.
    ...standardCodesInText(objective.text)
      .filter((c) => !objective.standards.some((s) => normalizeStandardCode(s.code) === c))
      .map((code) => ({ code, framework: null, validated: false })),
  ];
  const validatedRefs: SkillRef[] = [];
  const validatedCodes: string[] = [];
  const pendingRefs: SkillRef[] = [];
  const pendingCodes: string[] = [];
  for (const std of standards) {
    let hits = skillsForStandardCode(std.code, graphs, band);
    // Outside a known subject only an unambiguous match counts.
    if (!subjectKnown && new Set(hits.map((h) => h.graph.id)).size > 1) hits = [];
    if (hits.length === 0) continue;
    const bucket = std.validated ? validatedRefs : pendingRefs;
    (std.validated ? validatedCodes : pendingCodes).push(std.code);
    for (const h of hits) {
      if (!bucket.some((r) => r.skillId === h.skill.id)) bucket.push(refOf(h));
    }
  }
  if (validatedRefs.length > 0) {
    return {
      objectiveId: objective.id,
      skillRefs: validatedRefs.slice(0, MAX_SKILL_REFS),
      mappingSource: "standard",
      mappingStatus: "confirmed",
      mappingConfidence: null,
      matchedStandardCodes: validatedCodes,
      reviewReason: null,
    };
  }
  if (pendingRefs.length > 0) {
    return {
      objectiveId: objective.id,
      skillRefs: pendingRefs.slice(0, MAX_SKILL_REFS),
      mappingSource: "standard",
      mappingStatus: "proposed",
      mappingConfidence: null,
      matchedStandardCodes: pendingCodes,
      reviewReason: "standard_not_validated",
    };
  }
  return null;
}

function unmapped(objectiveId: string, reason: MappingReviewReason): ObjectiveMapping {
  return {
    objectiveId,
    skillRefs: [],
    mappingSource: null,
    mappingStatus: "unmapped",
    mappingConfidence: null,
    matchedStandardCodes: [],
    reviewReason: reason,
  };
}

/** Run the full ladder for a batch of objectives sharing one subject/grade. */
export async function mapObjectives(
  objectives: readonly ObjectiveForMapping[],
  ctx: MappingContext,
  opts: { fetchImpl?: FetchLike } = {},
): Promise<MapObjectivesOutcome> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const results = new Map<string, ObjectiveMapping>();
  const needModel: ObjectiveForMapping[] = [];
  for (const o of objectives) {
    const det = deterministicMapping(o, ctx);
    if (det) results.set(o.id, det);
    else needModel.push(o);
  }
  let modelState: ModelMappingState = "not_needed";
  let modelError: unknown;
  if (needModel.length > 0) {
    const candidates = candidateSkills(ctx.subject, ctx.grade);
    if (candidates.length === 0) {
      modelState = "no_candidates";
      for (const o of needModel) results.set(o.id, unmapped(o.id, "no_candidates"));
    } else {
      modelState = "ok";
      for (let i = 0; i < needModel.length; i += MAX_OBJECTIVES_PER_MODEL_CALL) {
        const chunk = needModel.slice(i, i + MAX_OBJECTIVES_PER_MODEL_CALL);
        const offered = Object.fromEntries(chunk.map((o) => [o.id, candidates]));
        const answer: Awaited<ReturnType<typeof callMapObjectives>> | null =
          modelState === "ok"
            ? await callMapObjectives(
                { tenantId: ctx.tenantId, subject: ctx.subject, grade: ctx.grade, objectives: chunk, candidates: offered },
                fetchImpl,
              )
            : null;
        if (!answer || answer.state !== "ok") {
          // One failed call fails the rest of this pass closed — never a
          // partial "some objectives got a hosted answer" mix.
          if (answer) {
            modelState = answer.state;
            modelError = answer.error;
          }
          const reason: MappingReviewReason =
            modelState === "self_hosted_unavailable" ? "self_hosted_unavailable" : "model_unavailable";
          for (const o of chunk) results.set(o.id, unmapped(o.id, reason));
          continue;
        }
        for (const o of chunk) {
          const proposals = answer.mappings.get(o.id) ?? [];
          const top = proposals[0];
          if (!top) {
            results.set(o.id, unmapped(o.id, "no_proposal"));
            continue;
          }
          if (top.confidence < MIN_MODEL_PROPOSAL_CONFIDENCE) {
            results.set(o.id, unmapped(o.id, "low_confidence"));
            continue;
          }
          const hit = findGraphSkill(top.skillId);
          if (!hit) {
            results.set(o.id, unmapped(o.id, "no_proposal"));
            continue;
          }
          // Only the top proposal is stored as the mapping: every stored ref
          // steers, so alternates would widen the lesson focus silently.
          results.set(o.id, {
            objectiveId: o.id,
            skillRefs: [refOf(hit)],
            mappingSource: "model",
            mappingStatus: "proposed",
            mappingConfidence: Math.round(top.confidence * 1000) / 1000,
            matchedStandardCodes: [],
            reviewReason: "model_proposal",
          });
        }
      }
    }
  }
  return {
    mappings: objectives.map((o) => results.get(o.id) ?? unmapped(o.id, "no_proposal")),
    model: { state: modelState, ...(modelError !== undefined ? { error: modelError } : {}) },
  };
}

// ---------------------------------------------------------------------------
// Steering policy (contract B) + stored-shape helpers
// ---------------------------------------------------------------------------

/** tenants.settings.teacherObjectiveProposedMappingsSteer === true (default false). */
export async function proposedMappingsSteer(db: any, tenantId: string | null | undefined): Promise<boolean> {
  if (!tenantId || !/^[0-9a-f-]{36}$/i.test(String(tenantId))) return false;
  try {
    const [row] = await db
      .select({ settings: tenants.settings })
      .from(tenants)
      .where(eq(tenants.id, String(tenantId)))
      .limit(1);
    return (row?.settings as Record<string, unknown> | null)?.teacherObjectiveProposedMappingsSteer === true;
  } catch {
    return false; // fail closed: proposals do not steer
  }
}

export function mappingSteers(status: string | null | undefined, proposedSteer: boolean): boolean {
  if (status === "confirmed") return true;
  if (status === "proposed") return proposedSteer;
  return false;
}

/** Tolerant read of stored skill_refs ({graph, skillId} objects or bare strings). */
export function readSkillRefs(raw: unknown): SkillRef[] {
  if (!Array.isArray(raw)) return [];
  const out: SkillRef[] = [];
  for (const r of raw) {
    if (typeof r === "string" && r.trim()) {
      const hit = findGraphSkill(r);
      out.push({ graph: hit?.graph.id ?? "", skillId: r.trim() });
    } else if (r && typeof r === "object" && typeof (r as any).skillId === "string" && (r as any).skillId.trim()) {
      out.push({ graph: String((r as any).graph ?? ""), skillId: String((r as any).skillId).trim() });
    }
  }
  return out;
}

/** True when a human already decided this objective's mapping. */
export function teacherDecided(row: { mappedBy?: unknown; mappingSource?: unknown }): boolean {
  return Boolean(row.mappedBy) || row.mappingSource === "teacher";
}

export interface MappingSummary {
  total: number;
  confirmed: number;
  proposed: number;
  unmapped: number;
  bySource: { standard: number; model: number; teacher: number; none: number };
  reviewObjectiveIds: string[];
}

export function needsReview(row: { mappingStatus?: unknown; mappingSource?: unknown }): boolean {
  if (row.mappingStatus === "confirmed") return false;
  // A teacher's explicit no-match is a decision, not an open question.
  if (row.mappingStatus === "unmapped" && row.mappingSource === "teacher") return false;
  return true;
}

export function summarizeMappings(
  rows: Array<{ id: string; mappingStatus: string; mappingSource: string | null }>,
): MappingSummary {
  const s: MappingSummary = {
    total: rows.length,
    confirmed: 0,
    proposed: 0,
    unmapped: 0,
    bySource: { standard: 0, model: 0, teacher: 0, none: 0 },
    reviewObjectiveIds: [],
  };
  for (const r of rows) {
    if (r.mappingStatus === "confirmed") s.confirmed++;
    else if (r.mappingStatus === "proposed") s.proposed++;
    else s.unmapped++;
    const src = r.mappingSource as keyof MappingSummary["bySource"] | null;
    if (src && src in s.bySource) s.bySource[src]++;
    else s.bySource.none++;
    if (needsReview(r)) s.reviewObjectiveIds.push(r.id);
  }
  return s;
}

// ---------------------------------------------------------------------------
// Persistence: curriculum versions (publish) and weekly plans
// ---------------------------------------------------------------------------

export interface VersionMappingOutcome {
  summary: MappingSummary;
  model: { state: ModelMappingState; error?: unknown };
  remapped: number;
}

/**
 * Map every not-yet-teacher-decided objective of a version and persist the
 * result. Called on publish (before the immutable publication commits).
 */
export async function mapCurriculumVersionObjectives(
  db: any,
  input: { versionId: string; tenantId: string | null; subject: string; grade: string | null },
  opts: { fetchImpl?: FetchLike; now?: Date } = {},
): Promise<VersionMappingOutcome> {
  const units = await db
    .select({ id: curriculumVersionUnits.id })
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, input.versionId));
  const unitIds = units.map((u: any) => u.id as string);
  const objectives = unitIds.length
    ? await db
        .select()
        .from(curriculumUnitObjectives)
        .where(inArray(curriculumUnitObjectives.unitId, unitIds))
        .orderBy(asc(curriculumUnitObjectives.orderIndex))
    : [];
  const objectiveIds = objectives.map((o: any) => o.id as string);
  const standards = objectiveIds.length
    ? await db
        .select()
        .from(curriculumObjectiveStandards)
        .where(inArray(curriculumObjectiveStandards.objectiveId, objectiveIds))
    : [];
  const toMap: ObjectiveForMapping[] = objectives
    .filter((o: any) => !teacherDecided(o))
    .map((o: any) => ({
      id: o.id,
      text: String(o.objectiveText ?? ""),
      standards: standards
        .filter((s: any) => s.objectiveId === o.id && s.validationStatus !== "invalid")
        .map((s: any) => ({ code: String(s.standardCode), framework: s.framework, validated: s.validationStatus === "valid" })),
    }));
  const outcome = await mapObjectives(toMap, input, opts);
  const now = opts.now ?? new Date();
  for (const m of outcome.mappings) {
    await db
      .update(curriculumUnitObjectives)
      .set({
        skillRefs: m.skillRefs,
        mappingSource: m.mappingSource,
        mappingStatus: m.mappingStatus,
        mappingConfidence: m.mappingConfidence,
        mappedAt: m.mappingStatus === "unmapped" ? null : now,
        mappedBy: null,
      })
      .where(
        and(
          eq(curriculumUnitObjectives.id, m.objectiveId),
          // A teacher decision that landed meanwhile wins.
          isNull(curriculumUnitObjectives.mappedBy),
          or(isNull(curriculumUnitObjectives.mappingSource), ne(curriculumUnitObjectives.mappingSource, "teacher")),
        ),
      );
  }
  const byId = new Map(outcome.mappings.map((m) => [m.objectiveId, m]));
  const rows = objectives.map((o: any) => {
    const m = byId.get(o.id);
    return {
      id: o.id as string,
      mappingStatus: (m?.mappingStatus ?? o.mappingStatus) as string,
      mappingSource: (m ? m.mappingSource : o.mappingSource) as string | null,
    };
  });
  return { summary: summarizeMappings(rows), model: outcome.model, remapped: outcome.mappings.length };
}

/** A weekly-plan objective as stored on weekly_plans.objectives (contract A). */
export interface MappedPlanObjective {
  orderIndex: number;
  text: string;
  sourceAnchor?: { line: number } | null;
  syllabusUnitId?: string;
  syllabusObjectiveId?: string;
  skillRefs: SkillRef[];
  standardCodes: string[];
  mappingSource: MappingSource | null;
  mappingStatus: MappingStatus;
  mappingConfidence: number | null;
}

/**
 * Map a weekly plan's objectives. An objective linked to a syllabus
 * objective inherits that objective's stored mapping verbatim (the teacher
 * already reviewed it there); the rest go through the ladder with codes
 * found in their own text (never catalogue-validated → at most `proposed`).
 */
export async function mapWeeklyPlanObjectives(
  db: any,
  input: {
    tenantId: string | null;
    subject: string;
    grade: string | null;
    objectives: ReadonlyArray<{
      orderIndex: number;
      text: string;
      sourceAnchor?: { line: number } | null;
      syllabusUnitId?: string;
      syllabusObjectiveId?: string;
    }>;
  },
  opts: { fetchImpl?: FetchLike } = {},
): Promise<{ objectives: MappedPlanObjective[]; model: { state: ModelMappingState; error?: unknown } }> {
  const linkedIds = input.objectives.map((o) => o.syllabusObjectiveId).filter((x): x is string => Boolean(x));
  const linkedRows = linkedIds.length
    ? await db.select().from(curriculumUnitObjectives).where(inArray(curriculumUnitObjectives.id, linkedIds))
    : [];
  const linkedStandards = linkedIds.length
    ? await db
        .select()
        .from(curriculumObjectiveStandards)
        .where(inArray(curriculumObjectiveStandards.objectiveId, linkedIds))
    : [];
  const linked = new Map<string, any>(linkedRows.map((r: any) => [r.id, r]));
  const toMap: ObjectiveForMapping[] = [];
  for (const o of input.objectives) {
    if (o.syllabusObjectiveId && linked.has(o.syllabusObjectiveId)) continue;
    toMap.push({ id: `wp-${o.orderIndex}`, text: o.text, standards: [] });
  }
  const outcome = await mapObjectives(toMap, { tenantId: input.tenantId, subject: input.subject, grade: input.grade }, opts);
  const byId = new Map(outcome.mappings.map((m) => [m.objectiveId, m]));
  const objectives: MappedPlanObjective[] = input.objectives.map((o) => {
    const base = {
      orderIndex: o.orderIndex,
      text: o.text,
      ...(o.sourceAnchor !== undefined ? { sourceAnchor: o.sourceAnchor } : {}),
      ...(o.syllabusUnitId ? { syllabusUnitId: o.syllabusUnitId } : {}),
      ...(o.syllabusObjectiveId ? { syllabusObjectiveId: o.syllabusObjectiveId } : {}),
    };
    const row = o.syllabusObjectiveId ? linked.get(o.syllabusObjectiveId) : null;
    if (row) {
      return {
        ...base,
        skillRefs: readSkillRefs(row.skillRefs),
        standardCodes: linkedStandards
          .filter((s: any) => s.objectiveId === row.id && s.validationStatus === "valid")
          .map((s: any) => String(s.standardCode)),
        mappingSource: (row.mappingSource ?? null) as MappingSource | null,
        mappingStatus: (MAPPING_STATUSES as readonly string[]).includes(row.mappingStatus)
          ? (row.mappingStatus as MappingStatus)
          : "unmapped",
        mappingConfidence: row.mappingConfidence ?? null,
      };
    }
    const m = byId.get(`wp-${o.orderIndex}`)!;
    return {
      ...base,
      skillRefs: m.skillRefs,
      standardCodes: standardCodesInText(o.text),
      mappingSource: m.mappingSource,
      mappingStatus: m.mappingStatus,
      mappingConfidence: m.mappingConfidence,
    };
  });
  return { objectives, model: outcome.model };
}

/** The enrolled grade of a weekly-plan scope (learner or classroom); null if unknown. */
export async function gradeForScope(db: any, scopeType: string, scopeId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(String(scopeId))) return null;
  try {
    if (scopeType === "LEARNER") {
      const [row] = await db
        .select({ gradeLevel: learners.gradeLevel })
        .from(learners)
        .where(eq(learners.id, scopeId))
        .limit(1);
      return row?.gradeLevel ?? null;
    }
    if (scopeType === "CLASSROOM") {
      const [row] = await db
        .select({ gradeLevel: classrooms.gradeLevel })
        .from(classrooms)
        .where(eq(classrooms.id, scopeId))
        .limit(1);
      return row?.gradeLevel ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Weekly-plan mapping that never throws: a failure stores every objective
 * honestly `unmapped` (never steering) instead of failing the plan write.
 */
export async function mapWeeklyPlanObjectivesSafe(
  db: any,
  input: Parameters<typeof mapWeeklyPlanObjectives>[1],
  opts: { fetchImpl?: FetchLike } = {},
): Promise<{ objectives: MappedPlanObjective[]; model: { state: ModelMappingState | "error"; error?: unknown } }> {
  try {
    return await mapWeeklyPlanObjectives(db, input, opts);
  } catch (err) {
    return {
      objectives: input.objectives.map((o) => ({
        orderIndex: o.orderIndex,
        text: o.text,
        ...(o.sourceAnchor !== undefined ? { sourceAnchor: o.sourceAnchor } : {}),
        ...(o.syllabusUnitId ? { syllabusUnitId: o.syllabusUnitId } : {}),
        ...(o.syllabusObjectiveId ? { syllabusObjectiveId: o.syllabusObjectiveId } : {}),
        skillRefs: [],
        standardCodes: standardCodesInText(o.text),
        mappingSource: null,
        mappingStatus: "unmapped" as const,
        mappingConfidence: null,
      })),
      model: { state: "error", error: { code: "mapping_failed", message: (err as Error)?.message } },
    };
  }
}
