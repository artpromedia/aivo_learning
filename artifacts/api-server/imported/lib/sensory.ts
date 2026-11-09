/**
 * Sensory display mode ΓÇö a global, low-stimulation preference for neurodiverse users.
 * Applied as `data-sensory` on <html> (see the FOUC guard in src/app/layout.tsx and the
 * CSS variants in globals.css) and persisted to localStorage so it survives reloads.
 * Client-only: every function no-ops during SSR.
 */
export const SENSORY_MODES = ["calm", "standard", "focus"] as const;
export type SensoryMode = (typeof SENSORY_MODES)[number];

export const SENSORY_STORAGE_KEY = "aivo_sensory";
export const DEFAULT_SENSORY: SensoryMode = "calm";

export function isSensoryMode(v: string | null | undefined): v is SensoryMode {
  return !!v && (SENSORY_MODES as readonly string[]).includes(v);
}

/** Read the active mode from the live <html> attribute, falling back to storage, then default. */
export function readSensory(): SensoryMode {
  if (typeof document === "undefined") return DEFAULT_SENSORY;
  const fromDom = document.documentElement.dataset.sensory;
  if (isSensoryMode(fromDom)) return fromDom;
  try {
    const fromStore = localStorage.getItem(SENSORY_STORAGE_KEY);
    if (isSensoryMode(fromStore)) return fromStore;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_SENSORY;
}

/** Apply a mode to <html> and persist it. */
export function applySensory(mode: SensoryMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.sensory = mode;
  try {
    localStorage.setItem(SENSORY_STORAGE_KEY, mode);
  } catch {
    /* storage unavailable */
  }
}
