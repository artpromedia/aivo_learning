/**
 * Shared learning-brain fetch for the tutor surfaces (homework, chat, agent
 * session). Fixes a systemic dead-integration:
 *
 *   1. brain-svc `GET /api/brain/:learnerId` requires auth — a valid
 *      `x-service-token` (INTERNAL_SERVICE_TOKEN) or a Bearer JWT. The old
 *      callers sent NEITHER, so every request 401'd and the brain context was
 *      always `{}` → the tutor silently degraded to STANDARD/empty adaptation.
 *   2. brain-svc returns the row with its TOP-LEVEL keys camelCased
 *      (`_to_camel_case`), e.g. `functioningLevelProfile`, `masteryLevels`,
 *      `curriculumAlignment` — and NOT wrapped in a `state` field. The old
 *      callers read `data.state` and snake_case keys, so even a 200 yielded
 *      `{}`.
 *
 * This helper authenticates correctly and normalizes the top-level keys back to
 * snake_case, which is the shape every downstream consumer already expects
 * (tutor-svc's `functioning_level_profile` / `mastery_levels` reads AND
 * ai-svc's `homework_adapter.py`, which does `brain_context.get(
 * "functioning_level_profile", {})`).
 */

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL ?? "http://localhost:3002";

function serviceToken(): string {
  return process.env.INTERNAL_SERVICE_TOKEN || (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token");
}

function camelToSnake(name: string): string {
  return name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
}

/** Invert brain-svc's top-level camelCasing so downstream snake_case reads work. */
function normalizeBrainRow(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) out[camelToSnake(k)] = v;
  return out;
}

/**
 * Fetch a learner's APPROVED learning brain as a snake_case context object.
 *
 * AIVO-P1-11: requests `?approved=true` — the teach-gate-passing revision —
 * where it previously fetched latest-wins, so a NEWER, UNAPPROVED revision
 * could silently shape instruction before any human approved it. No approved
 * revision → `{}` (the tutor runs without brain-driven adaptation, and the
 * identity fields below stay null so the session records that honestly).
 *
 * Best-effort on infrastructure errors: 401/timeout/network return `{}` so
 * the tutor still runs; provenance stays null rather than fabricated.
 */
export async function fetchBrainContext(
  learnerId: string,
  opts: { timeoutMs?: number } = {},
): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(`${BRAIN_SVC_URL}/api/brain/${learnerId}?approved=true`, {
      headers: { "x-service-token": serviceToken() },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 2_500),
    });
    if (!res.ok) return {};
    const data = (await res.json()) as Record<string, unknown>;
    // Defensive: honor a legacy `state` wrapper if one ever appears.
    const row = (data && typeof data === "object" && "state" in data && data.state && typeof data.state === "object")
      ? (data.state as Record<string, unknown>)
      : data;
    return normalizeBrainRow(row);
  } catch {
    return {};
  }
}

/**
 * The exact brain/profile revision a fetched context represents — the typed
 * identity every instruction record must persist (AIVO-P1-11). All-null when
 * the context is empty or degraded: provenance is recorded or absent, never
 * fabricated.
 */
export interface BrainIdentity {
  brainStateId: string | null;
  brainVersion: number | null;
  brainApprovalStatus: string | null;
  profileRevisionId: string | null;
}

export function brainIdentityFrom(context: Record<string, unknown>): BrainIdentity {
  return {
    brainStateId: typeof context.id === "string" ? context.id : null,
    brainVersion: typeof context.version === "number" ? context.version : null,
    brainApprovalStatus: typeof context.approval_status === "string" ? context.approval_status : null,
    profileRevisionId:
      typeof context.learning_profile_revision_id === "string" && context.learning_profile_revision_id
        ? context.learning_profile_revision_id
        : null,
  };
}

/** The learner's functioning level from a normalized brain context (default STANDARD). */
export function getFunctioningLevel(brainContext: Record<string, unknown>): string {
  const profile = brainContext?.functioning_level_profile as { level?: string } | undefined;
  return profile?.level || "STANDARD";
}
