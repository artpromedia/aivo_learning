/**
 * GEN-ED Phase 7 — shared brain-svc curriculum-context resolver client for
 * the tutor surfaces (chat, homework).
 *
 * Tutor and homework sessions previously read legacy `curriculum_uploads`
 * directly (`getActiveCurriculumFocus`), bypassing the ONE server-side
 * resolver (schooling mode × calendar state × source precedence) — so a
 * published district/school/teacher assignment could never override a stale
 * upload. This module consumes the resolver and maps its context onto the
 * EXISTING `curriculum_focus` prompt shape, so ai-svc's prompt contract
 * (`brain_context.curriculum_focus` in prompt_builder.py) needs no change.
 *
 * Failure is non-fatal: `fetchCurriculumContext` returns null and callers
 * fall back to the legacy upload read, while the session row records the
 * degradation (never a silent blank).
 */

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL ?? "http://localhost:3002";

function serviceToken(): string {
  return (
    process.env.INTERNAL_SERVICE_TOKEN ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token")
  );
}

const asStr = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

const asStrArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && !!s) : [];

/**
 * Resolve the effective curriculum context for (learner, subject) from the
 * shared brain-svc resolver. Null on any failure (timeout, non-2xx, network)
 * so the caller can fall back to legacy behavior.
 */
export async function fetchCurriculumContext(
  learnerId: string,
  subject: string,
  opts: { timeoutMs?: number } = {},
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?subject=${encodeURIComponent(subject)}`,
      {
        headers: { "X-Service-Token": serviceToken() },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 2_500),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * An authoritative context is one the resolver actually resolved — not its
 * own grade-level last resort and not a resolver-unavailable degradation.
 * Non-authoritative contexts keep the legacy upload read as the prompt
 * source (unchanged behavior), though their provenance is still persisted.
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
 * Map a resolved curriculum context onto the `curriculum_focus` shape the
 * ai-svc prompt builder already renders (title / topics / skills / standards /
 * summary / weekStart / weekEnd). Only real resolver data flows through —
 * fields the resolver did not supply are left empty, never invented.
 */
export function toCurriculumFocus(context: Record<string, unknown>): Record<string, unknown> {
  const course = (context.course ?? undefined) as Record<string, unknown> | undefined;
  const objectiveDetails = Array.isArray(context.objectiveDetails)
    ? (context.objectiveDetails as Array<Record<string, unknown>>)
    : [];
  const objectiveTexts = objectiveDetails
    .map((o) => asStr(o.text))
    .filter((t): t is string => t !== null);
  const topics = objectiveTexts.length > 0 ? objectiveTexts : asStrArray(context.objectives);

  const title = asStr(context.activeUnit) ?? asStr(course?.name);

  const summaryParts: string[] = [];
  const courseName = asStr(course?.name);
  if (courseName && courseName !== title) summaryParts.push(`Course: ${courseName}`);
  const framework = asStr(context.framework);
  if (framework) summaryParts.push(`Framework: ${framework}`);
  const grade = asStr(context.gradeLevel);
  if (grade) summaryParts.push(`Grade: ${grade}`);
  const authority = asStr(context.sourceAuthority);
  if (authority) summaryParts.push(`Source: ${authority}`);

  // The resolver does not emit pacing-week date bounds today; pass them
  // through when present so a future resolver field lands in the prompt.
  const weekStart = asStr(context.weekStart);
  const weekEnd = asStr(context.weekEnd);

  return {
    ...(title ? { title } : {}),
    topics,
    // No resolver equivalent for skills — empty, never invented.
    skills: [],
    // Already validated against the authoritative catalogue by the resolver.
    standards: asStrArray(context.standards),
    ...(summaryParts.length > 0 ? { summary: summaryParts.join(" · ") } : {}),
    ...(weekStart ? { weekStart } : {}),
    ...(weekEnd ? { weekEnd } : {}),
    source: asStr(context.curriculumSource),
    sourceStatus: asStr(context.sourceStatus),
  };
}

export interface CurriculumProvenanceColumns {
  curriculumSource: string | null;
  curriculumProvenance: Record<string, unknown>;
  curriculumVersionId: string | null;
  curriculumUnitId: string | null;
  curriculumObjectiveIds: string[];
}

/**
 * Map a resolved context onto the session provenance columns (migration
 * 0182). Always returns a writable object: when the resolver was unreachable
 * the row still records a clearly-marked degraded provenance, matching
 * learning-svc's lesson-run convention.
 */
export function curriculumProvenanceColumns(
  context: Record<string, unknown> | null,
): CurriculumProvenanceColumns {
  if (!context) {
    return {
      curriculumSource: "grade_level_fallback",
      curriculumProvenance: { degradationReason: "resolver_unavailable" },
      curriculumVersionId: null,
      curriculumUnitId: null,
      curriculumObjectiveIds: [],
    };
  }
  const prov = (context.provenance as Record<string, unknown> | undefined) ?? {};
  return {
    curriculumSource: asStr(context.curriculumSource),
    curriculumProvenance: prov,
    curriculumVersionId: asStr(context.curriculumVersionId) ?? asStr(prov.curriculumVersionId),
    curriculumUnitId: asStr(prov.unitId),
    curriculumObjectiveIds: asStrArray(prov.objectiveIds),
  };
}
