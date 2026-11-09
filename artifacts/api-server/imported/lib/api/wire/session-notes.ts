/**
 * Typed refusals of the canonical session-note write (GL-F06, P05).
 *
 * family-svc refuses a note with a 409 whose body names the reason —
 * `learner_mismatch` (the draft followed the user to another child),
 * `version_conflict` (someone amended first; the body carries
 * `currentVersion` / `currentBody`) or `idempotency_key_conflict` (the key
 * already names a different write). The shared transport reported all three
 * as a bare `SVC_409`, so the mobile Notes screen, the mobile and web
 * Sessions composers and the web Notes page — which all branch on those
 * reasons — only ever showed the generic "Something changed" copy: the
 * learner-mismatch warning and the version-conflict reconcile path were
 * unreachable. The reason becomes the code; the body stays in `details`.
 */
import type { Result } from "@/lib/contracts/types";

export const SESSION_NOTE_REFUSALS = ["learner_mismatch", "version_conflict", "idempotency_key_conflict"] as const;
export type SessionNoteRefusal = (typeof SESSION_NOTE_REFUSALS)[number];

const REFUSALS: ReadonlySet<string> = new Set(SESSION_NOTE_REFUSALS);

export function typedSessionNoteRefusal<T>(res: Result<T>): Result<T> {
  if (res.status !== "error" || !res.error || res.error.code !== "SVC_409") return res;
  const reason = (res.error.details as { error?: unknown } | undefined)?.error;
  if (typeof reason !== "string" || !REFUSALS.has(reason)) return res;
  return { status: "error", error: { ...res.error, code: reason } };
}

/** The server's current note on a version conflict, for the reconcile view. */
export function versionConflictDetail(
  error: Result<unknown>["error"] | null | undefined,
): { currentVersion: number; currentBody: string } | null {
  if (!error || error.code !== "version_conflict") return null;
  const d = (error.details ?? {}) as { currentVersion?: unknown; currentBody?: unknown };
  return {
    currentVersion: typeof d.currentVersion === "number" ? d.currentVersion : 0,
    currentBody: typeof d.currentBody === "string" ? d.currentBody : "",
  };
}
