import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { TIERS, a11yFor, tierForGrade, type TierId, type TierTheme, type SupportLevel, type A11ySettings } from "@mobile/tierTheme";
import {
  ACCESSIBILITY_DEFAULTS,
  ACCESS_SUPPORT_DEFAULTS,
  ACCESS_SUPPORT_FIELDS,
  clampScanDelayMs,
  learnerRenderSettings,
  lowStimulationApplies,
  mergeAccessSupportSettings,
  type AccessSupportSettings,
  type AccessibilityProfile,
} from "@aivo/accessibility-contract";
import { SAFE_UNKNOWN_DENSITY, isLearnerPresentationProfile, type LearnerPresentationMode } from "@aivo/learner-ui/presentation";
import { SUPPORT_LEVEL_BY_PROFILE, SUPPORT_PROFILE_BY_LEVEL } from "@/components/home/contract";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { LearnerReadingProvider } from "@mobile/components/ApprovedType";
import { useMobileCalmDim } from "@mobile/lib/lowStimulation";
import { setSpeechRate } from "@mobile/speak";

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
  /** App-wide low-stimulation state: Calm "Dim everything" OR stored lowStimulation/photosensitive/CVI (AG6). */
  lowStimulation: boolean;
  /** Calm "Dim everything" toggle persisted across all mobile learner screens until undone. */
  calmDimmed: boolean;
  setCalmDimmed: (v: boolean) => void;
  toggleCalmDimmed: () => boolean;
  /** Protective photosensitivity flag (adult-only off; never flashes or runs rapid motion). */
  photosensitive: boolean;
  /** Protective CVI presentation flag (adult-only off; implies low-stimulation). */
  cviPresentation: boolean;
  /** Learner haptic preference from canonical contract (CS7). */
  hapticsEnabled: boolean;
  setHapticsEnabled: (v: boolean) => void;
  /** Learner extra-hints preference from canonical contract (CS7). */
  extraHints: boolean;
  setExtraHints: (v: boolean) => void;
  /** Calm audio cues preference from canonical contract. */
  calmAudioCues: boolean;
  /** Quiet celebration preference from canonical contract. */
  quietCelebration: boolean;
  /** PX1 / AG15: select then confirm before submitting a lesson choice. */
  confirmBeforeSubmit: boolean;
  /** PX2 / AG15: saved read-aloud rate from canonical accessibility profile. */
  readAloudRate: number;
  /** HM2 / AG15: send unresponsive AdultAlert if idle check-in receives no answer. */
  checkWhenUnresponsive: boolean;
  /** AT3 / AG15: dwell duration in ms for eye-gaze / dwell-to-confirm. */
  dwellMs: number;
  /** AT3 / AG5: configured assistive input method (touch, switch_1, switch_2, eye_gaze, head_pointer, partner_assisted). */
  aacInputMethod: "touch" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer" | "partner_assisted";
  /** SE-18 / AG2-4: smaller chunks & relaxed pacing (matches web learnerDeliveryPrefs / lesson-shell store). */
  shorterSteps: boolean;
  setShorterSteps: (v: boolean) => void;
  /** SE-18 / AG2-4: periodic break reminders during lessons (matches web). */
  breakReminders: boolean;
  setBreakReminders: (v: boolean) => void;
  /** SE-18 / AG2-4: prefer keyboard / typed responses when no switch/AAC method overrides (matches web). */
  keyboardOptimized: boolean;
  setKeyboardOptimized: (v: boolean) => void;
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

type RawPrefsBlob = Partial<AccessibilityProfile> & Partial<AccessSupportSettings> & Record<string, unknown>;

async function fetchPrefs(learnerId: string): Promise<RawPrefsBlob | null> {
  try {
    const res = await fetch(apiUrl(`${PREFS_PATH}/${encodeURIComponent(learnerId)}`), {
      headers: { accept: "application/json", ...authHeaders() },
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as { prefs?: RawPrefsBlob | null } | null;
    return body?.prefs ?? null;
  } catch {
    return null;
  }
}

function extractAccessSupport(prefs: RawPrefsBlob): AccessSupportSettings {
  const persistent: Record<string, unknown> = {};
  for (const field of ACCESS_SUPPORT_FIELDS) {
    if (field in prefs) persistent[field] = prefs[field];
  }
  return mergeAccessSupportSettings({
    floor: {},
    persistent: persistent as Partial<AccessSupportSettings>,
    session: {},
  });
}

function pushPrefs(
  learnerId: string,
  patch: Partial<AccessibilityProfile> & Partial<AccessSupportSettings>,
): void {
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
  const [profileLowStimulation, setProfileLowStimulation] = React.useState(false);
  const [profileReducedMotion, setProfileReducedMotion] = React.useState(false);
  const [photosensitive, setPhotosensitive] = React.useState(false);
  const [cviPresentation, setCviPresentation] = React.useState(false);
  const [hapticsEnabled, setHapticsEnabledState] = React.useState(false);
  const [extraHints, setExtraHintsState] = React.useState(false);
  const [calmAudioCues, setCalmAudioCues] = React.useState(false);
  const [quietCelebration, setQuietCelebration] = React.useState(false);
  const [confirmBeforeSubmit, setConfirmBeforeSubmit] = React.useState<boolean>(ACCESS_SUPPORT_DEFAULTS.confirmBeforeSubmit);
  const [readAloudRate, setReadAloudRate] = React.useState<number>(ACCESS_SUPPORT_DEFAULTS.readAloudRate);
  const [checkWhenUnresponsive, setCheckWhenUnresponsive] = React.useState<boolean>(false);
  const [dwellMs, setDwellMs] = React.useState<number>(ACCESS_SUPPORT_DEFAULTS.dwellMs);
  const [aacInputMethod, setAacInputMethod] = React.useState<LearnerProfileState["aacInputMethod"]>("touch");
  const [shorterSteps, setShorterStepsState] = React.useState<boolean>(ACCESSIBILITY_DEFAULTS.shorterSteps);
  const [breakReminders, setBreakRemindersState] = React.useState<boolean>(ACCESSIBILITY_DEFAULTS.breakReminders);
  const [keyboardOptimized, setKeyboardOptimizedState] = React.useState<boolean>(ACCESSIBILITY_DEFAULTS.keyboardOptimized);
  const [systemReduceMotion, setSystemReduceMotion] = React.useState(false);
  const { dimmed: calmDimmed, setDimmed: setCalmDimmed, toggleDimmed: toggleCalmDimmed } =
    useMobileCalmDim(learnerId);

  React.useEffect(() => {
    setSpeechRate(readAloudRate);
  }, [readAloudRate]);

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
      const derived = learnerRenderSettings(prefs);
      const support = extractAccessSupport(prefs);
      const rawRecord = prefs as Record<string, unknown>;
      const healthSafety =
        rawRecord.healthSafety && typeof rawRecord.healthSafety === "object"
          ? (rawRecord.healthSafety as Record<string, unknown>)
          : null;
      if (typeof prefs.aacEnabled === "boolean") setScanningState(prefs.aacEnabled);
      if (
        prefs.aacInputMethod === "touch" ||
        prefs.aacInputMethod === "switch_1" ||
        prefs.aacInputMethod === "switch_2" ||
        prefs.aacInputMethod === "eye_gaze" ||
        prefs.aacInputMethod === "head_pointer" ||
        prefs.aacInputMethod === "partner_assisted"
      ) {
        setAacInputMethod(prefs.aacInputMethod);
      }
      if (typeof prefs.audioFirst === "boolean") setAudioFirstState(prefs.audioFirst);
      setDyslexiaFriendlyFontState(derived.dyslexiaFont);
      if (typeof prefs.largeText === "boolean") setLargeTextState(prefs.largeText);
      if (typeof prefs.aacScanDelayMs === "number") setScanDelayState(clampScanDelayMs(prefs.aacScanDelayMs));
      setProfileLowStimulation(derived.lowStimulation || lowStimulationApplies(support));
      setProfileReducedMotion(prefs.reducedMotion === true || support.photosensitive);
      setPhotosensitive(support.photosensitive);
      setCviPresentation(support.cviPresentation);
      setHapticsEnabledState(derived.hapticsEnabled);
      setExtraHintsState(derived.extraHints);
      setCalmAudioCues(prefs.calmAudioCues === true);
      setQuietCelebration(prefs.quietCelebration === true);
      setConfirmBeforeSubmit(support.confirmBeforeSubmit);
      setReadAloudRate(support.readAloudRate);
      setCheckWhenUnresponsive(
        rawRecord.checkWhenUnresponsive === true || healthSafety?.checkWhenUnresponsive === true,
      );
      setDwellMs(support.dwellMs);
      setShorterStepsState(prefs.shorterSteps === true);
      setBreakRemindersState(prefs.breakReminders === true);
      setKeyboardOptimizedState(prefs.keyboardOptimized === true);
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
  const setHapticsEnabled = React.useCallback((v: boolean) => {
    setHapticsEnabledState(v);
    if (learnerId) pushPrefs(learnerId, { hapticsEnabled: v });
  }, [learnerId]);
  const setExtraHints = React.useCallback((v: boolean) => {
    setExtraHintsState(v);
    if (learnerId) pushPrefs(learnerId, { extraHints: v });
  }, [learnerId]);
  const setShorterSteps = React.useCallback((v: boolean) => {
    setShorterStepsState(v);
    if (learnerId) pushPrefs(learnerId, { shorterSteps: v });
  }, [learnerId]);
  const setBreakReminders = React.useCallback((v: boolean) => {
    setBreakRemindersState(v);
    if (learnerId) pushPrefs(learnerId, { breakReminders: v });
  }, [learnerId]);
  const setKeyboardOptimized = React.useCallback((v: boolean) => {
    setKeyboardOptimizedState(v);
    if (learnerId) pushPrefs(learnerId, { keyboardOptimized: v });
  }, [learnerId]);

  const effectiveLowStimulation = calmDimmed || profileLowStimulation || photosensitive || cviPresentation;
  const effectiveReduceMotion = systemReduceMotion || profileReducedMotion || effectiveLowStimulation || photosensitive;

  const value = React.useMemo<LearnerProfileState>(
    () => {
      const baseA11y = isLearnerPresentationProfile(presentationMode)
        ? a11yFor(SUPPORT_LEVEL_BY_PROFILE[presentationMode], effectiveReduceMotion)
        : safeUnknownA11y(level, effectiveReduceMotion);
      const a11y: A11ySettings = effectiveLowStimulation || effectiveReduceMotion
        ? { ...baseA11y, reduceMotion: true, motionBudget: 0 }
        : baseA11y;
      return {
        tierId, setTierId, level, setLevel, presentationMode, setPresentationMode,
        scanning, setScanning, audioFirst, setAudioFirst,
        dyslexiaFriendlyFont, setDyslexiaFriendlyFont, largeText,
        scanDelayMs, setScanDelayMs,
        lowStimulation: effectiveLowStimulation,
        calmDimmed, setCalmDimmed, toggleCalmDimmed,
        photosensitive, cviPresentation,
        hapticsEnabled: hapticsEnabled && !photosensitive,
        setHapticsEnabled,
        extraHints, setExtraHints,
        calmAudioCues, quietCelebration: quietCelebration || effectiveLowStimulation,
        confirmBeforeSubmit,
        readAloudRate,
        checkWhenUnresponsive,
        dwellMs,
        aacInputMethod,
        shorterSteps, setShorterSteps,
        breakReminders, setBreakReminders,
        keyboardOptimized, setKeyboardOptimized,
        theme: TIERS[tierId],
        a11y,
      };
    },
    [
      tierId, setTierId, level, setLevel, presentationMode, setPresentationMode,
      scanning, setScanning, audioFirst, setAudioFirst,
      dyslexiaFriendlyFont, setDyslexiaFriendlyFont, largeText,
      scanDelayMs, setScanDelayMs,
      effectiveLowStimulation, effectiveReduceMotion,
      calmDimmed, setCalmDimmed, toggleCalmDimmed,
      photosensitive, cviPresentation,
      hapticsEnabled, setHapticsEnabled,
      extraHints, setExtraHints,
      calmAudioCues, quietCelebration,
      confirmBeforeSubmit, readAloudRate, checkWhenUnresponsive, dwellMs, aacInputMethod,
      shorterSteps, setShorterSteps, breakReminders, setBreakReminders, keyboardOptimized, setKeyboardOptimized,
    ],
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
    lowStimulation: ACCESS_SUPPORT_DEFAULTS.lowStimulation,
    calmDimmed: false, setCalmDimmed: () => {}, toggleCalmDimmed: () => false,
    photosensitive: ACCESS_SUPPORT_DEFAULTS.photosensitive,
    cviPresentation: ACCESS_SUPPORT_DEFAULTS.cviPresentation,
    hapticsEnabled: false, setHapticsEnabled: () => {},
    extraHints: false, setExtraHints: () => {},
    calmAudioCues: false, quietCelebration: false,
    confirmBeforeSubmit: ACCESS_SUPPORT_DEFAULTS.confirmBeforeSubmit,
    readAloudRate: ACCESS_SUPPORT_DEFAULTS.readAloudRate,
    checkWhenUnresponsive: false,
    dwellMs: ACCESS_SUPPORT_DEFAULTS.dwellMs,
    aacInputMethod: "touch",
    shorterSteps: ACCESSIBILITY_DEFAULTS.shorterSteps, setShorterSteps: () => {},
    breakReminders: ACCESSIBILITY_DEFAULTS.breakReminders, setBreakReminders: () => {},
    keyboardOptimized: ACCESSIBILITY_DEFAULTS.keyboardOptimized, setKeyboardOptimized: () => {},
    theme: TIERS.early, a11y: safeUnknownA11y(1, false),
  };
}
