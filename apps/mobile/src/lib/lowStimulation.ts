/**
 * AG6 (CS3, CS7) — Mobile app-wide Calm "Dim everything" store and haptic cue
 * helper.
 *
 * Calm's "Dim everything" switch persists per learner so toggling it in Calm
 * dims the ENTIRE mobile learner app (LearnerAppLayout, Today, Lesson, Studio,
 * Complete, Calm) until explicitly turned off — even when `<Calm />` is
 * rendered standalone in unit tests without `LearnerProfileProvider`.
 */
import * as React from "react";
import { Platform, Vibration } from "react-native";

const DEFAULT_SCOPE = "__default__";
const stateByLearner = new Map<string, boolean>();
const listenersByLearner = new Map<string, Set<(enabled: boolean) => void>>();

function scopeOf(learnerId?: string | null): string {
  return learnerId && learnerId.trim() ? learnerId.trim() : DEFAULT_SCOPE;
}

export function readMobileCalmDim(learnerId?: string | null): boolean {
  return stateByLearner.get(scopeOf(learnerId)) === true;
}

export function writeMobileCalmDim(learnerId: string | null | undefined, enabled: boolean): void {
  const key = scopeOf(learnerId);
  if (enabled) stateByLearner.set(key, true);
  else stateByLearner.delete(key);
  const subs = listenersByLearner.get(key);
  if (subs) {
    for (const cb of subs) cb(enabled);
  }
}

export function subscribeMobileCalmDim(
  learnerId: string | null | undefined,
  onChange: (enabled: boolean) => void,
): () => void {
  const key = scopeOf(learnerId);
  let set = listenersByLearner.get(key);
  if (!set) {
    set = new Set();
    listenersByLearner.set(key, set);
  }
  set.add(onChange);
  return () => {
    set?.delete(onChange);
    if (set && set.size === 0) listenersByLearner.delete(key);
  };
}

/** Reactive hook for Calm's app-wide "Dim everything" switch on mobile. */
export function useMobileCalmDim(learnerId?: string | null): {
  dimmed: boolean;
  setDimmed: (enabled: boolean) => void;
  toggleDimmed: () => boolean;
} {
  const [dimmed, setDimmedState] = React.useState<boolean>(() => readMobileCalmDim(learnerId));

  React.useEffect(() => {
    setDimmedState(readMobileCalmDim(learnerId));
    return subscribeMobileCalmDim(learnerId, setDimmedState);
  }, [learnerId]);

  const setDimmed = React.useCallback(
    (enabled: boolean) => {
      setDimmedState(enabled);
      writeMobileCalmDim(learnerId, enabled);
    },
    [learnerId],
  );

  const toggleDimmed = React.useCallback(() => {
    const next = !readMobileCalmDim(learnerId);
    setDimmedState(next);
    writeMobileCalmDim(learnerId, next);
    return next;
  }, [learnerId]);

  return { dimmed, setDimmed, toggleDimmed };
}

/** Reset the in-memory Calm dim store (tests only). */
export function _resetMobileCalmDimForTests(): void {
  stateByLearner.clear();
  for (const subs of listenersByLearner.values()) {
    for (const cb of subs) cb(false);
  }
}

/**
 * Trigger a subtle native haptic cue ONLY when the learner enabled haptics and
 * neither reducedMotion nor photosensitivity prohibits it.
 */
export function triggerMobileHaptic(
  hapticsEnabled: boolean,
  options: { reducedMotion?: boolean; photosensitive?: boolean; durationMs?: number } = {},
): boolean {
  if (!hapticsEnabled || options.reducedMotion || options.photosensitive) return false;
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
  if (typeof Vibration?.vibrate !== "function") return false;
  try {
    Vibration.vibrate(options.durationMs ?? 25);
    return true;
  } catch {
    return false;
  }
}
