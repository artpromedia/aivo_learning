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

export function tileStyle(
  register: AgeBand,
  state: { pressed?: boolean; tried?: boolean } = {},
): CSSProperties {
  return {
    ...targetStyle(register),
    boxSizing: "border-box",
    padding: "var(--space-2) var(--space-3)",
    border: state.pressed ? "2px solid var(--brand-600)" : "1px solid var(--border-default)",
    borderRadius: "var(--radius-row)",
    backgroundColor: state.pressed ? "var(--brand-wash)" : "var(--card)",
    color: "var(--ink)",
    font: "inherit",
    opacity: state.tried ? 0.55 : 1,
    cursor: "pointer",
  };
}

export function primaryButtonStyle(register: AgeBand): CSSProperties {
  return {
    ...targetStyle(register),
    border: "1px solid var(--brand-600)",
    borderRadius: "var(--radius-pill)",
    paddingInline: "var(--space-4)",
    color: "var(--card)",
    backgroundColor: "var(--brand-600)",
    fontWeight: 700,
    cursor: "pointer",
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
