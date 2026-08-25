"use client";

/**
 * StageRoadmap — the six-stage lesson roadmap shared across learner surfaces.
 *
 * Design: Aivo redesign handoff W2 §4.3 (lesson stage navigation) plus
 * W1 §7.1 (the mission stage meter on the learner home):
 * - `side`: the workspace side-rail list — a `<nav aria-label>` of one row per
 *   stage. Each row pairs a 24px state circle (done: saved-green with a "✓"
 *   glyph; current: brand primary with a white number; upcoming: warm neutral
 *   with the number) with the localized stage name. The current row carries
 *   `aria-current="step"`, and the current name sits on a soft primary pill.
 *   `footerLabel` (e.g. localized "Stage 4 of 6") renders under the list.
 * - `top`: the compact workspace top bar — six 8px pill segments (done
 *   success-green, current brand primary at double flex, upcoming warm idle),
 *   each titled with its stage name, wrapped in `role="img"` with the given
 *   aria label; `trailingLabel` (e.g. "Practice — 4 of 6 stages") renders
 *   beside it as readable text.
 * - `meter`: the W1 §7.1 mission stage meter — same segments and colors as
 *   `top` but with the mission-dot proportions (current stage flex 2.2) and
 *   the meter's trailing-label type (12.5px/700).
 * - Display-only in every variant: the roadmap reports progress, it is not a
 *   navigator — `onSelectStage` is typed `never` so no click wiring can creep
 *   in. Non-interactive, so no hit-target minimum applies.
 * - Never color alone: done/current/upcoming are carried by the ✓ glyph and
 *   numbers (side), the segment `title` names, and the caller-localized
 *   footer/trailing labels — color only reinforces.
 * - All copy (stage names, aria label, footer/trailing labels) comes in via
 *   props; the package embeds no English strings.
 *
 * Styling follows the package convention (see UnavailableCard): inline styles
 * reading design-token CSS variables with the ratified literal fallbacks —
 * no Tailwind pipeline required by consumers.
 */
import * as React from "react";

export type StageRoadmapVariant = "side" | "top" | "meter";

export type StageState = "done" | "current" | "upcoming";

export interface StageRoadmapProps {
  /** Localized stage names, in lesson order (the canonical lesson has six). */
  stages: string[];
  /** Index of the stage in progress; earlier stages render as done. */
  currentIndex: number;
  /** Which roadmap presentation to render (W2 §4.3 side/top, W1 §7.1 meter). */
  variant: StageRoadmapVariant;
  /** Localized label for the `<nav>` (side) or `role="img"` group (top/meter). */
  ariaLabel: string;
  /** side only: localized progress line under the list, e.g. "Stage 4 of 6". */
  footerLabel?: string;
  /**
   * top/meter only: localized readable text beside the segments, e.g.
   * "Practice — 4 of 6 stages". Rendered outside the `role="img"` wrapper so
   * assistive tech reads it as text.
   */
  trailingLabel?: string;
  /**
   * The roadmap is display-only (W2 §4.3): stages are never clickable here.
   * Typed `never` so a selection handler cannot be wired in by mistake.
   */
  onSelectStage?: never;
  /** Class passthrough for consumers that layout with utility classes. */
  className?: string;
  style?: React.CSSProperties;
}

function stateOf(index: number, currentIndex: number): StageState {
  if (index < currentIndex) return "done";
  if (index === currentIndex) return "current";
  return "upcoming";
}

/** Segment fills shared by the top bar and the mission meter (ratified hexes). */
const SEGMENT_FILL: Record<StageState, string> = {
  done: "var(--aivo-success, #10B981)",
  current: "var(--aivo-primary, #7C3AED)",
  upcoming: "var(--learner-warm-stage-idle, #E7DFD4)",
};

function SideRoadmap({
  stages,
  currentIndex,
  ariaLabel,
  footerLabel,
  className,
  style,
}: StageRoadmapProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className={className}
      style={{ display: "flex", flexDirection: "column", gap: 8, ...style }}
    >
      <ol
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        {stages.map((name, i) => {
          const state = stateOf(i, currentIndex);

          const circle: React.CSSProperties = {
            width: 24,
            height: 24,
            borderRadius: 999,
            flex: "none",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 12,
            fontWeight: 800,
            lineHeight: 1,
            ...(state === "done" && {
              background: "var(--session-saved-bg, #D1FAE5)",
              color: "var(--session-saved-fg, #047857)",
            }),
            ...(state === "current" && {
              background: "var(--aivo-primary, #7C3AED)",
              color: "#FFFFFF",
            }),
            ...(state === "upcoming" && {
              background: "var(--learner-warm-card-border, #EFE8DF)",
              color: "var(--learner-warm-ink-faint, #8A8378)",
            }),
          };

          const nameStyle: React.CSSProperties = {
            fontSize: 12.5,
            lineHeight: 1.3,
            ...(state === "current" && {
              fontWeight: 800,
              color: "var(--brand-800, #5B21B6)",
              background: "var(--aivo-primary-soft, #EDE9FE)",
              borderRadius: 12,
              padding: "4px 10px",
            }),
            ...(state === "done" && {
              fontWeight: 700,
              color: "var(--session-saved-fg, #047857)",
            }),
            ...(state === "upcoming" && {
              fontWeight: 700,
              color: "var(--learner-warm-ink-faint, #8A8378)",
            }),
          };

          return (
            <li
              key={i}
              aria-current={state === "current" ? "step" : undefined}
              data-stage-state={state}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <span style={circle}>{state === "done" ? "✓" : i + 1}</span>
              <span style={nameStyle}>{name}</span>
            </li>
          );
        })}
      </ol>
      {footerLabel && (
        <p
          style={{
            margin: 0,
            fontSize: 11,
            fontWeight: 700,
            color: "var(--learner-warm-ink-faint, #8A8378)",
          }}
        >
          {footerLabel}
        </p>
      )}
    </nav>
  );
}

function BarRoadmap({
  stages,
  currentIndex,
  variant,
  ariaLabel,
  trailingLabel,
  className,
  style,
}: StageRoadmapProps) {
  // top = W2 §4.3 top bar (current flex 2); meter = W1 §7.1 mission dots
  // (current flex 2.2, meter trailing type 12.5px/700 vs the bar's 11.5px/800).
  const currentGrow = variant === "meter" ? 2.2 : 2;

  return (
    <div
      className={className}
      style={{ display: "flex", alignItems: "center", gap: 10, ...style }}
    >
      <div
        role="img"
        aria-label={ariaLabel}
        style={{ display: "flex", alignItems: "center", gap: 5, flex: "1 1 auto" }}
      >
        {stages.map((name, i) => {
          const state = stateOf(i, currentIndex);
          return (
            <span
              key={i}
              title={name}
              data-stage-state={state}
              style={{
                height: 8,
                borderRadius: 999,
                flexGrow: state === "current" ? currentGrow : 1,
                flexShrink: 1,
                flexBasis: "0%",
                background: SEGMENT_FILL[state],
              }}
            />
          );
        })}
      </div>
      {trailingLabel && (
        <span
          style={{
            flex: "none",
            whiteSpace: "nowrap",
            fontSize: variant === "meter" ? 12.5 : 11.5,
            fontWeight: variant === "meter" ? 700 : 800,
            color: "var(--learner-warm-ink-soft, #6B6459)",
          }}
        >
          {trailingLabel}
        </span>
      )}
    </div>
  );
}

export function StageRoadmap(props: StageRoadmapProps) {
  if (props.variant === "side") return <SideRoadmap {...props} />;
  return <BarRoadmap {...props} />;
}
