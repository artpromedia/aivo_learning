"use client";

/**
 * SessionChip — the session-state pill shared across learner surfaces.
 *
 * Design: Aivo redesign handoff W2 §8 — the session-state pill:
 * - One small `role="status"` pill that truthfully names what is happening to
 *   the learner's work: saved / saving / offline / reconnecting / resumed /
 *   complete. `role="status"` gives a polite implicit live region, so state
 *   changes are announced calmly without an alert.
 * - Colors come from the session token triplet for the state
 *   (`--session-<state>-{fg|bg|border}`), each read as a CSS variable with the
 *   ratified fallback hex, so the pill renders correctly with or without the
 *   app's token stylesheet.
 * - Never color alone: the `label` prop carries the words (and any icon glyph
 *   the app chooses, e.g. "✓ Saved"). The package embeds no copy — apps
 *   localize and pass the label in.
 * - Non-interactive: a status readout, not a control, so no hit-target
 *   minimum applies.
 *
 * Styling follows the package convention (see UnavailableCard): inline styles
 * reading design-token CSS variables with literal fallbacks — no Tailwind
 * pipeline required by consumers.
 */
import * as React from "react";

export type SessionChipState =
  | "saved"
  | "saving"
  | "offline"
  | "reconnecting"
  | "resumed"
  | "complete";

export interface SessionChipProps {
  /** Which session state the pill reports; selects the token triplet. */
  state: SessionChipState;
  /**
   * Localized text for the pill, including any icon glyph the app chooses
   * (e.g. "✓ Saved"). State is carried by these words, never color alone.
   */
  label: string;
  /** Tighter variant for dense headers (fontSize 11, padding 3px 9px). */
  compact?: boolean;
  /** Class passthrough for consumers that layout with utility classes. */
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Ratified fallback hexes from the redesign handoff (W2 §8), used only as
 * `var()` fallbacks for the `--session-<state>-{fg|bg|border}` tokens.
 */
const SESSION_FALLBACKS: Record<
  SessionChipState,
  { fg: string; bg: string; border: string }
> = {
  saved: { fg: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  saving: { fg: "#8A5A00", bg: "#FFFBEB", border: "#FDE68A" },
  offline: { fg: "#8A5A00", bg: "#FFF7E6", border: "#F4D9A6" },
  reconnecting: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  resumed: { fg: "#5B21B6", bg: "#F5F3FF", border: "#DDD6FE" },
  complete: { fg: "#5B21B6", bg: "#F5F3FF", border: "#DDD6FE" },
};

export function SessionChip({
  state,
  label,
  compact,
  className,
  style,
}: SessionChipProps) {
  const fallback = SESSION_FALLBACKS[state];

  const chipStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    fontSize: compact ? 11 : 12,
    fontWeight: 800,
    lineHeight: 1.2,
    borderRadius: 999,
    padding: compact ? "3px 9px" : "5px 12px",
    whiteSpace: "nowrap",
    color: `var(--session-${state}-fg, ${fallback.fg})`,
    background: `var(--session-${state}-bg, ${fallback.bg})`,
    border: `1px solid var(--session-${state}-border, ${fallback.border})`,
    ...style,
  };

  return (
    <span role="status" data-state={state} className={className} style={chipStyle}>
      {label}
    </span>
  );
}
