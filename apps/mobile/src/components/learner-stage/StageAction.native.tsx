import * as React from "react";
import { Pressable, type View } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { StageActionProps, StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { RADIUS } from "@mobile/theme";
import { ScanTarget } from "@mobile/components/SwitchScan";
import type { PressIntent } from "../../../../../packages/stage-ui/src/learner-stage-types";

export function StageAction({ actionId, children, label, primary, disabled, busy: operationBusy, minimumTarget, onPress, onFocus, expanded, selected, preferences, focusRef }: StageActionProps<React.ReactNode> & { preferences: StagePreferences; focusRef?: React.Ref<View> }) {
  const pending = React.useRef(false);
  const [busy, setBusy] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const palette = T.themes[preferences.theme];
  const activate = async (source: PressIntent["source"]) => {
      if (pending.current || disabled || operationBusy) return;
      pending.current = true; setBusy(true);
      try { await onPress({ actionId, source }); }
      finally { pending.current = false; setBusy(false); }
  };
  const highContrast = preferences.theme === "high-contrast";
  return <ScanTarget asChild enabled={!disabled && !operationBusy} onActivate={() => void activate("assistive")} label={label} radius={RADIUS.pill}><Pressable ref={focusRef} testID={actionId} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled || !!operationBusy, busy: busy || !!operationBusy, expanded, selected }}
    disabled={disabled} onFocus={() => { setFocused(true); onFocus?.(); }} onBlur={() => setFocused(false)} onPress={() => activate("unknown")} style={({ pressed }) => ({ minWidth: Math.max(T.geometry.target, minimumTarget ?? 0),
      minHeight: Math.max(primary && preferences.band === "early" ? T.geometry.earlyPrimary : T.geometry.target, minimumTarget ?? 0),
      paddingHorizontal: 20, justifyContent: "center", alignItems: "center", borderWidth: primary || highContrast || selected ? 2 : 1.5,
      borderRadius: RADIUS.pill, borderColor: primary ? palette.accent : highContrast || selected ? palette.border : palette.line, backgroundColor: primary ? palette.accent : selected ? palette.coach : palette.card,
      outlineColor: palette.border, outlineStyle: "solid", outlineWidth: focused ? T.geometry.focusWidth : 0, outlineOffset: T.geometry.focusOffset,
      opacity: disabled ? .55 : pressed || busy ? .82 : 1 })}>
    <Text style={{ color: primary ? palette.onAccent : selected ? palette.accentDeep : palette.ink, fontFamily: "DMSans_700Bold",
      fontSize: T.type.control, lineHeight: T.type.controlLine }}>{children}</Text>
  </Pressable></ScanTarget>;
}
