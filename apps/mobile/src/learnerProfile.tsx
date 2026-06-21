import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { TIERS, a11yFor, type TierId, type TierTheme, type SupportLevel, type A11ySettings } from "@mobile/tierTheme";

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
  theme: TierTheme;
  a11y: A11ySettings;
}

const Ctx = React.createContext<LearnerProfileState | null>(null);

/** Wraps the learner group: resolves age-tier theme + functioning-level accessibility settings. */
export function LearnerProfileProvider({
  children,
  initialTier = "early",
  initialLevel = 1,
}: {
  children: React.ReactNode;
  initialTier?: TierId;
  initialLevel?: SupportLevel;
}) {
  const [tierId, setTierId] = React.useState<TierId>(initialTier);
  const [level, setLevel] = React.useState<SupportLevel>(initialLevel);
  const [scanning, setScanning] = React.useState(false);
  const [audioFirst, setAudioFirst] = React.useState(false);
  const [systemReduceMotion, setSystemReduceMotion] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (active) setSystemReduceMotion(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setSystemReduceMotion(!!v));
    return () => { active = false; sub?.remove?.(); };
  }, []);

  const value = React.useMemo<LearnerProfileState>(
    () => ({ tierId, setTierId, level, setLevel, scanning, setScanning, audioFirst, setAudioFirst, theme: TIERS[tierId], a11y: a11yFor(level, systemReduceMotion) }),
    [tierId, level, scanning, audioFirst, systemReduceMotion],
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
    theme: TIERS.early, a11y: a11yFor(1),
  };
}
