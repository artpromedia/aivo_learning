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
 *       only `proposed`. source = 'standard'. GRADE-CORRECT (BX06 coverage
 *       fix): a code naming its own grade ("3.NBT.A.1") matches only that
 *       grade's skills; a grade-less fragment ("NBT.A.1") matches only at a
 *       known class grade, and is ignored next to its prefixed form. A
 *       fragment's `valid` verdict is bound to the class grade it was checked
 *       at (at another grade it only proposes); a unit-level code the parser
 *       could not place on one objective only ever proposes.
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
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, asc, eq, inArray, isNull, ne, notInArray, or } from "drizzle-orm";
import {
  classrooms,
  curriculumObjectiveStandards,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  learners,
  tenants,
  weeklyPlans,
} from "@aivo/db";
import { SEED_GRAPHS, SERVING_GRAPHS, findByFrameworkCode, type Skill, type SkillGraph } from "@aivo/skill-graphs";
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

/** One standard code of an objective, as the mapping ladder reads it. */
export interface StandardForMapping {
  code: string;
  framework?: string | null;
  /** `validated` = the curriculum-svc catalogue confirmed the code. */
  validated: boolean;
  /**
   * For a grade-less fragment ("NBT.A.1"): the class grade band its verdict
   * was checked at (validation evidence `resolvedAs` / `gradeBand`). A
   * fragment's verdict holds only at THAT grade — at any other class grade it
   * counts as unvalidated (at most `proposed`). Ignored for a code that names
   * its own grade.
   */
  validatedGrade?: string | null;
  /**
   * True for a unit-level code the parser could not place on one objective
   * (validation evidence `attribution: 'unit'`): it may only PROPOSE a skill,
   * and only for an objective none of whose own codes matched — it is never
   * the basis of a `confirmed` mapping.
   */
  unitLevel?: boolean;
}

export interface ObjectiveForMapping {
  id: string;
  text: string;
  standards: StandardForMapping[];
}

/**
 * The ladder's read of a stored curriculum_objective_standards row: the
 * grade a fragment's verdict is bound to and the unit-level marker both live
 * in validation_evidence.
 */
export function standardForMappingFromRow(row: {
  standardCode: unknown;
  framework?: unknown;
  validationStatus?: unknown;
  validationEvidence?: unknown;
}): StandardForMapping {
  const ev = (row.validationEvidence && typeof row.validationEvidence === "object" ? row.validationEvidence : {}) as Record<
    string,
    unknown
  >;
  const resolvedAs = typeof ev.resolvedAs === "string" ? ev.resolvedAs : null;
  const band = typeof ev.gradeBand === "string" ? graphGradeBand(ev.gradeBand) : null;
  const ownOfResolved = resolvedAs ? standardCodeGrades(resolvedAs) : null;
  const validatedGrade = resolvedAs ? band ?? (ownOfResolved?.length === 1 ? ownOfResolved[0]! : null) : null;
  return {
    code: String(row.standardCode ?? ""),
    framework: (row.framework as string | null | undefined) ?? null,
    validated: row.validationStatus === "valid",
    ...(validatedGrade ? { validatedGrade } : {}),
    ...(ev.attribution === "unit" ? { unitLevel: true } : {}),
  };
}

/**
 * Whether a stored `validated` verdict still counts at this class grade: a
 * code naming its own grade keeps it; a grade-less fragment only at the
 * exact grade band it was checked at (BX06 review: a teacher who changes the
 * version's grade after validating must not publish a confirmed mapping to a
 * skill of a grade that was never checked). A unit-level code never counts.
 */
export function effectiveValidated(std: StandardForMapping, band: string | null): boolean {
  if (!std.validated || std.unitLevel) return false;
  if (standardCodeGrades(std.code) !== null) return true;
  return Boolean(band && std.validatedGrade && graphGradeBand(std.validatedGrade) === band);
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
  // SERVING_GRAPHS, not SEED_GRAPHS: objective-mapping candidates must
  // come from reviewed, servable graphs only. Draft authoring waves
  // otherwise turn text fragments into proposed mappings onto unreviewed
  // skills (the BX06 regression after the K12-2 merge). Resolution of an
  // already-stored skill id (skillIndex/findGraphSkill above) still sees
  // every seed graph so persisted references keep their names.
  return SERVING_GRAPHS.filter((g) => {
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

// ---------------------------------------------------------------------------
// The grade a standard code names itself (BX06 coverage defect 1)
// ---------------------------------------------------------------------------

const GRADE_ORDER = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

function gradeToken(raw: string): string | null {
  const t = raw.trim().toUpperCase();
  if (t === "PK" || t === "PREK") return "PRE_K";
  if (t === "K") return "K";
  if (/^(?:[1-9]|1[0-2])$/.test(t)) return String(Number(t));
  return null;
}

function gradeRange(lo: string, hi: string): string[] | null {
  const a = GRADE_ORDER.indexOf(lo as (typeof GRADE_ORDER)[number]);
  const b = GRADE_ORDER.indexOf(hi as (typeof GRADE_ORDER)[number]);
  if (a < 0 || b < 0 || b < a) return null;
  return GRADE_ORDER.slice(a, b + 1) as unknown as string[];
}

const HS_GRADES = ["9", "10", "11", "12"];
const MS_GRADES = ["6", "7", "8"];
/** CSTA level → grade bands (1A K-2, 1B 3-5, 2 6-8, 3A 9-10, 3B 11-12). */
const CSTA_LEVELS: Record<string, string[]> = {
  "1A": ["K", "1", "2"],
  "1B": ["3", "4", "5"],
  "2": MS_GRADES,
  "3A": ["9", "10"],
  "3B": ["11", "12"],
};

function gradesOfBareCode(c: string): string[] | null {
  let m: RegExpExecArray | null;
  // CCSS K-8 math / grade-first ELA: "3.NBT.A.1", "K.CC.A.1", "1.RL.2".
  if ((m = /^(PK|K|[1-9]|1[0-2])\.[A-Za-z]{1,5}(?:\.|$)/i.exec(c))) {
    const g = gradeToken(m[1]!);
    return g ? [g] : null;
  }
  // CCSS high-school math: "HSA-SSE.A.1", "HSN.RN.A.1", "HSF-IF.C.7".
  if (/^HS[A-Z]?[-.][A-Z]/i.test(c) && !/^HS-[A-Z]{2,4}\d/i.test(c)) return HS_GRADES;
  // CCSS ELA strand-first: "RL.3.1", "W.4.2a", "RI.9-10.6", "L.K.1".
  if ((m = /^(?:RL|RI|RF|RH|RST|WHST|W|SL|L)\.(K|[1-9]|1[0-2])(?:-(\d{1,2}))?\./i.exec(c))) {
    const lo = gradeToken(m[1]!);
    if (!lo) return null;
    if (!m[2]) return [lo];
    const hi = gradeToken(m[2]);
    return hi ? gradeRange(lo, hi) : null;
  }
  // NGSS / NGSS engineering: "4-PS3-2", "3-5-ETS1-1", "K-2-ETS1-1", "MS-LS1-1", "HS-PS1-1".
  if (/^MS-[A-Z]{2,4}\d?-\d/i.test(c)) return MS_GRADES;
  if (/^HS-[A-Z]{2,4}\d?-\d/i.test(c)) return HS_GRADES;
  if ((m = /^(K|[1-9]|1[0-2])(?:-(\d{1,2}))?-[A-Z]{2,4}\d?-\d/i.exec(c))) {
    const lo = gradeToken(m[1]!);
    if (!lo) return null;
    if (!m[2]) return [lo];
    const hi = gradeToken(m[2]);
    return hi ? gradeRange(lo, hi) : null;
  }
  // CSTA: "1A-AP-08", "2-AP-13", "3B-NI-05".
  if ((m = /^(1A|1B|2|3A|3B)-[A-Z]{2,3}-\d/i.exec(c))) return CSTA_LEVELS[m[1]!.toUpperCase()] ?? null;
  // C3 social studies: "D2.His.1.3-5", "D1.1.K-2".
  if ((m = /^D\d\.(?:[A-Za-z]+\.)?\d+\.(K|\d{1,2})-(\d{1,2})$/i.exec(c))) {
    const lo = gradeToken(m[1]!);
    const hi = gradeToken(m[2]!);
    return lo && hi ? gradeRange(lo, hi) : null;
  }
  return null;
}

/**
 * The grade bands a standard code names ITSELF ("3.NBT.A.1" → ["3"],
 * "HSA-SSE.A.1" → 9-12, "3-5-ETS1-1" → 3..5), or null when the code carries
 * no grade of its own — a grade-less fragment ("NBT.A.1") or a framework
 * code with no grade token ("Standard 1"). A skill id typed as a code
 * ("ccss-math.4.NBT.B.4") is read through its id prefix.
 */
export function standardCodeGrades(code: string): string[] | null {
  const c = normalizeStandardCode(code);
  if (!c) return null;
  const direct = gradesOfBareCode(c);
  if (direct) return direct;
  const stripped = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.(.+)$/.exec(c);
  return stripped ? gradesOfBareCode(stripped[1]!) : null;
}

/** The code with its own grade token removed ("3.NBT.A.1" → "NBT.A.1"). */
function withoutGrade(code: string): string | null {
  const c = normalizeStandardCode(code);
  const m =
    /^(?:PK|K|[1-9]|1[0-2])\.(.+)$/i.exec(c) ||
    /^((?:RL|RI|RF|RH|RST|WHST|W|SL|L))\.(?:K|[1-9]|1[0-2])(?:-\d{1,2})?\.(.+)$/i.exec(c) ||
    /^(?:K|[1-9]|1[0-2]|MS|HS)(?:-\d{1,2})?-(.+)$/i.exec(c);
  if (!m) return null;
  return (m.length === 3 ? `${m[1]}.${m[2]}` : m[1]!).toLowerCase();
}

/**
 * True when `fragment` (a grade-less code) is the same standard as the
 * grade-prefixed `full` code: "NBT.A.1" ↔ "3.NBT.A.1", "RL.1" ↔ "RL.3.1",
 * "SSE.A.1" ↔ "HSA-SSE.A.1", "PS2-1" ↔ "3-PS2-1".
 */
export function isFragmentOf(fragment: string, full: string): boolean {
  const f = normalizeStandardCode(fragment).toLowerCase();
  const c = normalizeStandardCode(full).toLowerCase();
  if (!f || !c || f === c) return false;
  if (standardCodeGrades(fragment) !== null || standardCodeGrades(full) === null) return false;
  if (withoutGrade(full) === f) return true;
  return c.endsWith(`.${f}`) || c.endsWith(`-${f}`);
}

/**
 * Dedupe a list of standard codes (normalised, case-insensitive) and drop a
 * grade-less fragment whenever the same list also carries a grade-prefixed
 * form of it. First spelling wins; order is kept.
 */
export function dedupeStandardCodes(codes: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of codes) {
    const key = normalizeStandardCode(raw).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(raw);
  }
  return out.filter((c) => !out.some((other) => isFragmentOf(c, other)));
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
 * Deterministic: the graph skills a standard code names, GRADE-CORRECT.
 *
 *   - A code that carries its own grade ("3.NBT.A.1", "K.CC.A.1",
 *     "HSA-SSE.A.1", "3-5-ETS1-1") matches only skills of THAT grade (or
 *     range) — the code's grade wins over the class grade.
 *   - A code with no grade of its own ("NBT.A.1", "Standard 1") matches only
 *     when the class grade (`gradeBand`) is known, and only skills in that
 *     grade; with no class grade it never matches (a wrong-grade suggestion
 *     is worse than none).
 *
 * Within the allowed grades the strongest match wins and weaker passes run
 * only when it found nothing: exact framework code (findByFrameworkCode) →
 * exact id / standard code → id-suffix match (skillCodeMatchesSkill) → the
 * CCSS cluster-letter short form. Only the given (subject) graphs are read.
 */
export function skillsForStandardCode(
  code: string,
  graphs: readonly SkillGraph[],
  gradeBand: string | null,
): Array<{ graph: SkillGraph; skill: Skill }> {
  const normalized = normalizeStandardCode(code);
  if (!normalized) return [];
  const own = standardCodeGrades(normalized);
  const allowed = own ? new Set(own) : gradeBand ? new Set([gradeBand]) : null;
  if (!allowed) return [];
  const inGrade = (skill: Skill) => allowed.has(skill.gradeBand);
  const lower = normalized.toLowerCase();
  const hits: Array<{ graph: SkillGraph; skill: Skill }> = [];
  const seen = new Set<string>();
  const push = (graph: SkillGraph, skill: Skill) => {
    if (seen.has(skill.id) || !inGrade(skill)) return;
    seen.add(skill.id);
    hits.push({ graph, skill });
  };
  // 1. Exact framework code.
  for (const graph of graphs) {
    const frameworks = new Set(graph.skills.flatMap((s) => s.frameworkRefs.map((r) => r.framework)));
    for (const fw of frameworks) {
      for (const skill of findByFrameworkCode(graph, fw, normalized)) push(graph, skill);
    }
  }
  // 2. Exact id or standard code, case-insensitive.
  if (hits.length === 0) {
    for (const graph of graphs) {
      for (const skill of graph.skills) {
        if (
          skill.id.toLowerCase() === lower ||
          skill.frameworkRefs.some((r) => normalizeStandardCode(r.code).toLowerCase() === lower)
        ) {
          push(graph, skill);
        }
      }
    }
  }
  // 3. Near match: id suffix / display code.
  if (hits.length === 0) {
    for (const graph of graphs) {
      for (const skill of graph.skills) {
        if (!inGrade(skill)) continue;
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
  // 4. CCSS short form (cluster letter dropped).
  if (hits.length === 0) {
    // "4.NBT.4" is already the short form; "4.NBT.B.4" reduces to it.
    const short = clusterless(normalized) ?? lower;
    for (const graph of graphs) {
      for (const skill of graph.skills) {
        if (skill.frameworkRefs.some((r) => (clusterless(r.code) ?? "") === short)) push(graph, skill);
      }
    }
  }
  // A code spanning bands (HS, 3-5): the class grade's skills first.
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
  const token = internalSenderSecret("INTERNAL_AI_TOKEN");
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

/**
 * The codes the deterministic step matches for one objective: its stored
 * codes plus codes typed in its text (never catalogue-validated), deduped on
 * the normalised code (a validated duplicate wins), with every grade-less
 * fragment dropped when the objective also carries its grade-prefixed form
 * ("NBT.A.1" next to "3.NBT.A.1" is the same standard, never a second match).
 */
export function objectiveStandardsForMatching(objective: ObjectiveForMapping): StandardForMapping[] {
  const all: StandardForMapping[] = [
    ...objective.standards,
    // A code typed in the objective's own text is the objective's own code.
    ...standardCodesInText(objective.text).map((code) => ({ code, framework: null, validated: false })),
  ];
  // A duplicate merges: the validated copy's verdict (and the grade it was
  // checked at) wins, and the code is the objective's OWN unless every copy
  // is a unit-level one.
  const byKey = new Map<string, StandardForMapping>();
  for (const s of all) {
    const key = normalizeStandardCode(s.code).toLowerCase();
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { ...s });
      continue;
    }
    const base = s.validated && !prev.validated ? { ...s } : { ...prev };
    const unitLevel = Boolean(prev.unitLevel && s.unitLevel);
    if (unitLevel) base.unitLevel = true;
    else delete base.unitLevel;
    byKey.set(key, base);
  }
  const list = [...byKey.values()];
  return list.filter((s) => !list.some((o) => isFragmentOf(s.code, o.code)));
}

/** (a) deterministic standard-code step for one objective; null = no match. */
export function deterministicMapping(
  objective: ObjectiveForMapping,
  ctx: MappingContext,
): ObjectiveMapping | null {
  let graphs = graphsForSubject(ctx.subject);
  const band = graphGradeBand(ctx.grade);
  const subjectKnown = graphs.length > 0;
  if (!subjectKnown) graphs = [...SERVING_GRAPHS];
  const standards = objectiveStandardsForMatching(objective);
  const validatedRefs: SkillRef[] = [];
  const validatedCodes: string[] = [];
  const pendingRefs: SkillRef[] = [];
  const pendingCodes: string[] = [];
  const unitRefs: SkillRef[] = [];
  const unitCodes: string[] = [];
  for (const std of standards) {
    // Outside a known subject a code with no grade of its own names nothing
    // (it would be matched against every subject's graphs).
    if (!subjectKnown && standardCodeGrades(std.code) === null) continue;
    let hits = skillsForStandardCode(std.code, graphs, band);
    // Outside a known subject only an unambiguous match counts.
    if (!subjectKnown && new Set(hits.map((h) => h.graph.id)).size > 1) hits = [];
    if (hits.length === 0) continue;
    // A fragment validated at another class grade, or a unit-level code,
    // is never the basis of a confirmed mapping.
    const validated = effectiveValidated(std, band);
    const [bucket, codes] = validated
      ? [validatedRefs, validatedCodes]
      : std.unitLevel
        ? [unitRefs, unitCodes]
        : [pendingRefs, pendingCodes];
    codes.push(std.code);
    for (const h of hits) {
      if (!bucket.some((r) => r.skillId === h.skill.id)) bucket.push(refOf(h));
    }
  }
  // Unit-level codes (not placed on this objective by the parser) only
  // propose, and only when none of the objective's own codes matched.
  if (pendingRefs.length === 0 && unitRefs.length > 0) {
    pendingRefs.push(...unitRefs);
    pendingCodes.push(...unitCodes);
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
        .map((s: any) => standardForMappingFromRow(s)),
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
    if (row) return { ...base, ...planMappingFromSyllabusRow(row, linkedStandards) };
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

/**
 * The mapping fields a plan objective linked to a syllabus objective carries:
 * a verbatim copy of that row's CURRENT mapping (validated codes only).
 */
export function planMappingFromSyllabusRow(
  row: any,
  standards: ReadonlyArray<any>,
): Pick<MappedPlanObjective, "skillRefs" | "standardCodes" | "mappingSource" | "mappingStatus" | "mappingConfidence"> {
  return {
    skillRefs: readSkillRefs(row.skillRefs),
    standardCodes: standards
      .filter((s: any) => s.objectiveId === row.id && s.validationStatus === "valid")
      .map((s: any) => String(s.standardCode)),
    mappingSource: (MAPPING_SOURCES as readonly string[]).includes(row.mappingSource)
      ? (row.mappingSource as MappingSource)
      : null,
    mappingStatus: (MAPPING_STATUSES as readonly string[]).includes(row.mappingStatus)
      ? (row.mappingStatus as MappingStatus)
      : "unmapped",
    mappingConfidence: row.mappingConfidence ?? null,
  };
}

/** Weekly-plan states that are finished history (never rewritten). */
const TERMINAL_PLAN_STATES = ["SUPERSEDED", "WITHDRAWN"] as const;

/**
 * BX06: a teacher's mapping decision on a syllabus objective reaches every
 * live weekly plan that cites it. Plans copy the linked row's mapping at
 * create/update time, and learning-svc steers from a plan's own copy when it
 * is steering — so without this a confirmed copy would keep teaching the old
 * skill after the teacher replaced it or said "no match".
 *
 * Runs INSIDE the caller's transaction, after the objective rows are written:
 * the plans are row-locked, each changed plan gets its objectives rewritten,
 * its revision bumped (a concurrent plan correction holding the old revision
 * then 409s instead of writing the stale copy back) and an audit-trail entry
 * on status_events. Terminal (superseded / withdrawn) plans stay as history.
 */
export async function syncLinkedWeeklyPlanMappings(
  tx: any,
  input: { versionId: string; objectiveIds: ReadonlyArray<string>; actorId: string; now?: Date },
): Promise<{ plansUpdated: string[] }> {
  if (input.objectiveIds.length === 0) return { plansUpdated: [] };
  const plans = await tx
    .select()
    .from(weeklyPlans)
    .where(
      and(
        eq(weeklyPlans.curriculumVersionId, input.versionId),
        notInArray(weeklyPlans.state, [...TERMINAL_PLAN_STATES]),
      ),
    )
    .for("update");
  const decided = new Set(input.objectiveIds);
  const affected = plans.filter(
    (p: any) =>
      Array.isArray(p.objectives) &&
      p.objectives.some((o: any) => typeof o?.syllabusObjectiveId === "string" && decided.has(o.syllabusObjectiveId)),
  );
  if (affected.length === 0) return { plansUpdated: [] };
  const ids = [...decided];
  const rows = await tx.select().from(curriculumUnitObjectives).where(inArray(curriculumUnitObjectives.id, ids));
  const standards = await tx
    .select()
    .from(curriculumObjectiveStandards)
    .where(inArray(curriculumObjectiveStandards.objectiveId, ids));
  const byId = new Map<string, any>(rows.map((r: any) => [String(r.id), r]));
  const now = input.now ?? new Date();
  const updated: string[] = [];
  for (const plan of affected) {
    let changed = false;
    const next = (plan.objectives as any[]).map((o: any) => {
      const row = typeof o?.syllabusObjectiveId === "string" && decided.has(o.syllabusObjectiveId)
        ? byId.get(o.syllabusObjectiveId)
        : null;
      if (!row) return o;
      const fresh = { ...o, ...planMappingFromSyllabusRow(row, standards) };
      if (JSON.stringify(fresh) !== JSON.stringify(o)) changed = true;
      return fresh;
    });
    if (!changed) continue;
    const events = Array.isArray(plan.statusEvents) ? plan.statusEvents : [];
    await tx
      .update(weeklyPlans)
      .set({
        objectives: next,
        revision: Number(plan.revision) + 1,
        updatedAt: now,
        statusEvents: [
          ...events,
          {
            at: now.toISOString(),
            from: plan.state,
            to: plan.state,
            actorId: input.actorId,
            reason: "syllabus_mapping_decided",
            fields: ["objectives"],
          },
        ],
      })
      .where(and(eq(weeklyPlans.id, plan.id), eq(weeklyPlans.revision, Number(plan.revision))));
    updated.push(String(plan.id));
  }
  return { plansUpdated: updated };
}

/**
 * BX06: carry teacher mapping decisions across a wholesale draft re-save
 * (PUT …/units deletes and re-creates every objective with new ids).
 *
 * A decision follows its objective when the payload sends the stored
 * objective's id AND the text is unchanged, or — with no id — when exactly one
 * decided objective of the version has that (normalised) text. A decided
 * objective whose text the teacher rewrote is NOT carried (the old skill may
 * no longer fit); the save response reports it as dropped so the editor can
 * say so, and publish re-maps it like any new objective.
 */
export interface CarriedMapping {
  skillRefs: SkillRef[];
  mappingSource: MappingSource | null;
  mappingStatus: MappingStatus;
  mappingConfidence: number | null;
  mappedAt: Date | null;
  mappedBy: string | null;
}

function normText(t: unknown): string {
  return String(t ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function teacherDecisionCarrier(storedObjectives: ReadonlyArray<any>) {
  const knownIds = new Set(storedObjectives.map((o) => String(o.id)));
  const decided = storedObjectives.filter((o) => teacherDecided(o));
  const byId = new Map<string, any>(decided.map((o) => [String(o.id), o]));
  const byText = new Map<string, any[]>();
  for (const o of decided) {
    const k = normText(o.objectiveText);
    byText.set(k, [...(byText.get(k) ?? []), o]);
  }
  const used = new Set<string>();
  const toCarried = (o: any): CarriedMapping => ({
    skillRefs: readSkillRefs(o.skillRefs),
    mappingSource: (MAPPING_SOURCES as readonly string[]).includes(o.mappingSource) ? o.mappingSource : null,
    mappingStatus: (MAPPING_STATUSES as readonly string[]).includes(o.mappingStatus) ? o.mappingStatus : "unmapped",
    mappingConfidence: o.mappingConfidence ?? null,
    mappedAt: o.mappedAt ?? null,
    mappedBy: o.mappedBy ?? null,
  });
  return {
    /** The decision to copy onto a re-created objective, or null. */
    take(payloadId: unknown, text: string): CarriedMapping | null {
      const k = normText(text);
      if (typeof payloadId === "string" && byId.has(payloadId)) {
        const o = byId.get(payloadId);
        if (used.has(payloadId) || normText(o.objectiveText) !== k) return null;
        used.add(payloadId);
        return toCarried(o);
      }
      // A known, undecided objective keeps its own (automatic) state.
      if (typeof payloadId === "string" && knownIds.has(payloadId)) return null;
      const hits = (byText.get(k) ?? []).filter((o) => !used.has(String(o.id)));
      if (hits.length !== 1 || (byText.get(k) ?? []).length !== 1) return null;
      used.add(String(hits[0].id));
      return toCarried(hits[0]);
    },
    /** Decided objectives no re-created objective took over. */
    dropped(): string[] {
      return decided.map((o) => String(o.id)).filter((id) => !used.has(id));
    },
  };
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
