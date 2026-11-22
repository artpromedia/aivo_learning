import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { placeItem, type ShowMePlan } from "@aivo/stage-engine/scene-engine";
import { C, RADIUS } from "@mobile/theme";

export function StageShowMeTrace({ plan, reducedMotion, width, height, itemSize }: { plan: ShowMePlan; reducedMotion: boolean; width: number; height: number; itemSize: number }) {
  const [progress, setProgress] = React.useState({ plan, count: reducedMotion ? plan.moves.length : 0, finished: reducedMotion });
  React.useEffect(() => {
    if (reducedMotion) { setProgress({ plan, count: plan.moves.length, finished: true }); return; }
    setProgress({ plan, count: 0, finished: false });
    const timers = plan.moves.map((_, index) => setTimeout(() => setProgress({ plan, count: index + 1, finished: false }), 620 * (index + 1)));
    timers.push(setTimeout(() => setProgress({ plan, count: plan.moves.length, finished: true }), 620 * plan.moves.length + 400));
    return () => timers.forEach(clearTimeout);
  }, [plan, reducedMotion]);
  const current = progress.plan === plan ? progress : { count: 0, finished: false };
  const moves = plan.moves.slice(0, current.count);
  const board = moves.reduce((state, move) => { const placed = placeItem(state, move.id, move.zone); return placed.ok ? placed.state : state; }, plan.state);
  return <View testID="stage-show-me-trace" pointerEvents="none" style={StyleSheet.absoluteFill}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{moves.map((move) => {
      const item = board.items.find((item) => item.id === move.id);
      return item ? <View key={item.id} testID={`stage-show-me-${item.id}`} style={{ position: "absolute", left: item.position.x / 100 * width - itemSize / 2, top: item.position.y / 100 * height - itemSize / 2, width: itemSize, height: itemSize, borderRadius: RADIUS.lg, backgroundColor: C.assistantWash, borderColor: C.primary, borderWidth: 2, opacity: .7, justifyContent: "center", alignItems: "center" }}><Text style={{ color: C.ink }}>{item.label}</Text></View> : null;
    })}</View>
    {current.finished && <Text testID="stage-show-me-closing" accessibilityLiveRegion="polite" style={{ position: "absolute", bottom: 0, color: C.ink, backgroundColor: C.bg }}>{plan.closing}</Text>}
  </View>;
}
