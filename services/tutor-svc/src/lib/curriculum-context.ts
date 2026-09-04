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
const INTEGRATION_SVC_URL = process.env.INTEGRATION_SVC_URL ?? "http://localhost:3068";

function serviceToken(): string {
  return (
    process.env.INTERNAL_SERVICE_TOKEN ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token")
  );
}

/**
 * Syllabus-sync WS4/WS7: the CLIENT-SIDE legacy `curriculum_uploads`
 * fallback is retired by the same flag that gates the resolver's own
 * internal legacy tier (AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK), so one
 * env var ends the double-bookkeeping everywhere at once.
 *
 * The 2026-06-30 sunset has passed: the default is now OFF. A tenant still
 * mid-reconciliation (curriculum-legacy-reconcile.mjs `--report` →
 * `--migrate`) opts back in EXPLICITLY with `=on` for the remainder of its
 * migration window — silence means the legacy tier is gone.
 */
export function legacyUploadsFallbackEnabled(): boolean {
  const raw = process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK;
  if (raw === undefined) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "true" || v === "1" || v === "on" || v === "yes";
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
 * own grade-level last resort, not a resolver-unavailable degradation, and
 * not an `unavailable` resolution state (curriculum-resolver/2's typed
 * failure). Non-authoritative contexts keep the legacy upload read as the
 * prompt source (unchanged behavior), though their provenance is still
 * persisted.
 */
export function isAuthoritativeCurriculumContext(
  context: Record<string, unknown> | null,
): context is Record<string, unknown> {
  if (!context) return false;
  if (context.curriculumSource === "grade_level_fallback") return false;
  if (context.degradationReason === "resolver_unavailable") return false;
  if (context.resolutionState === "unavailable") return false;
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
 *
 * curriculum-resolver/2 reconciliation fields (resolutionHash,
 * resolverVersion) are folded into the provenance blob when the resolver
 * supplied them — additive only, existing keys are untouched.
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
  const resolverVersion = asStr(context.resolverVersion);
  const resolutionHash = asStr(context.resolutionHash);
  return {
    curriculumSource: asStr(context.curriculumSource),
    curriculumProvenance: {
      ...prov,
      ...(resolverVersion ? { resolverVersion } : {}),
      ...(resolutionHash ? { resolutionHash } : {}),
    },
    curriculumVersionId: asStr(context.curriculumVersionId) ?? asStr(prov.curriculumVersionId),
    curriculumUnitId: asStr(prov.unitId),
    curriculumObjectiveIds: asStrArray(prov.objectiveIds),
  };
}

// ---------------------------------------------------------------------------
// External-focus overlay (syllabus-sync WS4 parity with learning-svc's
// instructional-target plane: same learner/subject/time → same target
// regardless of entry point).
// ---------------------------------------------------------------------------

export interface ExternalFocusEntry {
  id: string;
  sourceType: string;
  priority: number;
  priorityReason: string;
  state: string;
  dueAt: string | null;
  item: { id: string; title: string; itemKind: string; alternateUrl: string | null } | null;
  provenance: Record<string, unknown>;
}

export interface ExternalInstructionalFocus {
  focusEnabled: boolean;
  entries: ExternalFocusEntry[];
}

/**
 * Approved external classwork overlay from integration-svc. Null = overlay
 * absent (no service identity, feature dark, or integration unreachable) —
 * resolver truth stands; this call can never invent authority. Mirrors
 * learning-svc's fetchExternalInstructionalFocus semantics exactly.
 */
export async function fetchExternalInstructionalFocus(
  learnerId: string,
  subject: string,
): Promise<ExternalInstructionalFocus | null> {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) return null; // No service identity → no overlay, never a guess.
  try {
    const res = await fetch(
      `${INTEGRATION_SVC_URL}/api/internal/classroom-sync/learners/${encodeURIComponent(learnerId)}/instructional-focus?subject=${encodeURIComponent(subject)}`,
      { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(2_500) },
    );
    // 404/503 = integration-svc absent or dark — a normal degraded state;
    // any non-2xx means the overlay is simply absent.
    if (res.ok) return (await res.json()) as ExternalInstructionalFocus;
  } catch {
    // Timeout/unreachable: overlay silently absent; resolver truth stands.
  }
  return null;
}

/**
 * Pick the external-focus entry that may PRIORITIZE the immediate practice
 * target — same deterministic policy as learning-svc's decision plane:
 *  - only when the tenant's focus feature is on (focusEnabled — server truth
 *    from integration-svc, never a client claim);
 *  - never a supplemental item (tutor surfaces never request supplemental
 *    practice);
 *  - the entry must carry a real titled item (tombstoned items have none).
 */
export function selectExternalFocusEntry(
  focus: ExternalInstructionalFocus | null,
): ExternalFocusEntry | null {
  if (!focus?.focusEnabled) return null;
  return (
    focus.entries.find((entry) => {
      if (entry.provenance?.supplemental === true) return false;
      return typeof entry.item?.title === "string" && entry.item.title.length > 0;
    }) ?? null
  );
}

/**
 * The externalFocus provenance stamp for a session row — the WS4 shape the
 * adult "why this lesson" surfaces read. Approved classwork PRIORITIZES
 * practice; it never replaces the published objective, so this rides inside
 * the provenance blob and never rewrites the curriculum columns.
 */
export function externalFocusProvenance(entry: ExternalFocusEntry): Record<string, unknown> {
  const prov = entry.provenance ?? {};
  return {
    queueEntryId: entry.id,
    itemId: entry.item?.id ?? null,
    itemTitle: entry.item?.title ?? null,
    provider: asStr(prov.provider),
    dueAt: entry.dueAt,
    reviewStatus: asStr(prov.reviewStatus),
    selectionReason: entry.priorityReason,
  };
}
