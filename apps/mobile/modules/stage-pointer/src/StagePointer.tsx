import * as React from "react";
import { AppState, PanResponder, View, type ViewProps } from "react-native";
import { requireOptionalNativeModule, requireNativeViewManager } from "expo-modules-core";
import type { StagePointerEvent } from "../../../src/components/learner-stage/pointerInputNative";

type Props = ViewProps & { enabled: boolean; onSample(event: StagePointerEvent): void };
const module = requireOptionalNativeModule("StagePointer");
let TypedView: React.ComponentType<ViewProps & { onPointerSample(event: { nativeEvent: StagePointerEvent }): void }> | null = null;
try { if (module) TypedView = requireNativeViewManager("StagePointer"); } catch { /* Expo Go and older binaries */ }
/** Physical evidence is deliberately NOT implied by module registration. */
export const STAGE_POINTER_CAPABILITY = { typed: !!TypedView, physicalPenVerified: false } as const;
export function StagePointer({ enabled, onSample, ...props }: Props) {
  const latest = React.useRef({ enabled, onSample }); latest.current = { enabled, onSample };
  const cancel = () => latest.current.onSample({ phase: "cancel", pointerId: -1, pointerType: "unknown", samples: [] });
  // Cancellation is installed before this view is allowed to receive a gesture.
  React.useEffect(() => { const listener = AppState.addEventListener("change", (state) => { if (state !== "active") cancel(); }); return () => { cancel(); listener.remove(); }; }, []);
  React.useEffect(() => { if (!enabled) cancel(); }, [enabled]);
  const responder = React.useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => latest.current.enabled,
    onMoveShouldSetPanResponder: () => latest.current.enabled,
    onPanResponderGrant: ({ nativeEvent: e }) => latest.current.onSample({ phase: "down", pointerId: Number(e.identifier), pointerType: "unknown", samples: [{ x: e.locationX, y: e.locationY, tMs: e.timestamp }] }),
    onPanResponderMove: ({ nativeEvent: e }) => latest.current.onSample({ phase: "move", pointerId: Number(e.identifier), pointerType: "unknown", samples: [{ x: e.locationX, y: e.locationY, tMs: e.timestamp }] }),
    onPanResponderRelease: ({ nativeEvent: e }) => latest.current.onSample({ phase: "up", pointerId: Number(e.identifier), pointerType: "unknown", samples: [{ x: e.locationX, y: e.locationY, tMs: e.timestamp }] }),
    onPanResponderTerminate: cancel, onPanResponderTerminationRequest: () => true,
  }), []);
  // Until real device traces pass, ship only the explicitly labeled finger path.
  // TypedView is retained for device validation in a dev build; never label this as pen-ready.
  return <View {...props} pointerEvents={enabled ? "auto" : "none"} {...responder.panHandlers} />;
}
/** Dev/device-validation surface; not mounted by the rollout until physical evidence passes. */
export function TypedStagePointer({ onSample, enabled, ...props }: Props) {
  return TypedView ? <TypedView {...props} pointerEvents={enabled ? "auto" : "none"} onPointerSample={(e) => onSample(e.nativeEvent)} /> : <StagePointer {...props} enabled={enabled} onSample={onSample} />;
}
