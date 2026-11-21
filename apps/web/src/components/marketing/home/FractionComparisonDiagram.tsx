"use client";

import * as React from "react";
import Image from "next/image";
import {
  IllustratedLayeredCakeSvg,
  IllustratedPizzaSvg,
  IllustratedTriangleFractionSvg,
  StackedFraction,
} from "./FractionIllustrations";

/**
 * Mathematically exact SVG fraction-strip diagram comparing 3/4 and 2/3,
 * paired with concrete illustrated fraction models (equal-radius pizzas,
 * 3D frosted layered cake, and centroid-split equilateral triangle).
 *
 * Geometry invariant:
 *   - Both bars represent the exact same whole: x = WHOLE_X (56) to x = WHOLE_X + WHOLE_W (392).
 *   - WHOLE_W = 336 (exact multiple of 12, 4, and 3):
 *       • 1/4 = 84  →  3/4 = 252  (x = 56 → 308)
 *       • 1/3 = 112 →  2/3 = 224  (x = 56 → 280)
 *       • 1/12 = 28 →  3/4 − 2/3 = 9/12 − 8/12 = 1/12 (308 − 280 = 28)
 *   - Zero CSS flex-gap distortion: all partition lines sit on exact mathematical coordinates.
 */

export const FRACTION_DIAGRAM_GEOMETRY = {
  viewBoxWidth: 420,
  viewBoxHeight: 212,
  wholeX: 56,
  wholeWidth: 336,
  quarterWidth: 84,
  thirdWidth: 112,
  twelfthWidth: 28,
  threeFourthsWidth: 252,
  twoThirdsWidth: 224,
  threeFourthsEndX: 308,
  twoThirdsEndX: 280,
} as const;

export interface FractionComparisonDiagramProps {
  badge: React.ReactNode;
  stageLabel: string;
  prompt: string;
  tutorHint: string;
  parentNote: string;
  toggleShowLabel: string;
  toggleHideLabel: string;
  accessibleSummary: string;
  wholeLabel: string;
}

type VisualModel = "pizza" | "cake-triangle";

export function FractionComparisonDiagram({
  badge,
  stageLabel,
  prompt,
  tutorHint,
  parentNote,
  toggleShowLabel,
  toggleHideLabel,
  accessibleSummary,
  wholeLabel,
}: FractionComparisonDiagramProps) {
  const [showTwelfthsHint, setShowTwelfthsHint] = React.useState(false);
  const [visualModel, setVisualModel] = React.useState<VisualModel>("pizza");
  const titleId = React.useId();
  const descId = React.useId();

  const {
    viewBoxWidth,
    viewBoxHeight,
    wholeX,
    wholeWidth,
    quarterWidth,
    thirdWidth,
    twelfthWidth,
    threeFourthsWidth,
    twoThirdsWidth,
    threeFourthsEndX,
    twoThirdsEndX,
  } = FRACTION_DIAGRAM_GEOMETRY;

  const topBarY = 44;
  const barHeight = 40;
  const bottomBarY = 104;
  const wholeEndX = wholeX + wholeWidth;

  return (
    <div
      data-testid="fraction-comparison-card"
      className="rounded-2xl border border-subtle bg-card p-5 shadow-lg"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Image
            src="/assets/tutors/nova.png"
            alt="Nova"
            width={40}
            height={40}
            className="size-10 rounded-xl object-cover"
          />
          <div>
            <p className="font-body text-xs font-extrabold uppercase tracking-wider text-muted-strong">
              {stageLabel}
            </p>
            <p className="font-heading text-base font-bold text-ink">{prompt}</p>
          </div>
        </div>
        {badge}
      </div>

      {/* Illustrated concrete models + equal-whole mathematically exact SVG fraction bars */}
      <div className="mt-4 rounded-xl border border-subtle bg-surface p-3.5">
        {/* Concrete illustrated fraction stage (Equal Pizzas | Cake & Triangle) */}
        <div
          data-testid="fraction-illustrated-stage"
          className="mb-3 rounded-xl border border-subtle bg-card px-3 py-3"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-body text-xs font-extrabold uppercase tracking-wider text-muted-strong">
              Visual model
            </span>
            <div
              role="group"
              aria-label="Fraction visual model"
              className="inline-flex rounded-lg border border-subtle bg-surface p-0.5"
            >
              <button
                type="button"
                aria-pressed={visualModel === "pizza"}
                onClick={() => setVisualModel("pizza")}
                className={`rounded-md px-2.5 py-1 font-body text-xs font-bold transition ${
                  visualModel === "pizza"
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-strong hover:text-ink"
                }`}
              >
                Equal pizzas
              </button>
              <button
                type="button"
                aria-pressed={visualModel === "cake-triangle"}
                onClick={() => setVisualModel("cake-triangle")}
                className={`rounded-md px-2.5 py-1 font-body text-xs font-bold transition ${
                  visualModel === "cake-triangle"
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-strong hover:text-ink"
                }`}
              >
                Cake &amp; triangle
              </button>
            </div>
          </div>

          {visualModel === "pizza" ? (
            <div
              data-testid="fraction-model-pizza"
              className="flex items-center justify-around gap-2 py-1"
            >
              <div className="flex items-center gap-2">
                <StackedFraction numerator={3} denominator={4} accent="plum" />
                <IllustratedPizzaSvg
                  numerator={3}
                  denominator={4}
                  showTwelfths={showTwelfthsHint}
                  accentStroke="#6D28D9"
                  testId="illustrated-pizza-3-4"
                />
              </div>

              <div className="flex flex-col items-center gap-1">
                <span
                  aria-hidden
                  className="grid size-8 place-items-center rounded-full border border-subtle bg-surface font-heading text-lg font-extrabold text-ink"
                >
                  &gt;
                </span>
                {showTwelfthsHint && (
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 font-body text-xs font-extrabold text-primary">
                    +1/12
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <IllustratedPizzaSvg
                  numerator={2}
                  denominator={3}
                  showTwelfths={showTwelfthsHint}
                  accentStroke="#047857"
                  testId="illustrated-pizza-2-3"
                />
                <StackedFraction numerator={2} denominator={3} accent="emerald" />
              </div>
            </div>
          ) : (
            <div
              data-testid="fraction-model-cake-triangle"
              className="flex items-center justify-around gap-2 py-1"
            >
              <div className="flex items-center gap-2">
                <StackedFraction numerator={3} denominator={4} accent="plum" />
                <IllustratedLayeredCakeSvg testId="illustrated-cake-3-4" />
              </div>

              <span
                aria-hidden
                className="grid size-8 place-items-center rounded-full border border-subtle bg-surface font-heading text-lg font-extrabold text-ink"
              >
                &gt;
              </span>

              <div className="flex items-center gap-2">
                <IllustratedTriangleFractionSvg testId="illustrated-triangle-2-3" />
                <StackedFraction numerator={2} denominator={3} accent="emerald" />
              </div>
            </div>
          )}
        </div>

        <svg
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
          data-testid="fraction-comparison-svg"
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          className="h-auto w-full"
        >
          <title id={titleId}>Equal-whole fraction comparison of 3/4 and 2/3</title>
          <desc id={descId}>{accessibleSummary}</desc>

          {/* Top ruler: 0 to 1 whole alignment rail */}
          <line
            x1={wholeX}
            y1={24}
            x2={wholeEndX}
            y2={24}
            stroke="var(--border-strong)"
            strokeWidth="1.5"
          />
          <line
            x1={wholeX}
            y1={19}
            x2={wholeX}
            y2={156}
            stroke="var(--border-strong)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <line
            x1={wholeEndX}
            y1={19}
            x2={wholeEndX}
            y2={156}
            stroke="var(--border-strong)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <text
            x={wholeX}
            y={14}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="var(--fg-2)"
          >
            0
          </text>
          <text
            x={wholeEndX}
            y={14}
            textAnchor="end"
            fontSize="11"
            fontWeight="700"
            fill="var(--fg-2)"
          >
            {wholeLabel}
          </text>

          {/* Optional 1/12 common-denominator alignment grid when hint is toggled */}
          {showTwelfthsHint && (
            <g data-testid="twelfths-hint-grid">
              {Array.from({ length: 13 }, (_, idx) => {
                const tickX = wholeX + idx * twelfthWidth;
                return (
                  <line
                    key={idx}
                    x1={tickX}
                    y1={36}
                    x2={tickX}
                    y2={156}
                    stroke="var(--brand-400)"
                    strokeWidth={idx === 8 || idx === 9 ? "1.5" : "0.75"}
                    strokeDasharray={idx === 8 || idx === 9 ? undefined : "2 3"}
                    opacity={idx === 8 || idx === 9 ? 0.9 : 0.45}
                  />
                );
              })}
              <text
                x={twoThirdsEndX}
                y={170}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--status-ok-fg)"
              >
                8/12
              </text>
              <text
                x={threeFourthsEndX}
                y={170}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--brand-600)"
              >
                9/12
              </text>
            </g>
          )}

          {/* Row 1: 3/4 (4 equal quarters, 3 shaded) */}
          <g data-testid="fraction-bar-3-4">
            <text
              x={wholeX - 12}
              y={topBarY + barHeight / 2 + 5}
              textAnchor="end"
              fontSize="15"
              fontWeight="800"
              fill="var(--brand-600)"
            >
              3/4
            </text>
            {/* Unshaded whole frame */}
            <rect
              data-testid="whole-bar-3-4"
              x={wholeX}
              y={topBarY}
              width={wholeWidth}
              height={barHeight}
              rx={6}
              fill="var(--surface-card)"
              stroke="var(--border-strong)"
              strokeWidth="1.5"
            />
            {/* Exact 3/4 shaded region (width = 252 of 336) */}
            <rect
              data-testid="shaded-bar-3-4"
              x={wholeX}
              y={topBarY}
              width={threeFourthsWidth}
              height={barHeight}
              rx={5}
              fill="var(--brand-600)"
            />
            {/* Exact quarter dividers and unit-fraction labels */}
            {[1, 2, 3].map((q) => (
              <line
                key={q}
                x1={wholeX + q * quarterWidth}
                y1={topBarY}
                x2={wholeX + q * quarterWidth}
                y2={topBarY + barHeight}
                stroke={q < 3 ? "var(--surface-card)" : "var(--border-strong)"}
                strokeWidth="1.5"
              />
            ))}
            {[0, 1, 2, 3].map((q) => (
              <text
                key={q}
                x={wholeX + q * quarterWidth + quarterWidth / 2}
                y={topBarY + barHeight / 2 + 4}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={q < 3 ? "var(--fg-inverse)" : "var(--fg-3)"}
              >
                1/4
              </text>
            ))}
          </g>

          {/* Row 2: 2/3 (3 equal thirds, 2 shaded) */}
          <g data-testid="fraction-bar-2-3">
            <text
              x={wholeX - 12}
              y={bottomBarY + barHeight / 2 + 5}
              textAnchor="end"
              fontSize="15"
              fontWeight="800"
              fill="var(--status-ok-fg)"
            >
              2/3
            </text>
            {/* Unshaded whole frame */}
            <rect
              data-testid="whole-bar-2-3"
              x={wholeX}
              y={bottomBarY}
              width={wholeWidth}
              height={barHeight}
              rx={6}
              fill="var(--surface-card)"
              stroke="var(--border-strong)"
              strokeWidth="1.5"
            />
            {/* Exact 2/3 shaded region (width = 224 of 336) */}
            <rect
              data-testid="shaded-bar-2-3"
              x={wholeX}
              y={bottomBarY}
              width={twoThirdsWidth}
              height={barHeight}
              rx={5}
              fill="var(--status-ok-fg)"
            />
            {/* Exact third dividers and unit-fraction labels */}
            {[1, 2].map((t) => (
              <line
                key={t}
                x1={wholeX + t * thirdWidth}
                y1={bottomBarY}
                x2={wholeX + t * thirdWidth}
                y2={bottomBarY + barHeight}
                stroke={t < 2 ? "var(--surface-card)" : "var(--border-strong)"}
                strokeWidth="1.5"
              />
            ))}
            {[0, 1, 2].map((t) => (
              <text
                key={t}
                x={wholeX + t * thirdWidth + thirdWidth / 2}
                y={bottomBarY + barHeight / 2 + 4}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={t < 2 ? "var(--fg-inverse)" : "var(--fg-3)"}
              >
                1/3
              </text>
            ))}
          </g>

          {/* Direct comparison guide showing 3/4 reaches 1/12 farther than 2/3 */}
          <line
            x1={twoThirdsEndX}
            y1={topBarY + barHeight}
            x2={twoThirdsEndX}
            y2={bottomBarY}
            stroke="var(--status-ok-fg)"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          <line
            x1={threeFourthsEndX}
            y1={topBarY + barHeight}
            x2={threeFourthsEndX}
            y2={bottomBarY + barHeight + 12}
            stroke="var(--brand-600)"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          {/* Highlighted 1/12 difference span between 2/3 (280) and 3/4 (308) */}
          <rect
            data-testid="fraction-difference-band"
            x={twoThirdsEndX}
            y={bottomBarY}
            width={threeFourthsEndX - twoThirdsEndX}
            height={barHeight}
            fill="var(--brand-600)"
            opacity={showTwelfthsHint ? 0.24 : 0.14}
          />
          <text
            x={(twoThirdsEndX + threeFourthsEndX) / 2}
            y={196}
            textAnchor="middle"
            fontSize="12"
            fontWeight="800"
            fill="var(--fg-1)"
          >
            3/4 &gt; 2/3 (+1/12)
          </text>
        </svg>

        {/* Accessible text description + interactive visual hint toggle */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2.5">
          <p className="font-body text-xs font-medium leading-relaxed text-ink-2">
            {tutorHint}
          </p>
          <button
            type="button"
            aria-pressed={showTwelfthsHint}
            onClick={() => setShowTwelfthsHint((prev) => !prev)}
            className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-subtle bg-card px-3 py-1.5 font-body text-xs font-bold text-ink transition hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {showTwelfthsHint ? toggleHideLabel : toggleShowLabel}
          </button>
        </div>
      </div>

      {/* Parent view note */}
      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5">
        <p className="font-body text-xs font-semibold text-ink-2">{parentNote}</p>
      </div>
    </div>
  );
}
