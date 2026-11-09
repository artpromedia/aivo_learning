/**
 * task-support@v1 wire helpers shared by the web and mobile shells
 * (docs/learning-experience/task-support-handoff.md §16). Classification,
 * scoring and draft conflicts are all decided by the server; this only reads
 * what it answered.
 */
import type { TaskSupportServed } from "../api/lesson-shell";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** The server's refusal code (`stale_task_binding`, `draft_conflict`, …) from a Result error. */
export function taskSupportErrorCode(error: unknown): string | null {
  if (!isObj(error)) return null;
  const d = error.details;
  if (isObj(d) && typeof d.error === "string") return d.error;
  if (isObj(d) && isObj(d.error) && typeof d.error.code === "string") return d.error.code;
  return typeof error.code === "string" ? error.code : null;
}

export const isStaleTaskBinding = (error: unknown): boolean => taskSupportErrorCode(error) === "stale_task_binding";

export type TaskSupportOutcome =
  | { kind: "served"; served: TaskSupportServed }
  /** The binding was stale; the shell re-read the session. Ask again. */
  | { kind: "stale" }
  /** Offline, no session, the web-local runtime, or a refusal: nothing was served. */
  | { kind: "unavailable" };

export type TaskDraftOutcome =
  | { kind: "saved"; revision: number }
  /** A newer server draft exists (draft_conflict / stale_cursor); the shell re-read it. */
  | { kind: "conflict" }
  | { kind: "stale" }
  /** Not on the server (offline / no session / runtime without drafts). */
  | { kind: "local_only" };

export function newTaskRequestId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `ts-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
