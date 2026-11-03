import type { CSSProperties } from "react";
import type { AgeBand } from "@aivo/learner-ui/presentation";

export const registerTarget = (register: AgeBand) => `var(--register-${register}-target)`;

export function registerSurface(register: AgeBand): CSSProperties {
  return {
    boxSizing: "border-box",
    display: "grid",
    gap: `var(--register-${register}-gap)`,
    padding: `var(--register-${register}-pad)`,
    color: "var(--ink)",
    backgroundColor: "var(--card)",
    border: "1px solid var(--border-default)",
    borderRadius: "var(--radius-card)",
    fontSize: `var(--register-${register}-type-body)`,
  };
}

export function targetStyle(register: AgeBand): CSSProperties {
  return {
    boxSizing: "border-box",
    minHeight: registerTarget(register),
    minWidth: registerTarget(register),
    fontSize: `var(--register-${register}-type-body)`,
  };
}

export const controlStyle: CSSProperties = {
  color: "var(--ink)",
  backgroundColor: "var(--card)",
  border: "1px solid var(--border-default)",
  borderRadius: "var(--radius-row)",
  paddingInline: "var(--space-3)",
  cursor: "pointer",
};
