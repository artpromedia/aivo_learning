"use client";

/**
 * BrainTransferStream — directional synthesis cues between the two brains (doc 06 §4, board H1).
 *
 * Active: three bezier streams (violet→teal gradient, dash-flow) + up to 3 traveling insight chips
 * + a direction arrowhead. Quiet (settled/complete): a single faint arc + emerald check node.
 * Off: nothing moves, one static faint line preserves the relationship.
 *
 * The SVG is decorative; the caption "synthesizes & personalizes →" is real text rendered by the
 * parent composition OUTSIDE the SVG. Direction: "ltr" (default), "rtl" (mirrored for RTL locales —
 * the arrow still points source → learner), "ttb" (stacked mobile layout, arrow points down).
 */

import * as React from "react";
import type { ProfileCategory } from "@/lib/brain-clone";
import { CATEGORY_COLOR } from "./brain-visual";

export interface StreamChip {
  category: ProfileCategory;
  label: string;
}

export interface BrainTransferStreamProps {
  /** True while synthesis is genuinely running (live) or being replayed. */
  active: boolean;
  /** 0..1 — brightens the stream as more stages complete. */
  intensity?: number;
  /** ≤3 traveling insight chips (category dot + one word). */
  chips?: StreamChip[];
  reducedMotion?: boolean;
  direction?: "ltr" | "rtl" | "ttb";
  /** Rendered when the stream has settled (build complete) — quiet arc + check node. */
  quiet?: boolean;
}

const STREAM_PATHS = [
  { d: "M6 108 C 90 62, 210 62, 294 108", width: 2.4, dash: "7 11", dur: "1.6s" },
  { d: "M6 120 C 100 96, 200 96, 294 120", width: 2, dash: "5 13", dur: "2.2s" },
  { d: "M6 132 C 90 168, 210 168, 294 132", width: 2.4, dash: "7 11", dur: "1.9s" },
];

export function BrainTransferStream({
  active,
  intensity = 0.6,
  chips = [],
  reducedMotion = false,
  direction = "ltr",
  quiet = false,
}: BrainTransferStreamProps) {
  const gradientId = React.useId();
  const moving = active && !reducedMotion && !quiet;
  const level = Math.max(0, Math.min(1, intensity));
  const shownChips = chips.slice(0, 3);

  if (direction === "ttb") {
    // Stacked (mobile/narrow) variant — direction must survive stacking (doc 09).
    return (
      <div className="relative flex h-16 w-full items-center justify-center" aria-hidden="true">
        <svg viewBox="0 0 40 64" className="h-full" role="presentation" focusable="false">
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#A78BFA" stopOpacity=".25" />
              <stop offset="100%" stopColor="#5EEAD4" stopOpacity=".95" />
            </linearGradient>
          </defs>
          <line
            x1="20"
            y1="4"
            x2="20"
            y2="50"
            stroke={`url(#${gradientId})`}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeDasharray="6 9"
            style={moving ? { animation: "bc-dash 1.8s linear infinite" } : undefined}
          />
          <polygon points="20,60 13,49 27,49" fill="#5EEAD4" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className="relative h-full min-h-[120px] w-full"
      style={direction === "rtl" ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 300 240"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        role="presentation"
        focusable="false"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#A78BFA" stopOpacity=".25" />
            <stop offset="100%" stopColor="#5EEAD4" stopOpacity=".95" />
          </linearGradient>
        </defs>

        {quiet ? (
          <>
            {/* settled: one faint arc + check node (beat 6) */}
            <path
              d="M6 120 C 100 96, 200 96, 294 120"
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={0.55}
            />
            <circle cx="150" cy="102" r="12" fill="#0F766E" opacity="0.9" />
            <path
              d="M144 102l4 4 8-8"
              fill="none"
              stroke="#5EEAD4"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            {STREAM_PATHS.map((p, i) => (
              <path
                key={i}
                d={p.d}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth={p.width}
                strokeLinecap="round"
                strokeDasharray={p.dash}
                opacity={0.35 + level * 0.65}
                style={moving ? { animation: `bc-dash ${p.dur} linear infinite` } : undefined}
              />
            ))}
            <polygon points="294,120 281,113 281,127" fill="#5EEAD4" opacity={0.6 + level * 0.4} />
          </>
        )}
      </svg>

      {/* traveling insight chips along the middle stream (≤3, doc 05 beat 3) */}
      {moving &&
        shownChips.map((chip, i) => (
          <span
            key={`${chip.category}_${i}`}
            className="absolute flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-sm"
            style={
              direction === "rtl"
                ? {
                    offsetPath: `path("M6 120 C 100 96, 200 96, 294 120")`,
                    offsetRotate: "0deg",
                    animation: `bc-travel 4.6s ease-in-out ${i * 1.5}s infinite`,
                    transform: "scaleX(-1)",
                  }
                : {
                    offsetPath: `path("M6 120 C 100 96, 200 96, 294 120")`,
                    offsetRotate: "0deg",
                    animation: `bc-travel 4.6s ease-in-out ${i * 1.5}s infinite`,
                  }
            }
          >
            <span
              className="inline-block size-2 rounded-full"
              style={{ background: CATEGORY_COLOR[chip.category] }}
            />
            {chip.label}
          </span>
        ))}
    </div>
  );
}

export default BrainTransferStream;
