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

import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { createLogger } from "@aivo/observability";

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL ?? "http://localhost:3002";

const logger = createLogger("tutor-svc.brain-context");

function serviceToken(): string {
  return internalSenderSecret("INTERNAL_SERVICE_TOKEN");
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
  return (await fetchBrainContextDetailed(learnerId, opts)).context;
}

/**
 * F06a: the five distinct profile-fetch states, no longer collapsed to `{}`.
 *
 *   usable       — a current approved revision came back and is in `context`
 *   stale        — an approved revision exists but is older than the opt-in
 *                  `AIVO_BRAIN_CONTEXT_STALE_DAYS` freshness policy; it is
 *                  NOT served (`context` is `{}`) — bounded practice runs
 *                  instead of claiming current personalization
 *   not_assessed — brain-svc 404: no brain state / no approved revision yet
 *   unauthorized — brain-svc 401/403: a deployment/authorization failure
 *                  (misconfigured INTERNAL_SERVICE_TOKEN), logged at warn
 *   unavailable  — transport failure, timeout, 5xx, or malformed body
 *
 * Every non-usable state returns `context: {}` so downstream shape is
 * unchanged; the STATE is what callers surface in audits and responses.
 */
export type BrainProfileState =
  | "usable"
  | "stale"
  | "not_assessed"
  | "unauthorized"
  | "unavailable";

export interface BrainContextFetch {
  state: BrainProfileState;
  context: Record<string, unknown>;
}

/** Opt-in freshness policy: >N days since updated_at downgrades to stale. */
function staleDays(): number | null {
  const raw = process.env.AIVO_BRAIN_CONTEXT_STALE_DAYS;
  if (!raw) return null;
  const days = Number(raw);
  return Number.isFinite(days) && days > 0 ? days : null;
}

export async function fetchBrainContextDetailed(
  learnerId: string,
  opts: { timeoutMs?: number } = {},
): Promise<BrainContextFetch> {
  try {
    const res = await fetch(`${BRAIN_SVC_URL}/api/brain/${learnerId}?approved=true`, {
      headers: { "x-service-token": serviceToken() },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 2_500),
    });
    if (res.status === 401 || res.status === 403) {
      // Deployment misconfiguration (or genuine denial) — today's silent
      // `{}` made a fleet-wide loss of adaptation invisible.
      logger.warn("brain context unauthorized", { learnerId, status: res.status });
      return { state: "unauthorized", context: {} };
    }
    // brain-svc's query-form 404 covers both "no brain state" and "no
    // approved revision" — either way the learner is not assessed yet.
    if (res.status === 404) return { state: "not_assessed", context: {} };
    if (!res.ok) return { state: "unavailable", context: {} };
    const data = (await res.json()) as Record<string, unknown>;
    // Defensive: honor a legacy `state` wrapper if one ever appears.
    const row = (data && typeof data === "object" && "state" in data && data.state && typeof data.state === "object")
      ? (data.state as Record<string, unknown>)
      : data;
    const context = normalizeBrainRow(row);
    const maxDays = staleDays();
    if (maxDays !== null) {
      const updatedAtRaw = context.updated_at;
      const updatedAt =
        typeof updatedAtRaw === "string" || updatedAtRaw instanceof Date
          ? new Date(updatedAtRaw)
          : null;
      if (
        updatedAt &&
        !Number.isNaN(updatedAt.getTime()) &&
        Date.now() - updatedAt.getTime() > maxDays * 24 * 60 * 60 * 1000
      ) {
        return { state: "stale", context: {} };
      }
    }
    return { state: "usable", context };
  } catch {
    return { state: "unavailable", context: {} };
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

/**
 * HW-1 step 2: the profile state homework reports to ai-svc and the client.
 *
 *   approved    — a current approved revision was read (`usable`)
 *   stale       — an approved revision exists but is past the freshness policy
 *   unavailable — anything else: not assessed, unauthorized, transport failure
 */
export type HomeworkProfileState = "approved" | "stale" | "unavailable";

/** The most-supported presentation homework falls back to without a profile. */
export const HOMEWORK_MOST_SUPPORTED_LEVEL = "SUPPORTED";

const SUPPORT_ORDER = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

export function homeworkProfileStateOf(state: BrainProfileState): HomeworkProfileState {
  if (state === "usable") return "approved";
  if (state === "stale") return "stale";
  return "unavailable";
}

/**
 * HW-1 step 2: the functioning level homework teaches at. With an approved
 * profile it is the profile's level (default STANDARD only when the approved
 * profile names none). WITHOUT one it is never below SUPPORTED: the pre-HW-1
 * path read `{}` and defaulted to STANDARD, i.e. treated an unreadable
 * profile as "needs the least support".
 */
export function homeworkFunctioningLevel(fetched: BrainContextFetch): string {
  const raw = getFunctioningLevel(fetched.context).toUpperCase();
  const level = (SUPPORT_ORDER as readonly string[]).includes(raw) ? raw : "STANDARD";
  if (fetched.state === "usable") return level;
  return SUPPORT_ORDER.indexOf(level as (typeof SUPPORT_ORDER)[number]) <
    SUPPORT_ORDER.indexOf(HOMEWORK_MOST_SUPPORTED_LEVEL)
    ? HOMEWORK_MOST_SUPPORTED_LEVEL
    : level;
}
