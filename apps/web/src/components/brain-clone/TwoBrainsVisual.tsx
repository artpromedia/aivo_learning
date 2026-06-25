"use client";

/**
 * TwoBrainsVisual — the parent-facing "AIVO brain → learner brain" copy/personalize visual.
 *
 * Left: AIVO Learning Brain (complete, stable, softly lit). Right: [Name]'s AIVO Learning Brain,
 * which begins as a dim wireframe and gains its OWN colors, connections, and illuminated domain
 * regions as evidence transfers — becoming visibly distinct from the source brain (prompt §5).
 *
 * Accessibility: the SVG is decorative (aria-hidden); ALL meaning is carried by the visible captions
 * and the screen-reader narration rendered by the parent component, so nothing is conveyed by colour
 * or motion alone (prompt §13). Honors prefers-reduced-motion: no particles, a static cross-fade only.
 */

import * as React from "react";
import type { ProfileCategory, VisualSignature } from "@/lib/brain-clone";

/** Stable colour per profile category (also surfaced as a text label elsewhere — never colour-only). */
const CATEGORY_COLOR: Record<ProfileCategory, string> = {
  strengths: "#F59E0B",
  interests: "#F472B6",
  academic_starting_points: "#3B82F6",
  communication: "#8B5CF6",
  accessibility: "#06B6D4",
  sensory_support: "#14B8A6",
  attention_pacing: "#6366F1",
  motivation: "#EC4899",
  accommodations: "#10B981",
  curriculum_context: "#0EA5E9",
  tutor_strategies: "#A855F7",
};

const ALL_CATEGORIES = Object.keys(CATEGORY_COLOR) as ProfileCategory[];

export interface TwoBrainsVisualProps {
  learnerFirstName: string;
  visualSignature: VisualSignature;
  /** 0..1 — how far the personalization has progressed (completed stages / total). */
  revealRatio: number;
  /** Categories whose evidence has transferred so far (their region lights up). */
  revealedRegions: ProfileCategory[];
  reducedMotion: boolean;
  /** True while a live build is actively running (drives the directional stream animation). */
  building: boolean;
}

function hsl(h: number, s: number, l: number): string {
  return `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;
}

/** Position the 11 domain dots evenly around the learner brain's interior. */
function dotPos(i: number, total: number, cx: number, cy: number, rx: number, ry: number) {
  const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
  return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
}

export function TwoBrainsVisual({
  learnerFirstName,
  visualSignature,
  revealRatio,
  revealedRegions,
  reducedMotion,
  building,
}: TwoBrainsVisualProps) {
  const ratio = Math.max(0, Math.min(1, revealRatio));
  const revealed = new Set(revealedRegions);
  const primary = visualSignature.primaryHue;
  const accent = visualSignature.accentHues[0] ?? primary + 40;

  // Learner brain fill brightens and tints toward the learner's own hue as it personalizes.
  const learnerFill = hsl(primary, 70, 90 - ratio * 35);
  const learnerStroke = hsl(primary, 75, 55 - ratio * 10);
  const animateStream = building && !reducedMotion;

  return (
    <div className="relative w-full">
      <svg
        viewBox="0 0 600 280"
        className="h-auto w-full"
        role="presentation"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <radialGradient id="bc-master" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#EDE9FE" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </radialGradient>
          <linearGradient id="bc-stream" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor={hsl(primary, 80, 70)} stopOpacity="0.15" />
            <stop offset="100%" stopColor={hsl(accent, 85, 60)} stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* ---- transfer stream (left → right) ---- */}
        <line
          x1="232"
          y1="140"
          x2="368"
          y2="140"
          stroke="url(#bc-stream)"
          strokeWidth={3 + ratio * 3}
          strokeLinecap="round"
          strokeDasharray={reducedMotion ? "0" : "6 10"}
          opacity={0.5 + ratio * 0.5}
        >
          {animateStream && (
            <animate attributeName="stroke-dashoffset" from="32" to="0" dur="1.1s" repeatCount="indefinite" />
          )}
        </line>
        {/* direction arrowhead — makes left→right unmistakable */}
        <polygon points="368,140 354,132 354,148" fill={hsl(accent, 85, 58)} opacity={0.6 + ratio * 0.4} />

        {/* ---- master (AIVO) brain — complete, stable, softly lit ---- */}
        <g>
          <ellipse cx="150" cy="140" rx="80" ry="64" fill="url(#bc-master)" stroke="#A78BFA" strokeWidth="2.5" />
          <path d="M150 80 V200 M120 105 Q150 140 120 175 M180 105 Q150 140 180 175" stroke="#8B5CF6" strokeWidth="2" fill="none" opacity="0.55" />
          {!reducedMotion && (
            <ellipse cx="150" cy="140" rx="80" ry="64" fill="none" stroke="#C4B5FD" strokeWidth="2">
              <animate attributeName="opacity" values="0.2;0.6;0.2" dur="3.2s" repeatCount="indefinite" />
            </ellipse>
          )}
        </g>

        {/* ---- learner brain — starts dim wireframe, gains colour + lit domains ---- */}
        <g>
          <ellipse
            cx="450"
            cy="140"
            rx="80"
            ry="64"
            fill={learnerFill}
            fillOpacity={0.25 + ratio * 0.6}
            stroke={learnerStroke}
            strokeWidth="2.5"
            strokeDasharray={ratio < 0.98 ? `${4 + ratio * 8} ${8 - ratio * 7}` : "0"}
          />
          <path
            d="M450 80 V200 M420 105 Q450 140 420 175 M480 105 Q450 140 480 175"
            stroke={learnerStroke}
            strokeWidth="2"
            fill="none"
            opacity={0.2 + ratio * 0.6}
          />
          {ALL_CATEGORIES.map((cat, i) => {
            const { x, y } = dotPos(i, ALL_CATEGORIES.length, 450, 140, 52, 40);
            const lit = revealed.has(cat);
            return (
              <circle
                key={cat}
                cx={x}
                cy={y}
                r={lit ? 6 : 3}
                fill={lit ? CATEGORY_COLOR[cat] : "#CBD5E1"}
                opacity={lit ? 0.95 : 0.35}
              >
                {lit && !reducedMotion && (
                  <animate attributeName="r" values="5;7;5" dur={`${visualSignature.pulseMs / 1000}s`} repeatCount="indefinite" />
                )}
              </circle>
            );
          })}
          {/* individual pulse once mostly formed */}
          {ratio > 0.9 && !reducedMotion && (
            <ellipse cx="450" cy="140" rx="80" ry="64" fill="none" stroke={hsl(accent, 85, 60)} strokeWidth="2">
              <animate attributeName="opacity" values="0.15;0.7;0.15" dur={`${visualSignature.pulseMs / 1000}s`} repeatCount="indefinite" />
            </ellipse>
          )}
        </g>
      </svg>

      {/* visible labels — meaning is in text, not colour (prompt §13) */}
      <div className="mt-1 flex items-start justify-between gap-3 text-center">
        <div className="flex-1">
          <div className="text-[13px] font-extrabold text-ink">AIVO Learning Brain</div>
          <div className="text-[11px] text-muted">The shared teaching foundation</div>
        </div>
        <div aria-hidden className="self-center text-[11px] font-bold uppercase tracking-wide text-muted-faint">
          copies &amp; personalizes →
        </div>
        <div className="flex-1">
          <div className="text-[13px] font-extrabold text-ink">{learnerFirstName}&apos;s AIVO Learning Brain</div>
          <div className="text-[11px] text-muted">{ratio >= 0.98 ? "Personalized & distinct" : "Becoming personalized"}</div>
        </div>
      </div>
    </div>
  );
}

export { CATEGORY_COLOR };
