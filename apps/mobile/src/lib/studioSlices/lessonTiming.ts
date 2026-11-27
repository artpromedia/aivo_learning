import { useLayoutEffect, useSyncExternalStore } from "react";

// The focus chip lives in app chrome, outside the active lesson. Multiple mounted
// surfaces can require untimed presentation; each releases only its own request.
const untimedLessons = new Set<symbol>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function useUntimedLesson(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    const owner = Symbol();
    untimedLessons.add(owner);
    notify();
    return () => { untimedLessons.delete(owner); notify(); };
  }, [active]);
}
export function useLessonCountdownHidden(): boolean {
  return useSyncExternalStore(subscribe, () => untimedLessons.size > 0, () => false);
}
