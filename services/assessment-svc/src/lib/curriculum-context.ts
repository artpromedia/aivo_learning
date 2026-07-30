/**
 * GEN-ED Phase 7 (ASSESSMENT) — shared brain-svc curriculum-context resolver
 * client for the baseline assessment paths.
 *
 * The baseline previously sent ai-svc only the learners-row district context
 * (framework label + ZIP), never the ONE server-side resolver (schooling
 * mode × calendar state × source precedence) the lesson/tutor paths already
 * consume — so a published district/school/teacher curriculum could not
 * ground the baseline, and no attempt recorded WHICH curriculum (if any)
 * grounded it. This module resolves the context per assessed subject, maps
 * authoritative objectives onto additive ai-svc payload fields, and maps the
 * result onto the `assessment_attempts` provenance columns (migration 0182).
 *
 * Failure is non-fatal by contract: `fetchCurriculumContext` returns null and
 * the attempt still persists — with `curriculumGrounding: "unresolved"` so
 * missing grounding can never be read as district alignment.
 */

const DEFAULT_TIMEOUT_MS = 4_000;

/** Read at call time (not import time) so tests can point at a stub. */
function brainSvcUrl(): string {
  return process.env.BRAIN_SVC_URL || "http://localhost:3002";
}

const asStr = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

const asStrArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && !!s) : [];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const asUuid = (v: unknown): string | null =>
  typeof v === "string" && UUID_RE.test(v) ? v : null;

/**
 * Honesty label for what actually grounded an attempt (attempt metadata +
 * provenance). Derived from the resolver's `sourceStatus`/`curriculumSource`:
 * only a published curriculum-synced assignment may claim "published";
 * jurisdictional standards catalogues are "standards_only"; every other
 * resolved context (legacy uploads, parent-selected frameworks, grade
 * fallback) is "fallback"; a resolver that could not be reached at all is
 * "unresolved". Downward-honest by construction — never over-claims.
 */
export type CurriculumGrounding = "published" | "standards_only" | "fallback" | "unresolved";

/** Weakest-wins ordering for multi-subject attempts. */
const GROUNDING_RANK: Record<CurriculumGrounding, number> = {
  unresolved: 0,
  fallback: 1,
  standards_only: 2,
  published: 3,
};

/**
 * Subject keys the flat baseline assesses — mirrors ai-svc
 * `baseline_generator.SUBJECTS` (the source of truth for generated subjects).
 */
export const BASELINE_SUBJECT_KEYS = [
  "math",
  "ela",
  "science",
  "speech",
  "sel",
  "life_skills",
  "executive_function",
] as const;

export interface CurriculumObjectiveDetail {
  id: string;
  text: string | null;
  standardCodes: string[];
}

/**
 * Resolve the effective curriculum context for (learner, subject) from the
 * shared brain-svc resolver. Never throws — null on any failure (timeout,
 * non-2xx, network) so callers degrade instead of breaking the baseline.
 */
export async function fetchCurriculumContext(
  learnerId: string,
  subject: string,
  opts: { timeoutMs?: number } = {},
): Promise<Record<string, unknown> | null> {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const headers: Record<string, string> = {};
  if (token) headers["X-Service-Token"] = token;
  try {
    const res = await fetch(
      `${brainSvcUrl()}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?subject=${encodeURIComponent(subject)}`,
      { headers, signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Resolve one context per subject, in parallel. A per-subject failure lands
 * as null for that subject only; the call itself never rejects.
 */
export async function resolveCurriculumContextsBySubject(
  learnerId: string,
  subjects: readonly string[],
): Promise<Record<string, Record<string, unknown> | null>> {
  const out: Record<string, Record<string, unknown> | null> = {};
  await Promise.all(
    subjects.map(async (subject) => {
      out[subject] = await fetchCurriculumContext(learnerId, subject);
    }),
  );
  return out;
}

/**
 * An authoritative context is one the resolver actually resolved — not its
 * own grade-level last resort and not a resolver-unavailable degradation.
 * (Same predicate as the tutor/homework surfaces.)
 */
export function isAuthoritativeCurriculumContext(
  context: Record<string, unknown> | null,
): context is Record<string, unknown> {
  if (!context) return false;
  if (context.curriculumSource === "grade_level_fallback") return false;
  if (context.degradationReason === "resolver_unavailable") return false;
  return true;
}

/**
 * Objective details from the resolver, id-anchored. Entries without a real
 * id are dropped — they cannot ground per-item provenance. Nothing is ever
 * invented for fields the resolver omitted.
 */
export function curriculumObjectiveDetails(
  context: Record<string, unknown> | null,
): CurriculumObjectiveDetail[] {
  if (!context || !Array.isArray(context.objectiveDetails)) return [];
  return (context.objectiveDetails as unknown[])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .map((o) => ({
      id: asStr(o.id),
      text: asStr(o.text),
      standardCodes: asStrArray(o.standardCodes),
    }))
    .filter((o): o is CurriculumObjectiveDetail => o.id !== null);
}

function contextVersionId(context: Record<string, unknown>): string | null {
  const prov = (context.provenance as Record<string, unknown> | undefined) ?? {};
  return asStr(context.curriculumVersionId) ?? asStr(prov.curriculumVersionId);
}

/** Objective ids: provenance ids win; objectiveDetails ids are the fallback. */
function contextObjectiveIds(context: Record<string, unknown>): string[] {
  const prov = (context.provenance as Record<string, unknown> | undefined) ?? {};
  const provIds = asStrArray(prov.objectiveIds);
  if (provIds.length > 0) return provIds;
  return curriculumObjectiveDetails(context).map((o) => o.id);
}

export function deriveCurriculumGrounding(
  context: Record<string, unknown> | null,
): CurriculumGrounding {
  if (!context) return "unresolved";
  const status = asStr(context.sourceStatus);
  if (status === "published") return "published";
  if (status === "standards_catalogue") return "standards_only";
  const source = asStr(context.curriculumSource);
  // Older resolvers may omit sourceStatus; the jurisdictional catalogue is
  // still recognizably standards-only from the source alone.
  if (status === null && source === "jurisdictional_curriculum") return "standards_only";
  if (status !== null || source !== null) return "fallback";
  return "unresolved";
}

/**
 * Additive ai-svc payload fields for a SINGLE-subject generation (discovery
 * chapter). Empty unless the resolver returned an authoritative context WITH
 * objectives — a fallback context must not masquerade as curriculum input.
 * ai-svc's pydantic model ignores unknown fields until it is extended, so
 * this is harmless extra JSON in the interim.
 */
export function chapterCurriculumEnrichment(
  context: Record<string, unknown> | null,
): Record<string, unknown> {
  if (!isAuthoritativeCurriculumContext(context)) return {};
  const objectives = curriculumObjectiveDetails(context);
  if (objectives.length === 0) return {};
  return {
    curriculum_objectives: objectives,
    curriculum_version_id: contextVersionId(context),
    curriculum_source: asStr(context.curriculumSource),
  };
}

/**
 * Additive ai-svc payload fields for the MULTI-subject flat baseline. Merges
 * authoritative objectives across subjects (each entry tagged with its
 * subject); the singular version/source fields are set only when unambiguous
 * across the contributing contexts — never a guess.
 */
export function baselineCurriculumEnrichment(
  bySubject: Record<string, Record<string, unknown> | null>,
): Record<string, unknown> {
  const objectives: Array<Record<string, unknown>> = [];
  const sources = new Set<string>();
  const versions = new Set<string>();
  for (const [subject, context] of Object.entries(bySubject)) {
    if (!isAuthoritativeCurriculumContext(context)) continue;
    const details = curriculumObjectiveDetails(context);
    if (details.length === 0) continue;
    for (const o of details) objectives.push({ ...o, subject });
    const source = asStr(context.curriculumSource);
    if (source) sources.add(source);
    const version = contextVersionId(context);
    if (version) versions.add(version);
  }
  if (objectives.length === 0) return {};
  return {
    curriculum_objectives: objectives,
    curriculum_version_id: versions.size === 1 ? [...versions][0] : null,
    curriculum_source: sources.size === 1 ? [...sources][0] : null,
  };
}

export interface AttemptCurriculumColumns {
  curriculumSource: string | null;
  curriculumVersionId: string | null;
  curriculumObjectiveIds: string[];
  curriculumProvenance: Record<string, unknown>;
  /** Honesty label for attempt metadata (`metadata.curriculumGrounding`). */
  curriculumGrounding: CurriculumGrounding;
}

/** Per-subject provenance entry recorded inside `curriculumProvenance.bySubject`. */
function subjectProvenance(
  context: Record<string, unknown> | null,
  grounding: CurriculumGrounding,
): Record<string, unknown> {
  if (!context) {
    // Same degraded-provenance convention as the lesson/tutor surfaces: the
    // gap is recorded, never a silent blank.
    return {
      grounding,
      curriculumSource: "grade_level_fallback",
      degradationReason: "resolver_unavailable",
    };
  }
  const prov = (context.provenance as Record<string, unknown> | undefined) ?? {};
  const degradationReason = asStr(context.degradationReason);
  return {
    grounding,
    curriculumSource: asStr(context.curriculumSource),
    sourceStatus: asStr(context.sourceStatus),
    curriculumVersionId: contextVersionId(context),
    curriculumObjectiveIds: contextObjectiveIds(context),
    fallbackUsed: context.fallbackUsed === true,
    ...(degradationReason ? { degradationReason } : {}),
    provenance: prov,
  };
}

/**
 * Map per-subject resolved contexts onto the `assessment_attempts` curriculum
 * columns (migration 0182).
 *
 * - The per-subject map is ALWAYS recorded inside `curriculumProvenance`
 *   (`{ bySubject: { math: {...} } }`).
 * - The typed columns are set from the PRIMARY subject only when that is
 *   unambiguous (exactly one subject assessed); a multi-subject attempt
 *   leaves them null/[] and relies on the map.
 * - The overall grounding label is the WEAKEST across assessed subjects, so
 *   a partially-grounded attempt never over-claims alignment.
 */
export function attemptCurriculumColumns(
  bySubject: Record<string, Record<string, unknown> | null>,
): AttemptCurriculumColumns {
  const subjects = Object.keys(bySubject);
  const perSubject: Record<string, Record<string, unknown>> = {};
  let weakest: CurriculumGrounding | null = null;
  for (const subject of subjects) {
    const context = bySubject[subject] ?? null;
    const grounding = deriveCurriculumGrounding(context);
    if (weakest === null || GROUNDING_RANK[grounding] < GROUNDING_RANK[weakest]) {
      weakest = grounding;
    }
    perSubject[subject] = subjectProvenance(context, grounding);
  }
  const curriculumGrounding: CurriculumGrounding = weakest ?? "unresolved";

  const primarySubject = subjects.length === 1 ? subjects[0] : null;
  const primary = primarySubject ? perSubject[primarySubject] : null;
  return {
    curriculumSource: primary ? asStr(primary.curriculumSource) : null,
    // The typed column is a uuid — a malformed resolver value must degrade to
    // null (the raw value survives in the provenance map), never break the
    // attempt insert.
    curriculumVersionId: primary ? asUuid(primary.curriculumVersionId) : null,
    curriculumObjectiveIds: primary ? asStrArray(primary.curriculumObjectiveIds) : [],
    curriculumProvenance: {
      bySubject: perSubject,
      primarySubject,
      curriculumGrounding,
    },
    curriculumGrounding,
  };
}
