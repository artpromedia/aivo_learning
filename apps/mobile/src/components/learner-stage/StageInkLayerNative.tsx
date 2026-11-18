import * as React from "react";
import { AppState, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import * as Crypto from "expo-crypto";
import { contentTransform, type InkDraft, type StagePoint } from "@aivo/stage-runtime/learner";
import { StagePointer } from "../../../modules/stage-pointer/src/StagePointer";
import { createNativePointerInput } from "./pointerInputNative";

interface Props { draft: InkDraft; enabled: boolean; label: string; color: string; onStart(id: string): void; onEnd(id: string, stroke: InkDraft["strokes"][number] | null): void; onErase?(path: readonly StagePoint[]): void }
const pathData = (points: readonly StagePoint[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x * 1280},${p.y * 800}`).join(" ");
export function StageInkLayerNative(props: Props) {
  const latest = React.useRef(props); latest.current = props;
  const size = React.useRef({ left: 0, top: 0, width: 1280, height: 800 });
  const [live, setLive] = React.useState<readonly StagePoint[]>([]);
  const adapter = React.useMemo(() => createNativePointerInput({
    bounds: () => contentTransform(size.current), enabled: () => latest.current.enabled, id: Crypto.randomUUID,
    start: (id) => latest.current.onStart(id), frame: (points) => setLive([...points]),
    end: (id, pointer, points) => { setLive([]); latest.current.onEnd(id, points ? { strokeId: id, pointer, points: [...points] } : null); },
    erase: (points) => latest.current.onErase?.(points),
  }), []);
  React.useEffect(() => { const listener = AppState.addEventListener("change", (state) => { if (state !== "active") adapter.cancel(); }); return () => { adapter.cancel(); listener.remove(); }; }, [adapter]);
  React.useEffect(() => { if (!props.enabled) adapter.cancel(); }, [props.enabled, adapter]);
  return <View style={StyleSheet.absoluteFill} pointerEvents={props.enabled ? "auto" : "none"} onLayout={(e) => { adapter.cancel(); size.current = { left: 0, top: 0, width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height }; }}>
    <Svg width="100%" height="100%" viewBox="0 0 1280 800" pointerEvents="none" accessible accessibilityLabel={props.label}>
      {props.draft.strokes.map((s) => s.points.length === 1 ? <Circle key={s.strokeId} cx={s.points[0].x * 1280} cy={s.points[0].y * 800} r={3} fill={props.color} /> : <Path key={s.strokeId} d={pathData(s.points)} fill="none" stroke={props.color} strokeWidth={s.pointer === "unknown" ? 3 : 4} strokeLinecap="round" strokeLinejoin="round" />)}
      <Path d={pathData(live)} fill="none" stroke={props.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
    <StagePointer enabled={props.enabled} onSample={adapter.accept} style={StyleSheet.absoluteFill} />
  </View>;
}
