import * as React from "react";
import {
  validateTeachingEvent,
  type TeachingEventPayloadMap,
  type TeachingShellEventType,
  type TeachingTelemetryEventType,
  type TeachingVariantId,
} from "@aivo/lesson-shell/client";

type TeachingEventHandler = (
  eventType: TeachingShellEventType,
  stepId: string | null,
  payload?: Record<string, unknown>,
) => void;

export interface TeachingCursorProps {
  initialCursor?: { stage: string; beat: number; variant?: TeachingVariantId | null } | null;
  onCursorChange?: (cursor: { stage: string; beat: number; variant?: TeachingVariantId }) => void;
}

export interface TeachingTelemetry {
  beatViewed(payload: TeachingEventPayloadMap["teaching_beat_viewed"]): void;
  guidedAttempt(payload: TeachingEventPayloadMap["teaching_guided_attempt"]): void;
  misconceptionAnswered(payload: TeachingEventPayloadMap["teaching_misconception_answered"]): void;
  reteachViewed(payload: TeachingEventPayloadMap["teaching_reteach_viewed"]): void;
  skipped(payload: TeachingEventPayloadMap["teaching_skipped"]): void;
  cursor(payload: TeachingEventPayloadMap["teaching_cursor"]): void;
}

const noop = () => undefined;
const NO_TELEMETRY: TeachingTelemetry = {
  beatViewed: noop,
  guidedAttempt: noop,
  misconceptionAnswered: noop,
  reteachViewed: noop,
  skipped: noop,
  cursor: noop,
};
const TeachingTelemetryContext = React.createContext<TeachingTelemetry | null>(null);

export function TeachingTelemetryProvider({
  stepId,
  onTeachingEvent,
  children,
}: {
  stepId: string;
  onTeachingEvent?: TeachingEventHandler;
  children: React.ReactNode;
}) {
  const viewedBeats = React.useRef(new Set<string>());
  const send = React.useCallback(<T extends TeachingTelemetryEventType,>(
    eventType: T,
    payload: TeachingEventPayloadMap[T],
  ) => {
    const checked = validateTeachingEvent(eventType, stepId, { ...payload });
    if (checked.ok) onTeachingEvent?.(eventType, stepId, checked.payload);
  }, [onTeachingEvent, stepId]);
  const value = React.useMemo<TeachingTelemetry>(() => ({
    beatViewed(payload) {
      const key = `${payload.segmentId}\u0000${payload.beat}`;
      if (viewedBeats.current.has(key)) return;
      viewedBeats.current.add(key);
      send("teaching_beat_viewed", payload);
    },
    guidedAttempt: (payload) => send("teaching_guided_attempt", payload),
    misconceptionAnswered: (payload) => send("teaching_misconception_answered", payload),
    reteachViewed: (payload) => send("teaching_reteach_viewed", payload),
    skipped: (payload) => send("teaching_skipped", payload),
    cursor: (payload) => send("teaching_cursor", payload),
  }), [send]);
  return <TeachingTelemetryContext.Provider value={value}>{children}</TeachingTelemetryContext.Provider>;
}

export function useTeachingTelemetry(): TeachingTelemetry {
  return React.useContext(TeachingTelemetryContext) ?? NO_TELEMETRY;
}
