/**
 * Per-lesson-session handle to the server teaching plan (red-team D01).
 *
 * useLessonSession owns the agent session; the plan surfaces (TeachingPlanChip
 * via WhyLessonPanel) only hold the lesson-shell session id. This tiny
 * in-memory registry maps the lesson session id to the server-advertised
 * agent route + agent session id, so a surface can read the plan WITHOUT a
 * second open and without the lesson shell threading a new prop.
 *
 * Scope rules: keyed by the lesson-shell session id (one learner, one run),
 * memory only (never localStorage, so nothing survives a sign-out or leaks
 * to a sibling on a shared device), and cleared when the agent session
 * closes. No plan content is cached here: every surface reads the server.
 */
import * as React from "react";

export interface TeachingPlanSource {
  lessonSessionId: string;
  sessionRoute: string;
  agentSessionId: string;
  /** Server-negotiated functioning level from the open response, or null. */
  negotiatedLevel: string | null;
}

const sources = new Map<string, TeachingPlanSource>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      // A broken listener never blocks the lesson.
    }
  }
}

export function publishTeachingPlanSource(source: TeachingPlanSource): void {
  // One live lesson run per app instance: a new run (another learner after a
  // sign-out, a sibling, a re-entry) drops every older handle, so a run that
  // unmounted without closing its agent session never lingers in memory.
  for (const key of [...sources.keys()]) {
    if (key !== source.lessonSessionId) sources.delete(key);
  }
  sources.set(source.lessonSessionId, { ...source });
  notify();
}

export function clearTeachingPlanSource(lessonSessionId: string | null | undefined): void {
  if (!lessonSessionId || !sources.has(lessonSessionId)) return;
  sources.delete(lessonSessionId);
  notify();
}

/** Clear whichever lesson session this agent session was published under. */
export function clearTeachingPlanSourceForAgent(agentSessionId: string | null | undefined): void {
  if (!agentSessionId) return;
  let changed = false;
  for (const [key, src] of sources) {
    if (src.agentSessionId === agentSessionId) {
      sources.delete(key);
      changed = true;
    }
  }
  if (changed) notify();
}

export function getTeachingPlanSource(lessonSessionId: string | null | undefined): TeachingPlanSource | null {
  return lessonSessionId ? (sources.get(lessonSessionId) ?? null) : null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTeachingPlanSource(lessonSessionId: string | null | undefined): TeachingPlanSource | null {
  return React.useSyncExternalStore(
    subscribe,
    () => getTeachingPlanSource(lessonSessionId),
    () => null,
  );
}

/** Test seam. */
export function resetTeachingPlanSources(): void {
  sources.clear();
  notify();
}
