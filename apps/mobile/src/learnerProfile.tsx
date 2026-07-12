import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { TIERS, a11yFor, type TierId, type TierTheme, type SupportLevel, type A11ySettings } from "@mobile/tierTheme";
import {
  ACCESSIBILITY_DEFAULTS,
  clampScanDelayMs,
  type AccessibilityProfile,
} from "@aivo/accessibility-contract";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { useApp } from "@mobile/AppContext";

interface LearnerProfileState {
  tierId: TierId;
  setTierId: (t: TierId) => void;
  level: SupportLevel;
  setLevel: (l: SupportLevel) => void;
  /** Single-switch scanning input for motor-access learners. */
  scanning: boolean;
  setScanning: (v: boolean) => void;
  /** Audio-first mode for low/non-verbal learners (speech + prominent listen affordances). */
  audioFirst: boolean;
  setAudioFirst: (v: boolean) => void;
  /** Scan/dwell interval from the canonical contract (clamped, ms). */
  scanDelayMs: number;
  setScanDelayMs: (ms: number) => void;
  theme: TierTheme;
  a11y: A11ySettings;
}

const Ctx = React.createContext<LearnerProfileState | null>(null);

// Canonical accessibility-preference store (assessment-svc, shared with web's
// useLearnerReadingPrefs) — reached through the same BFF proxy as every other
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
  // makes the setting roam to other devices. Best-effort by design — a failed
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
  initialTier = "early",
  initialLevel = 1,
}: {
  children: React.ReactNode;
  initialTier?: TierId;
  initialLevel?: SupportLevel;
}) {
  const { currentUser } = useApp();
  const learnerId = currentUser?.role === "learner" ? currentUser.userId : null;
  const [tierId, setTierId] = React.useState<TierId>(initialTier);
  const [level, setLevel] = React.useState<SupportLevel>(initialLevel);
  const [scanning, setScanningState] = React.useState(false);
  const [audioFirst, setAudioFirstState] = React.useState(false);
  const [scanDelayMs, setScanDelayState] = React.useState<number>(ACCESSIBILITY_DEFAULTS.aacScanDelayMs);
  const [systemReduceMotion, setSystemReduceMotion] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (active) setSystemReduceMotion(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setSystemReduceMotion(!!v));
    return () => { active = false; sub?.remove?.(); };
  }, []);

  // Seed from the canonical store on sign-in so settings roam across devices.
  React.useEffect(() => {
    if (!learnerId) return;
    let alive = true;
    void fetchPrefs(learnerId).then((prefs) => {
      if (!alive || !prefs) return;
      if (typeof prefs.aacEnabled === "boolean") setScanningState(prefs.aacEnabled);
      if (typeof prefs.audioFirst === "boolean") setAudioFirstState(prefs.audioFirst);
      if (typeof prefs.aacScanDelayMs === "number") setScanDelayState(clampScanDelayMs(prefs.aacScanDelayMs));
    });
    return () => { alive = false; };
  }, [learnerId]);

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
  const setScanDelayMs = React.useCallback((ms: number) => {
    const clamped = clampScanDelayMs(ms);
    setScanDelayState(clamped);
    if (learnerId) pushPrefs(learnerId, { aacScanDelayMs: clamped });
  }, [learnerId]);

  const value = React.useMemo<LearnerProfileState>(
    () => ({ tierId, setTierId, level, setLevel, scanning, setScanning, audioFirst, setAudioFirst, scanDelayMs, setScanDelayMs, theme: TIERS[tierId], a11y: a11yFor(level, systemReduceMotion) }),
    [tierId, level, scanning, setScanning, audioFirst, setAudioFirst, scanDelayMs, setScanDelayMs, systemReduceMotion],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Active learner theme + a11y. Safe to call outside the provider (falls back to early / level 1). */
export function useLearnerProfile(): LearnerProfileState {
  const v = React.useContext(Ctx);
  if (v) return v;
  return {
    tierId: "early", setTierId: () => {}, level: 1, setLevel: () => {},
    scanning: false, setScanning: () => {}, audioFirst: false, setAudioFirst: () => {},
    scanDelayMs: ACCESSIBILITY_DEFAULTS.aacScanDelayMs, setScanDelayMs: () => {},
    theme: TIERS.early, a11y: a11yFor(1),
  };
}
