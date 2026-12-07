"use client";

/**
 * AG6 (CS3, CS7) — App-wide Calm "Dim everything" store, low-stimulation
 * resolution, sensory adaptation CSS variables, and web haptic cue helper.
 *
 * Calm's "Dim everything" switch persists per learner in localStorage (and
 * broadcasts an in-tab CustomEvent) so toggling it in Calm dims the ENTIRE
 * learner app (Today, Lesson, Studio, Calm, Complete) until explicitly turned
 * off. Stored profile settings (`lowStimulation`, `photosensitive`,
 * `cviPresentation`, sensory hyper-sensitivity) combine with it through the
 * canonical `@aivo/accessibility-contract` helpers.
 */
import * as React from "react";
import {
  ACCESS_SUPPORT_DEFAULTS,
  ACCESS_SUPPORT_FIELDS,
  learnerRenderSettings,
  lowStimulationApplies,
  mergeAccessSupportSettings,
  type AccessSupportSettings,
  type LearnerRenderSettings,
  type StoredSensoryProfile,
} from "@aivo/accessibility-contract";
import {
  deriveSensoryAdaptations,
  sensoryCSSVars,
  toStageFunctioningLevel,
  toStageSensoryProfile,
} from "@aivo/stage-runtime";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { setDefaultSpeechRate } from "@/lib/speechRate";
import {
  resolveAccessibilityProfile,
  type AccessibilityProfile,
} from "@/lib/a11y/accessibility-profile";

const CALM_DIM_PREFIX = "aivo.calm.dimEverything.v1:";
const CALM_DIM_EVENT = "aivo:calm-dim-change";
const DEFAULT_SCOPE = "__default__";

function dimKey(learnerId: string | undefined): string {
  return `${CALM_DIM_PREFIX}${learnerId && learnerId.trim() ? learnerId.trim() : DEFAULT_SCOPE}`;
}

export function readCalmDimEverything(learnerId: string | undefined): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(dimKey(learnerId)) === "1";
  } catch {
    return false;
  }
}

export function writeCalmDimEverything(learnerId: string | undefined, enabled: boolean): void {
  if (typeof window === "undefined") return;
  const key = dimKey(learnerId);
  try {
    if (enabled) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable (private mode / quota); still notify live listeners.
  }
  try {
    window.dispatchEvent(new CustomEvent(CALM_DIM_EVENT, { detail: { key, enabled } }));
  } catch {
    // Ignore environments without CustomEvent.
  }
}

export function subscribeCalmDimEverything(
  learnerId: string | undefined,
  onChange: (enabled: boolean) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const key = dimKey(learnerId);
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<{ key?: string; enabled?: boolean }>).detail;
    if (!detail || detail.key === key) {
      onChange(typeof detail?.enabled === "boolean" ? detail.enabled : readCalmDimEverything(learnerId));
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      onChange(readCalmDimEverything(learnerId));
    }
  };
  window.addEventListener(CALM_DIM_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CALM_DIM_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Reactive hook for Calm's app-wide "Dim everything" switch.
 * Persists across navigation (Calm -> Today / Lesson / Studio) until undone.
 */
export function useCalmDimEverything(learnerId: string | undefined): {
  dimmed: boolean;
  setDimmed: (enabled: boolean) => void;
  toggleDimmed: () => boolean;
} {
  const [dimmed, setDimmedState] = React.useState<boolean>(() => readCalmDimEverything(learnerId));

  React.useEffect(() => {
    setDimmedState(readCalmDimEverything(learnerId));
    return subscribeCalmDimEverything(learnerId, setDimmedState);
  }, [learnerId]);

  const setDimmed = React.useCallback(
    (enabled: boolean) => {
      setDimmedState(enabled);
      writeCalmDimEverything(learnerId, enabled);
    },
    [learnerId],
  );

  const toggleDimmed = React.useCallback(() => {
    const next = !readCalmDimEverything(learnerId);
    setDimmedState(next);
    writeCalmDimEverything(learnerId, next);
    return next;
  }, [learnerId]);

  return { dimmed, setDimmed, toggleDimmed };
}

/** Extract canonical AccessSupportSettings from an untrusted prefs blob. */
export function resolveWebAccessSupport(rawPrefs: unknown): AccessSupportSettings {
  if (!rawPrefs || typeof rawPrefs !== "object" || Array.isArray(rawPrefs)) {
    return { ...ACCESS_SUPPORT_DEFAULTS };
  }
  const source = rawPrefs as Record<string, unknown>;
  const persistent: Record<string, unknown> = {};
  for (const field of ACCESS_SUPPORT_FIELDS) {
    if (field in source) persistent[field] = source[field];
  }
  return mergeAccessSupportSettings({
    floor: {},
    persistent: persistent as Partial<AccessSupportSettings>,
    session: {},
  });
}

/**
 * Resolve learner render settings + protective flags from raw stored prefs and
 * optional sensory profile using the shared `@aivo/accessibility-contract`.
 */
export function resolveWebRenderState(
  rawPrefs: unknown,
  sensory?: StoredSensoryProfile | null,
): {
  renderSettings: LearnerRenderSettings;
  accessSupport: AccessSupportSettings;
} {
  const accessSupport = resolveWebAccessSupport(rawPrefs);
  const renderSettings = learnerRenderSettings(rawPrefs, sensory);
  return {
    renderSettings: {
      ...renderSettings,
      lowStimulation: renderSettings.lowStimulation || lowStimulationApplies(accessSupport),
    },
    accessSupport,
  };
}

/**
 * Derive `@aivo/stage-runtime` sensory CSS custom properties for any learner
 * surface (LearnerAppShell, LessonShellClient, LearnerStageFrame, Studio).
 */
export function deriveWebSensoryCssVars(input: {
  sensory?: Partial<Record<string, string>> | null;
  functioningLevel?: string | null;
  lowStimulation?: boolean;
  reducedMotion?: boolean;
  photosensitive?: boolean;
}): Record<string, string> {
  const calmMotion = Boolean(input.lowStimulation || input.reducedMotion || input.photosensitive);
  const adaptations = deriveSensoryAdaptations(toStageSensoryProfile(input.sensory), {
    functioningLevel: toStageFunctioningLevel(input.functioningLevel),
    motionScale: calmMotion ? 0 : 1,
    lowStimulation: Boolean(input.lowStimulation),
    photosensitive: Boolean(input.photosensitive),
  });
  return sensoryCSSVars(adaptations);
}

const DEFAULT_RENDER_SETTINGS: LearnerRenderSettings = {
  dyslexiaFont: false,
  lowStimulation: false,
  hapticsEnabled: false,
  extraHints: false,
};

/**
 * Fetches the learner's canonical accessibility preferences and derives
 * {@link LearnerRenderSettings} and {@link AccessSupportSettings}
 * (`lowStimulation`, `photosensitive`, `cviPresentation`, `hapticsEnabled`,
 * `extraHints`). Safe in environments where `fetch` is unavailable or returns
 * non-JSON (falls back cleanly to defaults).
 */
export function useLearnerRenderSettings(
  learnerId: string | undefined,
  sensory?: StoredSensoryProfile | null,
): {
  profile: AccessibilityProfile | null;
  renderSettings: LearnerRenderSettings;
  accessSupport: AccessSupportSettings;
  checkWhenUnresponsive: boolean;
} {
  const [fetched, setFetched] = React.useState<{
    learnerId: string;
    profile: AccessibilityProfile;
    rawPrefs: Record<string, unknown>;
  } | null>(null);

  React.useEffect(() => {
    if (!learnerId || typeof fetch !== "function") {
      setFetched(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/bff/assessment/api/assessments/accessibility-preferences/${encodeURIComponent(learnerId)}`),
          { headers: { accept: "application/json", ...authHeaders() } },
        );
        if (!res || !res.ok || typeof res.json !== "function") return;
        const body = (await res.json()) as { prefs?: unknown } | null;
        if (!body || body.prefs == null) {
          if (!cancelled) setFetched(null);
          return;
        }
        const rawPrefs =
          typeof body.prefs === "object" && !Array.isArray(body.prefs)
            ? (body.prefs as Record<string, unknown>)
            : {};
        if (!cancelled) {
          setFetched({
            learnerId,
            profile: resolveAccessibilityProfile(body.prefs),
            rawPrefs,
          });
        }
      } catch {
        // Offline / mocked environment -> defaults.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  const current = fetched?.learnerId === learnerId ? fetched : null;
  const resolved = React.useMemo(() => {
    if (!current && !sensory) {
      return {
        profile: null,
        renderSettings: DEFAULT_RENDER_SETTINGS,
        accessSupport: ACCESS_SUPPORT_DEFAULTS,
        checkWhenUnresponsive: false,
      };
    }
    const { renderSettings, accessSupport } = resolveWebRenderState(current?.rawPrefs ?? null, sensory);
    const raw = current?.rawPrefs;
    const healthSafety =
      raw && typeof raw.healthSafety === "object" && raw.healthSafety !== null
        ? (raw.healthSafety as Record<string, unknown>)
        : null;
    const checkWhenUnresponsive = Boolean(
      raw?.checkWhenUnresponsive === true || healthSafety?.checkWhenUnresponsive === true,
    );
    return {
      profile: current?.profile ?? null,
      renderSettings,
      accessSupport,
      checkWhenUnresponsive,
    };
  }, [current, sensory]);

  React.useEffect(() => {
    setDefaultSpeechRate(resolved.accessSupport.readAloudRate);
  }, [resolved.accessSupport.readAloudRate]);

  return resolved;
}

/**
 * Fire a gentle haptic cue on web devices that support the Vibration API,
 * strictly gated by `hapticsEnabled` and safety flags (`reducedMotion`,
 * `photosensitive`). Returns `true` if vibration was invoked.
 */
export function triggerWebHaptic(
  hapticsEnabled: boolean,
  options: { reducedMotion?: boolean; photosensitive?: boolean; durationMs?: number } = {},
): boolean {
  if (!hapticsEnabled || options.reducedMotion || options.photosensitive) return false;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  try {
    navigator.vibrate(options.durationMs ?? 25);
    return true;
  } catch {
    return false;
  }
}
