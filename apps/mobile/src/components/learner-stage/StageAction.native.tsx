import * as React from "react";
import { Pressable, Text, type View } from "react-native";
import { LEARNER_STAGE_TOKENS as T, NATIVE_TOKENS } from "@aivo/design-tokens";
import type { StageActionProps, StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { RADIUS, WARM_CHROME } from "@mobile/theme";
import { ScanTarget } from "@mobile/components/SwitchScan";
import type { PressIntent } from "../../../../../packages/stage-ui/src/learner-stage-types";

export function StageAction({ actionId, children, label, primary, disabled, busy: operationBusy, minimumTarget, onPress, onFocus, expanded, selected, preferences, focusRef, warmPrimary }: StageActionProps<React.ReactNode> & { preferences: StagePreferences; focusRef?: React.Ref<View>; warmPrimary?: boolean }) {
  const pending = React.useRef(false);
  const [busy, setBusy] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const palette = T.themes[preferences.theme];
  const action = warmPrimary && primary && preferences.theme === "light" ? WARM_CHROME?.action : undefined;
  const activate = async (source: PressIntent["source"]) => {
      if (pending.current || disabled || operationBusy) return;
      pending.current = true; setBusy(true);
      try { await onPress({ actionId, source }); }
      finally { pending.current = false; setBusy(false); }
  };
  return <ScanTarget asChild enabled={!disabled && !operationBusy} onActivate={() => void activate("assistive")} label={label} radius={RADIUS.lg}><Pressable ref={focusRef} testID={actionId} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled || !!operationBusy, busy: busy || !!operationBusy, expanded, selected }}
    disabled={disabled} onFocus={() => { setFocused(true); onFocus?.(); }} onBlur={() => setFocused(false)} onPress={() => activate("unknown")} style={({ pressed }) => ({ minWidth: Math.max(T.geometry.target, minimumTarget ?? 0),
      minHeight: Math.max(primary && preferences.band === "early" ? T.geometry.earlyPrimary : T.geometry.target, minimumTarget ?? 0),
      paddingHorizontal: T.geometry.compactInset, paddingVertical: action ? 8 : undefined, justifyContent: "center", alignItems: "center", borderWidth: action ? 1 : 2,
      borderRadius: action?.radius ?? RADIUS.lg, borderColor: action?.background ?? palette.border,
      backgroundColor: action ? (pressed ? action.pressed : action.background) : primary ? palette.accent : palette.card,
      outlineColor: action?.focus ?? palette.border, outlineStyle: "solid", outlineWidth: focused ? T.geometry.focusWidth : 0, outlineOffset: T.geometry.focusOffset,
      opacity: disabled ? .6 : (pressed && !action) || busy ? .8 : 1 })}>
    <Text style={{ color: action?.foreground ?? (primary ? palette.onAccent : palette.ink), fontFamily: action?.font ?? NATIVE_TOKENS.fontWarm.body,
      textAlign: action ? "center" : undefined,
      fontSize: T.type.control, lineHeight: T.type.controlLine }}>{children}</Text>
  </Pressable></ScanTarget>;
}
