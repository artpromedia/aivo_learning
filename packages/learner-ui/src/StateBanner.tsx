"use client";

/**
 * StateBanner — the full-width session/status banner shared across learner
 * surfaces.
 *
 * Design: Aivo redesign handoff W2 §4.2 (session state banners) + W1 (offline
 * banner):
 * - One shape for every session state: saved / saving / offline /
 *   reconnecting / resumed / complete, plus the W1-derived "unavailable"
 *   (offline/warn triplet) and "readonly" (slate) states.
 * - `role="status"` — an implicitly polite live region, so state changes are
 *   announced calmly, never as alerts.
 * - Never color alone: callers pass the localized copy as `children` and an
 *   optional aria-hidden emoji `icon`; the tint is reinforcement, not the
 *   message. The package embeds no English strings — apps localize.
 * - Optional trailing `action` slot for a single quiet control (e.g. "Retry
 *   now"); callers own its labeling and hit target
 *   (var(--learner-hit-target, 48px)).
 *
 * Styling follows packages/stage-ui: inline styles reading the design-token
 * CSS variables (with the ratified fallback hexes), so the package works
 * without the app's Tailwind pipeline.
 */
import * as React from "react";

export type StateBannerVariant =
  | "saved"
  | "saving"
  | "offline"
  | "reconnecting"
  | "resumed"
  | "complete"
  | "unavailable"
  | "readonly";

export interface StateBannerProps {
  /** Which session/status tint the banner wears. */
  variant: StateBannerVariant;
  /** Localized copy — the state must be carried by these words, never color alone. */
  children: React.ReactNode;
  /** Optional emoji marker, rendered aria-hidden (decoration only). */
  icon?: string;
  /** Optional trailing control slot (e.g. a retry button); caller labels it. */
  action?: React.ReactNode;
  /** Class passthrough for consumers that layout with utility classes. */
  className?: string;
  style?: React.CSSProperties;
}

interface VariantTriplet {
  fg: string;
  bg: string;
  border: string;
}

function sessionTriplet(
  name: string,
  fg: string,
  bg: string,
  border: string,
): VariantTriplet {
  return {
    fg: `var(--session-${name}-fg, ${fg})`,
    bg: `var(--session-${name}-bg, ${bg})`,
    border: `var(--session-${name}-border, ${border})`,
  };
}

const VARIANT_STYLES: Record<StateBannerVariant, VariantTriplet> = {
  saved: sessionTriplet("saved", "#047857", "#ECFDF5", "#A7F3D0"),
  saving: sessionTriplet("saving", "#8A5A00", "#FFFBEB", "#FDE68A"),
  offline: sessionTriplet("offline", "#8A5A00", "#FFF7E6", "#F4D9A6"),
  reconnecting: sessionTriplet("reconnecting", "#0E7490", "#ECFEFF", "#A5F3FC"),
  resumed: sessionTriplet("resumed", "#5B21B6", "#F5F3FF", "#DDD6FE"),
  complete: sessionTriplet("complete", "#5B21B6", "#F5F3FF", "#DDD6FE"),
  // W1: "unavailable" wears the offline/warn triplet — same honest amber.
  unavailable: sessionTriplet("offline", "#8A5A00", "#FFF7E6", "#F4D9A6"),
  // Read-only is quiet slate, not a warning.
  readonly: {
    fg: "var(--slate-600, #475569)",
    bg: "var(--slate-100, #F1F5F9)",
    border: "var(--slate-200, #E2E8F0)",
  },
};

export function StateBanner({
  variant,
  children,
  icon,
  action,
  className,
  style,
}: StateBannerProps) {
  const tint = VARIANT_STYLES[variant];

  const bannerStyle: React.CSSProperties = {
    boxSizing: "border-box",
    width: "100%",
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    padding: "9px 14px",
    fontSize: 13,
    fontWeight: 700,
    lineHeight: 1.4,
    color: tint.fg,
    background: tint.bg,
    border: `1.5px solid ${tint.border}`,
    ...style,
  };

  return (
    <div role="status" data-variant={variant} className={className} style={bannerStyle}>
      {icon && (
        <span aria-hidden style={{ fontSize: 15, lineHeight: 1 }}>
          {icon}
        </span>
      )}
      <span style={{ flex: "1 1 auto", minWidth: 0 }}>{children}</span>
      {action && (
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
          {action}
        </span>
      )}
    </div>
  );
}
