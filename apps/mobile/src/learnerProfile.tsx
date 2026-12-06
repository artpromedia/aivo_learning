import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { TIERS, a11yFor, tierForGrade, type TierId, type TierTheme, type SupportLevel, type A11ySettings } from "@mobile/tierTheme";
import {
  ACCESSIBILITY_DEFAULTS,
  clampScanDelayMs,
  type AccessibilityProfile,
} from "@aivo/accessibility-contract";
import { SAFE_UNKNOWN_DENSITY, isLearnerPresentationProfile, type LearnerPresentationMode } from "@aivo/learner-ui/presentation";
import { SUPPORT_LEVEL_BY_PROFILE, SUPPORT_PROFILE_BY_LEVEL } from "@/components/home/contract";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { LearnerReadingProvider } from "@mobile/components/ApprovedType";

interface LearnerProfileState {
  tierId: TierId;
  setTierId: (t: TierId) => void;
  level: SupportLevel;
  setLevel: (l: SupportLevel) => void;
  /**
   * The resolved presentation mode (redesign D0). Defaults to "safe_unknown"
   * until the shell's profile resolution reports a real answer; the exposed
   * a11y settings derive from THIS, never from a level-1 guess.
   */
  presentationMode: LearnerPresentationMode;
  setPresentationMode: (mode: LearnerPresentationMode) => void;
  /** Single-switch scanning input for motor-access learners. */
  scanning: boolean;
  setScanning: (v: boolean) => void;
  /** Audio-first mode for low/non-verbal learners (speech + prominent listen affordances). */
  audioFirst: boolean;
  setAudioFirst: (v: boolean) => void;
  /** Dyslexia-friendly face (Atkinson Hyperlegible) from the canonical accessibility contract (AG2). */
  dyslexiaFriendlyFont: boolean;
  setDyslexiaFriendlyFont: (v: boolean) => void;
  /** Large text preference from the canonical accessibility contract. */
  largeText: boolean;
  /** Scan/dwell interval from the canonical contract (clamped, ms). */
  scanDelayMs: number;
  setScanDelayMs: (ms: number) => void;
  theme: TierTheme;
  a11y: A11ySettings;
}

/**
 * The a11y settings exposed while the presentation mode is NOT a known
 * profile (safe_unknown / unavailable): the shared safe density floor. 72px
 * minimum targets (a stricter picker choice stays stricter), motion budget 0,
 * nothing secondary or tertiary. The legacy level/label fields keep the
 * picker's current value; nothing renders them as a claim about the learner.
 * Nothing clinical is derived or cached here.
 */
function safeUnknownA11y(pickerLevel: SupportLevel, systemReduceMotion: boolean): A11ySettings {
  const base = a11yFor(pickerLevel, systemReduceMotion);
  return {
    ...base,
    hitTarget: Math.max(SAFE_UNKNOWN_DENSITY.hitTarget, base.hitTarget),
    motionBudget: SAFE_UNKNOWN_DENSITY.motionBudget,
    reduceMotion: true,
    showSecondary: SAFE_UNKNOWN_DENSITY.showSecondary,
    showTertiary: SAFE_UNKNOWN_DENSITY.showTertiary,
  };
}

const Ctx = React.createContext<LearnerProfileState | null>(null);

// Canonical accessibility-preference store (assessment-svc, shared with web's
// useLearnerReadingPrefs) · reached through the same BFF proxy as every other
// mobile read so the bearer token authorizes the learner.
const PREFS_PATH = "/api/bff/assessment/api/assessments/accessibility-preferences";

async function fetchPrefs(learnerId: string): Promise<Partial<AccessibilityProfile> | null> {
  try {
    const res = await fetch(apiUrl(`${PREFS_PATH}/${encodeURIComponent(learnerId)}`), {
      headers: { accept: "application/json", ...authHeaders() },
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as { prefs?: Partial<AccessibilityProfile> | null } | null;
    return body?.prefs ?? null;
  } catch {
    return null;
  }
}

function pushPrefs(learnerId: string, patch: Partial<AccessibilityProfile>): void {
  // Device-local application is immediate and genuinely functional; the write
  // makes the setting roam to other devices. Best-effort by design · a failed
  // sync never breaks the local accessibility control, and we make no UI claim
  // that the setting synced.
  void fetch(apiUrl(PREFS_PATH), {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...authHeaders() },
    body: JSON.stringify({ learnerId, ...patch }),
  }).catch(() => {});
}

/** Wraps the learner group: resolves age-tier theme + functioning-level
 *  accessibility settings, synced with the CANONICAL accessibility-preference
 *  contract (assessment-svc) so a setting made on any device follows the
 *  learner everywhere (A11-02). */
export function LearnerProfileProvider({
  children,
  initialTier,
  gradeBand,
  initialLevel = 1,
}: {
  children: React.ReactNode;
  initialTier?: TierId;
  gradeBand?: string | null;
  initialLevel?: SupportLevel;
}) {
  const { currentUser } = useApp();
  const learnerId = currentUser?.role === "learner" ? currentUser.userId : null;
  const userGradeBand =
    gradeBand ??
    ((currentUser as { gradeBand?: string | null } | null)?.gradeBand ?? undefined);
  const seededTier: TierId = initialTier ?? (userGradeBand ? tierForGrade(userGradeBand) : "early");
  const userChoseTierRef = React.useRef(Boolean(initialTier));
  const [tierId, setTierIdState] = React.useState<TierId>(seededTier);
  const setTierId = React.useCallback((next: TierId) => {
    userChoseTierRef.current = true;
    setTierIdState(next);
  }, []);
  const [level, setLevelState] = React.useState<SupportLevel>(initialLevel);
  // D0: the provider BOOTS in safe_unknown. Until the shell's presentation
  // resolution reports a real answer, the exposed a11y settings sit on the
  // safe floor (72px targets, motion budget 0) instead of the old level-1
  // least-supported default.
  const [presentationMode, setPresentationModeState] =
    React.useState<LearnerPresentationMode>("safe_unknown");
  const [scanning, setScanningState] = React.useState(false);
  const [audioFirst, setAudioFirstState] = React.useState(false);
  const [dyslexiaFriendlyFont, setDyslexiaFriendlyFontState] = React.useState(false);
  const [largeText, setLargeTextState] = React.useState(false);
  const [scanDelayMs, setScanDelayState] = React.useState<number>(ACCESSIBILITY_DEFAULTS.aacScanDelayMs);
  const [systemReduceMotion, setSystemReduceMotion] = React.useState(false);

  React.useEffect(() => {
    if (!userChoseTierRef.current && userGradeBand) {
      setTierIdState(tierForGrade(userGradeBand));
    }
  }, [userGradeBand]);

  React.useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (active) setSystemReduceMotion(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setSystemReduceMotion(!!v));
    return () => { active = false; sub?.remove?.(); };
  }, []);

  // Seed from the canonical store on sign-in so settings roam across devices,
  // and resolve the learner's grade band to seed the age-tier theme (RT-32).
  React.useEffect(() => {
    if (!learnerId) return;
    let alive = true;
    void fetchPrefs(learnerId).then((prefs) => {
      if (!alive || !prefs) return;
      if (typeof prefs.aacEnabled === "boolean") setScanningState(prefs.aacEnabled);
      if (typeof prefs.audioFirst === "boolean") setAudioFirstState(prefs.audioFirst);
      if (typeof prefs.dyslexiaFriendlyFont === "boolean") setDyslexiaFriendlyFontState(prefs.dyslexiaFriendlyFont);
      if (typeof prefs.largeText === "boolean") setLargeTextState(prefs.largeText);
      if (typeof prefs.aacScanDelayMs === "number") setScanDelayState(clampScanDelayMs(prefs.aacScanDelayMs));
    });
    if (!userChoseTierRef.current && !userGradeBand && typeof api?.getLearner === "function") {
      void Promise.resolve(api.getLearner(learnerId))
        .then((res) => {
          if (!alive || userChoseTierRef.current) return;
          if (res?.status === "success" && res.data?.gradeBand) {
            setTierIdState(tierForGrade(res.data.gradeBand));
          }
        })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [learnerId, userGradeBand]);

  // The header's legacy level picker and the shell's resolution both steer the
  // SAME dial, kept in sync in both directions: an explicit picker choice is
  // a known mode; a resolved known mode aligns the picker. Session-only React
  // state, nothing is persisted (no clinical caching).
  const setLevel = React.useCallback((l: SupportLevel) => {
    setLevelState(l);
    setPresentationModeState(SUPPORT_PROFILE_BY_LEVEL[l]);
  }, []);
  const setPresentationMode = React.useCallback((mode: LearnerPresentationMode) => {
    setPresentationModeState((prev) => (prev === mode ? prev : mode));
    if (isLearnerPresentationProfile(mode)) setLevelState(SUPPORT_LEVEL_BY_PROFILE[mode]);
  }, []);

  // Toggles apply locally at once (the control must work offline) and sync to
  // the canonical store so every other device picks them up.
  const setScanning = React.useCallback((v: boolean) => {
    setScanningState(v);
    if (learnerId) pushPrefs(learnerId, { aacEnabled: v, aacInputMethod: v ? "switch_1" : "touch" });
  }, [learnerId]);
  const setAudioFirst = React.useCallback((v: boolean) => {
    setAudioFirstState(v);
    if (learnerId) pushPrefs(learnerId, { audioFirst: v });
  }, [learnerId]);
  const setDyslexiaFriendlyFont = React.useCallback((v: boolean) => {
    setDyslexiaFriendlyFontState(v);
    if (learnerId) pushPrefs(learnerId, { dyslexiaFriendlyFont: v });
  }, [learnerId]);
  const setScanDelayMs = React.useCallback((ms: number) => {
    const clamped = clampScanDelayMs(ms);
    setScanDelayState(clamped);
    if (learnerId) pushPrefs(learnerId, { aacScanDelayMs: clamped });
  }, [learnerId]);

  const value = React.useMemo<LearnerProfileState>(
    () => ({
      tierId, setTierId, level, setLevel, presentationMode, setPresentationMode,
      scanning, setScanning, audioFirst, setAudioFirst,
      dyslexiaFriendlyFont, setDyslexiaFriendlyFont, largeText,
      scanDelayMs, setScanDelayMs,
      theme: TIERS[tierId],
      // D0: a11y follows the RESOLVED mode. A known profile keeps today's
      // exact level-derived settings; an unknown one sits on the safe floor.
      a11y: isLearnerPresentationProfile(presentationMode)
        ? a11yFor(SUPPORT_LEVEL_BY_PROFILE[presentationMode], systemReduceMotion)
        : safeUnknownA11y(level, systemReduceMotion),
    }),
    [tierId, setTierId, level, setLevel, presentationMode, setPresentationMode, scanning, setScanning, audioFirst, setAudioFirst, dyslexiaFriendlyFont, setDyslexiaFriendlyFont, largeText, scanDelayMs, setScanDelayMs, systemReduceMotion],
  );
  return (
    <Ctx.Provider value={value}>
      <LearnerReadingProvider dyslexiaFriendlyFont={dyslexiaFriendlyFont} largeText={largeText}>
        {children}
      </LearnerReadingProvider>
    </Ctx.Provider>
  );
}

/**
 * Active learner theme + a11y. Safe to call outside the provider. The
 * outside-provider fallback is SAFE-UNKNOWN shaped (72px targets, zero
 * motion), never the old least-supported level-1 default; the tier theme
 * stays the cosmetic "early" default (age register, not a support claim).
 */
export function useLearnerProfile(): LearnerProfileState {
  const v = React.useContext(Ctx);
  if (v) return v;
  return {
    tierId: "early", setTierId: () => {}, level: 1, setLevel: () => {},
    presentationMode: "safe_unknown", setPresentationMode: () => {},
    scanning: false, setScanning: () => {}, audioFirst: false, setAudioFirst: () => {},
    dyslexiaFriendlyFont: false, setDyslexiaFriendlyFont: () => {}, largeText: false,
    scanDelayMs: ACCESSIBILITY_DEFAULTS.aacScanDelayMs, setScanDelayMs: () => {},
    theme: TIERS.early, a11y: safeUnknownA11y(1, false),
  };
}
