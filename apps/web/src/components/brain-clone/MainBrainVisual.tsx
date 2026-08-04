"use client";

/**
 * MainBrainVisual — the AIVO Main Brain (design doc 06 §2, board H1).
 *
 * The source brain: violet radial fill, two counter-rotating dashed orbit rings with satellites,
 * a gentle breathing scale, and four tutor-colored nodes pulsing. Pure presentational — no data
 * fetch. Decorative (`aria-hidden`); the "AIVO Main Brain" label is real text rendered by the
 * parent composition, never baked into the SVG.
 */

import * as React from "react";
import {
  BRAIN_FOLDS,
  BRAIN_MIDLINE,
  BRAIN_SILHOUETTE,
  BRAIN_VIEWBOX,
  MAIN_BRAIN_NODE_ACCENTS,
} from "./brain-visual";

export interface MainBrainVisualProps {
  /** Rendered width in px (height follows the viewBox ratio). */
  size?: number;
  /** False = settled (orbit off) — completion beat 6 (doc 05) and the static fallback. */
  animate?: boolean;
  reducedMotion?: boolean;
  /** Override the four node accent colors. */
  nodeAccents?: string[];
}

const NODE_POSITIONS: { cx: number; cy: number; dur: string; delay: string }[] = [
  { cx: 70, cy: 64, dur: "2.8s", delay: "0s" },
  { cx: 146, cy: 58, dur: "3.4s", delay: "0.6s" },
  { cx: 88, cy: 118, dur: "3s", delay: "1.1s" },
  { cx: 150, cy: 112, dur: "3.6s", delay: "1.6s" },
];

export function MainBrainVisual({
  size = 210,
  animate = true,
  reducedMotion = false,
  nodeAccents = MAIN_BRAIN_NODE_ACCENTS,
}: MainBrainVisualProps) {
  const moving = animate && !reducedMotion;
  const gradientId = React.useId();

  return (
    <svg
      viewBox={BRAIN_VIEWBOX}
      style={{ width: "100%", maxWidth: size, height: "auto", overflow: "visible" }}
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={gradientId} cx="46%" cy="40%" r="72%">
          <stop offset="0%" stopColor="#EDE9FE" />
          <stop offset="55%" stopColor="#C4B5FD" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </radialGradient>
      </defs>

      {/* counter-rotating orbit rings + satellites (beat 1) — off when settled/reduced */}
      {moving && (
        <>
          <g style={{ animation: "bc-orbit 20s linear infinite", transformOrigin: "105px 88px" }}>
            <ellipse cx="105" cy="88" rx="100" ry="76" fill="none" stroke="rgba(196,181,253,.5)" strokeWidth="1.4" strokeDasharray="3 9" />
            <circle cx="205" cy="88" r="4" fill="#C4B5FD" />
            <circle cx="55" cy="24" r="3" fill="#67E8F9" />
          </g>
          <g style={{ animation: "bc-orbit-rev 30s linear infinite", transformOrigin: "105px 88px" }}>
            <ellipse cx="105" cy="88" rx="86" ry="82" fill="none" stroke="rgba(103,232,249,.35)" strokeWidth="1.2" strokeDasharray="2 12" />
            <circle cx="105" cy="6" r="3" fill="#A78BFA" />
          </g>
        </>
      )}

      <g
        style={
          moving
            ? { animation: "bc-breathe 5.2s ease-in-out infinite", transformOrigin: "105px 88px" }
            : undefined
        }
      >
        <path d={BRAIN_SILHOUETTE} fill={`url(#${gradientId})`} stroke="#A78BFA" strokeWidth="2.5" />
        <path d={BRAIN_MIDLINE} stroke="#8B5CF6" strokeWidth="2" fill="none" opacity=".55" />
        <path d={BRAIN_FOLDS} stroke="#8B5CF6" strokeWidth="2" fill="none" opacity=".45" strokeLinecap="round" />
        {NODE_POSITIONS.map((n, i) => (
          <circle
            key={i}
            cx={n.cx}
            cy={n.cy}
            r={3.5}
            fill={nodeAccents[i % nodeAccents.length]}
            opacity={moving ? undefined : 0.75}
            style={
              moving
                ? { animation: `bc-pulse ${n.dur} ease-in-out ${n.delay} infinite` }
                : undefined
            }
          />
        ))}
      </g>
    </svg>
  );
}

export default MainBrainVisual;
