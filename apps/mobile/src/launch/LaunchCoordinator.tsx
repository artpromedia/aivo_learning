import React from "react";
import { AccessibilityInfo, findNodeHandle, InteractionManager, View } from "react-native";
import type { Text } from "react-native";
import { releaseNative } from "./nativeLaunch";
import { StatusBar } from "expo-status-bar";
import { LaunchContext, LaunchHeading, type LaunchProblem } from "./launchContext";
import { LaunchSurface, LAUNCH_CANVAS } from "./LaunchSurface";
import { launchFrame, LAUNCH_RETRY_MS, SLOW_LAUNCH_MS } from "./launchState";

const noop = () => {};
export function LaunchCoordinator({ children, onOpened }: { children: React.ReactNode; onOpened: () => void }) {
  const [attempt, setAttempt] = React.useState(0);
  const [opened, setOpened] = React.useState(false);
  const [elapsedMs, setElapsed] = React.useState(0);
  const [problem, setProblem] = React.useState<LaunchProblem>("pending");
  const [signIn, setSignInState] = React.useState<(() => void) | null>(null);
  const setSignIn = React.useCallback((action: (() => void) | null) => setSignInState(() => action), []);
  const destinationLayout = React.useCallback(() => { releaseNative(); setOpened(true); }, []);
  const heading = React.useRef<Text | null>(null);
  const rememberHeading = React.useCallback((node: Text | null) => {
    if (node && !heading.current) heading.current = node;
  }, []);
  React.useEffect(() => {
    if (opened) return;
    const slow = setTimeout(() => setElapsed(SLOW_LAUNCH_MS), SLOW_LAUNCH_MS);
    const timeout = setTimeout(() => setElapsed(LAUNCH_RETRY_MS), LAUNCH_RETRY_MS);
    return () => { clearTimeout(slow); clearTimeout(timeout); };
  }, [attempt, opened]);
  React.useEffect(() => {
    if (!opened) return;
    const task = InteractionManager.runAfterInteractions(() => {
      const tag = findNodeHandle(heading.current);
      if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
      onOpened();
    });
    return () => task.cancel();
  }, [opened, onOpened]);
  const retry = () => {
    setElapsed(0);
    setProblem("pending");
    setSignIn(null);
    setAttempt(n => n + 1);
  };
  const frame = launchFrame({ ready: opened, elapsedMs, offline: problem === "offline", failed: problem === "failed" });
  const value = React.useMemo(() => ({ attempt, opened, setProblem, setSignIn, destinationLayout }), [attempt, opened, setSignIn, destinationLayout]);
  return <LaunchContext.Provider value={value}><View style={{ flex: 1, backgroundColor: LAUNCH_CANVAS }}>
    <StatusBar style="dark" animated={false} />
    <View style={{ flex: 1 }} accessibilityElementsHidden={!opened} importantForAccessibility={opened ? "auto" : "no-hide-descendants"} pointerEvents={opened ? "auto" : "none"}>
      <LaunchHeading.Provider value={opened ? null : rememberHeading}>{children}</LaunchHeading.Provider>
    </View>
    {frame === "ready" ? null : <LaunchSurface frame={frame} onRetry={retry} onSignIn={signIn ?? undefined} onLayout={frame === "waiting" ? noop : releaseNative} />}
  </View></LaunchContext.Provider>;
}
