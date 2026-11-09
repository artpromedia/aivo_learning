"use client";

/**
 * CodeCalcRunner — editor / parameter bench with a stepped, pausable run loop.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 7 (code/calc runner):
 * - The run loop is STEPPED and PAUSABLE: the actual computation is an
 *   injected `step` function; the surface drives it one step at a time
 *   (auto-run awaits between steps and Pause takes effect immediately;
 *   "Step once" advances manually).
 * - Output is TEXT-FIRST: an ordered list inside a polite role="log" region —
 *   fully screen-reader readable, no canvas-only output.
 * - needs-work is BUG framing: "found a bug to squash" with the step note —
 *   never a red-only failure count.
 * - resource-limited is truthful: "needs a rest — your work is saved"
 *   (the editor content is untouched) composed as an UnavailableCard whose
 *   primary alternate reveals the static trace.
 * - Auto-run is capped (maxAutoSteps) and pauses honestly at the cap.
 * - States: idle → editing → running → paused → passed / needs-work /
 *   resource-limited (data-state).
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";
import { UnavailableCard, type UnavailableCardProps } from "./UnavailableCard.js";
import { useReducedMotion } from "./useReducedMotion.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useAnnouncer } from "./internal/useAnnouncer.js";
import {
  ACCENT,
  BG_SOFT,
  BORDER,
  FG1,
  FG2,
  bodyText,
  hintText,
  quietButton,
  solidButton,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

export interface RunnerStepContext {
  code: string;
  params: Record<string, string>;
  stepIndex: number;
}

export interface RunnerStepResult {
  /** Text appended to the output log (SR-readable). */
  output?: string;
  /** True when the program finished on this step. */
  done?: boolean;
  /** Verdict when done. Omit for a neutral finish. */
  verdict?: "passed" | "needs-work";
  /** Bug-framing note shown with needs-work. */
  note?: string;
  /** True when the runner hit its resource limit — work stays saved. */
  resourceLimited?: boolean;
}

export interface RunnerParam {
  id: string;
  label: string;
  value: string;
}

export interface RunnerStaticTrace {
  title: string;
  lines: string[];
}

export type CodeCalcRunnerState =
  | "idle"
  | "editing"
  | "running"
  | "paused"
  | "passed"
  | "needs-work"
  | "resource-limited";

export interface CodeCalcRunnerLabels {
  surface: string;
  editorLabel: string;
  paramsLabel: string;
  run: string;
  pause: string;
  stepOnce: string;
  reset: string;
  outputTitle: string;
  runningNote: string;
  pausedNote: string;
  pausedAtCapNote: string;
  passedNote: string;
  needsWorkNote: string;
  finishedNote: string;
  restToolName: string;
  restBody: string;
  restAlternate: string;
  announcePassed: string;
  announceNeedsWork: string;
  announcePaused: string;
}

const DEFAULT_LABELS: CodeCalcRunnerLabels = {
  surface: "Code bench",
  editorLabel: "Your code",
  paramsLabel: "Knobs to turn",
  run: "Run",
  pause: "Pause",
  stepOnce: "Step once",
  reset: "Clear the run",
  outputTitle: "What happened",
  runningNote: "Running, step by step…",
  pausedNote: "Paused. Your work is right where you left it.",
  pausedAtCapNote: "Paused after a lot of steps. Your work is saved.",
  passedNote: "It worked!",
  needsWorkNote: "Found a bug to squash",
  finishedNote: "Finished running.",
  restToolName: "The runner needs a rest — your work is saved.",
  restBody: "It did a lot of steps and stopped to catch its breath. Nothing was lost.",
  restAlternate: "Read what happened step by step",
  announcePassed: "It worked! Your run passed.",
  announceNeedsWork: "Found a bug to squash. Check the notes.",
  announcePaused: "Paused.",
};

export interface CodeCalcRunnerProps {
  /** Controlled editor content — never cleared by the surface. */
  value: string;
  onChange: (next: string) => void;
  /** The injected computation, driven one step at a time. */
  step: (ctx: RunnerStepContext) => RunnerStepResult | Promise<RunnerStepResult>;
  /** Optional parameter bench. */
  params?: RunnerParam[];
  onParamChange?: (id: string, value: string) => void;
  /** The honest alternate when the runner rests: a readable static trace. */
  staticTrace?: RunnerStaticTrace;
  /** Auto-run safety cap; hitting it pauses honestly. */
  maxAutoSteps?: number;
  labels?: Partial<CodeCalcRunnerLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  /** The whole bench unavailable — composes UnavailableCard. */
  unavailable?: UnavailableCardProps;
  className?: string;
  style?: React.CSSProperties;
}

export function CodeCalcRunner({
  value,
  onChange,
  step,
  params,
  onParamChange,
  staticTrace,
  maxAutoSteps = 100,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  className,
  style,
}: CodeCalcRunnerProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();

  type Phase = "idle" | "running" | "paused" | "passed" | "needs-work" | "resource-limited";
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [editing, setEditing] = React.useState(false);
  const [output, setOutput] = React.useState<string[]>([]);
  const [note, setNote] = React.useState<string | null>(null);
  const [showTrace, setShowTrace] = React.useState(false);
  const [hitCap, setHitCap] = React.useState(false);

  const runningRef = React.useRef(false);
  const stepIndexRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runningRef.current = false;
    };
  }, []);

  const valueRef = React.useRef(value);
  valueRef.current = value;
  const paramsRef = React.useRef(params);
  paramsRef.current = params;
  const stepRef = React.useRef(step);
  stepRef.current = step;

  const paramRecord = (): Record<string, string> =>
    Object.fromEntries((paramsRef.current ?? []).map((p) => [p.id, p.value]));

  /** Runs ONE injected step and applies its result. Returns "continue" | "stop". */
  const runOneStep = async (): Promise<"continue" | "stop"> => {
    const idx = stepIndexRef.current;
    const result = await stepRef.current({
      code: valueRef.current,
      params: paramRecord(),
      stepIndex: idx,
    });
    stepIndexRef.current = idx + 1;
    if (!mountedRef.current) return "stop";
    if (result.output != null) {
      const line = result.output;
      setOutput((o) => [...o, line]);
    }
    if (result.resourceLimited) {
      runningRef.current = false;
      setPhase("resource-limited");
      return "stop";
    }
    if (result.done) {
      runningRef.current = false;
      if (result.verdict === "needs-work") {
        setNote(result.note ?? null);
        setPhase("needs-work");
        announce(labels.announceNeedsWork);
      } else if (result.verdict === "passed") {
        setNote(result.note ?? null);
        setPhase("passed");
        announce(labels.announcePassed);
      } else {
        setNote(labels.finishedNote);
        setPhase("paused");
      }
      return "stop";
    }
    return "continue";
  };

  const runLoop = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setHitCap(false);
    setNote(null);
    setPhase("running");
    let steps = 0;
    while (runningRef.current && mountedRef.current) {
      if (steps >= maxAutoSteps) {
        // Honest cap: pause, keep everything.
        runningRef.current = false;
        setHitCap(true);
        setPhase("paused");
        announce(labels.announcePaused);
        return;
      }
      steps += 1;
      const outcome = await runOneStep();
      if (outcome === "stop") return;
      // Yield a REAL task between steps so Pause clicks land — a microtask
      // yield would starve the event loop and make Pause a lie.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  };

  const pause = () => {
    if (!runningRef.current) return;
    runningRef.current = false;
    setPhase("paused");
    announce(labels.announcePaused);
  };

  const stepOnce = async () => {
    if (runningRef.current) return;
    setNote(null);
    setPhase("running");
    const outcome = await runOneStep();
    if (outcome === "continue" && mountedRef.current) setPhase("paused");
  };

  const reset = () => {
    runningRef.current = false;
    stepIndexRef.current = 0;
    setOutput([]);
    setNote(null);
    setHitCap(false);
    setShowTrace(false);
    setPhase("idle");
  };

  const canStart = phase === "idle" || phase === "paused" || phase === "passed" || phase === "needs-work";

  const scanRun = useScanTarget(
    registerScanTarget,
    { id: "runner:run", label: labels.run, activate: () => void runLoop() },
    canStart,
  );
  const scanPause = useScanTarget(
    registerScanTarget,
    { id: "runner:pause", label: labels.pause, activate: pause },
    phase === "running",
  );
  const scanStep = useScanTarget(
    registerScanTarget,
    { id: "runner:step-once", label: labels.stepOnce, activate: () => void stepOnce() },
    canStart,
  );
  const scanReset = useScanTarget(
    registerScanTarget,
    { id: "runner:reset", label: labels.reset, activate: reset },
    output.length > 0 || phase !== "idle",
  );
  const scanEditor = useScanTarget(registerScanTarget, {
    id: "runner:editor",
    label: labels.editorLabel,
    activate: () => editorRef.current?.focus(),
  });
  const editorRef = React.useRef<HTMLTextAreaElement | null>(null);

  if (unavailable) {
    return <UnavailableCard {...unavailable} />;
  }

  const state: CodeCalcRunnerState =
    phase === "idle" && editing ? "editing" : phase;

  const outputLog = (
    <div
      data-output
      role="log"
      aria-live="polite"
      aria-label={labels.outputTitle}
      style={{
        border: `2px solid ${BORDER}`,
        borderRadius: 14,
        padding: "10px 12px",
        background: BG_SOFT,
        minHeight: 56,
      }}
    >
      <p style={{ ...bodyText, marginBottom: 4 }}>{labels.outputTitle}</p>
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {output.map((line, i) => (
          <li key={i} style={{ ...hintText, color: FG1, fontFamily: "monospace" }}>
            {line}
          </li>
        ))}
      </ol>
    </div>
  );

  if (phase === "resource-limited") {
    // Truthful rest: the card, the untouched editor content, the trace.
    return (
      <div
        role="group"
        aria-label={labels.surface}
        data-state="resource-limited"
        className={className}
        style={{ ...surfaceCard, ...style }}
      >
        {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}
        <UnavailableCard
          toolName={labels.restToolName}
          body={labels.restBody}
          alternateLabel={labels.restAlternate}
          onAlternate={() => setShowTrace(true)}
          icon="😴"
          announce={labels.restToolName}
        />
        {showTrace && staticTrace && (
          <div data-static-trace style={{ border: `2px solid ${BORDER}`, borderRadius: 14, padding: "10px 12px" }}>
            <p style={{ ...bodyText, marginBottom: 4 }}>{staticTrace.title}</p>
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              {staticTrace.lines.map((line, i) => (
                <li key={i} style={{ ...hintText, color: FG2, fontFamily: "monospace" }}>
                  {line}
                </li>
              ))}
            </ol>
          </div>
        )}
        {output.length > 0 && outputLog}
        {/* The work is SAVED — the editor content stays, read-only visible. */}
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={bodyText}>{labels.editorLabel}</span>
          <textarea
            value={value}
            readOnly
            rows={4}
            style={{
              fontFamily: "monospace",
              fontSize: 14,
              border: `2px solid ${BORDER}`,
              borderRadius: 12,
              padding: 10,
              color: FG1,
              background: "var(--aivo-bg, #FFFFFF)",
            }}
          />
        </label>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={state}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={bodyText}>{labels.editorLabel}</span>
        <textarea
          ref={(n) => {
            editorRef.current = n;
            scanEditor(n);
          }}
          className={focusRing}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          rows={5}
          disabled={phase === "running"}
          style={{
            fontFamily: "monospace",
            fontSize: 14,
            border: `2px solid ${BORDER}`,
            borderRadius: 12,
            padding: 10,
            color: FG1,
            background: "var(--aivo-bg, #FFFFFF)",
          }}
        />
      </label>

      {params && params.length > 0 && (
        <fieldset style={{ border: `2px solid ${BORDER}`, borderRadius: 14, padding: "8px 12px", margin: 0 }}>
          <legend style={{ ...bodyText, padding: "0 6px" }}>{labels.paramsLabel}</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {params.map((p) => (
              <label key={p.id} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={hintText}>{p.label}</span>
                <input
                  className={focusRing}
                  value={p.value}
                  disabled={phase === "running"}
                  onChange={(e) => onParamChange?.(p.id, e.target.value)}
                  style={{
                    minHeight: "var(--learner-hit-target, 48px)",
                    border: `2px solid ${BORDER}`,
                    borderRadius: 10,
                    padding: "0 10px",
                    fontSize: 14.5,
                    color: FG1,
                    width: 120,
                  }}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        {canStart && (
          <button
            ref={scanRun as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={() => void runLoop()}
            style={solidButton()}
          >
            <span aria-hidden>▶</span> {labels.run}
          </button>
        )}
        {phase === "running" && (
          <button
            ref={scanPause as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={pause}
            style={solidButton()}
          >
            <span aria-hidden>⏸</span> {labels.pause}
          </button>
        )}
        {canStart && (
          <button
            ref={scanStep as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={() => void stepOnce()}
            style={quietButton()}
          >
            {labels.stepOnce}
          </button>
        )}
        {(output.length > 0 || phase !== "idle") && (
          <button
            ref={scanReset as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={reset}
            style={quietButton()}
          >
            {labels.reset}
          </button>
        )}
      </div>

      {phase === "running" && (
        <p data-running-note style={{ ...bodyText, display: "flex", alignItems: "center", gap: 8 }}>
          <span
            aria-hidden
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              background: ACCENT,
              display: "inline-block",
              animation: reducedMotion ? "none" : "aivo-lui-pulse 1.2s ease-in-out infinite",
            }}
          />
          {labels.runningNote}
        </p>
      )}
      {phase === "paused" && (
        <p data-paused-note style={{ ...hintText, color: FG2 }}>
          <span aria-hidden>⏸</span> {hitCap ? labels.pausedAtCapNote : (note ?? labels.pausedNote)}
        </p>
      )}
      {phase === "passed" && (
        <p data-verdict="passed" style={{ ...bodyText, color: FG2 }}>
          <span aria-hidden>✓</span> {labels.passedNote}
          {note ? ` ${note}` : ""}
        </p>
      )}
      {phase === "needs-work" && (
        <p data-verdict="needs-work" style={{ ...bodyText, color: FG2 }}>
          <span aria-hidden>🐛</span> {labels.needsWorkNote}
          {note ? ` — ${note}` : ""}
        </p>
      )}

      {outputLog}
    </div>
  );
}
