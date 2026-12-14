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

export interface FirstThenStripProps {
  firstLabel: string;
  thenLabel?: string | null;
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
  labels: labelOverrides,
  testId = "lesson-first-then-strip",
}: FirstThenStripProps) {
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
      aria-label={labels.stripLabel}
      data-testid={testId}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        borderRadius: "var(--radius-md, 14px)",
        border: "1.5px solid var(--border-subtle, #CBD5E1)",
        background: "var(--surface-soft, #F8FAFC)",
        color: "var(--ink-primary, #0F172A)",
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
          background: "var(--surface-card, #FFFFFF)",
          border: "1.5px solid var(--brand-600, #6331C8)",
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            color: "var(--brand-600, #6331C8)",
          }}
        >
          {labels.first}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{copy.first}</span>
      </div>
      <span aria-hidden="true" style={{ fontSize: 18, fontWeight: 700, color: "var(--ink-muted, #475569)" }}>
        →
      </span>
      <div
        data-testid={`${testId}-then`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: "var(--radius-sm, 10px)",
          background: "var(--surface-card, #FFFFFF)",
          border: "1px solid var(--border-subtle, #CBD5E1)",
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            color: "var(--ink-muted, #475569)",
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

  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const [mode, setMode] = React.useState<VisualTimerMode>(initialMode);

  React.useEffect(() => {
    setElapsedSeconds(0);
  }, [stepKey]);

  React.useEffect(() => {
    if (paused) return;
    const handle = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(handle);
  }, [paused, stepKey]);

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
        border: "1.5px solid var(--border-subtle, #CBD5E1)",
        background: "var(--surface-soft, #F8FAFC)",
        color: "var(--ink-primary, #0F172A)",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ display: "inline-flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-muted, #475569)" }}>
            {heading}
          </span>
          <span
            data-testid={`${testId}-clock`}
            aria-live="off"
            style={{
              fontSize: 18,
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: "var(--ink-primary, #0F172A)",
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
              border: "1.5px solid var(--border-subtle, #CBD5E1)",
              background: "var(--surface-card, #FFFFFF)",
              color: "var(--ink-primary, #0F172A)",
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
            background: "var(--border-subtle, #E2E8F0)",
            overflow: "hidden",
          }}
        >
          <div
            data-testid={`${testId}-bar`}
            style={{
              height: "100%",
              width: `${Math.round(state.progressRatio * 100)}%`,
              borderRadius: 999,
              background: "var(--brand-600, #6331C8)",
              transition: reducedMotion ? "none" : "width 0.4s ease",
            }}
          />
        </div>
      )}
      {state.overPlanned && (
        <p
          data-testid={`${testId}-no-rush`}
          style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--ink-muted, #475569)" }}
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
        <FirstThenStrip firstLabel={firstLabel} thenLabel={thenLabel} labels={labels} />
      )}
      {showVisualTimer && (
        <VisualTimer
          stepKey={stepKey}
          plannedSeconds={plannedSeconds}
          paused={paused}
          reducedMotion={reducedMotion}
          labels={labels}
        />
      )}
    </div>
  );
}
