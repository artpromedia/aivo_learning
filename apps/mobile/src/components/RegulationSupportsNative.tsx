import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  computeVisualTimerState,
  DEFAULT_REGULATION_SUPPORT_LABELS,
  deriveFirstThenCopy,
  resolveRegulationSupports,
  type RegulationSupportLabels,
  type RegulationSupportSource,
  type VisualTimerMode,
} from "@aivo/learner-ui/regulation-supports";
import { Text } from "./ApprovedType";
import { DirArrow } from "@mobile/components/DirArrow";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

function useRegulationLabels(
  overrides?: Partial<RegulationSupportLabels>,
): RegulationSupportLabels {
  const t = useTranslations("learner.lesson.regulation");
  return React.useMemo(() => {
    const read = (key: keyof RegulationSupportLabels): string => {
      if (overrides?.[key]) return overrides[key]!;
      try {
        const value = t(key);
        return typeof value === "string" && value.length > 0
          ? value
          : DEFAULT_REGULATION_SUPPORT_LABELS[key];
      } catch {
        return DEFAULT_REGULATION_SUPPORT_LABELS[key];
      }
    };
    return {
      stripLabel: read("stripLabel"),
      first: read("first"),
      then: read("then"),
      thenFinish: read("thenFinish"),
      timerLabel: read("timerLabel"),
      elapsedLabel: read("elapsedLabel"),
      remainingLabel: read("remainingLabel"),
      noRushNote: read("noRushNote"),
      switchToRemaining: read("switchToRemaining"),
      switchToElapsed: read("switchToElapsed"),
    };
  }, [overrides, t]);
}

export interface FirstThenStripNativeProps {
  firstLabel: string;
  thenLabel?: string | null;
  labels?: Partial<RegulationSupportLabels>;
  testID?: string;
}

/**
 * Calm native "First / Then" strip for learners whose profile requests
 * `first_then` regulation support (AG2-3 / SE-17).
 */
export function FirstThenStripNative({
  firstLabel,
  thenLabel,
  labels: labelOverrides,
  testID = "lesson-first-then-strip",
}: FirstThenStripNativeProps) {
  const labels = useRegulationLabels(labelOverrides);
  const copy = deriveFirstThenCopy({
    currentLabel: firstLabel,
    nextLabel: thenLabel,
    fallbackThenLabel: labels.thenFinish,
  });

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${labels.stripLabel}: ${labels.first} ${copy.first}, ${labels.then} ${copy.then}`}
      style={styles.strip}
    >
      <View testID={`${testID}-first`} style={[styles.chip, styles.firstChip]}>
        <Text style={styles.firstEyebrow}>{labels.first}</Text>
        <Text style={styles.firstText}>{copy.first}</Text>
      </View>
      <Text style={styles.arrow} accessible={false}>
        <DirArrow dir="forward" />
      </Text>
      <View testID={`${testID}-then`} style={styles.chip}>
        <Text style={styles.thenEyebrow}>{labels.then}</Text>
        <Text style={styles.thenText}>{copy.then}</Text>
      </View>
    </View>
  );
}

export interface VisualTimerNativeProps {
  /** Resets elapsed seconds cleanly when the learner advances to a new step. */
  stepKey: string;
  /** Optional gentle planned duration (seconds) for remaining/elapsed view. */
  plannedSeconds?: number | null;
  initialMode?: VisualTimerMode;
  paused?: boolean;
  /** Optional parent-owned map preserving elapsed seconds per stepKey across break unmount/remount. */
  elapsedByStepRef?: React.MutableRefObject<Record<string, number>>;
  labels?: Partial<RegulationSupportLabels>;
  testID?: string;
}

/**
 * Non-pressuring native visual timer for learners whose profile requests
 * `visual_timer` regulation support (AG2-3 / SE-17).
 *
 * Shows elapsed or optional remaining time without ever failing or locking the
 * step when time reaches 0:00.
 */
export function VisualTimerNative({
  stepKey,
  plannedSeconds = null,
  initialMode = "elapsed",
  paused = false,
  elapsedByStepRef,
  labels: labelOverrides,
  testID = "lesson-visual-timer",
}: VisualTimerNativeProps) {
  const labels = useRegulationLabels(labelOverrides);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(
    () => elapsedByStepRef?.current[stepKey] ?? 0,
  );
  const [mode, setMode] = React.useState<VisualTimerMode>(initialMode);

  React.useEffect(() => {
    setElapsedSeconds(elapsedByStepRef?.current[stepKey] ?? 0);
  }, [stepKey, elapsedByStepRef]);

  React.useEffect(() => {
    if (paused) return;
    const handle = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (elapsedByStepRef) {
          elapsedByStepRef.current[stepKey] = next;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(handle);
  }, [paused, stepKey, elapsedByStepRef]);

  const state = computeVisualTimerState({
    elapsedSeconds,
    plannedSeconds,
    mode,
  });

  const canToggleMode =
    typeof plannedSeconds === "number" && Number.isFinite(plannedSeconds) && plannedSeconds > 0;
  const heading = state.mode === "remaining" ? labels.remainingLabel : labels.elapsedLabel;
  const toggleLabel =
    state.mode === "elapsed" ? labels.switchToRemaining : labels.switchToElapsed;

  return (
    <View testID={testID} accessibilityLabel={labels.timerLabel} style={styles.timerCard}>
      <View style={styles.timerRow}>
        <View style={styles.timerReadout}>
          <Text style={styles.timerHeading}>{heading}</Text>
          <Text testID={`${testID}-clock`} style={styles.timerClock}>
            {state.clockText}
          </Text>
        </View>
        {canToggleMode ? (
          <ScanTarget
            label={toggleLabel}
            onActivate={() => setMode((m) => (m === "elapsed" ? "remaining" : "elapsed"))}
            radius={RADIUS.sm}
          >
            <Pressable
              testID={`${testID}-mode-toggle`}
              accessibilityRole="button"
              accessibilityLabel={toggleLabel}
              onPress={() => setMode((m) => (m === "elapsed" ? "remaining" : "elapsed"))}
              style={styles.toggleBtn}
            >
              <Text style={styles.toggleBtnText}>{toggleLabel}</Text>
            </Pressable>
          </ScanTarget>
        ) : null}
      </View>
      {state.progressRatio !== null ? (
        <View accessible={false} style={styles.barTrack}>
          <View
            testID={`${testID}-bar`}
            style={[styles.barFill, { width: `${Math.round(state.progressRatio * 100)}%` }]}
          />
        </View>
      ) : null}
      {state.overPlanned ? (
        <Text testID={`${testID}-no-rush`} style={styles.noRushText}>
          {labels.noRushNote}
        </Text>
      ) : null}
    </View>
  );
}

export interface LessonRegulationSupportsNativeProps {
  source?: RegulationSupportSource | null;
  firstLabel: string;
  thenLabel?: string | null;
  stepKey: string;
  plannedSeconds?: number | null;
  paused?: boolean;
  elapsedByStepRef?: React.MutableRefObject<Record<string, number>>;
  labels?: Partial<RegulationSupportLabels>;
}

/**
 * Renders the native first-then strip and/or non-pressuring visual timer ONLY
 * when requested by the learner's profile / DV2-4 shell projection. Returns
 * `null` otherwise.
 */
export function LessonRegulationSupportsNative({
  source,
  firstLabel,
  thenLabel,
  stepKey,
  plannedSeconds,
  paused,
  elapsedByStepRef,
  labels,
}: LessonRegulationSupportsNativeProps) {
  const { showFirstThen, showVisualTimer } = resolveRegulationSupports(source);
  if (!showFirstThen && !showVisualTimer) return null;

  return (
    <View testID="lesson-regulation-supports" style={styles.stack}>
      {showFirstThen ? (
        <FirstThenStripNative firstLabel={firstLabel} thenLabel={thenLabel} labels={labels} />
      ) : null}
      {showVisualTimer ? (
        <VisualTimerNative
          stepKey={stepKey}
          plannedSeconds={plannedSeconds}
          paused={paused}
          elapsedByStepRef={elapsedByStepRef}
          labels={labels}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 8,
    marginBottom: 10,
  },
  strip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.primaryWash,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  firstChip: {
    borderWidth: 1.5,
    borderColor: C.primary,
  },
  firstEyebrow: {
    fontFamily: FONT.heading,
    fontWeight: "800",
    fontSize: 12,
    color: C.primary,
    textTransform: "uppercase",
  },
  firstText: {
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 15,
    color: C.ink,
  },
  arrow: {
    fontFamily: FONT.heading,
    fontWeight: "700",
    fontSize: 16,
    color: C.muted,
  },
  thenEyebrow: {
    fontFamily: FONT.heading,
    fontWeight: "800",
    fontSize: 12,
    color: C.muted,
    textTransform: "uppercase",
  },
  thenText: {
    fontFamily: FONT.body,
    fontWeight: "600",
    fontSize: 15,
    color: C.ink,
  },
  timerCard: {
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.primaryWash,
  },
  timerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  timerReadout: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  timerHeading: {
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 13,
    color: C.muted,
  },
  timerClock: {
    fontFamily: FONT.heading,
    fontWeight: "800",
    fontSize: 18,
    color: C.ink,
    fontVariant: ["tabular-nums"],
  },
  toggleBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleBtnText: {
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 13,
    color: C.ink,
  },
  barTrack: {
    height: 8,
    width: "100%",
    borderRadius: 999,
    backgroundColor: C.border,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: C.primary,
  },
  noRushText: {
    fontFamily: FONT.body,
    fontWeight: "600",
    fontSize: 13,
    color: C.muted,
  },
});
