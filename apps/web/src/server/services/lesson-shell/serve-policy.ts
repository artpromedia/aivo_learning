/**
 * Web-local lesson-serving policy (Devin mission Workstream 4; red-team
 * review Oct 2026 R05).
 *
 * The web app carries a LOCAL mirror of the Lesson Shell prepare path
 * (store.ts prepareShellSession) that the dual transport falls back to when
 * learning-svc answers SERVICE_UNCONFIGURED / SERVICE_UNREACHABLE / 502 /
 * 503. That mirror selects and composes authored templates WITHOUT the
 * canonical adaptive planner, the durable scaffold rung, the approved
 * adaptive-profile revision or the LessonInstructionContract learning-svc
 * binds every serve to. Served to a production learner it is a materially
 * different teaching path wearing the same shell.
 *
 * Policy: the mirror serves lessons ONLY outside production, or when an
 * operator has EXPLICITLY opted in (AIVO_WEB_LOCAL_LESSON_SHELL=true) for a
 * deployment where the mirror IS the authority (no learning-svc at all —
 * the SERVICE_UNCONFIGURED case). In production without that opt-in, a
 * learning-svc outage is a truthful recoverable `tutor_unavailable` state:
 * the learner keeps their progress and retries; they are never handed a
 * generic lesson stripped of their supports and objective.
 */

export const WEB_LOCAL_LESSON_SHELL_ENV = "AIVO_WEB_LOCAL_LESSON_SHELL";

export type WebLocalServeDecision =
  | { allowed: true; reason: "non_production" | "explicit_operator_opt_in" }
  | { allowed: false; reason: "web_local_lesson_serving_disabled_in_production" };

const TRUTHY = new Set(["1", "true", "yes", "on"]);

export function webLocalLessonServeDecision(
  env: Record<string, string | undefined> = process.env,
): WebLocalServeDecision {
  const optIn = TRUTHY.has(String(env[WEB_LOCAL_LESSON_SHELL_ENV] ?? "").trim().toLowerCase());
  if (optIn) return { allowed: true, reason: "explicit_operator_opt_in" };
  if (env.NODE_ENV === "production") {
    return { allowed: false, reason: "web_local_lesson_serving_disabled_in_production" };
  }
  return { allowed: true, reason: "non_production" };
}
