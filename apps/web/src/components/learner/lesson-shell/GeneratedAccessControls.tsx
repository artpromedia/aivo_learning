"use client";

import * as React from "react";
import { StudioCommunicationContext } from "@aivo/studio-slices/web";
import type { AnswerRequest, ClientStep, ResponseMethod } from "@aivo/lesson-shell/client";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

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
    className={`${className ?? ""} min-h-11 min-w-11 ${target.isHighlighted ? "ring-4 ring-action ring-offset-2" : ""}`}
    ref={node => {
      ref.current = node;
      target.ref(node);
      if (typeof forwarded === "function") forwarded(node);
      else if (forwarded) forwarded.current = node;
    }} />;
});

function GeneratedChoice(props: React.ComponentPropsWithoutRef<"input">) {
  const ref = React.useRef<HTMLInputElement | null>(null);
  const id = React.useId();
  const blocked = React.useContext(Disabled) || !!props.disabled;
  const target = useLearnerAccessTarget(`generated-${id}`, props["aria-label"] ?? "", () => ref.current?.click(), !blocked);
  return <input {...props} disabled={blocked} data-aac-highlighted={target.isHighlighted || undefined}
    className={target.isHighlighted ? "ring-4 ring-action ring-offset-2" : props.className}
    ref={node => { ref.current = node; target.ref(node); }} />;
}

export function GeneratedControlScope({ disabled, children }: { disabled: boolean; children: React.ReactNode }) {
  const inherited = React.useContext(StudioCommunicationContext);
  const value = React.useMemo(() => ({ ...inherited, Button: GeneratedButton, Choice: GeneratedChoice }), [inherited]);
  return <Disabled.Provider value={disabled}>
    <StudioCommunicationContext.Provider value={value}>{children}</StudioCommunicationContext.Provider>
  </Disabled.Provider>;
}
