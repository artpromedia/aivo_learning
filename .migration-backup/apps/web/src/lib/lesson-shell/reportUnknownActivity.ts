/**
 * Web reporter for unknown lesson activity kinds: one anonymous report per
 * kind per page load to the first-party `POST /api/client-errors` intake
 * (no auth header, no learner or session data; the route re-sanitizes).
 * Never throws: telemetry must not break the lesson.
 */
import { sanitizeClientErrorReport } from "@/lib/client-errors";
import { UNKNOWN_ACTIVITY_ERROR_NAME, unknownActivityMessage, type UnknownActivitySurface } from "./unknown-activity";

const reported = new Set<string>();

export function reportUnknownActivity(surface: UnknownActivitySurface, kind: unknown, sceneId?: string | null): void {
  try {
    const message = unknownActivityMessage(surface, kind, sceneId);
    if (reported.has(message)) return;
    reported.add(message);
    const report = sanitizeClientErrorReport({
      name: UNKNOWN_ACTIVITY_ERROR_NAME,
      message,
      stack: "",
      scope: "lesson-shell",
      screen: "lesson",
      role: "learner",
      fatal: false,
      platform: "web",
      osVersion: "",
      updateId: "",
      runtimeVersion: "",
      occurredAt: new Date().toISOString(),
      count: 1,
    });
    if (!report || typeof fetch !== "function") return;
    void fetch("/api/client-errors", {
      method: "POST",
      headers: { "content-type": "application/json", "x-aivo-surface": "web" },
      body: JSON.stringify(report),
      keepalive: true,
      credentials: "omit",
    }).catch(() => undefined);
  } catch {
    /* telemetry never breaks the lesson */
  }
}

export function _resetUnknownActivityReports(): void {
  reported.clear();
}
