/**
 * Parent-facing tutor memory client (Wave E S12 surface).
 * Design: AIVO Parent Educator Review spec §1.
 *
 * tutor-svc owns the rows (routes/agentSession.ts):
 *   GET    /api/tutor/agent/memories/:learnerId          → { memories: [...] }
 *   DELETE /api/tutor/agent/memories/:learnerId/:memoryId → { deleted: true, id }
 *
 * Transport mirrors the agent section of lib/api/lesson-shell.ts: BFF tutor
 * proxy ONLY (/api/bff/tutor/...), Result mapping, and NO local fallback —
 * the memory surface exists only in tutor-svc, so when TUTOR_SVC_URL is
 * unconfigured the BFF answers 503 SERVICE_UNCONFIGURED and the caller
 * renders the honest "not active here" empty state (quiet-surface contract),
 * never a fabricated memory list and never an error wall.
 */
import type { Result } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "./wire/base";

/** Wire shape of one memory row as the tutor-svc list handler projects it. */
export interface TutorMemory {
  id: string;
  tutorKey: string;
  kind: string;
  content: string;
  createdAt: string;
  expiresAt: string;
}

/**
 * Codes that mean "the tutor service isn't wired in this topology" — the
 * quiet-surface set (same list the lesson-shell dual transport degrades on).
 * The memories page maps these to its honest empty state.
 */
const SETUP_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);

export function isMemorySurfaceUnavailable(
  error: { code: string } | undefined,
): boolean {
  return !!error && SETUP_CODES.has(error.code);
}

function err<T>(code: string, message: string): Result<T> {
  return { status: "error", error: { code, message, ref: `AIVO-TUTORMEM-${code}` } };
}

/** Raw JSON call that tolerates both envelope and bare payloads (jsonCall twin). */
async function jsonCall<T>(path: string, method: "GET" | "DELETE"): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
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
      error: { code: `SVC_${res.status}`, message, ref: `AIVO-TUTORMEM-${res.status}`, details: payload ?? undefined },
    };
  }
  return { status: "success", data: payload as T };
}

/** Unexpired memories for one learner, newest first (server-ordered). */
export function listTutorMemories(learnerId: string): Promise<Result<{ memories: TutorMemory[] }>> {
  return jsonCall<{ memories: TutorMemory[] }>(
    `/api/bff/tutor/api/tutor/agent/memories/${encodeURIComponent(learnerId)}`,
    "GET",
  );
}

/**
 * Parent delete — removes the row everywhere (tutor-svc emits the
 * TUTOR_AGENT_MEMORY_DELETED audit event server-side). The response carries
 * only `{ deleted, id }` — no event payload — so the caller's receipt renders
 * the deletion honestly as `memory_deleted` + its own timestamp.
 */
export function deleteTutorMemory(
  learnerId: string,
  memoryId: string,
): Promise<Result<{ deleted: boolean; id: string }>> {
  return jsonCall<{ deleted: boolean; id: string }>(
    `/api/bff/tutor/api/tutor/agent/memories/${encodeURIComponent(learnerId)}/${encodeURIComponent(memoryId)}`,
    "DELETE",
  );
}
