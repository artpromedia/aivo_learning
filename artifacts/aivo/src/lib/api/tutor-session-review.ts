/**
 * Adult session-review reads over the tutor agent session (Spec 4 —
 * Design: AIVO Parent Educator Review; tutor-svc routes/agentSession.ts):
 *
 *   GET /api/tutor/agent/sessions/:sessionId/actions   → decision timeline
 *   GET /api/tutor/agent/sessions/:sessionId/evidence  → evidence ledger (≤5)
 *
 * `:sessionId` is the LESSON-SHELL session id — tutor-svc resolves the agent
 * session it served (agentState.lessonRunId) server-side, so the review page
 * never learns agent internals it does not need.
 *
 * Transport mirrors lib/api/tutor-memories.ts: BFF tutor proxy ONLY
 * (/api/bff/tutor/...), Result mapping, and NO local fallback — the agent
 * surface exists only in tutor-svc. When TUTOR_SVC_URL is unconfigured the
 * BFF answers 503 SERVICE_UNCONFIGURED and callers render the honest quiet
 * surface (no panel), never a fabricated timeline. A 404 means this session
 * simply had no agent — equally quiet, equally honest.
 */
import type { Result } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "./wire/base";

/** One adult timeline row as tutor-svc projects it (leak-safe by contract). */
export interface TutorActionRow {
  seq: number;
  /** Action kind (closed vocabulary) or decision class (fallback/rejected/skipped). */
  kind: string;
  /** Short content line from action fields ("" when the action has none). */
  what: string;
  /** Stored rationale digest VERBATIM — absent when none was stored. */
  why?: string;
  at: string | null;
  tier: "full" | "checkpoint" | "deterministic";
  fallback: boolean;
}

export interface TutorSessionActions {
  sessionId: string;
  tutorKey: string | null;
  profileVersion: string | null;
  servedTier: "full" | "checkpoint" | "deterministic" | null;
  count: number;
  actions: TutorActionRow[];
}

export interface TutorEvidenceRow {
  id: string;
  skill: string | null;
  kind: string;
  text: string;
  at: string | null;
}

export interface TutorSessionEvidence {
  sessionId: string;
  count: number;
  evidence: TutorEvidenceRow[];
}

/**
 * Quiet-surface codes: "the tutor service isn't wired in this topology" plus
 * the typed not-found (this session had no agent). Callers render nothing —
 * an honest absence — for any of these; every other error is a real error.
 */
const QUIET_CODES = new Set([
  "SERVICE_UNCONFIGURED",
  "SERVICE_UNREACHABLE",
  "SVC_502",
  "SVC_503",
  "SVC_404",
  "NOT_FOUND",
]);

export function isTutorReviewQuiet(error: { code: string } | undefined): boolean {
  return !!error && QUIET_CODES.has(error.code);
}

function err<T>(code: string, message: string): Result<T> {
  return { status: "error", error: { code, message, ref: `AIVO-TUTORREVIEW-${code}` } };
}

/** Raw JSON GET that tolerates both envelope and bare payloads (jsonCall twin). */
async function jsonGet<T>(path: string): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method: "GET",
      headers: { accept: "application/json", ...authHeaders() },
    });
  } catch {
    return err("NETWORK", "Network error");
  }
  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (payload && (payload.status === "success" || payload.status === "error")) {
    return payload as unknown as Result<T>;
  }
  if (!res.ok) {
    const message =
      (typeof payload?.error === "string" && payload.error) ||
      (typeof (payload?.error as { message?: string })?.message === "string" &&
        (payload!.error as { message: string }).message) ||
      `Request failed (${res.status})`;
    return {
      status: "error",
      error: { code: `SVC_${res.status}`, message, ref: `AIVO-TUTORREVIEW-${res.status}`, details: payload ?? undefined },
    };
  }
  return { status: "success", data: payload as T };
}

/** Ordered adult timeline for one session (lesson-shell session id). */
export function listTutorSessionActions(sessionId: string): Promise<Result<TutorSessionActions>> {
  return jsonGet<TutorSessionActions>(
    `/api/bff/tutor/api/tutor/agent/sessions/${encodeURIComponent(sessionId)}/actions`,
  );
}

/** Evidence the tutor filed for one session (server-capped at 5). */
export function listTutorSessionEvidence(sessionId: string): Promise<Result<TutorSessionEvidence>> {
  return jsonGet<TutorSessionEvidence>(
    `/api/bff/tutor/api/tutor/agent/sessions/${encodeURIComponent(sessionId)}/evidence`,
  );
}
