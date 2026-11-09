/**
 * Curriculum retrieval binding (Workstream 8, point 4) — the
 * curriculumVersionId + source digest a GroundingReceipt binds to.
 *
 * curriculum-svc already exposes `GET /api/curriculum/version`
 * (services/curriculum-svc/src/curriculum_svc/routes/lookup.py
 * `curriculum_version`), which returns the exact graph-content version the
 * service is serving. Per that route's own docstring and
 * `Catalogue.curriculum_version`'s comment, the value is "computed at
 * snapshot compile time as a content hash" — so it already IS a
 * version+digest at the snapshot grain. No new curriculum-svc endpoint is
 * added here (the ownership rule is to add one ONLY if none exists; one
 * does).
 *
 * What this does NOT give a caller: a per-chunk / per-skill source digest.
 * curriculum-svc's data model has no chunk-level hash today (Skill/
 * ContentPack carry a free-text `source` citation string, not a digest) —
 * that gap is recorded honestly in the grounding receipt's
 * `sourceChunkIds`/`sourceDigests` (empty until curriculum-svc ships
 * chunk-level digests), never fabricated here.
 *
 * Best-effort + cached: failures return null and never block a lesson
 * serve, matching the house pattern in content-generator.ts
 * `fetchPersonalizedTopics` / sessions.ts `fetchCurriculumContext`.
 */

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`learning-svc: ${name} must be set in production`);
  return devDefault;
}
const CURRICULUM_SVC_URL = requireUrl("CURRICULUM_SVC_URL", "http://localhost:3013");

/** In-process cache TTL — curriculum-svc's snapshot version changes rarely
 * (a deploy-time compile step), so a short cache avoids a network round
 * trip on every lesson prepare without risking staleness that matters. */
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface CurriculumVersionPin {
  curriculumVersionId: string;
  /** Same value as curriculumVersionId today — see module doc: curriculum-
   * svc has no separate per-chunk digest yet, so the snapshot content hash
   * serves as both. */
  digest: string;
  subjects: string[];
}

let cached: { value: CurriculumVersionPin | null; fetchedAt: number } | null = null;

export async function fetchCurriculumVersion(
  fetchImpl: typeof fetch = fetch,
): Promise<CurriculumVersionPin | null> {
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.value;
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const headers: Record<string, string> = {};
  if (token) headers["X-Service-Token"] = token;
  try {
    const res = await fetchImpl(`${CURRICULUM_SVC_URL}/api/curriculum/version`, {
      headers,
      signal: AbortSignal.timeout(2_500),
    });
    if (!res.ok) {
      cached = { value: null, fetchedAt: Date.now() };
      return null;
    }
    const body = (await res.json()) as { curriculumVersion?: unknown; subjects?: unknown };
    const version =
      typeof body.curriculumVersion === "string" && body.curriculumVersion ? body.curriculumVersion : null;
    const value: CurriculumVersionPin | null = version
      ? {
          curriculumVersionId: version,
          digest: version,
          subjects: Array.isArray(body.subjects)
            ? body.subjects.filter((s): s is string => typeof s === "string")
            : [],
        }
      : null;
    cached = { value, fetchedAt: Date.now() };
    return value;
  } catch {
    cached = { value: null, fetchedAt: Date.now() };
    return null;
  }
}

/** Test-only: clear the in-process cache between test cases. */
export function resetCurriculumVersionCacheForTests(): void {
  cached = null;
}
