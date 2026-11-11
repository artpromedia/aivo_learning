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
  // The handler is read through a ref so the telemetry object below keeps
  // its identity when only the handler's identity changes. Hosts pass a
  // handler that is rebuilt on every render and that stores each event in
  // state (TutorStage's inline queueShellEvent behind useLessonSession's
  // teachingEvent). Studios report "reteach viewed" from an effect that
  // depends on the telemetry object, so a telemetry object rebuilt per
  // handler made every report cause a render and every render cause a
  // report: in the reteach stage the screen re-rendered without end, its
  // buttons were remounted under the learner's finger (Next did nothing),
  // and the outbox filled with duplicate events (Mobile E2E run
  // 43040626948, iOS shard 1). The ref is assigned during render, so an
  // event sent from a child's effect or press always reaches the handler of
  // the render that is on screen.
  const handler = React.useRef(onTeachingEvent);
  handler.current = onTeachingEvent;
  const send = React.useCallback(<T extends TeachingTelemetryEventType,>(
    eventType: T,
    payload: TeachingEventPayloadMap[T],
  ) => {
    const checked = validateTeachingEvent(eventType, stepId, { ...payload });
    if (checked.ok) handler.current?.(eventType, stepId, checked.payload);
  }, [stepId]);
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
