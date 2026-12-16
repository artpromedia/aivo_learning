"use client";

import * as React from "react";
import {
  computeVisualTimerState,
  DEFAULT_REGULATION_SUPPORT_LABELS,
  deriveFirstThenCopy,
  resolveRegulationSupports,
  type RegulationSupportLabels,
  type RegulationSupportSource,
  type VisualTimerMode,
} from "./regulationSupportsModel.js";
import { ACCENT, BG_SOFT, BORDER, FG1, FG3, SURFACE } from "./internal/styles.js";

export interface FirstThenStripProps {
  firstLabel: string;
  thenLabel?: string | null;
  /** Optional explicit text direction so the forward arrow mirrors cleanly in RTL locales. */
  dir?: "ltr" | "rtl";
  labels?: Partial<Pick<RegulationSupportLabels, "stripLabel" | "first" | "then" | "thenFinish">>;
  testId?: string;
}

/**
 * Calm "First / Then" strip for learners whose profile requests `first_then`
 * regulation support (AG2-3 / SE-17).
 */
export function FirstThenStrip({
  firstLabel,
  thenLabel,
  dir,
  labels: labelOverrides,
  testId = "lesson-first-then-strip",
}: FirstThenStripProps) {
  const sectionRef = React.useRef<HTMLElement | null>(null);
  const [domRtl, setDomRtl] = React.useState(false);

  React.useEffect(() => {
    if (dir) {
      setDomRtl(dir === "rtl");
      return;
    }
    const closestDir = sectionRef.current?.closest?.("[dir]")?.getAttribute("dir");
    const docDir = typeof document !== "undefined" ? document.documentElement.dir : "";
    setDomRtl((closestDir || docDir).toLowerCase() === "rtl");
  }, [dir]);

  const isRtl = dir ? dir === "rtl" : domRtl;

  const labels = {
    stripLabel: labelOverrides?.stripLabel ?? DEFAULT_REGULATION_SUPPORT_LABELS.stripLabel,
    first: labelOverrides?.first ?? DEFAULT_REGULATION_SUPPORT_LABELS.first,
    then: labelOverrides?.then ?? DEFAULT_REGULATION_SUPPORT_LABELS.then,
    thenFinish: labelOverrides?.thenFinish ?? DEFAULT_REGULATION_SUPPORT_LABELS.thenFinish,
  };
  const copy = deriveFirstThenCopy({
    currentLabel: firstLabel,
    nextLabel: thenLabel,
    fallbackThenLabel: labels.thenFinish,
  });

  return (
    <section
      ref={sectionRef}
      dir={dir}
      aria-label={labels.stripLabel}
      data-testid={testId}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        borderRadius: "var(--radius-md, 14px)",
        border: `1.5px solid ${BORDER}`,
        background: BG_SOFT,
        color: FG1,
      }}
    >
      <div
        data-testid={`${testId}-first`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: "var(--radius-sm, 10px)",
          background: SURFACE,
          border: `1.5px solid ${ACCENT}`,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            color: ACCENT,
          }}
        >
          {labels.first}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{copy.first}</span>
      </div>
      <span
        aria-hidden="true"
        data-testid={`${testId}-arrow`}
        data-rtl-mirror="true"
        className="rtl:-scale-x-100"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color: FG3,
          transform: isRtl ? "scaleX(-1)" : undefined,
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
      </span>
      <div
        data-testid={`${testId}-then`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: "var(--radius-sm, 10px)",
          background: SURFACE,
          border: `1px solid ${BORDER}`,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            color: FG3,
          }}
        >
          {labels.then}
        </span>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{copy.then}</span>
      </div>
    </section>
  );
}

export interface VisualTimerProps {
  /** Resets elapsed seconds cleanly when the learner advances to a new step. */
  stepKey: string;
  /** Optional gentle planned duration (seconds) so learner can view remaining or elapsed time. */
  plannedSeconds?: number | null;
  /** Initial display mode: `"elapsed"` (default) or `"remaining"` (when `plannedSeconds` is set). */
  initialMode?: VisualTimerMode;
  /** Pauses ticking (e.g. while on a break). */
  paused?: boolean;
  /** Optional parent-owned map preserving elapsed seconds per stepKey across unmount/remount breaks. */
  elapsedByStepRef?: React.MutableRefObject<Record<string, number>>;
  /** Disables bar transition when learner prefers reduced motion. */
  reducedMotion?: boolean;
  labels?: Partial<
    Pick<
      RegulationSupportLabels,
      "timerLabel" | "elapsedLabel" | "remainingLabel" | "noRushNote" | "switchToRemaining" | "switchToElapsed"
    >
  >;
  testId?: string;
}

/**
 * Non-pressuring visual timer for learners whose profile requests `visual_timer`
 * regulation support (AG2-3 / SE-17).
 *
 * Shows elapsed or optional remaining time without ever failing, locking, or
 * penalizing the step when time reaches 0:00.
 */
export function VisualTimer({
  stepKey,
  plannedSeconds = null,
  initialMode = "elapsed",
  paused = false,
  elapsedByStepRef,
  reducedMotion = false,
  labels: labelOverrides,
  testId = "lesson-visual-timer",
}: VisualTimerProps) {
  const labels = {
    timerLabel: labelOverrides?.timerLabel ?? DEFAULT_REGULATION_SUPPORT_LABELS.timerLabel,
    elapsedLabel: labelOverrides?.elapsedLabel ?? DEFAULT_REGULATION_SUPPORT_LABELS.elapsedLabel,
    remainingLabel: labelOverrides?.remainingLabel ?? DEFAULT_REGULATION_SUPPORT_LABELS.remainingLabel,
    noRushNote: labelOverrides?.noRushNote ?? DEFAULT_REGULATION_SUPPORT_LABELS.noRushNote,
    switchToRemaining:
      labelOverrides?.switchToRemaining ?? DEFAULT_REGULATION_SUPPORT_LABELS.switchToRemaining,
    switchToElapsed:
      labelOverrides?.switchToElapsed ?? DEFAULT_REGULATION_SUPPORT_LABELS.switchToElapsed,
  };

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

  return (
    <section
      aria-label={labels.timerLabel}
      data-testid={testId}
      data-timer-mode={state.mode}
      data-over-planned={state.overPlanned ? "true" : "false"}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: "10px 14px",
        borderRadius: "var(--radius-md, 14px)",
        border: `1.5px solid ${BORDER}`,
        background: BG_SOFT,
        color: FG1,
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ display: "inline-flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: FG3 }}>
            {heading}
          </span>
          <span
            data-testid={`${testId}-clock`}
            aria-live="off"
            style={{
              fontSize: 18,
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: FG1,
            }}
          >
            {state.clockText}
          </span>
        </div>
        {canToggleMode && (
          <button
            type="button"
            data-testid={`${testId}-mode-toggle`}
            onClick={() => setMode((m) => (m === "elapsed" ? "remaining" : "elapsed"))}
            style={{
              minHeight: 44,
              minWidth: 44,
              padding: "6px 12px",
              borderRadius: "var(--radius-sm, 10px)",
              border: `1.5px solid ${BORDER}`,
              background: SURFACE,
              color: FG1,
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {state.mode === "elapsed" ? labels.switchToRemaining : labels.switchToElapsed}
          </button>
        )}
      </div>
      {state.progressRatio !== null && (
        <div
          aria-hidden="true"
          style={{
            height: 8,
            width: "100%",
            borderRadius: 999,
            background: BORDER,
            overflow: "hidden",
          }}
        >
          <div
            data-testid={`${testId}-bar`}
            style={{
              height: "100%",
              width: `${Math.round(state.progressRatio * 100)}%`,
              borderRadius: 999,
              background: ACCENT,
              transition: reducedMotion ? "none" : "width 0.4s ease",
            }}
          />
        </div>
      )}
      {state.overPlanned && (
        <p
          data-testid={`${testId}-no-rush`}
          style={{ margin: 0, fontSize: 13, fontWeight: 600, color: FG3 }}
        >
          {labels.noRushNote}
        </p>
      )}
    </section>
  );
}

export interface LessonRegulationSupportsProps {
  /** Projected regulation supports from RenderProfile / DV2-4. */
  source?: RegulationSupportSource | null;
  firstLabel: string;
  thenLabel?: string | null;
  stepKey: string;
  plannedSeconds?: number | null;
  paused?: boolean;
  elapsedByStepRef?: React.MutableRefObject<Record<string, number>>;
  dir?: "ltr" | "rtl";
  reducedMotion?: boolean;
  labels?: Partial<RegulationSupportLabels>;
}

/**
 * Renders the first-then strip and/or non-pressuring visual timer ONLY when
 * explicitly requested by the learner's profile. Returns `null` otherwise.
 */
export function LessonRegulationSupports({
  source,
  firstLabel,
  thenLabel,
  stepKey,
  plannedSeconds,
  paused,
  elapsedByStepRef,
  dir,
  reducedMotion,
  labels,
}: LessonRegulationSupportsProps) {
  const { showFirstThen, showVisualTimer } = resolveRegulationSupports(source);
  if (!showFirstThen && !showVisualTimer) return null;

  return (
    <div
      data-testid="lesson-regulation-supports"
      style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
    >
      {showFirstThen && (
        <FirstThenStrip firstLabel={firstLabel} thenLabel={thenLabel} dir={dir} labels={labels} />
      )}
      {showVisualTimer && (
        <VisualTimer
          stepKey={stepKey}
          plannedSeconds={plannedSeconds}
          paused={paused}
          elapsedByStepRef={elapsedByStepRef}
          reducedMotion={reducedMotion}
          labels={labels}
        />
      )}
    </div>
  );
}
