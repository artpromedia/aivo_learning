"use client";

import * as React from "react";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { StudioCommunicationContext } from "@aivo/studio-slices/web";
import type { AnswerRequest, ClientStep, ResponseMethod } from "@aivo/lesson-shell/client";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
import "./GeneratedAccessControls.css";

export interface GeneratedTargetSettings {
  learnerAgeBand?: AgeBand | null;
  minTargetPx?: number | null;
}

// Keep the largest register floor until the learner's age band is known.
// The task's gradeLabel describes content and must never shrink the controls.
export function generatedWorkspaceProps({ learnerAgeBand, minTargetPx }: GeneratedTargetSettings) {
  const { access, register } = NATIVE_TOKENS;
  const floor = Math.max(
    access.learnerTarget,
    register[learnerAgeBand ?? "prek2"].target,
    typeof minTargetPx === "number" && Number.isFinite(minTargetPx) ? minTargetPx : 0,
  );
  return {
    "data-generated-workspace": "",
    style: { "--generated-target": `${floor}px` } as React.CSSProperties,
  };
}

export function revealFocusedTarget(event: React.FocusEvent<HTMLDivElement>) {
  // A partially visible target can receive Tab or switch focus without moving
  // the scroller. Keep its whole 3px outline and 3px offset inside the scroller.
  const axisBox = event.currentTarget.getBoundingClientRect();
  const button = event.target.getBoundingClientRect();
  if (button.left < axisBox.left + 6) event.currentTarget.scrollLeft -= axisBox.left + 6 - button.left;
  else if (button.right > axisBox.right - 6) event.currentTarget.scrollLeft += button.right - axisBox.right + 6;
}

const Disabled = React.createContext(false);

export function generatedMode(step: ClientStep, method?: ResponseMethod | null): AnswerRequest["inputMode"] {
  const binding = step.activity?.responseBinding;
  const equivalent = step.activity?.accessibleEquivalent;
  const modes: readonly string[] = [...(binding?.modes ?? []), ...(equivalent?.modes ?? [])];
  if (method && method !== "move" && modes.includes(method)) return method;
  return binding?.preferredMode ?? equivalent?.preferredMode ?? binding?.modes[0] ?? "tap";
}

/** Activate the same DOM action for keyboard, switch, dwell and pointer users.
 * Keep Studio's own focus restoration ref on every sequence control. */
export const GeneratedButton = React.forwardRef<HTMLButtonElement,
  React.ComponentPropsWithoutRef<"button"> & { scanLabel?: string }
>(function GeneratedButton({ scanLabel, disabled, className, ...props }, forwarded) {
  const ref = React.useRef<HTMLButtonElement | null>(null);
  const id = React.useId();
  const blocked = React.useContext(Disabled) || !!disabled;
  const label = scanLabel ?? props["aria-label"] ?? String(props.children);
  const target = useLearnerAccessTarget(`generated-${id}`, label, () => ref.current?.click(), !blocked);
  return <button {...props} disabled={blocked} data-aac-highlighted={target.isHighlighted || undefined}
    className={`${className ?? ""} ${target.isHighlighted ? "ring-4 ring-action ring-offset-2" : ""}`}
    ref={node => {
      ref.current = node;
      target.ref(node);
      if (typeof forwarded === "function") forwarded(node);
      else if (forwarded) forwarded.current = node;
    }} />;
});

function GeneratedChoice({
  children,
  className,
  ...props
}: React.ComponentPropsWithoutRef<"input"> & { children?: React.ReactNode }) {
  const ref = React.useRef<HTMLInputElement | null>(null);
  const id = React.useId();
  const blocked = React.useContext(Disabled) || !!props.disabled;
  const target = useLearnerAccessTarget(
    `generated-${id}`,
    props["aria-label"] ?? "",
    () => ref.current?.click(),
    !blocked,
  );
  return (
    <label
      ref={target.pointerRef}
      data-aac-highlighted={target.isHighlighted || undefined}
      className={`aivo-choice${target.isHighlighted ? " ring-4 ring-action ring-offset-2" : ""}`}
    >
      <input
        {...props}
        disabled={blocked}
        className={className}
        ref={(node) => {
          ref.current = node;
          target.focusRef(node);
        }}
      />
      {children}
    </label>
  );
}

export function GeneratedControlScope({ disabled, children }: { disabled: boolean; children: React.ReactNode }) {
  const inherited = React.useContext(StudioCommunicationContext);
  const value = React.useMemo(() => ({ ...inherited, Button: GeneratedButton, Choice: GeneratedChoice }), [inherited]);
  return <Disabled.Provider value={disabled}>
    <StudioCommunicationContext.Provider value={value}>{children}</StudioCommunicationContext.Provider>
  </Disabled.Provider>;
}
