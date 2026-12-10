import React from "react";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { AccessibilityInfo, findNodeHandle, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocale } from "@mobile/i18n";
import { launchCopy } from "./launchCopy";
import type { LaunchFrame } from "./launchState";

// Match the compiled native splash before reading a saved workspace theme.
const C = NATIVE_TOKENS.color;
export const LAUNCH_CANVAS = C.launchCanvas;

export function LaunchSurface({ frame, onLayout, onRetry, onSignIn }: {
  frame: Exclude<LaunchFrame, "ready">;
  onLayout: () => void;
  onRetry: () => void;
  onSignIn?: () => void;
}) {
  const { locale, dir } = useLocale();
  const copy = launchCopy[locale];
  const heading = React.useRef<Text>(null);
  const status = frame === "waiting" ? null : copy[frame];
  React.useEffect(() => {
    if (!status) return;
    if (frame === "slow") {
      // Android's polite live region handles this without interrupting speech.
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(status, { queue: true });
    } else {
      const id = findNodeHandle(heading.current);
      if (id != null) AccessibilityInfo.setAccessibilityFocus(id);
    }
  }, [frame, status]);
  const mark = <Image accessible={false} importantForAccessibility="no" resizeMode="contain"
    style={s.mark} source={require("../../assets/launch/aivo-launch-ios.png")} />;
  return <View key={frame} testID={`launch-${frame}`} collapsable={false} onLayout={onLayout} style={s.canvas}>
    {frame === "waiting" ? mark : <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.content}>
        {mark}
        <Text ref={heading} accessibilityRole="header" accessibilityLiveRegion={frame === "slow" ? "polite" : "none"}
          style={[s.title, { writingDirection: dir }]}>{status}</Text>
        {frame === "slow" ? null : <>
          <Text style={[s.detail, { writingDirection: dir }]}>{frame === "offline" ? copy.reconnect : copy.restore}</Text>
          <Pressable testID="launch-retry" accessibilityRole="button" onPress={onRetry} style={s.retry}>
            <Text style={s.retryText}>{copy.retry}</Text>
          </Pressable>
          {frame === "failed" && onSignIn ? <Pressable testID="launch-sign-in" accessibilityRole="button" onPress={onSignIn} style={s.secondary}>
            <Text style={s.secondaryText}>{copy.signIn}</Text>
          </Pressable> : null}
        </>}
      </ScrollView>
    </SafeAreaView>}
  </View>;
}
const s = StyleSheet.create({
  canvas: { ...StyleSheet.absoluteFillObject, backgroundColor: LAUNCH_CANVAS, justifyContent: "center", alignItems: "center" },
  safe: { flex: 1, alignSelf: "stretch" },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  mark: { width: 128, height: 128 },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center", color: C.launchText },
  detail: { fontSize: 17, textAlign: "center", color: C.launchText },
  retry: { minHeight: NATIVE_TOKENS.access.adultTarget, justifyContent: "center", marginTop: 12, paddingHorizontal: 24, borderRadius: NATIVE_TOKENS.access.buttonRadius, backgroundColor: NATIVE_TOKENS.access.accent },
  retryText: { color: C.actionFg, fontSize: 17, fontWeight: "700", textAlign: "center" },
  secondary: { minHeight: NATIVE_TOKENS.access.adultTarget, paddingHorizontal: 16, justifyContent: "center" },
  secondaryText: { fontSize: 17, color: C.launchSecondaryActionText, textAlign: "center", fontWeight: "600" },
});
