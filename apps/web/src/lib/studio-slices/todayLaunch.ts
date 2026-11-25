import { useCallback } from "react";

export interface TodayLessonStudio {
  taskOccurrenceId: string;
}

export interface TodayTargetWithLessonStudio {
  kind: string;
  /** Optional client-side marker requested from the backend contract. */
  lessonStudio?: TodayLessonStudio;
}

const studioMarkers = new WeakMap<object, TodayLessonStudio>();

export function useTodayStudioLaunch<Target = unknown>(navigate: (href: string, target?: Target) => void) {
  return useCallback((href: string, target?: Target) => {
    navigate(studioTodayHref(href, target), target);
  }, [navigate]);
}

export function studioTodayHref(href: string, target: unknown): string {
  if (!target || typeof target !== "object") return href;
  const value = target as TodayTargetWithLessonStudio;
  if (!["resume", "lesson", "assignment", "holiday", "targeted"].includes(value.kind)) return href;
  const id = (value.lessonStudio ?? studioMarkers.get(target))?.taskOccurrenceId;
  return typeof id === "string" && id.trim() === id && id.length > 0 && id.length <= 200
    ? `/learner/studio/${encodeURIComponent(id)}`
    : href;
}

export function stripTodayStudioMarker(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const plan = value as { primary?: unknown; additional?: unknown };
  const stripTask = (task: unknown) => {
    if (!task || typeof task !== "object") return task;
    const record = task as { target?: unknown };
    if (!record.target || typeof record.target !== "object") return task;
    const { lessonStudio: _marker, ...target } = record.target as Record<string, unknown>;
    return { ...record, target };
  };
  return {
    ...plan,
    primary: stripTask(plan.primary),
    additional: Array.isArray(plan.additional) ? plan.additional.map(stripTask) : plan.additional,
  };
}

export function attachTodayStudioMarker<T extends { primary: { id: string; target: object } | null; additional: readonly { id: string; target: object }[] }>(
  parsed: T,
  raw: unknown,
): T {
  if (!raw || typeof raw !== "object") return parsed;
  const source = raw as { primary?: { id?: unknown; target?: unknown } | null; additional?: unknown[] };
  const sourceTasks: Array<{ id?: unknown; target?: unknown } | null | undefined> = [
    source.primary,
    ...(Array.isArray(source.additional) ? source.additional as Array<{ id?: unknown; target?: unknown } | null | undefined> : []),
  ];
  const markers = new Map<string, TodayLessonStudio>();
  for (const task of sourceTasks) {
    if (!task || typeof task.id !== "string" || !task.target || typeof task.target !== "object") continue;
    const marker = (task.target as { lessonStudio?: unknown }).lessonStudio;
    if (marker && typeof marker === "object" && typeof (marker as TodayLessonStudio).taskOccurrenceId === "string") {
      markers.set(task.id, marker as TodayLessonStudio);
    }
  }
  const attach = <U extends { id: string; target: object }>(task: U): U => {
    const marker = markers.get(task.id);
    if (marker) studioMarkers.set(task.target, marker);
    return task;
  };
  if (parsed.primary) attach(parsed.primary);
  parsed.additional.forEach(attach);
  return parsed;
}
