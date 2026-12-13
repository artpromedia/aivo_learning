import * as React from "react";
import { AppState, View, type GestureResponderEvent, type ViewProps } from "react-native";
import { requireOptionalNativeModule, requireNativeViewManager } from "expo-modules-core";
import type { StagePointerEvent } from "../../../src/components/learner-stage/pointerInputNative";

type Props = ViewProps & { enabled: boolean; onSample(event: StagePointerEvent): void };
type NativeStagePointerView = React.ComponentType<
  ViewProps & { onPointerSample(event: { nativeEvent: StagePointerEvent }): void }
>;

function resolveTypedView(): NativeStagePointerView | null {
  try {
    const mod = requireOptionalNativeModule("StagePointer");
    if (!mod) return null;
    return requireNativeViewManager("StagePointer") as NativeStagePointerView;
  } catch {
    /* Expo Go and older binaries */
    return null;
  }
}

const TypedView = resolveTypedView();
/** Physical evidence is deliberately NOT implied by module registration. */
export const STAGE_POINTER_CAPABILITY = { typed: !!TypedView, physicalPenVerified: false } as const;

function sampleFromResponderEvent(event: GestureResponderEvent) {
  const e = event.nativeEvent as unknown as {
    identifier?: string | number;
    locationX: number;
    locationY: number;
    timestamp?: number;
    force?: number;
  };
  const pointerId = Number.isFinite(Number(e.identifier)) ? Number(e.identifier) : 1;
  const tMs = typeof e.timestamp === "number" && Number.isFinite(e.timestamp) ? e.timestamp : Date.now();
  const pressure =
    typeof e.force === "number" && Number.isFinite(e.force) && e.force > 0
      ? Math.min(1, e.force)
      : undefined;
  return {
    pointerId,
    sample: {
      x: e.locationX,
      y: e.locationY,
      tMs,
      ...(pressure !== undefined ? { pressure } : {}),
    },
  };
}

export function StagePointer({ enabled, onSample, ...props }: Props) {
  const latest = React.useRef({ enabled, onSample });
  latest.current = { enabled, onSample };
  const cancel = () =>
    latest.current.onSample({ phase: "cancel", pointerId: -1, pointerType: "unknown", samples: [] });
  // Cancellation is installed before this view is allowed to receive a gesture.
  React.useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") cancel();
    });
    return () => {
      cancel();
      listener.remove();
    };
  }, []);
  React.useEffect(() => {
    if (!enabled) cancel();
  }, [enabled]);
  // Until real device traces pass, ship only the explicitly labeled finger path.
  // TypedView is retained for device validation in a dev build; never label this as pen-ready.
  return (
    <View
      {...props}
      pointerEvents={enabled ? "auto" : "none"}
      onStartShouldSetResponder={() => latest.current.enabled}
      onMoveShouldSetResponder={() => latest.current.enabled}
      onResponderGrant={(event) => {
        const { pointerId, sample } = sampleFromResponderEvent(event);
        latest.current.onSample({ phase: "down", pointerId, pointerType: "unknown", samples: [sample] });
      }}
      onResponderMove={(event) => {
        const { pointerId, sample } = sampleFromResponderEvent(event);
        latest.current.onSample({ phase: "move", pointerId, pointerType: "unknown", samples: [sample] });
      }}
      onResponderRelease={(event) => {
        const { pointerId, sample } = sampleFromResponderEvent(event);
        latest.current.onSample({ phase: "up", pointerId, pointerType: "unknown", samples: [sample] });
      }}
      onResponderTerminate={cancel}
      onResponderTerminationRequest={() => true}
    />
  );
}

/** Native StagePointer surface for pads that can turn in; falls back to responder when native view is unavailable. */
export function TypedStagePointer({ onSample, enabled, ...props }: Props) {
  const NativeView = TypedView ?? resolveTypedView();
  return NativeView ? (
    <NativeView
      {...props}
      pointerEvents={enabled ? "auto" : "none"}
      onPointerSample={(e) => onSample(e.nativeEvent)}
    />
  ) : (
    <StagePointer {...props} enabled={enabled} onSample={onSample} />
  );
}
